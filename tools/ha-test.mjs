// Test av ORTI Hem på webben: strömproxyns biljett (proxy/strom/worker.js, GET /<hemlighet>/_ha) och reläets vaktade
// väg till Home Assistant (proxy/hem/hem.js, /ha/ws), utan nät. En låtsad Home Assistant körs här på 127.0.0.1:47911.
// Kör: node tools/ha-test.mjs   (Node 22 eller senare: webbläsarens WebSocket finns inbyggd)
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hatest-'));
fs.copyFileSync(path.join(ROOT, 'proxy/strom/worker.js'), path.join(tmp, 'worker.mjs'));
fs.writeFileSync(path.join(tmp, 'config.json'), JSON.stringify({port: 47811, hemSecret: 'hemlig', workerUrl: '', haUrl: 'http://127.0.0.1:47911'}));
const worker = (await import(path.join(tmp, 'worker.mjs'))).default;

let fails = 0;
function check(name, ok, extra) { console.log((ok ? '✓ ' : '✗ ') + name + (extra ? '  ' + extra : '')); if (!ok) fails++; }
const sleep = ms => new Promise(r => setTimeout(r, ms));

// MARK: - Låtsad Home Assistant (token "riktig")
const st = (id, state, a) => ({entity_id: id, state, attributes: Object.assign({friendly_name: id}, a || {})});
const STATES = [st('person.yuri', 'home'), st('light.kok', 'on', {brightness: 200}), st('light.hall', 'off'),
  st('lock.ytterdorr', 'locked'), st('alarm_control_panel.hem', 'disarmed'), st('cover.garage', 'closed', {device_class: 'garage'}),
  st('cover.persienn', 'open', {device_class: 'blind'}), st('sensor.temp', '21'), st('update.ha', 'off'), st('weather.smhi', 'cloudy', {temperature: 3}), st('script.hitta_telefon', 'off')];
const calls = [];
const ha = http.createServer();
ha.on('upgrade', (req, sock) => {
  const key = req.headers['sec-websocket-key'];
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' +
    crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
  const send = o => { const p = Buffer.from(JSON.stringify(o)); let h;
    if (p.length < 126) { h = Buffer.from([0x81, p.length]); } else { h = Buffer.alloc(4); h[0] = 0x81; h[1] = 126; h.writeUInt16BE(p.length, 2); }
    sock.write(Buffer.concat([h, p])); };
  let buf = Buffer.alloc(0), authed = false, last = 0;
  send({type: 'auth_required', ha_version: '2026.12.1'});
  sock.on('data', d => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 6) {
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { len = buf.readUInt16BE(2); off = 4; }
      if (!(buf[1] & 0x80)) { ha.unmasked = true; }
      if (buf.length < off + 4 + len) return;
      const mask = buf.subarray(off, off + 4), p = Buffer.from(buf.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < p.length; i++) p[i] ^= mask[i & 3];
      const op = buf[0] & 0x0f; buf = buf.subarray(off + 4 + len);
      if (op === 8) { sock.end(); return; }
      const m = JSON.parse(p.toString());
      if (m.type === 'auth') { authed = m.access_token === 'riktig'; send({type: authed ? 'auth_ok' : 'auth_invalid', ha_version: '2026.12.1'}); continue; }
      if (!authed) continue;
      if (m.id <= last) ha.badOrder = true; last = m.id;
      if (m.type === 'get_states') { ha.getStates = (ha.getStates || 0) + 1; } if (m.type === 'get_states') send({id: m.id, type: 'result', success: true, result: STATES});
      else if (m.type === 'subscribe_events') {
        send({id: m.id, type: 'result', success: true, result: null});
        setTimeout(() => {
          send({id: m.id, type: 'event', event: {data: {entity_id: 'lock.ytterdorr', new_state: st('lock.ytterdorr', 'unlocked')}}});
          send({id: m.id, type: 'event', event: {data: {entity_id: 'sensor.temp', new_state: st('sensor.temp', '22')}}});
          send({id: m.id, type: 'event', event: {data: {entity_id: 'light.hall', new_state: st('light.hall', 'on')}}});
        }, 100);
      } else if (m.type === 'call_service') { calls.push(m); send({id: m.id, type: 'result', success: true, result: {context: {}}}); }
      else if (m.type === 'conversation/process') send({id: m.id, type: 'result', success: true, result: {response: {speech: {plain: {speech: 'Hej Yuri'}}}, conversation_id: 'c1'}});
      else send({id: m.id, type: 'result', success: false, error: {code: 'unknown'}});
    }
  });
  sock.on('error', () => {});
});
await new Promise(r => ha.listen(47911, '127.0.0.1', r));

