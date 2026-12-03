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

const VERSION = 4;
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

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors()});
    if (request.method !== 'GET' && request.method !== 'HEAD') return reply('Bara GET.', 405);
    const url = new URL(request.url);
    if (url.pathname === '/' || url.pathname === '') return reply('My TV – strömproxy.\n', 200);

    const m = /^\/([^\/]+)\/(_diag\/)?(?:(https?)\/([^\/]+)(\/[^]*)?)?$/.exec(url.pathname);
    if (!m || !env.SECRET || !same(decodeURIComponent(m[1]), env.SECRET)) return reply('Fel hemlighet.', 403);
    const diag = !!m[2];
    if (!m[3]) return reply(JSON.stringify({ok: true, version: VERSION}) + '\n', 200, 'application/json');

    const host = m[4].replace(/:\d+$/, '');
    if (PRIVATE.test(host)) return reply('Adresser i hemnätet går inte via proxyn.', 403);
    const target = named(m[3] + '://' + m[4] + (m[5] || '/') + url.search);

    const h = new Headers();
    const range = request.headers.get('Range');
    if (range) h.set('Range', range);
    h.set('Accept', request.headers.get('Accept') || '*/*');
    // Många IPTV-servrar svarar bara spelare: samma User-Agent som VLC.
    h.set('User-Agent', env.USER_AGENT || 'VLC/3.0.21 LibVLC/3.0.21');

    // Omdirigeringar följs för hand: IPTV-servrar skickar ofta strömmen vidare till en annan server som bara har en
    // IP-adress (http://1.2.3.4:8080/…?token=…), och den måste också gå via <ip>.sslip.io (v3, 2026-12-03).
    let res, at = target, hops = [], steps = [];
    try {
      for (let n = 0; n < 6; n++) {
        res = await fetch(at, {method: request.method, headers: h, redirect: 'manual'});
        hops.push(res.status + ' ' + new URL(at).host);
        if (diag) {
          const hd = {};
          res.headers.forEach(function (v, k) { if (!/^(set-cookie|cf-|report-to|nel)/i.test(k)) hd[k] = v; });
          steps.push({status: res.status, statusText: res.statusText, url: at, headers: hd});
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

    if (diag) {
      let body = '';
      try {
        const r = res.body ? res.body.getReader() : null;
        if (r) { const c = await r.read(); r.cancel(); body = c.value ? new TextDecoder('latin1').decode(c.value.slice(0, 600)) : ''; }
      } catch (e) { body = 'fel vid läsning: ' + e.message; }
      return reply(JSON.stringify({version: VERSION, steps: steps, body: body}, null, 1), 200, 'application/json');
    }

    // 407 (och 401 med Proxy-Authenticate) från IPTV-servern får inte gå vidare som de är: Chrome tror då att
    // webbläsarens egen proxy vill ha inloggning och visar bara "Failed to fetch" (ERR_UNEXPECTED_PROXY_AUTH).
    // Skickas som 502 med en text som My TV kan visa (v4, 2026-12-03).
    if (res.status === 407) {
      let txt = '';
      try { txt = (await res.text()).slice(0, 300); } catch (e) {}
      return reply('IPTV-servern svarade 407 (' + hops.join(' -> ') + ')' + (txt ? ': ' + txt : ''), 502);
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
