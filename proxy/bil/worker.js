// O.R.T.I.-bilen (Cloudflare Worker + KV + Cron): hämtar bilarna från MyPeugeot och MyToyota var 15:e minut, även när
// O.R.T.I. är stängt, och lämnar dem till fliken Garage i webbversionen (webb/bil.js).
//
// Varför en egen server: Peugeot och Toyota har inga öppna API:er för privatpersoner. Servern loggar in som apparna gör
// (samma väg som Home Assistant-integrationerna Stellantis Vehicles och pytoyoda) och sparar svaren åt dig.
//
// Valvets regler, med ett undantag (Yuris beslut 2026-12-03): inloggningarna ligger i O.R.T.I.-valvet, krypterade med
// huvudfrasen (Valv.post('bil') i webb/bil.js). Servern har en egen kopia, krypterad med sin egen nyckel (hemligheten
// BIL_KEY, som bara servern känner), så att den kan hämta bilarna när appen är stängd. Allt servern sparar (inloggningar,
// bilarnas läge och position, händelser) är krypterat i KV med BIL_KEY.
//
// Appernas egna id:n och nycklar (MyPeugeot för Sverige, MyToyota) ligger INTE i repot: satt-upp.command hämtar dem från
// de öppna Home Assistant-projekten och lägger dem som hemligheter (PEUGEOT_APP, TOYOTA_APP).
//
// Kontot: id och token räknas fram ur huvudfrasen i webbläsaren (Valv.ident('bil')); servern sparar bara en SHA-256 av
// token, som valvet. Utan huvudfrasen går kontot varken att läsa eller ändra.
//
//   GET    /                          {"ok":true,"bil":1}
//   POST   /k/<id>/konto              skapar kontot (första gången) eller kontrollerar nyckeln
//   GET    /k/<id>                    {ok, at, bilar:[…], konton:{peugeot:{on,at,fel}, toyota:{…}}, handelser:[…], pin}
//   POST   /k/<id>/hamta              hämtar nu (högst en gång per minut)
//   GET    /k/<id>/peugeot/start      {url}: Peugeots inloggningssida (koden kopieras därifrån, se webb/bil.js)
//   POST   /k/<id>/peugeot            {kod} (kod eller hela mymap://-adressen) eller {refresh} (återställning från valvet)
//                                     → {ok, refresh}: webbläsaren lägger refresh-token i valvet
//   POST   /k/<id>/toyota             {epost, losen} → {ok, bilar}
//   DELETE /k/<id>/<peugeot|toyota>   tar bort kopplingen (och serverns kopia)
//   POST   /k/<id>/pin                {pin, gammal}: sätter PIN för kommandon (4–8 siffror)
//   POST   /k/<id>/kommando           {bil, kommando, pin}: Toyota (lås, lås upp, varningsblinkers, lampor, tuta)
//   POST   /k/<id>/handelse/<hid>     markerar en händelse (t.ex. upptäckt tankning) som klar
//   GET    /k/<id>/nycklar            {peugeot:{refresh}}: senaste refresh-token till valvet
//
// Huvudet X-Bil: <token> krävs på allt under /k/.

const VERSION = 1;
const PEUGEOT = {
  oauth: 'https://idpcvs.peugeot.com/am/oauth2',
  api: 'https://api.groupe-psa.com',
  realm: 'clientsB2CPeugeot',
  scheme: 'mymap',
  culture: 'se',
  locale: 'sv-SE'
};
const TOYOTA = {
  auth: 'https://b2c-login.toyota-europe.com/json/realms/root/realms/tme/authenticate?authIndexType=service&authIndexValue=oneapp',
  authorize: 'https://b2c-login.toyota-europe.com/oauth2/realms/root/realms/tme/authorize?client_id=oneapp&scope=openid+profile+write&response_type=code&redirect_uri=com.toyota.oneapp:/oauth2Callback&code_challenge=plain&code_challenge_method=plain',
  token: 'https://b2c-login.toyota-europe.com/oauth2/realms/root/realms/tme/access_token',
  api: 'https://ctpa-oneapi.tceu-ctp-prd.toyotaconnectedeurope.io',
  clientId: 'oneapp',
  redirect: 'com.toyota.oneapp:/oauth2Callback',
  appVersion: '2.14.0'
};
// Toyotas kommandon (pytoyoda CommandType). Fönster och "hitta bilen" avvisas ofta i EU och är därför inte med.
const TOYOTA_CMD = {
  las: 'door-lock', lasupp: 'door-unlock', blinkers: 'hazard-on', blinkersav: 'hazard-off',
  lampor: 'headlight-on', lamporav: 'headlight-off', tuta: 'sound-horn', baklucka: 'trunk-unlock'
};
const MAX_BODY = 16384;
const HIST = 96;            // senaste mätningarna per bil (ett dygn med 15 min)
const HAMTA_MIN = 60000;    // "hämta nu" högst en gång per minut

// MARK: - Hjälpare

