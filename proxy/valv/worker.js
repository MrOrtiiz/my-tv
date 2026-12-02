// O.R.T.I.-valvet (Cloudflare Worker + KV) för My TV på webben: nycklarna och länkarna på ett ställe, så att en ny
// webbläsare bara behöver huvudfrasen. Allt krypteras i webbläsaren (webb/valv.js, AES-GCM med en nyckel ur
// huvudfrasen); valvet sparar bara chiffertext och vet aldrig vad som står i den.
//
//   GET /                 {"ok":true,"valv":1}
//   GET /v/<id>           (huvud X-Valv: <token>)  {"ok":true,"rev":n,"at":ms,"iv":"…","data":"…"}; 404 om valvet inte finns
//   PUT /v/<id>           (huvud X-Valv: <token>)  {"rev":n,"iv":"…","data":"…"}; skapar valvet om det inte finns,
//                         annars 409 om rev inte är den senaste (svaret har den senaste)
//
// id och token räknas fram ur huvudfrasen i webbläsaren; valvet sparar bara en SHA-256 av token. Utan huvudfrasen går
// valvet varken att läsa eller skriva över.

const MAX = 65536;

function cors(h) {
  h = h || new Headers();
  h.set('Access-Control-Allow-Origin', '*');
  h.set('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS');
  h.set('Access-Control-Allow-Headers', 'Content-Type, X-Valv');
  h.set('Cache-Control', 'no-store');
  return h;
}
function json(o, status) {
  return new Response(JSON.stringify(o), {status: status || 200, headers: cors(new Headers({'Content-Type': 'application/json'}))});
}
async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
function same(a, b) {
  a = String(a || ''); b = String(b || '');
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors()});
    const url = new URL(request.url);
    if (url.pathname === '/' || url.pathname === '') return json({ok: true, valv: 1});
    const m = /^\/v\/([a-f0-9]{32})$/.exec(url.pathname);
    if (!m) return json({ok: false, error: 'okänd adress'}, 404);
    if (!env.VALV) return json({ok: false, error: 'valvet saknar lagring (KV)'}, 500);
    const id = m[1], token = request.headers.get('X-Valv') || '';
    if (!/^[a-f0-9]{64}$/.test(token)) return json({ok: false, error: 'fel nyckel'}, 403);
    const h = await sha(token);
    const rec = await env.VALV.get(id, 'json');

    if (request.method === 'GET') {
      if (!rec) return json({ok: false, nytt: true}, 404);
      if (!same(rec.h, h)) return json({ok: false, error: 'fel nyckel'}, 403);
      return json({ok: true, rev: rec.rev, at: rec.at, iv: rec.iv, data: rec.data});
    }

    if (request.method === 'PUT') {
      const text = await request.text();
      if (text.length > MAX) return json({ok: false, error: 'för stort'}, 413);
      let body = null;
      try { body = JSON.parse(text); } catch (e) { body = null; }
      if (!body || typeof body.iv !== 'string' || typeof body.data !== 'string') return json({ok: false, error: 'fel format'}, 400);
      if (rec) {
        if (!same(rec.h, h)) return json({ok: false, error: 'fel nyckel'}, 403);
        if (body.rev !== rec.rev) return json({ok: false, konflikt: true, rev: rec.rev, at: rec.at, iv: rec.iv, data: rec.data}, 409);
      }
      const next = {h: h, rev: (rec ? rec.rev : 0) + 1, at: Date.now(), iv: body.iv, data: body.data};
      await env.VALV.put(id, JSON.stringify(next));
      return json({ok: true, rev: next.rev, at: next.at});
    }
    return json({ok: false, error: 'bara GET och PUT'}, 405);
  }
};
