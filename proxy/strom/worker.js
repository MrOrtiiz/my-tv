// My TV på webben – strömproxyn (Cloudflare Worker). Låter webbläsaren (webb/) läsa IPTV-servern: en sida på https
// får inte hämta http, och IPTV-servrar skickar inga CORS-huvuden. TV:arna behöver den inte.
//
//   GET /<hemlighet>/                         {"ok":true,"version":1}  (skalet provar raden med den)
//   GET /<hemlighet>/_diag/<http|https>/<värd[:port]>/<sökväg>?<frågor>
//                                             felsökning (v4): varje steg (status, värd, utvalda huvuden) och början av svaret som JSON
//   GET /<hemlighet>/<http|https>/<värd[:port]>/<sökväg>?<frågor>
//                                             hämtar adressen och skickar svaret vidare med CORS-huvuden
//
// Adressen ligger i sökvägen, så att relativa adresser i en HLS-lista (segment.ts) hamnar rätt. HLS-listor
// (.m3u8 med #EXT-X-) skrivs ändå om, så att varje rad och URI="…" går via proxyn även efter en omdirigering till
// en annan server. Stora M3U-kanallistor och videoströmmar skickas vidare som de är, utan att läsas in.
// Range skickas vidare (spola i filmer). Bara hemligheten öppnar proxyn, så att den inte blir ett öppet relä.
// Inga adresser i hemnätet eller på servern själv (127.0.0.1, 192.168.x, 10.x …).
//
// Hemreläet (v5, 2026-12-03): vissa IPTV-leverantörer nekar strömmar från datacenter (Cloudflare) med 407, medan
// kanallistan går igenom. Är reläet på Macen hemma igång (proxy/hem/) har det anmält sin tunnel här:
//   POST /_hem  {url: "https://….trycloudflare.com"}   med huvudet X-Hem: <HEM_SECRET>   (url "" = avanmäld)
// Då hämtas allt via reläet, alltså från hemadressen; svarar det inte hämtas det direkt som förut. Tunneladressen
// sparas i KV (bindningen HEM) och räknas som levande i 15 minuter efter senaste anmälan (reläet anmäler var 5:e).
//   GET /<hemlighet>/_hem                     {hem: true|false, alder: sekunder}  (My TV och felsökning)
//
// ORTI Hem på webben (v6, 2026-12-10): Home Assistant nås via samma relä.
//   GET /<hemlighet>/_ha                      {ha: true, url: "wss://….trycloudflare.com/ha/ws", t: "<biljett>"} eller {ha: false}
// Biljetten ("<giltig till ms>.<HMAC-SHA256(HEM_SECRET, 'ha.' + tid)>") gäller 2 minuter och en gång; reläet kontrollerar
// den och loggar själv in i Home Assistant med sin egen nyckel. Webbläsaren får aldrig någon Home Assistant-token.

const VERSION = 6;
const MAX_LIST = 1500000;   // HLS-listor är små; det här läses in och skrivs om

function cors(h) {
  h = h || new Headers();
  h.set('Access-Control-Allow-Origin', '*');
  h.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  h.set('Access-Control-Allow-Headers', 'Range, Content-Type');
  h.set('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges, Content-Type, X-Strom');
  return h;
}