function cors(h) {
  h = h || new Headers();
  h.set('Access-Control-Allow-Origin', '*');
  h.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  h.set('Access-Control-Allow-Headers', 'Content-Type, X-Bil');
  h.set('Cache-Control', 'no-store');
  return h;
}
function json(o, status) {
  return new Response(JSON.stringify(o), {status: status || 200, headers: cors(new Headers({'Content-Type': 'application/json'}))});
}
const te = new TextEncoder(), td = new TextDecoder();
function hex(buf) { return [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join(''); }
function fromHex(h) { const a = new Uint8Array(h.length / 2); for (let i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; }
function b64(buf) { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
function unb64(s) { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
function b64url(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return atob(s); }
async function sha(s) { return hex(await crypto.subtle.digest('SHA-256', te.encode(s))); }
function same(a, b) {
  a = String(a || ''); b = String(b || '');
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}
function num(v) { const n = typeof v === 'string' ? parseFloat(v) : v; return typeof n === 'number' && isFinite(n) ? n : null; }
function get(o, path) { for (const p of path) { if (o == null) return undefined; o = o[p]; } return o; }
function uuid() { return crypto.randomUUID(); }

// Kryptering i vila: AES-GCM med BIL_KEY (64 hex-tecken, en Worker-hemlighet).
async function key(env) {
  if (!env.BIL_KEY || !/^[a-f0-9]{64}$/.test(env.BIL_KEY)) throw new Error('servern saknar BIL_KEY (kör satt-upp.command igen)');
  return crypto.subtle.importKey('raw', fromHex(env.BIL_KEY), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function seal(env, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await key(env), te.encode(JSON.stringify(obj)));
  return {iv: b64(iv), d: b64(ct)};
}
async function unseal(env, rec) {
  if (!rec || !rec.iv) return null;
  const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: unb64(rec.iv)}, await key(env), unb64(rec.d));
  return JSON.parse(td.decode(pt));
}

// Ett anrop med tidsgräns, så att en hängande tjänst inte stoppar resten.
async function hit(url, opt, ms) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms || 20000);
  try { return await fetch(url, Object.assign({}, opt, {signal: c.signal})); }
  catch (e) { throw new Error(e.name === 'AbortError' ? 'svarade inte i tid' : 'nås inte (' + e.message + ')'); }
  finally { clearTimeout(t); }
}
async function body(r) { const t = await r.text(); try { return JSON.parse(t); } catch (e) { return {text: t.slice(0, 300)}; } }

// MARK: - Lagringen
//
//   konto:<id>   {h, at, pin, peugeot: sealed, toyota: sealed}   (sealed = {iv, d})
//   data:<id>    sealed {at, hamtat, bilar:[…], hist:{bil:[…]}, handelser:[…], fel:{…}, tok:{…}}

async function loadKonto(env, id) { return (await env.BIL.get('konto:' + id, 'json')) || null; }
async function saveKonto(env, id, k) { await env.BIL.put('konto:' + id, JSON.stringify(k)); }
async function loadData(env, id) {
  const rec = await env.BIL.get('data:' + id, 'json');
  const d = rec ? await unseal(env, rec) : null;
  return d || {at: 0, bilar: [], hist: {}, handelser: [], fel: {}, tok: {}};
}
async function saveData(env, id, d) { await env.BIL.put('data:' + id, JSON.stringify(await seal(env, d))); }

// MARK: - MyPeugeot (Stellantis, samma väg som Stellantis Vehicles: OAuth-kod en gång, sedan refresh-token)

function peugeotApp(env) {
  let a = null;
  try { a = JSON.parse(env.PEUGEOT_APP || 'null'); } catch (e) { a = null; }
  if (!a || !a.client_id || !a.client_secret) throw new Error('servern saknar MyPeugeots app-uppgifter (kör satt-upp.command igen)');
  return a;
}
function peugeotRedirect() { return PEUGEOT.scheme + '://oauth2redirect/' + PEUGEOT.culture; }
function peugeotStartUrl(env) {
  const a = peugeotApp(env);
  return PEUGEOT.oauth + '/authorize?client_id=' + a.client_id + '&response_type=code&redirect_uri=' +
    encodeURIComponent(peugeotRedirect()) + '&scope=openid%20profile%20email&locale=' + PEUGEOT.locale;
}
/** Koden ur det Yuri klistrar in: bara koden, hela mymap://-adressen eller hela raden från konsolen. */
function peugeotCode(s) {
  s = String(s || '').trim();
  const m = /[?&]code=([^&\s'"]+)/.exec(s);
  return m ? decodeURIComponent(m[1]) : (/^[A-Za-z0-9._~-]{8,}$/.test(s) ? s : '');
}
async function peugeotToken(env, params) {
  const a = peugeotApp(env);
  const q = Object.entries(params).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
  const r = await hit(PEUGEOT.oauth + '/access_token?' + q, {method: 'POST', headers: {
    'Content-Type': 'application/x-www-form-urlencoded', 'Authorization': 'Basic ' + btoa(a.client_id + ':' + a.client_secret)}});
  const j = await body(r);
  if (!r.ok || !j.access_token) {
    const e = new Error(j.error === 'invalid_grant' ? 'Peugeot godtog inte inloggningen (koden eller token har gått ut) – koppla igen'
      : 'Peugeots inloggning svarade ' + r.status);
    e.relogin = j.error === 'invalid_grant';
    throw e;
  }
  return {access: j.access_token, refresh: j.refresh_token || params.refresh_token, exp: Date.now() + (num(j.expires_in) || 3600) * 1000 - 60000};
}
async function peugeotAccess(env, cred, tok) {
  if (tok && tok.access && tok.exp > Date.now() && tok.refresh === cred.refresh) return tok;
  const t = await peugeotToken(env, {grant_type: 'refresh_token', refresh_token: cred.refresh});
  cred.refresh = t.refresh;       // Peugeot byter refresh-token vid varje förnyelse
  return t;
}
async function peugeotGet(env, tok, url) {
  const a = peugeotApp(env);
  const sep = url.indexOf('?') < 0 ? '?' : '&';
  const r = await hit(url + sep + 'client_id=' + a.client_id + '&locale=' + PEUGEOT.locale, {headers: {
    'Authorization': 'Bearer ' + tok.access, 'x-introspect-realm': PEUGEOT.realm, 'Accept': 'application/hal+json'}});
  if (r.status === 404) return null;
  const j = await body(r);
  if (!r.ok) throw new Error('Peugeot svarade ' + r.status + (r.status === 401 ? ' (inloggningen)' : ''));
  return j;
}
function energy(st, type) { return (st.energies || []).find(e => e && e.type === type) || null; }
function iso(s) { const t = Date.parse(s || ''); return isFinite(t) ? t : null; }
function duration(s) {   // PT2H10M → minuter
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?/.exec(String(s || ''));
  return m ? (+(m[1] || 0)) * 60 + (+(m[2] || 0)) : null;
}
const PEUGEOT_DOOR = {Driver: 'forare', Passenger: 'passagerare', RearLeft: 'bakvanster', RearRight: 'bakhoger', Trunk: 'baklucka', Hood: 'motorhuv'};

/** Peugeots status → samma form som Toyotas (se normaliseringen i README.md). */
function peugeotNorm(v, st, maint, alerts) {
  st = st || {};
  const fuel = energy(st, 'Fuel'), el = energy(st, 'Electric');
  const coords = get(st, ['lastPosition', 'geometry', 'coordinates']) || [];
  const locked = get(st, ['doorsState', 'lockedStates']) || [];
  const cons = get(fuel, ['extension', 'fuel', 'consumptions']) || {};
  const ch = get(el, ['extension', 'electric', 'charging']) || {};
  const label = [v.brand || 'Peugeot', v.label || v.model || v.shortLabel].filter(Boolean).join(' ');
  return {
    bil: 'peugeot:' + v.vin, konto: 'peugeot', vin: v.vin, namn: label || 'Peugeot', modell: v.label || v.model || '',
    drivmedel: el && fuel ? 'laddhybrid' : el ? 'el' : 'bensin',
    at: iso(st.updatedAt) || Date.now(),
    bransle: fuel ? {procent: num(fuel.level), km: num(fuel.autonomy)} : null,
    el: el ? {procent: num(el.level), km: num(el.autonomy), laddar: ch.status === 'InProgress', kontakt: ch.plugged === true,
      kvarMin: duration(ch.remainingTime)} : null,
    km: num(get(st, ['odometer', 'mileage'])),
    snitt: null,                                            // räknas på resorna (se peugeotFetch) eller mellan mätningar
    forbrukat: num(cons.total) != null ? num(cons.total) / 100 : null,   // liter totalt enligt bilen (centiliter i API:t)
    pos: coords.length >= 2 ? {lat: num(coords[1]), lon: num(coords[0]), at: iso(get(st, ['lastPosition', 'properties', 'updatedAt']) || get(st, ['lastPosition', 'properties', 'createdAt']))} : null,
    last: locked.length ? (locked.indexOf('Unlocked') >= 0 ? 'olast' : 'last') : null,
    dorrar: (get(st, ['doorsState', 'opening']) || []).filter(d => PEUGEOT_DOOR[d.identifier]).map(d => ({id: PEUGEOT_DOOR[d.identifier], oppen: d.state === 'Open'})),
    fonster: [],
    motor: get(st, ['ignition', 'type']) ? get(st, ['ignition', 'type']) !== 'Stop' : null,
    rorsig: get(st, ['kinetic', 'moving']) === true,
    fart: num(get(st, ['kinetic', 'speed'])),
    ute: num(get(st, ['environment', 'air', 'temp'])),
    olja: num(get(st, ['engines', 0, 'extension', 'thermic', 'oil', 'temp'])),
    kyl: num(get(st, ['engines', 0, 'extension', 'thermic', 'coolant', 'temp'])),
    batteri12: num(get(st, ['battery', 'voltage'])),        // Peugeot skickar 12V-batteriet i procent
    larm: get(st, ['alarm', 'status', 'activation']) ? get(st, ['alarm', 'status', 'activation']) === 'Activated' : null,
    service: maint ? {km: num(maint.mileageBeforeMaintenance), dagar: num(maint.daysBeforeMaintenance)} : null,
    varningar: alerts,
    kan: {}            // Peugeots kommandon går via MQTT + SMS-kod: kommer med Mac minin
  };
}
function peugeotAlerts(a) {
  if (!a) return null;      // okänt: adressen svarade inte
  const list = get(a, ['_embedded', 'alerts']) || a.alerts || (Array.isArray(a) ? a : []);
  return list.filter(x => x && (x.active !== false) && !x.end).map(x => ({namn: x.type || x.code || x.label || 'Varning', at: iso(x.start || x.createdAt)}));
}
/** Snittet de senaste 30 dagarna ur Peugeots resor: bränsle i centiliter, sträcka i km. */
function peugeotTripAvg(trips) {
  const list = get(trips, ['_embedded', 'trips']) || [];
  let km = 0, cl = 0;
  for (const t of list) {
    const d = num(t.distance), f = (t.energyConsumptions || []).find(e => e && e.type === 'Fuel');
    if (d && f && num(f.consumption) != null) { km += d; cl += num(f.consumption); }
  }
  if (km < 10 || !cl) return null;
  const snitt = Math.round(cl / 100 / km * 1000) / 10;
  return snitt >= 2 && snitt <= 25 ? {snitt, km: Math.round(km), liter: Math.round(cl) / 100} : null;
}
async function peugeotFetch(env, cred, tokIn, deep) {
  const tok = await peugeotAccess(env, cred, tokIn);
  const list = await peugeotGet(env, tok, PEUGEOT.api + '/connectedcar/v4/user/vehicles');
  const vehicles = get(list, ['_embedded', 'vehicles']) || [];
  const out = [];
  for (const v of vehicles) {
    const base = PEUGEOT.api + '/connectedcar/v4/user/vehicles/' + v.id;
    const st = await peugeotGet(env, tok, base + '/status');
    let maint = null, alerts = null;
    const mh = get(v, ['links', 'maintenance', 'href']);
    try { maint = mh ? await peugeotGet(env, tok, mh) : null; } catch (e) { maint = null; }
    try { alerts = peugeotAlerts(await peugeotGet(env, tok, base + '/alerts')); } catch (e) { alerts = null; }
    const car = peugeotNorm(v, st, maint, alerts);
    if (deep) {
      const from = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 19) + 'Z';
      try {
        const avg = peugeotTripAvg(await peugeotGet(env, tok, base + '/trips?timestamps=' + encodeURIComponent(from) + '/&distance=0.1-'));
        if (avg) { car.snitt = avg.snitt; car.snittKalla = '30 dagar'; car.resor30 = {km: avg.km, liter: avg.liter}; }
      } catch (e) { /* resorna är ett tillägg */ }
    }
    out.push(car);
  }
  // Samma VIN två gånger (Peugeot listar ibland en bil på flera id): behåll den som har bränsle eller batteri.
  const byVin = {};
  for (const b of out) {
    const o = byVin[b.vin];
    if (!o || (!(o.bransle || o.el) && (b.bransle || b.el))) byVin[b.vin] = b;
  }
  return {bilar: Object.values(byVin), tok};
}

// MARK: - MyToyota (Toyota Connected Europe, samma väg som pytoyoda: e-post + lösenord)

function toyotaApp(env) {
  let a = null;
  try { a = JSON.parse(env.TOYOTA_APP || 'null'); } catch (e) { a = null; }
  if (!a || !a.api_key) throw new Error('servern saknar MyToyotas app-uppgifter (kör satt-upp.command igen)');
  return Object.assign({basic: 'basic ' + btoa('oneapp:oneapp'), version: TOYOTA.appVersion}, a);
}
async function hmac(keyStr, msg) {
  const k = await crypto.subtle.importKey('raw', te.encode(keyStr), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, te.encode(msg)));
}
function jwtUuid(idToken) {
  try { return JSON.parse(b64url(String(idToken).split('.')[1])).uuid || ''; } catch (e) { return ''; }
}
async function toyotaTokens(env, form) {
  const a = toyotaApp(env);
  const r = await hit(TOYOTA.token, {method: 'POST', headers: {'authorization': a.basic, 'Content-Type': 'application/x-www-form-urlencoded'},
    body: new URLSearchParams(Object.assign({client_id: TOYOTA.clientId, redirect_uri: TOYOTA.redirect, code_verifier: 'plain'}, form)).toString()});
  const j = await body(r);
  if (!r.ok || !j.access_token) throw new Error('Toyotas inloggning svarade ' + r.status);
  return {access: j.access_token, refresh: j.refresh_token, uuid: jwtUuid(j.id_token), exp: Date.now() + (num(j.expires_in) || 3600) * 1000 - 60000};
}
async function toyotaLogin(env, cred) {
  let data = {};
  for (let i = 0; i < 10; i++) {
    for (const cb of (data.callbacks || [])) {
      const out = get(cb, ['output', 0, 'value']);
      if (cb.type === 'NameCallback' && out === 'User Name') cb.input[0].value = cred.epost;
      else if (cb.type === 'PasswordCallback') cb.input[0].value = cred.losen;
      else if (cb.type === 'TextOutputCallback' && out === 'User Not Found') throw new Error('Toyota hittar inget konto med den e-posten');
    }
    const r = await hit(TOYOTA.auth, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)});
    if (r.status === 401) throw new Error('Toyota godtog inte e-posten eller lösenordet');
    if (!r.ok) throw new Error('Toyotas inloggning svarade ' + r.status);
    data = await r.json();
    if (data.tokenId) break;
  }
  if (!data.tokenId) throw new Error('Toyotas inloggning blev inte klar');
  const r = await hit(TOYOTA.authorize, {headers: {cookie: 'iPlanetDirectoryPro=' + data.tokenId}, redirect: 'manual'});
  const loc = r.headers.get('location') || '';
  const m = /[?&]code=([^&]+)/.exec(loc);
  if (!m) throw new Error('Toyota gav ingen inloggningskod (' + r.status + ')');
  return toyotaTokens(env, {grant_type: 'authorization_code', code: decodeURIComponent(m[1])});
}
async function toyotaAccess(env, cred, tok) {
  if (tok && tok.access && tok.exp > Date.now()) return tok;
  if (tok && tok.refresh) { try { return await toyotaTokens(env, {grant_type: 'refresh_token', refresh_token: tok.refresh}); } catch (e) { /* logga in igen nedan */ } }
  return toyotaLogin(env, cred);
}
async function toyotaReq(env, tok, method, path, vin, payload) {
  const a = toyotaApp(env);
  const h = {
    'x-api-key': a.api_key, 'API_KEY': a.api_key, 'x-guid': tok.uuid, 'guid': tok.uuid,
    'x-client-ref': await hmac(a.version, tok.uuid), 'x-correlationid': uuid(), 'x-appversion': a.version,
    'x-channel': 'ONEAPP', 'x-brand': 'T', 'x-region': 'EU', 'x-user-region': 'EU',
    'authorization': 'Bearer ' + tok.access, 'user-agent': 'okhttp/4.10.0', 'Content-Type': 'application/json'
  };
  if (vin) h.vin = vin;
  let r = null;
  for (const wait of [0, 2000, 4000]) {        // 429 och 5xx: försök igen (som pytoyoda)
    if (wait) await new Promise(f => setTimeout(f, wait));
    r = await hit(TOYOTA.api + path, {method, headers: h, body: payload ? JSON.stringify(payload) : undefined});
    if (r.ok || (r.status !== 429 && r.status < 500)) break;
  }
  const j = await body(r);
  if (!r.ok) { const e = new Error('Toyota svarade ' + r.status + ' på ' + path.split('?')[0]); e.status = r.status; throw e; }
  return j && j.payload !== undefined ? j.payload : j;
}
async function maybe(p) { try { return await p; } catch (e) { return null; } }
function uv(o) { return o && typeof o === 'object' ? num(o.value) : num(o); }
const TOYOTA_DOOR = {driver: 'forare', passenger: 'passagerare', rearLeft: 'bakvanster', rearRight: 'bakhoger', rearBack: 'baklucka', hood: 'motorhuv'};
const TOYOTA_WIN = {driver: 'forare', passenger: 'passagerare', rearLeft: 'bakvanster', rearRight: 'bakhoger'};

