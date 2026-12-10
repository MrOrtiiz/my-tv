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
//   GET /ping                            {"ok":true,"version":…,"ha":true|false}
//   WebSocket /ha/ws?t=<biljett>         ORTI Hem på webben (v2, 2026-12-10): en vaktad väg till Home Assistant, se
//                                        avsnittet Home Assistant nedan.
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

const VERSION = 3;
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
    return res.end(JSON.stringify({ok: true, version: VERSION, ha: haReady()}) + '\n');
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

// MARK: - Home Assistant (ORTI Hem på webben, v2, 2026-12-10)
//
// Webbappen (https, ofta utanför hemmet) kan inte nå Home Assistant i hemnätet. Den går i stället samma väg som
// IPTV: strömproxyn ger en biljett (GET /<hemlighet>/_ha), webbläsaren öppnar wss://<tunneln>/ha/ws?t=<biljett>, och
// reläet kopplar vidare till Home Assistants WebSocket-API på den fasta adressen i config.json (haUrl).
//
//   nyckeln   Home Assistant-token finns bara här (miljövariabeln HEM_HA_TOKEN, satt av startskriptet, eller haToken i
//             config.json). Reläet loggar in själv; webbläsaren får aldrig någon token.
//   biljetten "<giltig till ms>.<HMAC-SHA256(HEM_SECRET, 'ha.' + tid)>", gäller högst 10 minuter och bara en gång.
//             Bara strömproxyn (som känner HEM_SECRET) kan göra en.
//   vakten    Bara det ORTI Hem behöver släpps igenom: get_states, state_changed, ping, Assist (conversation/process) och
//             tjänster för lampor, media, dammsugare, fläktar, gardiner, scener, skript och fjärrkontroller, plus väder-
//             och kalenderhämtning. Alltid på namngivna enheter (inga områden eller enheter via device_id). Lås, larm,
//             garage, portar och dörrar syns inte och styrs inte (Yuris regel, samma som tv/hemstyr.js).
//   id        Home Assistant kräver stigande id; reläet numrerar om webbläsarens meddelanden och översätter svaren.

const HA_URL = String(process.env.HEM_HA_URL || CONFIG.haUrl || '').replace(/\/+$/, '');
const HA_TOKEN = String(process.env.HEM_HA_TOKEN || CONFIG.haToken || '').trim();
const HA_MAX = 8;                     // samtidiga webbläsare
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const NEVER_ID = /^(lock|alarm_control_panel)\./;
// Bara det Huset visar skickas till webbläsaren (v3): sensorer, knappar, uppdateringar m.m. (hundratals, som ändras hela
// tiden) stannar hemma. Det gör första hämtningen liten och händelseflödet glest.
const SHOW_ID = /^(person|light|media_player|vacuum|fan|cover|scene|script|weather|calendar|remote)\./;
const NEVER_CLASS = /^(garage|garage_door|door|gate)$/;
// Tjänster per domän; '*' = alla tjänster i domänen.
const SERVICES = {
  light: '*', media_player: '*', vacuum: '*', fan: '*', cover: '*', scene: ['turn_on'], script: '*',
  remote: ['send_command', 'turn_on', 'turn_off', 'toggle'], weather: ['get_forecasts'], calendar: ['get_events']
};
let haOpen = 0;
const usedTickets = new Map();

function haReady() { return !!(HA_URL && HA_TOKEN); }

function ticketOk(t) {
  const m = /^(\d{12,14})\.([a-f0-9]{64})$/.exec(String(t || ''));
  if (!m || !SECRET) return false;
  const exp = +m[1], now = Date.now();
  if (exp < now || exp > now + 10 * 60 * 1000) return false;
  const want = crypto.createHmac('sha256', SECRET).update('ha.' + m[1]).digest('hex');
  if (!same(want, m[2])) return false;
  usedTickets.forEach(function (e, k) { if (e < now) usedTickets.delete(k); });
  if (usedTickets.has(m[2])) return false;
  usedTickets.set(m[2], exp);
  return true;
}

/** En WebSocket-anslutning ovanpå en socket (RFC 6455, bara det som behövs: text, ping/pong, stäng, delade ramar).
 *  client = true: vi är klienten (mot Home Assistant) och maskerar det vi skickar. */
