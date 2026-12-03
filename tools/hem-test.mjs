// Test av strömproxyn (proxy/strom/worker.js) med hemreläet (proxy/hem/hem.js), utan nät:
//   låtsas-IPTV på 127.0.0.1:47901 (kanallistan svarar alla, strömmar bara "hemifrån" = via reläet)
//   reläet på 127.0.0.1:47801 (startas som barnprocess, utan tunnel)
//   workern körs här med en låtsad KV; direkta hämtningar (via <ip>.sslip.io) får 407 som från datacentret.
// Kör: node tools/hem-test.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hemtest-'));
fs.copyFileSync(path.join(ROOT, 'proxy/strom/worker.js'), path.join(tmp, 'worker.mjs'));
fs.writeFileSync(path.join(tmp, 'config.json'), JSON.stringify({port: 47801, hemSecret: 'hemlig', workerUrl: ''}));
const worker = (await import(path.join(tmp, 'worker.mjs'))).default;

let fails = 0;
function check(name, ok, extra) { console.log((ok ? '✓ ' : '✗ ') + name + (extra ? '  ' + extra : '')); if (!ok) fails++; }

// Låtsas-IPTV. a.test (127.0.0.1) = huvudservern, b.test (127.0.0.2) = strömservern som den skickar vidare till.
const iptv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://' + req.headers.host);
  if (u.pathname === '/player_api.php') { res.writeHead(200, {'Content-Type': 'application/json'}); return res.end('{"user_info":{"auth":1}}'); }
  if (u.pathname === '/live/u/p/1.m3u8') { res.writeHead(302, {Location: 'http://b.test:47901/hls/1.m3u8?token=t'}); return res.end(); }
  if (u.pathname === '/hls/1.m3u8') { res.writeHead(200, {'Content-Type': 'application/vnd.apple.mpegurl'}); return res.end('#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6,\nseg1.ts?token=t\n'); }
  if (u.pathname === '/movie/u/p/9.mkv') {
    const all = Buffer.alloc(1000, 7);
    const m = /bytes=(\d+)-(\d+)/.exec(req.headers.range || '');
    if (m) { res.writeHead(206, {'Content-Type': 'video/x-matroska', 'Content-Range': `bytes ${m[1]}-${m[2]}/1000`, 'Accept-Ranges': 'bytes'}); return res.end(all.slice(+m[1], +m[2] + 1)); }
    res.writeHead(200, {'Content-Type': 'video/x-matroska', 'Content-Length': 1000}); return res.end(all);
  }
  if (u.pathname === '/live/u/p/2.ts') {   // oändlig ström; ska stängas när klienten slutar läsa
    res.writeHead(200, {'Content-Type': 'video/mp2t'});
    const t = setInterval(() => res.write(Buffer.alloc(188, 0x47)), 20);
    res.on('close', () => { clearInterval(t); iptv.closedTs = (iptv.closedTs || 0) + 1; });
    return;
  }
  if (u.pathname === '/router') { res.writeHead(200); return res.end('hemma'); }
  res.writeHead(404); res.end();
});
await new Promise(r => iptv.listen(47901, '0.0.0.0', r));

const relay = spawn(process.execPath, [path.join(ROOT, 'proxy/hem/hem.js'), tmp], {env: Object.assign({}, process.env, {HEM_INGEN_TUNNEL: '1', HEM_TEST_LOKAL: '1'}), stdio: ['ignore', 'pipe', 'pipe']});
let relayLog = '';
relay.stdout.on('data', d => relayLog += d); relay.stderr.on('data', d => relayLog += d);
for (let i = 0; i < 50 && !/lyssnar/.test(relayLog); i++) await new Promise(r => setTimeout(r, 100));
check('reläet startar', /lyssnar/.test(relayLog));

// Workerns omvärld: sslip.io (direkt från "datacentret") → 407; allt annat (reläet) på riktigt.
const realFetch = globalThis.fetch;
globalThis.fetch = (u, o) => /sslip\.io|\.test:47901/.test(String(u)) ? Promise.resolve(new Response(null, {status: 407, statusText: 'Proxy Authentication Required'})) : realFetch(u, o);
const store = new Map();
const env = {SECRET: 's3', HEM_SECRET: 'hemlig', HEM: {get: async k => store.get(k) || null, put: async (k, v) => { store.set(k, v); }}};
const W = (p, init) => worker.fetch(new Request('https://strom.test' + p, init), env);
const P = '/s3/http/a.test:47901';