function toyotaNorm(v, tel, loc, st, health, elec, trips) {
  tel = tel || {};
  const fuelType = String(v.fuelType || tel.fuelType || '').toUpperCase();
  const isEv = fuelType === 'E' || /BEV|ELECTRIC/.test(fuelType) || /bz4x/i.test(v.modelName || '');
  const isHybrid = !isEv && (fuelType === 'H' || /HYBRID/.test(fuelType) || get(v, ['extendedCapabilities', 'hybridPulse']) === true);
  const vl = get(loc, ['vehicleLocation']) || {};
  const doors = get(st, ['doors']) || {}, wins = get(st, ['windows']) || {};
  const lockStates = Object.keys(TOYOTA_DOOR).filter(k => k !== 'hood' && get(doors, [k, 'lockStatus', 'status'])).map(k => doors[k].lockStatus.status);
  const caps = Object.assign({}, v.remoteServiceCapabilities || {}, v.extendedCapabilities || {});
  const elLevel = num(get(elec, ['batteryLevel'])) != null ? num(elec.batteryLevel) : (isEv ? num(tel.batteryLevel) : null);
  let snitt = null;
  const sum = Array.isArray(get(trips, ['summary'])) ? trips.summary : [];
  const last = sum[sum.length - 1] && sum[sum.length - 1].summary;
  if (!isEv && last && num(last.length) > 5000 && num(last.fuelConsumption) > 0) snitt = Math.round((last.fuelConsumption / 1000) / (last.length / 1000) * 1000) / 10;
  return {
    bil: 'toyota:' + v.vin, konto: 'toyota', vin: v.vin,
    namn: v.nickName || ['Toyota', v.modelName].filter(Boolean).join(' '), modell: v.modelName || '', ar: v.modelYear || '',
    bild: v.imageUrl || '',
    drivmedel: isEv ? 'el' : isHybrid ? 'hybrid' : 'bensin',
    at: iso(tel.timestamp) || iso(get(st, ['lastUpdateTimestamp'])) || Date.now(),
    bransle: !isEv && num(tel.fuelLevel) != null ? {procent: num(tel.fuelLevel), km: uv(get(elec, ['fuelRange'])) || uv(tel.distanceToEmpty)} : null,
    el: isEv || elLevel != null ? {procent: elLevel, km: uv(get(elec, ['evRange'])) || (isEv ? uv(tel.distanceToEmpty) : null),
      kmMedAc: uv(get(elec, ['evRangeWithAc'])), laddar: /charg/i.test(String(get(elec, ['chargingStatus']) || tel.chargingStatus || '')) && !/not|none|complete/i.test(String(get(elec, ['chargingStatus']) || tel.chargingStatus || '')),
      status: get(elec, ['chargingStatus']) || tel.chargingStatus || null, kvarMin: num(get(elec, ['remainingChargeTime']))} : null,
    km: uv(tel.odometer),
    snitt: snitt,                     // l/100 km den här månaden (Toyotas resor)
    manad: last ? {km: Math.round((num(last.length) || 0) / 1000), liter: !isEv && last.fuelConsumption ? Math.round(last.fuelConsumption / 100) / 10 : null} : null,
    pos: num(vl.latitude) != null ? {lat: num(vl.latitude), lon: num(vl.longitude), at: iso(vl.locationAcquisitionDatetime) || iso(get(loc, ['lastTimestamp'])),
      plats: vl.displayName && !/^last parked$/i.test(String(vl.displayName).trim()) ? vl.displayName : ''} : null,
    last: lockStates.length ? (lockStates.some(s => s === 'unlocked') ? 'olast' : 'last') : null,
    dorrar: Object.keys(TOYOTA_DOOR).filter(k => get(doors, [k, 'openStatus', 'status'])).map(k => ({id: TOYOTA_DOOR[k], oppen: doors[k].openStatus.status === 'open'})),
    fonster: Object.keys(TOYOTA_WIN).filter(k => get(wins, [k, 'status'])).map(k => ({id: TOYOTA_WIN[k], oppen: wins[k].status === 'open'})),
    motor: null, rorsig: null, fart: null, ute: null, olja: null, kyl: null, batteri12: null, larm: null,
    service: null,
    // Toyotas varningslampor: {name, status, category} (som ha_toyota visar dem); släckta (status off/false) räknas inte.
    varningar: health ? (health.warning || []).filter(w => w && w.status !== false && String(w.status || '').toLowerCase() !== 'off')
      .map(w => ({namn: w.name || w.warningName || w.description || w.code || 'Varning', kategori: w.category || '', at: iso(w.occurredDate || w.date || health.wnglastUpdTime)}))
      .concat((health.quantityOfEngOilIcon || []).length ? [{namn: 'Oljenivå', at: null}] : []) : null,
    antalVarningar: num(get(st, ['overallWarningCounts'])),
    kan: {
      las: caps.dlockUnlockCapable === true, lasupp: caps.dlockUnlockCapable === true,
      blinkers: caps.hazardCapable === true, lampor: caps.headLightCapable === true || caps.lightsCapable === true,
      tuta: caps.hornCapable === true, baklucka: caps.trunkCapable === true
    }
  };
}
async function toyotaFetch(env, cred, tokIn, deep) {
  const tok = await toyotaAccess(env, cred, tokIn);
  const list = await toyotaReq(env, tok, 'GET', '/v2/vehicle/guid');
  const vehicles = Array.isArray(list) ? list : [];
  const out = [];
  const now = new Date(), from = now.toISOString().slice(0, 8) + '01', to = now.toISOString().slice(0, 10);
  for (const v of vehicles) {
    if (!v || !v.vin) continue;
    // Vakna först (som MyToyota-appen), annars är /vehicle/status ofta gammal eller ger 429.
    await maybe(toyotaReq(env, tok, 'POST', '/v1/remote/status', v.vin));
    const [tel, loc, st, health] = await Promise.all([
      maybe(toyotaReq(env, tok, 'GET', '/v3/telemetry', v.vin)),
      maybe(toyotaReq(env, tok, 'GET', '/v1/location', v.vin)),
      maybe(toyotaReq(env, tok, 'GET', '/v1/vehicle/status', v.vin)),
      maybe(toyotaReq(env, tok, 'GET', '/v1/vehiclehealth/status', v.vin))
    ]);
    const ev = String(v.fuelType || '').toUpperCase() === 'E' || /bz4x/i.test(v.modelName || '') || get(v, ['extendedCapabilities', 'evBattery']) === true;
    const elec = ev ? await maybe(toyotaReq(env, tok, 'GET', '/v1/vehicle/electric/status', v.vin)) : null;
    const trips = deep ? await maybe(toyotaReq(env, tok, 'GET', '/v1/trips?from=' + from + '&to=' + to + '&summary=true&limit=1&offset=0', v.vin)) : null;
    out.push(toyotaNorm(v, tel, loc, st, health, elec, trips));
  }
  return {bilar: out, tok};
}
async function toyotaCommand(env, cred, tokIn, vin, cmd) {
  const tok = await toyotaAccess(env, cred, tokIn);
  await toyotaReq(env, tok, 'POST', '/v1/global/remote/command', vin, {command: cmd, beepCount: 0});
  return tok;
}