function wsWrap(socket, client, max, onText, onEnd) {
  let buf = Buffer.alloc(0), parts = [], partsLen = 0, text = true, done = false;
  function frame(op, payload) {
    if (done && op !== 8) return;
    payload = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8');
    const len = payload.length;
    let head;
    if (len < 126) { head = Buffer.alloc(2); head[1] = len; }
    else if (len < 65536) { head = Buffer.alloc(4); head[1] = 126; head.writeUInt16BE(len, 2); }
    else { head = Buffer.alloc(10); head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
    head[0] = 0x80 | op;
    try {
      if (client) {
        head[1] |= 0x80;
        const mask = crypto.randomBytes(4), p = Buffer.from(payload);
        for (let i = 0; i < p.length; i++) p[i] ^= mask[i & 3];
        socket.write(Buffer.concat([head, mask, p]));
      } else socket.write(Buffer.concat([head, payload]));
    } catch (e) {}
  }
  function end(code) {
    if (done) return;
    done = true;
    const c = Buffer.alloc(2); c.writeUInt16BE(code || 1000, 0);
    frame(8, c);
    try { socket.end(); } catch (e) {}
    setTimeout(function () { try { socket.destroy(); } catch (e) {} }, 2000);
    onEnd();
  }
  function data(d) {
    buf = buf.length ? Buffer.concat([buf, d]) : d;
    while (!done) {
      if (buf.length < 2) return;
      const fin = buf[0] & 0x80, op = buf[0] & 0x0f, masked = buf[1] & 0x80;
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) {
        if (buf.length < 10) return;
        const big = buf.readBigUInt64BE(2);
        if (big > BigInt(max)) return end(1009);
        len = Number(big); off = 10;
      }
      if (len > max) return end(1009);
      if (!client && !masked) return end(1002);   // webbläsaren måste maskera
      const ml = masked ? 4 : 0;
      if (buf.length < off + ml + len) return;
      let p = buf.subarray(off + ml, off + ml + len);
      if (masked) {
        const mask = buf.subarray(off, off + 4);
        p = Buffer.from(p);
        for (let i = 0; i < p.length; i++) p[i] ^= mask[i & 3];
      }
      buf = buf.subarray(off + ml + len);
      if (op === 8) return end(1000);
      if (op === 9) { frame(10, p); continue; }
      if (op === 10) continue;
      if (op === 0 || op === 1 || op === 2) {
        if (op !== 0) { parts = []; partsLen = 0; text = op === 1; }
        parts.push(p); partsLen += p.length;
        if (partsLen > max) return end(1009);
        if (fin) {
          const all = parts.length === 1 ? parts[0] : Buffer.concat(parts);
          parts = []; partsLen = 0;
          if (text) onText(all.toString('utf8'));   // binärt (ljud till Assist) släpps inte igenom än
        }
        continue;
      }
      return end(1002);
    }
  }
  socket.on('data', data);
  socket.on('close', function () { if (!done) { done = true; onEnd(); } });
  socket.on('error', function () {});
  return {send: function (s) { frame(1, s); }, end: end, data: data, isDone: function () { return done; }};
}