let r = await W(P + '/live/u/p/1.m3u8');
check('utan relä: 407 blir 502 med text', r.status === 502 && /nekar strömmar via Cloudflare.*inte igång/.test(await r.text()));

r = await W('/_hem', {method: 'POST', headers: {'X-Hem': 'fel'}, body: JSON.stringify({url: 'https://a.trycloudflare.com'})});
check('anmälan med fel hemlighet nekas', r.status === 403);
r = await W('/_hem', {method: 'POST', headers: {'X-Hem': 'hemlig'}, body: JSON.stringify({url: 'https://evil.example.com'})});
check('anmälan till annan domän nekas', r.status === 400);
// Tunneladressen pekar i testet direkt på reläet: workern läser KV:n, så skriv in reläets lokala adress.
// Workern läser KV högst var 30:e s; flytta klockan förbi det.
const realNow = Date.now; let skew = 0; Date.now = () => realNow() + skew;
store.set('hem', JSON.stringify({url: 'http://127.0.0.1:47801', t: Date.now()}));
skew += 31000;
r = await W('/s3/_hem');
check('/_hem visar att reläet lever', (await r.json()).hem === true);

r = await W(P + '/live/u/p/1.m3u8');
let txt = await r.text();
check('kanal via reläet: HLS-listan (efter omdirigering)', r.status === 200 && /#EXTM3U/.test(txt), r.status + '');
check('segmenten skrivs om till strömproxyn, mot strömservern', txt.includes('https://strom.test/s3/http/b.test:47901/hls/seg1.ts?token=t'));
check('X-Strom visar vägen via hem', /hem -> 302 a\.test:47901 -> 200 b\.test:47901/.test(r.headers.get('X-Strom') || ''), r.headers.get('X-Strom'));

r = await W(P + '/movie/u/p/9.mkv', {headers: {Range: 'bytes=10-19'}});
const buf = new Uint8Array(await r.arrayBuffer());
check('film med Range: 206 och 10 byte', r.status === 206 && buf.length === 10 && r.headers.get('Content-Range') === 'bytes 10-19/1000');

r = await W(P + '/live/u/p/2.ts');
const rd = r.body.getReader();
let got = 0; for (let i = 0; i < 3; i++) { const c = await rd.read(); got += c.value ? c.value.length : 0; }
await rd.cancel();
for (let i = 0; i < 30 && !iptv.closedTs; i++) await new Promise(x => setTimeout(x, 100));
check('oändlig .ts strömmar och stängs hos IPTV-servern när man slutar', got > 0 && iptv.closedTs >= 1, 'byte=' + got);

r = await W('/s3/http/192.168.1.1/router');
check('hemnätet nekas i strömproxyn', r.status === 403);
r = await realFetch('http://127.0.0.1:47801/fetch?u=' + encodeURIComponent('http://192.168.1.1/'), {headers: {'X-Hem': 'hemlig'}});
check('hemnätet nekas i reläet', r.status === 403);
r = await realFetch('http://127.0.0.1:47801/fetch?u=' + encodeURIComponent('http://a.test:47901/router'));
check('reläet utan hemlighet nekas', r.status === 403);

r = await W(P + '/live/u/p/1.m3u8?_direkt');
check('?_direkt hoppar över reläet', r.status === 502);

r = await W('/s3/_diag/http/a.test:47901/live/u/p/1.m3u8');
const dj = await r.json();
check('_diag visar steget via hem', dj.hem === true && dj.steps[0].via === 'hem' && dj.steps[0].status === 200);

// Reläet nere → direkt igen (407-text)
relay.kill('SIGTERM');
await new Promise(x => setTimeout(x, 800));
r = await W(P + '/live/u/p/1.m3u8');
check('reläet nere: faller tillbaka till direkt', r.status === 502 && /nekar strömmar/.test(await r.text()));

store.set('hem', JSON.stringify({url: 'http://127.0.0.1:47801', t: Date.now() - 16 * 60000}));
skew += 31000;
r = await W('/s3/_hem');
check('anmälan äldre än 15 min räknas inte', (await r.json()).hem === false);
check('loggen har inga lösenord', !/\/u\/p\/|token=t/.test(relayLog), '');

iptv.close();
console.log(fails ? `\n${fails} fel` : '\nAllt gick igenom.');
process.exit(fails ? 1 : 0);
