// O.R.T.I. hemreläet – körs på Macen hemma (senare Mac minin), för IPTV på webben.
//
// Varför: IPTV-leverantören nekar strömmar som kommer från ett datacenter. Strömproxyn hos Cloudflare (proxy/strom)
// får därför 407 på kanaler och filmer, fast kanallistan går igenom. Reläet hämtar i stället från hemadressen, som
// TV:arna gör.
//
// Så hänger det ihop:
//   webbläsaren → strömproxyn (workers.dev, samma rad i My TV som förut) → Cloudflare Tunnel → det här reläet → IPTV
// Reläet lyssnar bara på 127.0.0.1. cloudflared (startas härifrån) ger en tillfällig https-adress
// (….trycloudflare.com), som reläet anmäler till strömproxyn (POST /_hem) direkt och sedan var 5:e minut. Sover
// Macen slutar anmälningarna, och efter 15 minuter hämtar strömproxyn direkt igen.
//
//   GET|HEAD /fetch?u=<http(s)-adress>   med X-Hem: <hemlighet>   hämtar adressen och skickar svaret som det är, plus
//                                        X-Hem-Final (adressen efter omdirigeringar) och X-Hem-Hops
//   GET /ping                            {"ok":true,"version":…}
//
// Säkerhet: bara strömproxyn känner hemligheten (den ligger här i config.json och hos Cloudflare som HEM_SECRET).
// Inga adresser i hemnätet – det prövas på den adress namnet faktiskt pekar på när anslutningen öppnas, och vid
// varje omdirigering – så att reläet aldrig blir en väg in till routern, skrivaren eller annat hemma.
//
// Startas av launchd (se.orti.hemrela, satt-upp.command) med: node hem.js <mapp med config.json>

'use strict';
const http = require('http');
const https = require('https');
const dns = require('dns');
const net = require('net');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {spawn} = require('child_process');

const VERSION = 1;
const DIR = process.argv[2] || __dirname;
const CONFIG = JSON.parse(fs.readFileSync(path.join(DIR, 'config.json'), 'utf8'));
const PORT = CONFIG.port || 47801;
const SECRET = String(CONFIG.hemSecret || '');
const WORKER = String(CONFIG.workerUrl || '').replace(/\/+$/, '');
const CLOUDFLARED = CONFIG.cloudflared || path.join(DIR, 'cloudflared');
const BEAT = 5 * 60 * 1000;