// MARK: - Hämta alla bilar för ett konto

/** Upptäcker tankning (bränslet steg minst 15 procentenheter sedan förra mätningen) och lägger en händelse. */
function detect(d, bilar) {
  for (const b of bilar) {
    const h = d.hist[b.bil] || (d.hist[b.bil] = []);
    const last = h[h.length - 1];
    const fuel = b.bransle && b.bransle.procent;
    if (last && fuel != null && last.f != null && fuel - last.f >= 15) {
      d.handelser.push({id: uuid(), typ: 'tankning', bil: b.bil, at: b.at || Date.now(), fran: last.f, till: fuel,
        pos: b.pos ? {lat: b.pos.lat, lon: b.pos.lon} : (last.lat != null ? {lat: last.lat, lon: last.lon} : null), km: b.km});
    }
    const el = b.el && b.el.procent;
    if (last && el != null && last.e != null && el - last.e >= 10 && !b.bransle) {
      d.handelser.push({id: uuid(), typ: 'laddning', bil: b.bil, at: b.at || Date.now(), fran: last.e, till: el, km: b.km});
    }
    if (!last || last.t !== b.at || last.f !== (fuel != null ? fuel : null) || last.e !== (el != null ? el : null)) {
      h.push({t: b.at, f: fuel != null ? fuel : null, e: el != null ? el : null, km: b.km, lat: b.pos ? b.pos.lat : null, lon: b.pos ? b.pos.lon : null});
      if (h.length > HIST) h.splice(0, h.length - HIST);
    }
  }
  d.handelser = d.handelser.slice(-30);
}