/** Ansluter till Home Assistants WebSocket-API i hemnätet (den fasta adressen, aldrig en adress från webbläsaren). */
function haSocket(cb) {
  const u = new URL(HA_URL + '/api/websocket');
  const lib = u.protocol === 'https:' ? https : http;
  const key = crypto.randomBytes(16).toString('base64');
  let called = false;
  const fin = function (e, s, h) { if (!called) { called = true; cb(e, s, h); } };
  const req = lib.request({hostname: u.hostname, port: u.port || (u.protocol === 'https:' ? 443 : 80), path: u.pathname,
    headers: {Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': key}, timeout: 10000});
  req.on('upgrade', function (res, socket, head) {
    const want = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
    if (res.headers['sec-websocket-accept'] !== want) { socket.destroy(); return fin(new Error('fel svar från Home Assistant')); }
    fin(null, socket, head);
  });
  req.on('response', function (res) { res.resume(); fin(new Error('Home Assistant svarade ' + res.statusCode)); });
  req.on('timeout', function () { req.destroy(new Error('Home Assistant svarar inte')); });
  req.on('error', function (e) { fin(e); });
  req.end();
}

function hiddenEntity(id, attrs) {
  return NEVER_ID.test(id) || (/^cover\./.test(id) && NEVER_CLASS.test(String((attrs || {}).device_class || '')));
}
/** Skickas till webbläsaren: det Huset visar, aldrig lås, larm, garage eller dörrar. */
function shownEntity(id, attrs) { return SHOW_ID.test(String(id)) && !hiddenEntity(id, attrs); }

/** Vilka enheter ett call_service riktar sig mot; null = otillåten form (områden, device_id, inga namn). */
function targets(m) {
  const t = m.target || {}, d = m.service_data || {};
  if (t.area_id || t.device_id || t.floor_id || t.label_id || d.area_id || d.device_id) return null;
  let ids = [].concat(t.entity_id || [], d.entity_id || []);
  if (ids.some(function (x) { return typeof x !== 'string' || x === 'all'; })) return null;
  if (m.domain === 'script' && !ids.length && m.service !== 'turn_on' && m.service !== 'toggle') ids = ['script.' + m.service];
  return ids.length ? ids : null;
}

/** null = släpps igenom, annars varför inte. */
function guard(m, classes) {
  if (!m || typeof m !== 'object' || typeof m.id !== 'number' || typeof m.type !== 'string') return 'fel format';
  switch (m.type) {
    case 'ping': case 'get_states': case 'unsubscribe_events': return null;
    case 'subscribe_events': return m.event_type === 'state_changed' ? null : 'bara state_changed';
    case 'conversation/process':
      return typeof m.text === 'string' && m.text.length <= 500 ? null : 'för lång text';
    case 'call_service': {
      const svc = SERVICES[m.domain];
      if (!svc || (svc !== '*' && svc.indexOf(m.service) < 0)) return 'tjänsten är inte tillåten';
      if (!/^[a-z0-9_]+$/.test(String(m.service))) return 'fel tjänst';
      const ids = targets(m);
      if (!ids) return 'ange enheterna med namn';
      for (let i = 0; i < ids.length; i++) {
        if (ids[i].split('.')[0] !== m.domain) return 'enheten hör inte till tjänsten';
        if (hiddenEntity(ids[i], {device_class: classes[ids[i]]})) return 'lås, larm, garage och dörrar styrs aldrig härifrån';
      }
      return null;
    }
  }
  return 'meddelandet är inte tillåtet';
}

function haUpgrade(req, socket, head0) {
  const u0 = new URL(req.url, 'http://x');
  const refuse = function (code, text) {
    try { socket.end('HTTP/1.1 ' + code + ' ' + text + '\r\nContent-Length: 0\r\nConnection: close\r\n\r\n'); } catch (e) {}
  };
  if (u0.pathname !== '/ha/ws' || String(req.headers.upgrade || '').toLowerCase() !== 'websocket') return refuse(404, 'Not Found');
  if (!haReady()) return refuse(503, 'Service Unavailable');
  if (!ticketOk(u0.searchParams.get('t'))) { log('ha: fel eller gammal biljett'); return refuse(403, 'Forbidden'); }
  if (haOpen >= HA_MAX) return refuse(429, 'Too Many Requests');
  const key = String(req.headers['sec-websocket-key'] || '');
  if (!key) return refuse(400, 'Bad Request');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' +
    crypto.createHash('sha1').update(key + WS_GUID).digest('base64') + '\r\n\r\n');
  haOpen++;
  log('ha: webbläsare ansluten (' + haOpen + ')');

  let ha = null, ready = false, nextId = 1, first = null, firstAt = 0;
  const queue = [], ids = new Map(), statesIds = new Set(), subIds = new Set(), classes = {};
  let browser = null;
  const close = function () {
    if (browser && !browser.isDone()) browser.end(1000);
    if (ha && !ha.isDone()) ha.end(1000);
  };
  let counted = true;
  browser = wsWrap(socket, false, 64 * 1024, function (s) {
    let m; try { m = JSON.parse(s); } catch (e) { return; }
    if (m && m.type === 'auth') return;   // webbläsaren behöver inte logga in; reläet gör det
    const why = guard(m, classes);
    if (why) return browser.send(JSON.stringify({id: m && m.id, type: 'result', success: false, error: {code: 'orti_vakt', message: why}}));
    if (!ready) { if (queue.length < 50) queue.push(m); return; }
    forward(m);
  }, function () {
    if (counted) { counted = false; haOpen--; log('ha: webbläsare stängd (' + haOpen + ')'); }
    close();
  });
  if (head0 && head0.length) browser.data(head0);

  function forward(m) {
    if (m.type === 'get_states' && first && Date.now() - firstAt < 15000) {
      const list = first; first = null;
      return browser.send(JSON.stringify({id: m.id, type: 'result', success: true, result: list}));
    }
    const gid = ++nextId;
    ids.set(gid, m.id);
    if (m.type === 'get_states') statesIds.add(gid);
    if (m.type === 'subscribe_events') subIds.add(gid);
    if (m.type === 'unsubscribe_events') {
      // webbläsarens prenumerations-id → reläets
      let mine = null;
      ids.forEach(function (b, g) { if (b === m.subscription && subIds.has(g)) mine = g; });
      if (mine === null) return browser.send(JSON.stringify({id: m.id, type: 'result', success: false, error: {code: 'not_found', message: 'okänd prenumeration'}}));
      m = Object.assign({}, m, {subscription: mine});
    }
    ha.send(JSON.stringify(Object.assign({}, m, {id: gid})));
  }

  function noteStates(list) {
    list.forEach(function (st) { if (st && st.entity_id && /^cover\./.test(st.entity_id)) classes[st.entity_id] = (st.attributes || {}).device_class || ''; });
  }

  haSocket(function (err, sock, head) {
    if (err) {
      log('ha: når inte Home Assistant', err.message);
      browser.send(JSON.stringify({type: 'orti_fel', message: 'Reläet når inte Home Assistant hemma.'}));
      return browser.end(1011);
    }
    if (browser.isDone()) { sock.destroy(); return; }
    ha = wsWrap(sock, true, 32 * 1024 * 1024, function (s) {
      let m; try { m = JSON.parse(s); } catch (e) { return; }
      if (m.type === 'auth_required') return ha.send(JSON.stringify({type: 'auth', access_token: HA_TOKEN}));
      if (m.type === 'auth_invalid') {
        log('ha: Home Assistant nekade token');
        browser.send(JSON.stringify({type: 'orti_fel', message: 'Home Assistant nekade reläets nyckel.'}));
        return close();
      }
      if (m.type === 'auth_ok') {
        ha.send(JSON.stringify({id: 1, type: 'get_states'}));   // reläets egen: gardinernas typ (garage/dörr)
        return;
      }
      if (m.id === 1 && m.type === 'result') {
        if (Array.isArray(m.result)) {
          noteStates(m.result);
          // Webbläsarens första get_states får samma lista direkt (ingen andra hämtning från Home Assistant).
          first = m.result.filter(function (st) { return st && shownEntity(st.entity_id, st.attributes); });
          firstAt = Date.now();
        }
        ready = true;
        browser.send(JSON.stringify({type: 'auth_ok', ha_version: m.ha_version || '', orti: VERSION}));
        queue.splice(0).forEach(forward);
        return;
      }
      if (typeof m.id !== 'number' || !ids.has(m.id)) return;
      const gid = m.id, out = Object.assign({}, m, {id: ids.get(gid)});
      if (m.type === 'result') {
        if (statesIds.has(gid) && Array.isArray(m.result)) {
          noteStates(m.result);
          out.result = m.result.filter(function (st) { return st && shownEntity(st.entity_id, st.attributes); });
          statesIds.delete(gid);
        }
        if (!subIds.has(gid)) ids.delete(gid);
      } else if (m.type === 'event' && subIds.has(gid)) {
        const d = m.event && m.event.data;
        if (d && d.entity_id) {
          const st = d.new_state || d.old_state;
          if (/^cover\./.test(d.entity_id) && st) classes[d.entity_id] = (st.attributes || {}).device_class || '';
          if (!shownEntity(d.entity_id, st && st.attributes)) return;
        }
      }
      browser.send(JSON.stringify(out));
    }, close);
    if (head && head.length) ha.data(head);
  });
}

server.on('upgrade', function (req, socket, head) {
  try { haUpgrade(req, socket, head); } catch (e) { log('ha: internt fel', e.message); try { socket.destroy(); } catch (x) {} }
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
  log('hemreläet v' + VERSION + ' lyssnar på 127.0.0.1:' + PORT + (haReady() ? ', Home Assistant: ' + HA_URL : ', Home Assistant: inte inlagd'));
  startTunnel();
});
