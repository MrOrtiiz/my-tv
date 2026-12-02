// O.R.T.I. – egen meddelandeserver (Cloudflare Worker + en Durable Object), i stället för ntfy.sh.
//
// Talar samma språk som ntfy.sh i de delar Free My TV och O.R.T.I. Connect använder:
//   POST|PUT /<ämne>[?cache=no]          skickar ett meddelande (texten i kroppen, högst 32 kB)
//   GET  /<ämne>/publish?message=…        skickar ett meddelande (för genvägar; även /send och /trigger)
//   GET  /<ämne>[,<ämne>…]/sse[?since=…]  lyssnar (Server-Sent Events); since = all, 30s/2m/1h, unixtid eller ett id
//   GET  /<ämne>[,<ämne>…]/json[?since=…] samma sak som en rad JSON per meddelande (felsökning med curl)
//   GET  /v1/health                       {"healthy":true}
// Meddelanden utan cache=no sparas i 12 timmar (som ntfy.sh), så att en TV som var avstängd får dem med since.
//
// Allt går genom en enda Durable Object ("hub"). Gratisnivån hos Cloudflare räcker för ett hem: en objekt-instans
// som är igång dygnet runt är ungefär 11 000 av 13 000 GB-s per dag, och 100 000 anrop per dag. Tar gratisnivån slut
// svarar servern med fel resten av dygnet (UTC) – Cloudflare tar aldrig betalt på gratisplanen.
//
// Ämnen är hemliga på samma sätt som hos ntfy.sh: den som känner namnet kan läsa och skriva. Bara ämnen som börjar
// med något i PREFIXES tas emot, så att servern inte går att använda som allmänt relä.

const MAX_BYTES = 32768;   // ntfy.sh tar 4 kB; påminnelselistan från Macen kan bli större
const KEEP_MS = 12 * 3600 * 1000;
const KEEPALIVE_MS = 25000;
const TOPIC = /^[-_A-Za-z0-9]{1,64}$/;
const ID = /^[A-Za-z0-9]{12}$/;

function cors(h) {
  h = h || new Headers();
  h.set('Access-Control-Allow-Origin', '*');
  h.set('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  h.set('Access-Control-Allow-Headers', '*');
  h.set('Access-Control-Expose-Headers', '*');
  return h;
}

function json(obj, status) {
  const h = cors(new Headers({'Content-Type': 'application/json', 'Cache-Control': 'no-store'}));
  return new Response(JSON.stringify(obj) + '\n', {status: status || 200, headers: h});
}

function prefixes(env) {
  return String(env.PREFIXES || 'fmtv-,orti-').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
}

/** Ämnena i sökvägen, eller null om något av dem inte är tillåtet. */
function topicsOf(part, env) {
  const list = decodeURIComponent(part || '').split(',');
  const ok = prefixes(env);
  for (const t of list) {
    if (!TOPIC.test(t)) return null;
    if (!ok.some(function (p) { return t.indexOf(p) === 0; })) return null;
  }
  return list.length && list.length <= 40 ? list : null;   // förut 8: O.R.T.I. Connect delar nu upp sina ämnen i grupper om 8
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors()});
    const url = new URL(request.url);
    const parts = url.pathname.replace(/^\/+|\/+$/g, '').split('/');
    if (url.pathname === '/v1/health') return json({healthy: true});
    if (url.pathname === '/' || url.pathname === '') {
      return new Response('O.R.T.I. relä: fungerar.\n', {headers: cors(new Headers({'Content-Type': 'text/plain; charset=utf-8'}))});
    }
    if (parts.length < 1 || parts.length > 2) return json({error: 'not found'}, 404);
    const topics = topicsOf(parts[0], env);
    if (!topics) return json({error: 'ämnet är inte tillåtet här'}, 404);
    const action = parts[1] || '';
    const hub = env.HUB.get(env.HUB.idFromName('hub'));
    const ip = request.headers.get('CF-Connecting-IP') || '';

    if (!action && (request.method === 'POST' || request.method === 'PUT')) {
      if (topics.length !== 1) return json({error: 'ett ämne i taget'}, 400);
      if (url.searchParams.has('filename') || url.searchParams.has('attach')) return json({error: 'bilagor stöds inte'}, 400);
      const len = +(request.headers.get('Content-Length') || 0);
      if (len > MAX_BYTES) return json({error: 'meddelandet är för stort'}, 413);
      const body = await request.text();
      if (new TextEncoder().encode(body).length > MAX_BYTES) return json({error: 'meddelandet är för stort'}, 413);
      return hub.fetch('https://hub/publish', {method: 'POST', body: JSON.stringify({
        topic: topics[0], message: body || url.searchParams.get('message') || '', cache: url.searchParams.get('cache') !== 'no', ip: ip})});
    }
    if ((action === 'publish' || action === 'send' || action === 'trigger') && request.method === 'GET') {
      if (topics.length !== 1) return json({error: 'ett ämne i taget'}, 400);
      const m = url.searchParams.get('message') || url.searchParams.get('m') || 'triggered';
      if (new TextEncoder().encode(m).length > MAX_BYTES) return json({error: 'meddelandet är för stort'}, 413);
      return hub.fetch('https://hub/publish', {method: 'POST', body: JSON.stringify({
        topic: topics[0], message: m, cache: url.searchParams.get('cache') !== 'no', ip: ip})});
    }
    if ((action === 'sse' || action === 'json') && request.method === 'GET') {
      const q = new URLSearchParams({t: topics.join(','), since: url.searchParams.get('since') || '', f: action});
      return hub.fetch('https://hub/subscribe?' + q.toString(), {signal: request.signal});
    }
    return json({error: 'not found'}, 404);
  }
};