async function refresh(env, id, opts) {
  opts = opts || {};
  const k = await loadKonto(env, id);
  if (!k) return null;
  const d = await loadData(env, id);
  d.tok = d.tok || {}; d.fel = d.fel || {};
  let bilar = (d.bilar || []).slice(), kontoChanged = false;
  const deep = opts.deep || !d.djup || Date.now() - d.djup > 3600000;   // resor och månadssummor en gång i timmen

  if (k.peugeot) {
    try {
      const cred = await unseal(env, k.peugeot);
      const before = cred.refresh;
      const r = await peugeotFetch(env, cred, d.tok.peugeot, deep);
      d.tok.peugeot = r.tok;
      if (cred.refresh !== before) { k.peugeot = await seal(env, cred); kontoChanged = true; }
      const oldP = {};
      bilar.filter(b => b.konto === 'peugeot').forEach(b => { oldP[b.bil] = b; });
      d.bas = d.bas || {};
      r.bilar.forEach(b => {
        const o = oldP[b.bil];
        if (b.snitt == null && o && o.snitt != null && o.snittKalla === '30 dagar') { b.snitt = o.snitt; b.snittKalla = o.snittKalla; b.resor30 = o.resor30; }
        // Reserv: bilens eget totalt förbrukade mellan O.R.T.I.:s mätningar (minst 50 km).
        if (b.forbrukat != null && b.km != null) {
          const base = d.bas[b.bil] || (d.bas[b.bil] = {l: b.forbrukat, km: b.km});
          const dk = b.km - base.km, dl = b.forbrukat - base.l;
          if (b.snitt == null && dk >= 50 && dl > 0) { const v = Math.round(dl / dk * 1000) / 10; if (v >= 2 && v <= 25) { b.snitt = v; b.snittKalla = 'sedan ' + new Date(base.t || Date.now()).toISOString().slice(0, 10); } }
          if (!base.t) base.t = Date.now();
        }
      });
      bilar = bilar.filter(b => b.konto !== 'peugeot').concat(r.bilar);
      d.fel.peugeot = '';
      d.okAt = Object.assign({}, d.okAt, {peugeot: Date.now()});
    } catch (e) { d.fel.peugeot = e.message; if (e.relogin) d.tok.peugeot = null; }
  } else bilar = bilar.filter(b => b.konto !== 'peugeot');

  if (k.toyota) {
    try {
      const cred = await unseal(env, k.toyota);
      const r = await toyotaFetch(env, cred, d.tok.toyota, deep);
      d.tok.toyota = r.tok;
      // Senast kända värden finns kvar när Toyota inte svarar på en del (t.ex. 429 på status).
      const old = {};
      bilar.filter(b => b.konto === 'toyota').forEach(b => { old[b.bil] = b; });
      r.bilar.forEach(b => {
        const o = old[b.bil];
        if (!o) return;
        ['bransle', 'el', 'km', 'pos', 'last', 'varningar', 'snitt', 'manad'].forEach(f => { if (b[f] == null && o[f] != null) b[f] = o[f]; });
        if (!b.dorrar.length) b.dorrar = o.dorrar || [];
        if (!b.fonster.length) b.fonster = o.fonster || [];
      });
      bilar = bilar.filter(b => b.konto !== 'toyota').concat(r.bilar);
      d.fel.toyota = '';
      d.okAt = Object.assign({}, d.okAt, {toyota: Date.now()});
    } catch (e) { d.fel.toyota = e.message; d.tok.toyota = null; }
  } else bilar = bilar.filter(b => b.konto !== 'toyota');

  if (deep) d.djup = Date.now();
  detect(d, bilar);
  d.bilar = bilar;
  d.at = Date.now();
  await saveData(env, id, d);
  if (kontoChanged) await saveKonto(env, id, k);
  return d;
}