function relay(env) {
  const p = spawn(process.execPath, [path.join(ROOT, 'proxy/hem/hem.js'), tmp], {env: Object.assign({}, process.env, {HEM_INGEN_TUNNEL: '1'}, env), stdio: ['ignore', 'pipe', 'pipe']});
  p.logText = ''; p.stdout.on('data', d => p.logText += d); p.stderr.on('data', d => p.logText += d);
  return p;
}
let r = relay({HEM_HA_TOKEN: 'riktig'});
for (let i = 0; i < 50 && !/lyssnar/.test(r.logText); i++) await sleep(100);
check('reläet startar med Home Assistant', /Home Assistant: http:\/\/127\.0\.0\.1:47911/.test(r.logText), r.logText.trim().split('\n')[0]);

// MARK: - Strömproxyn ger biljett
const kv = {}; const env = {SECRET: 's3', HEM_SECRET: 'hemlig', HEM: {get: async k => kv[k] || null, put: async (k, v) => { kv[k] = v; }}};
let res = await worker.fetch(new Request('https://w/s3/_ha'), env);
check('_ha utan relä: ha false', (await res.json()).ha === false);
await worker.fetch(new Request('https://w/_hem', {method: 'POST', headers: {'X-Hem': 'hemlig'}, body: JSON.stringify({url: 'https://abc-def.trycloudflare.com'})}), env);
res = await worker.fetch(new Request('https://w/fel/_ha'), env);
check('_ha med fel hemlighet nekas', res.status === 403);
async function ticket() { const j = await (await worker.fetch(new Request('https://w/s3/_ha'), env)).json(); return j; }
const tk = await ticket();
check('_ha ger wss-adress och biljett', tk.ha === true && tk.url === 'wss://abc-def.trycloudflare.com/ha/ws' && /^\d+\.[a-f0-9]{64}$/.test(tk.t), JSON.stringify(tk).slice(0, 90));

// MARK: - Webbläsaren
function open(t) {
  return new Promise(resolve => {
    const ws = new WebSocket('ws://127.0.0.1:47811/ha/ws?t=' + encodeURIComponent(t));
    const got = []; let done = false;
    ws.onmessage = e => got.push(JSON.parse(e.data));
    ws.onopen = () => { if (!done) { done = true; resolve({ws, got, ok: true}); } };
    ws.onerror = () => { if (!done) { done = true; resolve({ws, got, ok: false}); } };
  });
}
async function waitFor(got, f, ms = 3000) { for (let i = 0; i < ms / 50; i++) { const x = got.find(f); if (x) return x; await sleep(50); } return null; }

let c = await open('123.abc');
check('fel biljett nekas', !c.ok);
c = await open(tk.t);
check('rätt biljett ansluter', c.ok);
const again = await open(tk.t);
check('samma biljett går inte två gånger', !again.ok);
const auth = await waitFor(c.got, m => m.type === 'auth_ok');
check('reläet loggar in själv (auth_ok utan token från webbläsaren)', !!auth, auth && auth.ha_version);
const ws = c.ws, send = o => ws.send(JSON.stringify(o));
send({id: 5, type: 'get_states'});
const states = await waitFor(c.got, m => m.id === 5 && m.type === 'result');
const ids = states ? states.result.map(s => s.entity_id) : [];
check('get_states svarar med webbläsarens id', !!states);
check('Home Assistant fick bara en get_states (reläets lista återanvänds)', ha.getStates === 1, String(ha.getStates));
check('lås, larm och garage syns inte', ids.length && !ids.some(i => /^(lock|alarm_control_panel)\./.test(i) || i === 'cover.garage'), ids.join(','));
check('lampor och persienn syns', ids.includes('light.kok') && ids.includes('cover.persienn'));
check('sensorer och annat skickas inte', !ids.includes('sensor.temp') && !ids.includes('update.ha'));
send({id: 6, type: 'subscribe_events', event_type: 'state_changed'});
const ev = await waitFor(c.got, m => m.id === 6 && m.type === 'event' && m.event.data.entity_id === 'light.hall');
await sleep(150);
check('händelser kommer fram', !!ev);
check('låsets händelse filtreras bort', !c.got.some(m => m.type === 'event' && m.event.data.entity_id === 'lock.ytterdorr'));
check('sensorns händelse skickas inte', !c.got.some(m => m.type === 'event' && m.event.data.entity_id === 'sensor.temp'));
send({id: 7, type: 'subscribe_events', event_type: 'call_service'});
check('andra händelser nekas', !!(await waitFor(c.got, m => m.id === 7 && m.success === false)));