function rid() {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  let s = '';
  for (let i = 0; i < 12; i++) s += abc[b[i] % abc.length];
  return s;
}

/** since: '' (bara nya), 'all', '30s'/'2m'/'1h'/'1d', unixtid i sekunder, eller ett meddelande-id. */
function sinceOf(v) {
  if (!v) return null;
  if (v === 'all') return {time: 0};
  let m = /^(\d+)([smhd])$/.exec(v);
  if (m) return {time: Date.now() / 1000 - (+m[1]) * {s: 1, m: 60, h: 3600, d: 86400}[m[2]]};
  if (/^\d{9,11}$/.test(v)) return {time: +v};
  if (ID.test(v)) return {id: v};
  return null;
}

export class Hub {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.sql = ctx.storage.sql;
    this.subs = new Map();      // ämne -> Set av lyssnare {write, f}
    this.rate = new Map();      // ip -> {n, at}
    this.timer = null;
    this.sql.exec('CREATE TABLE IF NOT EXISTS m (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT, time INTEGER, topic TEXT, body TEXT)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS m_topic ON m (topic, seq)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS m_id ON m (id)');
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/publish') return this.publish(await request.json());
    if (url.pathname === '/subscribe') return this.subscribe(url, request);
    return json({error: 'not found'}, 404);
  }

  /** Högst 120 meddelanden per minut från samma adress (skydd mot en kod som gått i loop). */
  limited(ip) {
    if (!ip) return false;
    const now = Date.now(), r = this.rate.get(ip);
    if (!r || now - r.at > 60000) { this.rate.set(ip, {n: 1, at: now}); return false; }
    r.n++;
    return r.n > (+this.env.PER_MINUTE || 120);
  }

  publish(p) {
    if (this.limited(p.ip)) return json({code: 42901, http: 429, error: 'för många meddelanden, vänta en minut'}, 429);
    const now = Math.floor(Date.now() / 1000);
    const msg = {id: rid(), time: now, expires: now + KEEP_MS / 1000, event: 'message', topic: p.topic, message: String(p.message || '')};
    if (p.cache) {
      this.sql.exec('INSERT INTO m (id, time, topic, body) VALUES (?, ?, ?, ?)', msg.id, msg.time, msg.topic, msg.message);
      if (Math.random() < 0.02) this.sql.exec('DELETE FROM m WHERE time < ?', now - KEEP_MS / 1000);
    }
    const set = this.subs.get(p.topic);
    if (set) for (const s of set) this.send(s, msg);
    return json(msg);
  }

  line(f, msg) {
    const data = JSON.stringify(msg);
    if (f === 'json') return data + '\n';
    return msg.event === 'message' ? 'data: ' + data + '\n\n' : 'event: ' + msg.event + '\ndata: ' + data + '\n\n';
  }

  send(s, msg) {
    s.write(this.line(s.f, msg)).catch(() => this.drop(s));
  }

  drop(s) {
    if (s.gone) return;
    s.gone = true;
    for (const t of s.topics) {
      const set = this.subs.get(t);
      if (set) { set.delete(s); if (!set.size) this.subs.delete(t); }
    }
    try { s.close(); } catch (e) {}
    if (!this.subs.size && this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  subscribe(url, request) {
    const topics = (url.searchParams.get('t') || '').split(',').filter(Boolean);
    const f = url.searchParams.get('f') === 'json' ? 'json' : 'sse';
    const since = sinceOf(url.searchParams.get('since') || '');
    const ts = new TransformStream();
    const w = ts.writable.getWriter(), enc = new TextEncoder();
    const s = {f: f, topics: topics, gone: false,
      write: (text) => w.write(enc.encode(text)), close: () => w.close()};

    // Det som redan finns (since), sedan "open", sedan nya meddelanden när de kommer.
    const now = Math.floor(Date.now() / 1000);
    const first = [];
    if (since) {
      const marks = topics.map(() => '?').join(',');
      let rows = [];
      if (since.id) {
        const at = this.sql.exec('SELECT seq FROM m WHERE id = ?', since.id).toArray()[0];
        if (at) rows = this.sql.exec('SELECT id, time, topic, body FROM m WHERE seq > ? AND topic IN (' + marks + ') ORDER BY seq', at.seq, ...topics).toArray();
      } else {
        rows = this.sql.exec('SELECT id, time, topic, body FROM m WHERE time >= ? AND time >= ? AND topic IN (' + marks + ') ORDER BY seq',
          Math.floor(since.time), now - KEEP_MS / 1000, ...topics).toArray();
      }
      for (const r of rows) first.push({id: r.id, time: r.time, expires: r.time + KEEP_MS / 1000, event: 'message', topic: r.topic, message: r.body});
    }
    s.write(this.line(f, {id: rid(), time: now, event: 'open', topic: topics.join(',')})).catch(() => this.drop(s));
    for (const m of first) this.send(s, m);
    for (const t of topics) {
      if (!this.subs.has(t)) this.subs.set(t, new Set());
      this.subs.get(t).add(s);
    }
    if (request.signal) request.signal.addEventListener('abort', () => this.drop(s));
    if (!this.timer) {
      this.timer = setInterval(() => {
        const at = Math.floor(Date.now() / 1000), seen = new Set();
        for (const set of this.subs.values()) for (const x of set) {
          if (seen.has(x)) continue;
          seen.add(x);
          this.send(x, {id: rid(), time: at, event: 'keepalive', topic: x.topics.join(',')});
        }
      }, KEEPALIVE_MS);
    }
    const h = cors(new Headers({'Content-Type': f === 'json' ? 'application/x-ndjson; charset=utf-8' : 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no'}));
    return new Response(ts.readable, {headers: h});
  }
}