function reply(body, status, type) {
  return new Response(body, {status: status, headers: cors(new Headers({'Content-Type': type || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store'}))});
}

/** Jämför hemligheten utan att svarstiden avslöjar hur mycket som stämde. */
function same(a, b) {
  a = String(a || ''); b = String(b || '');
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0 && a.length > 0;
}

const PRIVATE = /^(localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|\[.*\])$/i;

function isHls(path, type, head) {
  return /\.m3u8$/i.test(path) || /mpegurl/i.test(type) && head.indexOf('#EXT-X-') >= 0;
}

/** Cloudflare låter inte en Worker hämta från en IP-adress direkt (fel 1003). En server som bara har en IP-adress
 *  (195.128.27.253:8080) nås i stället via ett namn som pekar på samma adress: <ip>.sslip.io. */
function named(u) {
  const a = new URL(u);
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(a.hostname)) a.hostname = a.hostname + '.sslip.io';
  return a.href;
}

/** Varje adress i HLS-listan → via proxyn, utifrån var listan faktiskt kom ifrån (efter omdirigeringar). */
function rewrite(text, base, prefix) {
  function via(u) {
    try {
      const a = new URL(u.trim(), base);
      if (a.protocol !== 'http:' && a.protocol !== 'https:') return u;
      return prefix + a.protocol.slice(0, -1) + '/' + a.host + a.pathname + a.search;
    } catch (e) { return u; }
  }
  return text.split(/\r?\n/).map(function (line) {
    if (!line) return line;
    if (line.charAt(0) === '#') return line.replace(/URI="([^"]+)"/g, function (m, u) { return 'URI="' + via(u) + '"'; });
    return via(line);
  }).join('\n');
}

const HEM_TTL = 15 * 60 * 1000;
let hemCache = null, hemCacheAt = 0;

/** Hemreläets tunneladress om det har anmält sig de senaste 15 minuterna, annars null. Läses högst var 30:e s. */
async function hemUrl(env) {
  if (!env.HEM || !env.HEM_SECRET) return null;
  if (Date.now() - hemCacheAt > 30000) {
    try { hemCache = JSON.parse(await env.HEM.get('hem') || 'null'); } catch (e) { hemCache = null; }
    hemCacheAt = Date.now();
  }
  return hemCache && hemCache.url && Date.now() - hemCache.t < HEM_TTL ? hemCache.url : null;
}

async function haTicket(env) {
  const exp = String(Date.now() + 2 * 60 * 1000);
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.HEM_SECRET), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode('ha.' + exp)));
  return exp + '.' + Array.from(sig, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
}

async function anmal(request, env) {
  if (!env.HEM || !env.HEM_SECRET) return reply('Hemreläet är inte uppsatt (HEM/HEM_SECRET saknas).', 501);
  if (request.method !== 'POST') return reply('Bara POST.', 405);
  if (!same(request.headers.get('X-Hem'), env.HEM_SECRET)) return reply('Fel hemlighet.', 403);
  let o = {};
  try { o = await request.json(); } catch (e) { return reply('Fel format.', 400); }
  const u = String(o.url || '');
  if (u && !/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(u)) return reply('Bara en trycloudflare.com-adress.', 400);
  await env.HEM.put('hem', JSON.stringify(u ? {url: u, t: Date.now()} : {url: '', t: 0}));
  hemCache = u ? {url: u, t: Date.now()} : null; hemCacheAt = Date.now();
  return reply(JSON.stringify({ok: true, url: !!u}) + '\n', 200, 'application/json');
}

/** Hämtar via hemreläet. Ger {res, at, hops} eller null om reläet inte svarade (då hämtas det direkt). */
async function viaHem(base, target, method, h, env) {
  const hh = new Headers(h);
  hh.set('X-Hem', env.HEM_SECRET);
  let r;
  try {
    r = await fetch(base + '/fetch?u=' + encodeURIComponent(target), {method: method, headers: hh, redirect: 'manual'});
  } catch (e) { return null; }
  // Tunneln nere (Cloudflare 530/1033, 502/503/504 utan relä bakom): hämta direkt i stället.
  if (!r.headers.get('X-Hem-Final')) return null;
  return {res: r, at: r.headers.get('X-Hem-Final'), hops: ['hem'].concat((r.headers.get('X-Hem-Hops') || '').split(' -> ').filter(Boolean))};
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors()});
    const url = new URL(request.url);
    if (url.pathname === '/_hem') return anmal(request, env);
    if (request.method !== 'GET' && request.method !== 'HEAD') return reply('Bara GET.', 405);
    if (url.pathname === '/' || url.pathname === '') return reply('My TV – strömproxy.\n', 200);

    const m = /^\/([^\/]+)\/(_diag\/|_hem$|_ha$)?(?:(https?)\/([^\/]+)(\/[^]*)?)?$/.exec(url.pathname);
    if (!m || !env.SECRET || !same(decodeURIComponent(m[1]), env.SECRET)) return reply('Fel hemlighet.', 403);
    if (m[2] === '_hem') {
      const hu = await hemUrl(env);
      return reply(JSON.stringify({hem: !!hu, alder: hu ? Math.round((Date.now() - hemCache.t) / 1000) : null}) + '\n', 200, 'application/json');
    }
    if (m[2] === '_ha') {
      const hu = await hemUrl(env);
      const body = hu ? {ha: true, url: hu.replace(/^https:/, 'wss:') + '/ha/ws', t: await haTicket(env)} : {ha: false};
      return reply(JSON.stringify(body) + '\n', 200, 'application/json');
    }
    const diag = m[2] === '_diag/';
    if (!m[3]) return reply(JSON.stringify({ok: true, version: VERSION}) + '\n', 200, 'application/json');

    const host = m[4].replace(/:\d+$/, '');
    if (PRIVATE.test(host)) return reply('Adresser i hemnätet går inte via proxyn.', 403);
    // ?_direkt (felsökning) hoppar över hemreläet; tas bort innan adressen hämtas.
    const direkt = url.searchParams.has('_direkt');
    let search = url.search;
    if (direkt) { const sp = new URLSearchParams(url.search); sp.delete('_direkt'); search = sp.toString() ? '?' + sp.toString() : ''; }
    const original = m[3] + '://' + m[4] + (m[5] || '/') + search;
    const target = named(original);

    const h = new Headers();
    const range = request.headers.get('Range');
    if (range) h.set('Range', range);
    h.set('Accept', request.headers.get('Accept') || '*/*');
    // Många IPTV-servrar svarar bara spelare: samma User-Agent som VLC.
    h.set('User-Agent', env.USER_AGENT || 'VLC/3.0.21 LibVLC/3.0.21');

    let res, at = target, hops = [], steps = [];
    const hem = direkt ? null : await hemUrl(env);
    const viaHome = hem ? await viaHem(hem, original, request.method, h, env) : null;
    if (viaHome) {
      res = viaHome.res; at = viaHome.at; hops = viaHome.hops;
      if (diag) {
        const hd = {};
        res.headers.forEach(function (v, k) { if (!/^(set-cookie|cf-|report-to|nel)/i.test(k)) hd[k] = v; });
        steps.push({via: 'hem', status: res.status, statusText: res.statusText, url: at, headers: hd});
      }
    } else {
      // Omdirigeringar följs för hand: IPTV-servrar skickar ofta strömmen vidare till en annan server som bara har en
      // IP-adress (http://1.2.3.4:8080/…?token=…), och den måste också gå via <ip>.sslip.io (v3, 2026-12-03).
      try {
        for (let n = 0; n < 6; n++) {
          res = await fetch(at, {method: request.method, headers: h, redirect: 'manual'});
          hops.push(res.status + ' ' + new URL(at).host);
          if (diag) {
            const hd = {};
            res.headers.forEach(function (v, k) { if (!/^(set-cookie|cf-|report-to|nel)/i.test(k)) hd[k] = v; });
            steps.push({via: 'direkt', status: res.status, statusText: res.statusText, url: at, headers: hd});
          }
          const loc = res.status >= 300 && res.status < 400 && res.headers.get('Location');
          if (!loc) break;
          const nextUrl = new URL(loc, at);
          if (PRIVATE.test(nextUrl.hostname)) return reply('Servern skickade vidare till en adress i hemnätet.', 403);
          at = named(nextUrl.href);
        }
      } catch (e) {
        return reply('Servern gick inte att nå: ' + (e && e.message || 'fel') + (hops.length ? ' (' + hops.join(' → ') + ')' : ''), 502);
      }
    }
    if (diag) {
      let body = '';
      try {
        const r = res.body ? res.body.getReader() : null;
        if (r) { const c = await r.read(); r.cancel(); body = c.value ? new TextDecoder('latin1').decode(c.value.slice(0, 600)) : ''; }
      } catch (e) { body = 'fel vid läsning: ' + e.message; }
      return reply(JSON.stringify({version: VERSION, hem: !!hem, steps: steps, body: body}, null, 1), 200, 'application/json');
    }

    // 407 (och 401 med Proxy-Authenticate) från IPTV-servern får inte gå vidare som de är: Chrome tror då att
    // webbläsarens egen proxy vill ha inloggning och visar bara "Failed to fetch" (ERR_UNEXPECTED_PROXY_AUTH).
    // Skickas som 502 med en text som My TV kan visa (v4, 2026-12-03).
    if (res.status === 407) {
      let txt = '';
      try { txt = (await res.text()).slice(0, 300); } catch (e) {}
      return reply('IPTV-servern nekar strömmar via Cloudflare (407, ' + hops.join(' -> ') + ')' + (txt ? ': ' + txt : '') +
        (hem ? '' : '. Hemreläet på Macen är inte igång.'), 502);
    }

    const out = new Headers();
    ['Content-Type', 'Content-Length', 'Content-Range', 'Accept-Ranges', 'Last-Modified', 'ETag'].forEach(function (k) {
      const v = res.headers.get(k);
      if (v) out.set(k, v);
    });
    out.set('Cache-Control', 'no-store');
    out.set('X-Strom', 'v' + VERSION + ' ' + hops.join(' -> '));
    cors(out);

    const type = res.headers.get('Content-Type') || '';
    const finalUrl = at;
    const path = new URL(finalUrl).pathname;
    const len = +(res.headers.get('Content-Length') || 0);
    const maybeList = request.method === 'GET' && res.ok && (/\.m3u8$/i.test(path) || (/mpegurl/i.test(type) && len > 0 && len < MAX_LIST));
    if (maybeList) {
      const text = await res.text();
      if (isHls(path, type, text.slice(0, 4096)) && text.length < MAX_LIST) {
        const prefix = url.origin + '/' + m[1] + '/';
        const body = rewrite(text, finalUrl, prefix);
        out.delete('Content-Length');
        out.set('Content-Type', 'application/vnd.apple.mpegurl');
        return new Response(body, {status: res.status, headers: out});
      }
      out.delete('Content-Length');
      return new Response(text, {status: res.status, headers: out});
    }
    return new Response(res.body, {status: res.status, headers: out});
  }
};