async function svc(id, m) { send(Object.assign({id, type: 'call_service'}, m)); return waitFor(c.got, x => x.id === id && x.type === 'result'); }
let x = await svc(8, {domain: 'light', service: 'turn_on', target: {entity_id: 'light.kok'}, service_data: {brightness_pct: 40}});
check('tända en lampa går', x && x.success && calls.some(m => m.domain === 'light' && m.target.entity_id === 'light.kok'));
x = await svc(9, {domain: 'lock', service: 'unlock', target: {entity_id: 'lock.ytterdorr'}});
check('låsa upp nekas', x && !x.success && x.error.code === 'orti_vakt');
x = await svc(10, {domain: 'cover', service: 'open_cover', target: {entity_id: 'cover.garage'}});
check('garageporten nekas', x && !x.success, x && x.error && x.error.message);
x = await svc(11, {domain: 'cover', service: 'open_cover', target: {entity_id: 'cover.persienn'}});
check('persiennen går', x && x.success);
x = await svc(12, {domain: 'light', service: 'turn_off', target: {area_id: 'kok'}});
check('område i stället för enhet nekas', x && !x.success);
x = await svc(13, {domain: 'light', service: 'turn_on', target: {entity_id: 'lock.ytterdorr'}});
check('fel domän på enheten nekas', x && !x.success);
x = await svc(14, {domain: 'homeassistant', service: 'restart'});
check('homeassistant.restart nekas', x && !x.success);
x = await svc(15, {domain: 'script', service: 'turn_on', target: {entity_id: 'script.hitta_telefon'}, service_data: {variables: {person: 'yuri'}}});
check('skriptet hitta_telefon går', x && x.success);
x = await svc(16, {domain: 'weather', service: 'get_forecasts', target: {entity_id: 'weather.smhi'}, service_data: {type: 'hourly'}, return_response: true});
check('väderprognos går', x && x.success);
send({id: 17, type: 'conversation/process', text: 'hej', language: 'sv'});
x = await waitFor(c.got, m => m.id === 17);
check('Assist svarar', x && x.success && x.result.response.speech.plain.speech === 'Hej Yuri');
send({id: 18, type: 'auth', access_token: 'stulen'});
send({id: 19, type: 'config/entity_registry/list'});
check('annat (registret) nekas', !!(await waitFor(c.got, m => m.id === 19 && m.success === false)));
check('Home Assistant fick stigande id', !ha.badOrder);
check('reläet maskerar mot Home Assistant', !ha.unmasked);
ws.close();
await sleep(200);
check('loggen har ingen token', !/riktig/.test(r.logText));
r.kill(); await sleep(200);

// MARK: - Fel nyckel i reläet
r = relay({HEM_HA_TOKEN: 'fel'});
for (let i = 0; i < 50 && !/lyssnar/.test(r.logText); i++) await sleep(100);
c = await open((await ticket()).t);
const fel = await waitFor(c.got, m => m.type === 'orti_fel');
check('fel nyckel: webbläsaren får ett begripligt fel', !!fel, fel && fel.message);
r.kill(); await sleep(200);

// MARK: - Utan nyckel
r = relay({HEM_HA_TOKEN: ''});
for (let i = 0; i < 50 && !/lyssnar/.test(r.logText); i++) await sleep(100);
fs.writeFileSync(path.join(tmp, 'config.json'), JSON.stringify({port: 47811, hemSecret: 'hemlig', workerUrl: ''}));
r.kill(); await sleep(200);
r = relay({HEM_HA_TOKEN: ''});
for (let i = 0; i < 50 && !/lyssnar/.test(r.logText); i++) await sleep(100);
check('utan Home Assistant säger loggen det', /inte inlagd/.test(r.logText));
c = await open((await ticket()).t);
check('utan Home Assistant nekas anslutningen', !c.ok);
const ping = await (await fetch('http://127.0.0.1:47811/ping')).json();
check('ping visar ha false', ping.ha === false && ping.version === 3);
r.kill();

ha.close();
console.log(fails ? fails + ' fel' : 'Allt gick bra');
process.exit(fails ? 1 : 0);
