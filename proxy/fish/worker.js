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
const DESIGN = 'https://api.fish.audio/v1/voice-design';   // Voice Design: röstprov ur en beskrivning (2026-12-15, S.E.L.M.A)
const MODEL = 'https://api.fish.audio/model';              // spara ett prov som egen, privat röst → reference_id
const MODELS = {free: 's2.1-pro-free', pro: 's2.1-pro', free3: 's3-pro-free'};   // free3: nyare gratismodell (S.E.L.M.A, 2026-12-15)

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
    const path = url.pathname;
    if (!['/tts', '/design', '/voice'].includes(path) || request.method !== 'POST') return json(404, {error: 'not_found'}, cors);
    if (!env.FISH_API_KEY) return json(500, {error: 'no_key', message: 'FISH_API_KEY saknas på servern.'}, cors);

    const who = device(env, request.headers.get('x-device-key'));
    if (!who) return json(401, {error: 'device', message: 'Okänd enhetsnyckel.'}, cors);
    if (path === '/design') return design(env, request, cors);
    if (path === '/voice') return saveVoice(env, request, cors);

    let q;
    try { q = await request.json(); } catch (e) { return json(400, {error: 'json'}, cors); }
    const kind = q.model === 'pro' ? 'pro' : q.model === 'free3' ? 'free3' : 'free';
    if (kind === 'pro' && env.ALLOW_PRO !== '1') return json(403, {error: 'pro_disabled', message: 'Pro-modellen är inte tillåten på servern.'}, cors);
    const model = MODELS[kind];

    const max = Math.max(50, Math.min(2000, parseInt(env.MAX_CHARS || '600', 10) || 600));
    const text = clean(q.text).slice(0, max);
    if (!text) return json(400, {error: 'empty', message: 'Ingen text kvar att läsa upp.'}, cors);

    // quality 'hog': latency 'normal' = Fish bästa kvalitet (lite längre väntan). Kostar inget extra.
    const body = {text, format: 'mp3', mp3_bitrate: 128, latency: q.quality === 'hog' ? 'normal' : 'balanced', normalize: true};
    if (/^[A-Za-z0-9_-]{8,64}$/.test(q.reference_id || '')) body.reference_id = q.reference_id;
    const speed = Number(q.speed);
    if (speed >= 0.5 && speed <= 2) body.prosody = {speed};
    if (/^[a-z]{2}(-[A-Z]{2})?$/.test(q.language || '')) body.language = q.language;

    let r = await fishCall(env, body, model);
    // Den nyare gratismodellen nekar (t.ex. ny modell som inte tar rösten): samma text med s2.1-pro-free.
    if (!r.ok && kind === 'free3' && r.status !== 429 && r.status !== 401 && r.status !== 403) r = await fishCall(env, body, MODELS.free);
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

// MARK: - Röstdesign (2026-12-15: S.E.L.M.A:s egen röst, som O.R.T.I.:s Jarvis-röst)
//
// POST /design {instruction, text?, language?, n?, seed?} → {candidates: [{id, audio_base64, sample_rate, duration_ms}]}
//   Fish Voice Design gör 1–4 röstprov ur en beskrivning. En debitering per anrop (inte per prov).
// POST /voice {title, audio_base64, text?} → {id}
//   Sparar ett valt prov som egen privat röst (snabb kloning). id = reference_id till /tts.

async function design(env, request, cors) {
  let q;
  try { q = await request.json(); } catch (e) { return json(400, {error: 'json'}, cors); }
  const instruction = String(q.instruction || '').trim().slice(0, 2000);
  if (!instruction) return json(400, {error: 'empty', message: 'Beskrivningen saknas.'}, cors);
  const body = {instruction, n: Math.max(1, Math.min(4, parseInt(q.n, 10) || 2))};
  const text = clean(q.text).slice(0, 150);
  if (text) body.reference_text = text;
  if (/^[a-z]{2}(-[A-Z]{2})?$/.test(q.language || '')) body.language = q.language;
  if (Number.isInteger(q.seed)) body.seed = q.seed;
  const r = await fetch(DESIGN, {method: 'POST', body: JSON.stringify(body),
    headers: {authorization: 'Bearer ' + env.FISH_API_KEY, 'content-type': 'application/json', model: 'voice-design-1'}});
  if (!r.ok) {
    let msg = '';
    try { msg = (await r.json()).message || ''; } catch (e) {}
    return json(r.status === 429 ? 429 : 502, {error: r.status === 402 ? 'fish_payment' : 'fish_error', status: r.status, message: msg || 'Fish Audio svarade ' + r.status + '.'}, cors);
  }
  const j = await r.json();
  const candidates = (j.candidates || []).map((c) => ({id: c.id, index: c.index, audio_base64: c.audio_base64, sample_rate: c.sample_rate, duration_ms: c.duration_ms}));
  return json(200, {candidates}, cors);
}

async function saveVoice(env, request, cors) {
  let q;
  try { q = await request.json(); } catch (e) { return json(400, {error: 'json'}, cors); }
  const b64 = String(q.audio_base64 || '');
  if (b64.length < 1000 || b64.length > 8000000) return json(400, {error: 'audio', message: 'Ljudprovet saknas eller är för stort.'}, cors);
  let bytes;
  try { bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)); } catch (e) { return json(400, {error: 'audio'}, cors); }
  const wav = bytes[0] === 0x52 && bytes[1] === 0x49;   // "RIFF"
  const form = new FormData();
  form.append('type', 'tts');
  form.append('title', String(q.title || 'Egen röst').slice(0, 60));
  form.append('visibility', 'private');
  form.append('train_mode', 'fast');
  form.append('enhance_audio_quality', 'false');
  form.append('voices', new Blob([bytes], {type: wav ? 'audio/wav' : 'audio/mpeg'}), wav ? 'prov.wav' : 'prov.mp3');
  const text = clean(q.text).slice(0, 300);
  if (text) form.append('texts', text);
  const r = await fetch(MODEL, {method: 'POST', body: form, headers: {authorization: 'Bearer ' + env.FISH_API_KEY}});
  let j = {};
  try { j = await r.json(); } catch (e) {}
  if (!r.ok) return json(502, {error: 'fish_error', status: r.status, message: j.message || 'Fish Audio svarade ' + r.status + '.'}, cors);
  return json(200, {id: j._id || j.id, state: j.state || ''}, cors);
}
