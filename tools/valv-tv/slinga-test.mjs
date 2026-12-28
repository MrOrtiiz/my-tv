// Valvet på TV:arna (shared/valvtv.js) får inte starta om TV:n i en slinga (2026-12-28, Paddan). Utan webbläsare och nät.
// Varje varv = en start av appen med samma lagring; hooks.apply = appen startar om. Kör: node tools/valv-tv/slinga-test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const src = fs.readFileSync(new URL('../../shared/valvtv.js', import.meta.url), 'utf8');
const C = {id: 'a'.repeat(32), key: 'b'.repeat(64), token: 'c'.repeat(64), url: 'http://localhost:1'};
const key = await webcrypto.subtle.importKey('raw', Buffer.from(C.key, 'hex'), 'AES-GCM', false, ['encrypt']);
const PLEX = {token: 'T', servers: [{name: 'Hem', token: 's', uris: ['http://x']}]}, STREMIO = {authKey: 'S'};

/** Startar appen `varv` gånger; svarar {omstarter, c (det TV:n sparat)}. fastnar: false = det som sparas försvinner. */
async function kor(valv, {varv = 5, fastnar = true} = {}) {
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const data = await webcrypto.subtle.encrypt({name: 'AES-GCM', iv}, key, new TextEncoder().encode(JSON.stringify(valv)));
  const svar = JSON.stringify({ok: true, rev: 1, iv: Buffer.from(iv).toString('base64'), data: Buffer.from(data).toString('base64')});
  const store = {'fmtv.valv': JSON.stringify(C)}, tv = {p: {}, c: {}};
  let omstarter = 0;
  for (let i = 0; i < varv; i++) {
    class X { open() {} setRequestHeader() {} send() { this.status = 200; this.responseText = svar; setTimeout(() => this.onload(), 0); } }
    const ctx = {XMLHttpRequest: X, Promise, JSON, Date, Uint8Array, atob, btoa, escape, unescape, crypto: webcrypto,
      setTimeout() {}, setInterval() {}, clearInterval() {}, document: {hidden: false, addEventListener() {}},
      localStorage: {getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; }}};
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(src, ctx);
    const {plex, stremio} = tv.c;
    ctx.ValvTV.init({group: 'hemma',   // local som i tv/search.js (plexOn, stremioOn)
      local: () => ({p: tv.p, c: {claude: tv.c.claude || '', plex: plex && plex.token && plex.servers ? plex : null, stremio: stremio && stremio.authKey ? stremio : null}}),
      apply: (ch) => { omstarter++; if (fastnar) { Object.assign(tv.p, ch.p); Object.assign(tv.c, ch.c); } }});
    const r = await ctx.ValvTV.sync(true);
    if (!r.ok) throw new Error(r.error);
  }
  return {omstarter, c: tv.c};
}

let fel = 0;
const t = (namn, ok, info) => { console.log((ok ? '✓ ' : '✗ ') + namn + '  ' + JSON.stringify(info)); if (!ok) fel++; };
let r = await kor({tmdb: 'x', plex: PLEX, stremio: STREMIO});
t('objekt i valvet: en omstart', r.omstarter === 1, r.omstarter);
r = await kor({tmdb: 'x', plex: JSON.stringify(PLEX), stremio: JSON.stringify(STREMIO)});
t('text i valvet: en omstart, och Plex kopplas', r.omstarter === 1 && r.c.plex.token === 'T' && r.c.stremio.authKey === 'S', r.omstarter);
r = await kor({plex: 'trasigt'});
t('trasig text: ingen omstart', r.omstarter === 0, r.omstarter);
r = await kor({tmdb: 'x'}, {fastnar: false});
t('värden som inte fastnar: ingen slinga', r.omstarter === 1, r.omstarter);
process.exit(fel ? 1 : 0);
