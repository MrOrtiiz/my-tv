/*
 * Fish Audio-mellanservern för O.R.T.I. (Cloudflare Worker). TV:arna skickar text hit; här läggs FISH_API_KEY till
 * och texten blir tal hos Fish Audio. Nyckeln finns bara som hemlig variabel i Cloudflare, aldrig på TV:n eller i
 * GitHub.
 *
 *   POST /tts   X-Device-Key: <enhetsnyckel>   {text, reference_id?, model: 'free'|'pro', speed?, language?}
 *               → audio/mpeg (strömmas medan Fish skapar ljudet), eller JSON {error, message} med felkod.
 *   GET  /health → {ok: true, pro: <tillåtet?>}
 *
 * Hemliga variabler (wrangler secret put …):
 *   FISH_API_KEY   nyckeln från fish.audio/app/api-keys
 *   DEVICE_KEYS    enhetsnycklar, kommaseparerade, "namn:nyckel" (t.ex. "kontor:3f9…")
 * Vanliga variabler (wrangler.toml [vars]):
 *   ALLOW_PRO      "1" om den betalda modellen s2.1-pro får användas (annars nekas den); "0" som standard
 *   MAX_CHARS      längsta text per anrop, standard 600
 *
 * Modellen skickas alltid uttryckligen: en saknad eller felstavad model-header ger Fish Audios betalda s2.1-pro.
 * Personnummer, telefonnummer, e-post, långa sifferserier och nyckelliknande strängar tas bort innan texten skickas.
 */

const FISH = 'https://api.fish.audio/v1/tts';
const MODELS = {free: 's2.1-pro-free', pro: 's2.1-pro'};

function json(status, body, cors) {
  return new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json; charset=utf-8', ...cors}});
}

function corsHeaders() {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, GET, OPTIONS',
    'access-control-allow-headers': 'content-type, x-device-key',
    'access-control-max-age': '86400',
  };
}

/** Enhetsnyckeln → enhetens namn, eller ''. Jämförs i konstant tid. */
function device(env, key) {
  if (!key || !env.DEVICE_KEYS) return '';
  for (const part of String(env.DEVICE_KEYS).split(',')) {
    const i = part.indexOf(':');
    const name = i > 0 ? part.slice(0, i).trim() : 'enhet';
    const want = (i > 0 ? part.slice(i + 1) : part).trim();
    if (want.length >= 16 && same(want, key)) return name;
  }
  return '';
}
function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Tar bort sådant som inte ska till en extern taltjänst. Exporteras för testerna. */
export function clean(text) {
  return String(text || '')
    .replace(/\b(19|20)?\d{6}[-+ ]?\d{4}\b/g, '')                      // personnummer
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '')                         // e-post
    .replace(/(\+46|0046|\b0)[\s-]?7\d([\s-]?\d){7}\b/g, '')          // mobilnummer
    .replace(/\b(sk|pk|rk|key|tok)[-_][A-Za-z0-9_-]{12,}\b/gi, '')     // nyckelliknande strängar
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '')                           // långa token
    .replace(/\d{9,}/g, '')                                           // långa sifferserier (konton, kort)
    .replace(/\s{2,}/g, ' ')
    .trim();
}

async function fishCall(env, body, model) {
  let last = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise(r => setTimeout(r, 400 * Math.pow(2, attempt - 1)));   // 400, 800 ms
    const r = await fetch(FISH, {
      method: 'POST',
      headers: {authorization: 'Bearer ' + env.FISH_API_KEY, 'content-type': 'application/json', model},
      body: JSON.stringify(body),
    });
    if (r.ok) return r;
    last = r;
    if (r.status !== 429 && r.status < 500) break;   // bara överbelastning och serverfel provas igen
  }
  return last;
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders();
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
    if (url.pathname === '/health') return json(200, {ok: true, pro: env.ALLOW_PRO === '1'}, cors);
    if (url.pathname !== '/tts' || request.method !== 'POST') return json(404, {error: 'not_found'}, cors);
    if (!env.FISH_API_KEY) return json(500, {error: 'no_key', message: 'FISH_API_KEY saknas på servern.'}, cors);

    const who = device(env, request.headers.get('x-device-key'));
    if (!who) return json(401, {error: 'device', message: 'Okänd enhetsnyckel.'}, cors);

    let q;
    try { q = await request.json(); } catch (e) { return json(400, {error: 'json'}, cors); }
    const kind = q.model === 'pro' ? 'pro' : 'free';
    if (kind === 'pro' && env.ALLOW_PRO !== '1') return json(403, {error: 'pro_disabled', message: 'Pro-modellen är inte tillåten på servern.'}, cors);
    const model = MODELS[kind];

    const max = Math.max(50, Math.min(2000, parseInt(env.MAX_CHARS || '600', 10) || 600));
    const text = clean(q.text).slice(0, max);
    if (!text) return json(400, {error: 'empty', message: 'Ingen text kvar att läsa upp.'}, cors);

    const body = {text, format: 'mp3', mp3_bitrate: 128, latency: 'balanced', normalize: true};
    if (/^[A-Za-z0-9_-]{8,64}$/.test(q.reference_id || '')) body.reference_id = q.reference_id;
    const speed = Number(q.speed);
    if (speed >= 0.5 && speed <= 2) body.prosody = {speed};
    if (/^[a-z]{2}(-[A-Z]{2})?$/.test(q.language || '')) body.language = q.language;

    const r = await fishCall(env, body, model);
    if (!r.ok) {
      let msg = '';
      try { msg = (await r.json()).message || ''; } catch (e) {}
      const err = r.status === 401 || r.status === 403 ? 'fish_key' : r.status === 402 ? 'fish_payment' : r.status === 429 ? 'rate_limited' : 'fish_error';
      return json(r.status === 429 ? 429 : 502, {error: err, status: r.status, message: msg || 'Fish Audio svarade ' + r.status + '.'}, cors);
    }
    // Ljudet strömmas vidare medan Fish skapar det.
    return new Response(r.body, {status: 200, headers: {'content-type': 'audio/mpeg', 'cache-control': 'no-store', 'x-model': model, ...cors}});
  },
};