function view(k, d) {
  return {
    ok: true, v: VERSION, at: d.at || 0,
    bilar: d.bilar || [],
    konton: {
      peugeot: {on: !!k.peugeot, fel: (d.fel || {}).peugeot || '', at: (d.okAt || {}).peugeot || 0},
      toyota: {on: !!k.toyota, fel: (d.fel || {}).toyota || '', at: (d.okAt || {}).toyota || 0}
    },
    handelser: (d.handelser || []).filter(h => !h.klar),
    pin: !!k.pin
  };
}

// MARK: - Servern

async function readBody(request) {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new Error('för stort');
  try { return JSON.parse(text || '{}'); } catch (e) { throw new Error('fel format'); }
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors()});
    const url = new URL(request.url);
    if (url.pathname === '/' || url.pathname === '') return json({ok: true, bil: VERSION});
    const m = /^\/k\/([a-f0-9]{32})(?:\/([a-z]+))?(?:\/([a-z0-9-]+))?$/.exec(url.pathname);
    if (!m) return json({ok: false, error: 'okänd adress'}, 404);
    if (!env.BIL) return json({ok: false, error: 'servern saknar lagring (KV)'}, 500);
    const id = m[1], what = m[2] || '', sub = m[3] || '';
    const token = request.headers.get('X-Bil') || '';
    if (!/^[a-f0-9]{64}$/.test(token)) return json({ok: false, error: 'fel nyckel'}, 403);
    const h = await sha(token);
    let k = await loadKonto(env, id);

    try {
      if (what === 'konto' && request.method === 'POST') {
        if (!k) { k = {h, at: Date.now()}; await saveKonto(env, id, k); return json({ok: true, nytt: true}); }
        return same(k.h, h) ? json({ok: true}) : json({ok: false, error: 'fel nyckel'}, 403);
      }
      if (!k) return json({ok: false, nytt: true, error: 'inget konto'}, 404);
      if (!same(k.h, h)) return json({ok: false, error: 'fel nyckel'}, 403);

      if (!what && request.method === 'GET') return json(view(k, await loadData(env, id)));

      if (what === 'hamta' && request.method === 'POST') {
        const d0 = await loadData(env, id);
        if (d0.at && Date.now() - d0.at < HAMTA_MIN) return json(view(k, d0));
        const d = await refresh(env, id, {deep: url.searchParams.has('djup')});
        return json(view(await loadKonto(env, id), d));
      }

      if (what === 'peugeot' && sub === 'start' && request.method === 'GET') return json({ok: true, url: peugeotStartUrl(env)});

      if (what === 'peugeot' && request.method === 'POST') {
        const b = await readBody(request);
        let refreshTok = '';
        if (b.kod) {
          const code = peugeotCode(b.kod);
          if (!code) return json({ok: false, error: 'hittar ingen kod i det du klistrade in'}, 400);
          const t = await peugeotToken(env, {redirect_uri: peugeotRedirect(), grant_type: 'authorization_code', code});
          refreshTok = t.refresh;
          const d = await loadData(env, id); d.tok = d.tok || {}; d.tok.peugeot = t; await saveData(env, id, d);
        } else if (b.refresh) refreshTok = String(b.refresh);
        else return json({ok: false, error: 'kod saknas'}, 400);
        k.peugeot = await seal(env, {refresh: refreshTok, at: Date.now()});
        await saveKonto(env, id, k);
        const d = await refresh(env, id, {deep: true});
        const cred = await unseal(env, (await loadKonto(env, id)).peugeot);
        return json(Object.assign(view(await loadKonto(env, id), d), {refresh: cred.refresh}));
      }

      if (what === 'toyota' && request.method === 'POST') {
        const b = await readBody(request);
        const cred = {epost: String(b.epost || '').trim(), losen: String(b.losen || '')};
        if (!cred.epost || !cred.losen) return json({ok: false, error: 'e-post och lösenord behövs'}, 400);
        const tok = await toyotaLogin(env, cred);          // provar inloggningen innan något sparas
        k.toyota = await seal(env, cred);
        await saveKonto(env, id, k);
        const d0 = await loadData(env, id); d0.tok = d0.tok || {}; d0.tok.toyota = tok; await saveData(env, id, d0);
        const d = await refresh(env, id, {deep: true});
        return json(view(await loadKonto(env, id), d));
      }

      if ((what === 'peugeot' || what === 'toyota') && request.method === 'DELETE') {
        delete k[what];
        await saveKonto(env, id, k);
        const d = await loadData(env, id);
        d.bilar = (d.bilar || []).filter(x => x.konto !== what);
        if (d.tok) delete d.tok[what];
        if (d.fel) delete d.fel[what];
        await saveData(env, id, d);
        return json(view(k, d));
      }

      if (what === 'nycklar' && request.method === 'GET') {
        const p = k.peugeot ? await unseal(env, k.peugeot) : null;
        return json({ok: true, peugeot: p ? {refresh: p.refresh} : null});
      }

      if (what === 'pin' && request.method === 'POST') {
        const b = await readBody(request);
        if (!/^\d{4,8}$/.test(String(b.pin || ''))) return json({ok: false, error: 'PIN ska vara 4–8 siffror'}, 400);
        if (k.pin && !same(k.pin, await sha('orti-bil-pin:' + id + ':' + b.gammal))) return json({ok: false, error: 'fel nuvarande PIN'}, 403);
        k.pin = await sha('orti-bil-pin:' + id + ':' + b.pin);
        await saveKonto(env, id, k);
        return json({ok: true});
      }

      if (what === 'kommando' && request.method === 'POST') {
        const b = await readBody(request);
        if (!k.pin) return json({ok: false, error: 'välj en PIN för kommandon först'}, 400);
        k.fel = k.fel || {n: 0, t: 0};
        if (k.fel.n >= 5 && Date.now() - k.fel.t < 900000) return json({ok: false, error: 'för många fel PIN – vänta 15 minuter'}, 429);
        if (!same(k.pin, await sha('orti-bil-pin:' + id + ':' + b.pin))) {
          k.fel = {n: (k.fel.n || 0) + 1, t: Date.now()}; await saveKonto(env, id, k);
          return json({ok: false, error: 'fel PIN'}, 403);
        }
        if (k.fel.n) { k.fel = {n: 0, t: 0}; await saveKonto(env, id, k); }
        const bil = String(b.bil || ''), cmd = TOYOTA_CMD[b.kommando];
        if (!cmd) return json({ok: false, error: 'okänt kommando'}, 400);
        if (bil.indexOf('toyota:') !== 0) return json({ok: false, error: 'kommandon finns bara för Toyota än (Peugeot med Mac minin)'}, 400);
        if (!k.toyota) return json({ok: false, error: 'MyToyota är inte kopplat'}, 400);
        const d = await loadData(env, id); d.tok = d.tok || {};
        d.tok.toyota = await toyotaCommand(env, await unseal(env, k.toyota), d.tok.toyota, bil.slice(7), cmd);
        await saveData(env, id, d);
        return json({ok: true, skickat: b.kommando});
      }

      if (what === 'handelse' && sub && request.method === 'POST') {
        const d = await loadData(env, id);
        (d.handelser || []).forEach(x => { if (x.id === sub) x.klar = Date.now(); });
        d.handelser = (d.handelser || []).filter(x => !x.klar || Date.now() - x.klar < 86400000);
        await saveData(env, id, d);
        return json(view(k, d));
      }

      return json({ok: false, error: 'okänd adress eller metod'}, 405);
    } catch (e) {
      return json({ok: false, error: e.message || String(e)}, 502);
    }
  },

  // Var 15:e minut: alla konton, ett i taget (gratisnivån tillåter 50 anrop per körning; två bilar per konto räcker gott).
  async scheduled(event, env, ctx) {
    if (!env.BIL) return;
    let cursor;
    do {
      const page = await env.BIL.list({prefix: 'konto:', cursor});
      for (const key of page.keys) {
        try { await refresh(env, key.name.slice(6)); } catch (e) { /* nästa konto */ }
      }
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
  }
};

// För testerna (node --test proxy/bil/test.mjs).
export const _test = {peugeotCode, peugeotNorm, peugeotTripAvg, toyotaNorm, detect, jwtUuid, refresh, view};