function log() {
  const a = Array.prototype.slice.call(arguments).join(' ');
  // Inga hemligheter i loggen: användarnamn/lösenord i IPTV-adresser och token= ersätts.
  console.log(new Date().toISOString() + ' ' + a.replace(/\/(live|movie|series)\/[^\/]+\/[^\/]+\//g, '/$1/U/P/')
    .replace(/(username|password|token)=[^&\s]+/g, '$1=X'));
}

// MARK: - Hemnätet

// Bara för testerna (tools/hem-test.mjs): låter reläet hämta från en låtsasserver på 127.0.0.x.
const TEST_LOKAL = process.env.HEM_TEST_LOKAL === '1';

function privateIp(ip) {
  if (TEST_LOKAL && /^127\./.test(ip)) return false;
  if (net.isIPv4(ip)) {
    const p = ip.split('.').map(Number);
    return p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 ||
      (p[0] === 100 && p[1] >= 64 && p[1] <= 127) || (p[0] === 169 && p[1] === 254) ||
      (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) ||
      (p[0] === 192 && p[1] === 0 && p[2] === 0) || (p[0] === 198 && (p[1] === 18 || p[1] === 19));
  }
  if (net.isIPv6(ip)) {
    const s = ip.toLowerCase();
    const m = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
    if (m) return privateIp(m[1]);
    return s === '::' || s === '::1' || /^f[cd]/.test(s) || /^fe[89ab]/.test(s) || /^ff/.test(s);
  }
  return true;
}

/** dns.lookup som vägrar adresser i hemnätet. Används av själva anslutningen, så att namnet inte kan peka om
 *  mellan kontroll och anslutning. */
function safeLookup(host, opts, cb) {
  if (typeof opts === 'function') { cb = opts; opts = {}; }
  if (TEST_LOKAL && /\.test$/.test(host)) {   // a.test → 127.0.0.1, b.test → 127.0.0.2
    const ip = host === 'b.test' ? '127.0.0.2' : '127.0.0.1';
    return opts.all ? cb(null, [{address: ip, family: 4}]) : cb(null, ip, 4);
  }
  dns.lookup(host, Object.assign({}, opts, {all: true}), function (err, list) {
    if (err) return cb(err);
    const ok = list.filter(function (a) { return !privateIp(a.address); });
    if (!ok.length || ok.length !== list.length) return cb(Object.assign(new Error('adress i hemnätet'), {code: 'EHEMNAT'}));
    if (opts.all) return cb(null, ok);
    cb(null, ok[0].address, ok[0].family);
  });
}

function hostAllowed(u) {
  const h = u.hostname.replace(/^\[|\]$/g, '');
  if (!TEST_LOKAL && /^(localhost|.*\.local|.*\.internal|.*\.lan|.*\.home|.*\.localhost)$/i.test(h)) return false;
  if (net.isIP(h)) return !privateIp(h);
  return true;
}

// MARK: - Hämta

const PASS = ['range', 'accept', 'user-agent'];
const BACK = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag', 'location'];

function request(u, method, headers) {
  return new Promise(function (resolve, reject) {
    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.request(u, {method: method, headers: headers, lookup: safeLookup, timeout: 20000}, resolve);
    req.on('timeout', function () { req.destroy(new Error('ingen svar på 20 s')); });
    req.on('error', reject);
    req.end();
  });
}

function same(a, b) {
  a = Buffer.from(String(a || '')); b = Buffer.from(String(b || ''));
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function handle(req, res) {
  const u0 = new URL(req.url, 'http://x');
  if (u0.pathname === '/ping') {
    res.writeHead(200, {'Content-Type': 'application/json'});
    return res.end(JSON.stringify({ok: true, version: VERSION}) + '\n');
  }
  if (u0.pathname !== '/fetch') { res.writeHead(404); return res.end(); }
  if (!same(req.headers['x-hem'], SECRET)) { res.writeHead(403); return res.end('Fel hemlighet.'); }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }

  let at;
  try { at = new URL(u0.searchParams.get('u') || ''); } catch (e) { res.writeHead(400); return res.end('Fel adress.'); }
  if (!/^https?:$/.test(at.protocol) || !hostAllowed(at)) { res.writeHead(403); return res.end('Adresser i hemnätet går inte.'); }

  const h = {};
  PASS.forEach(function (k) { if (req.headers[k]) h[k] = req.headers[k]; });
  const hops = [];
  let up;
  try {
    for (let n = 0; n < 6; n++) {
      up = await request(at, req.method, h);
      hops.push(up.statusCode + ' ' + at.host);
      const loc = up.statusCode >= 300 && up.statusCode < 400 && up.headers.location;
      if (!loc) break;
      up.resume();
      const next = new URL(loc, at);
      if (!/^https?:$/.test(next.protocol) || !hostAllowed(next)) { res.writeHead(403); return res.end('Omdirigering till hemnätet.'); }
      at = next;
    }
  } catch (e) {
    log('fel', at.host, e.code || e.message);
    res.writeHead(e.code === 'EHEMNAT' ? 403 : 502, {'X-Hem-Final': at.href, 'X-Hem-Hops': hops.join(' -> ')});
    return res.end('Hemreläet nådde inte servern: ' + (e.code || e.message));
  }

  const out = {'X-Hem-Final': at.href, 'X-Hem-Hops': hops.join(' -> '), 'Cache-Control': 'no-store'};
  BACK.forEach(function (k) { if (up.headers[k] && k !== 'location') out[k] = up.headers[k]; });
  res.writeHead(up.statusCode, out);
  // Bara det som inte gick bra loggas (en kanal är ett anrop var 6:e sekund; loggen ska inte växa av vanligt tittande).
  if (up.statusCode >= 400) log(req.method, up.statusCode, hops.join(' -> '), at.pathname.slice(-40));
  else count++;
  up.pipe(res);
  // Webbläsaren slutar titta (byter kanal, stänger) → stäng strömmen från IPTV-servern direkt, så att abonnemangets
  // enda anslutning blir fri.
  res.on('close', function () { up.destroy(); });
}

const server = http.createServer(function (req, res) {
  handle(req, res).catch(function (e) { log('internt fel', e.message); try { res.writeHead(500); res.end(); } catch (x) {} });
});

// MARK: - Tunneln och anmälan

let tunnel = '', child = null, stopping = false, count = 0;

async function anmal(url) {
  if (!WORKER) return;
  try {
    const r = await fetch(WORKER + '/_hem', {method: 'POST', headers: {'X-Hem': SECRET, 'Content-Type': 'application/json'},
      body: JSON.stringify({url: url}), signal: AbortSignal.timeout(15000)});
    log('anmälan', url ? 'tunneln' : 'avanmäld', r.status);
  } catch (e) { log('anmälan misslyckades', e.message); }
}

function startTunnel() {
  if (stopping) return;
  if (process.env.HEM_INGEN_TUNNEL) return;   // test
  child = spawn(CLOUDFLARED, ['tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:' + PORT], {stdio: ['ignore', 'pipe', 'pipe']});
  const read = function (d) {
    const m = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/i.exec(String(d));
    if (m && m[0] !== tunnel) {
      tunnel = m[0];
      log('tunnel uppe');
      // Namnet behöver några sekunder innan det svarar överallt.
      setTimeout(function () { anmal(tunnel); }, 5000);
    }
  };
  child.stdout.on('data', read);
  child.stderr.on('data', read);
  child.on('exit', function (code) {
    log('cloudflared avslutades', code);
    tunnel = ''; child = null;
    if (!stopping) { anmal(''); setTimeout(startTunnel, 10000); }
  });
}

setInterval(function () {
  if (tunnel) anmal(tunnel);
  if (count) { log(count + ' hämtningar gick bra de senaste minuterna'); count = 0; }
}, BEAT);

function stop() {
  if (stopping) return;
  stopping = true;
  log('stänger');
  if (child) child.kill();
  anmal('').then(function () { process.exit(0); });
  setTimeout(function () { process.exit(0); }, 5000);
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

server.listen(PORT, '127.0.0.1', function () {
  log('hemreläet v' + VERSION + ' lyssnar på 127.0.0.1:' + PORT);
  startTunnel();
});
