// Kör den riktiga bilservern lokalt mot låtsade Peugeot- och Toyota-servrar (för att prova fliken Garage utan riktiga
// konton): node proxy/bil/prova-lokalt.mjs [port]. Inloggningskoden för Peugeot är GOODCODE, Toyota yuri@example.se/hemligt.
import http from 'node:http';
import worker from './worker.js';
import {install, state} from './mock-upstream.mjs';

install();
const store = new Map();
const env = {
  BIL: {
    async get(k, t) { const v = store.get(k); return v == null ? null : t === 'json' ? JSON.parse(v) : v; },
    async put(k, v) { store.set(k, v); },
    async list({prefix}) { return {keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({name})), list_complete: true}; }
  },
  BIL_KEY: 'a'.repeat(64),
  PEUGEOT_APP: JSON.stringify({client_id: 'pid', client_secret: 'psecret'}),
  TOYOTA_APP: JSON.stringify({api_key: 'tkey'})
};
const port = +(process.argv[2] || 8787);
http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  // Låtsasknappar för provet: /_fuel/14 sätter Peugeots bränsle, /_cron kör schemat
  if (req.url.startsWith('/_fuel/')) { state.fuel = +req.url.slice(7); res.end('ok'); return; }
  if (req.url === '/_cron') { await worker.scheduled({}, env, {}); res.end('ok'); return; }
  const r = await worker.fetch(new Request('http://localhost:' + port + req.url, {method: req.method, headers: req.headers, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body}), env, {});
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, () => console.log('bilservern (låtsas) på http://localhost:' + port));
