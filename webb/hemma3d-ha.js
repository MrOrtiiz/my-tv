/*
 * Hemma i levande 3D, delen som pratar med Home Assistant (2027-01-02). Används av hemma3d.js.
 *
 * Samma väg som fjarr-ha.js och huset.js: adressen utifrån (Nabu Casa, hemma.hass.fjarr) och token (hemma.hass.token) ur
 * valvet, över WebSocket. Enheterna hittas själva genom Home Assistants områden. Bara lampor och media_player får styras
 * härifrån (TILLATNA): lås, larm, portar och dörrar går aldrig att nå från den här sidan.
 *
 * Inga rumsnamn eller mått här: rummen kommer från Mac minin (hemmet/hemma3d/hem.json).
 */
export const TILLATNA = {light: ['turn_on', 'turn_off'], media_player: ['turn_on', 'turn_off', 'media_play', 'media_pause', 'volume_set']};
// Vita toner: [namn, färg i bilden, kelvin]. Färger: [namn, färg]
export const FARG = [['Varmt', '#FFB65C', 2200], ['Mjukt', '#FFD39A', 2700], ['Neutralt', '#FFF0DC', 4000], ['Kallt', '#DCEBFF', 6000], ['Blått', '#4B7BFF'], ['Lila', '#A366FF'], ['Rosa', '#FF6FA8'], ['Grönt', '#4FD68A']];

const BORTA = /^(unavailable|unknown)$/, FARGLAGEN = ['hs', 'xy', 'rgb', 'rgbw', 'rgbww'];
const lagen = s => (s && s.attributes && s.attributes.supported_color_modes) || [];
export const kanDimra = s => lagen(s).some(m => m !== 'onoff' && m !== 'unknown');
export const kanFarg = s => lagen(s).some(m => FARGLAGEN.includes(m));
export const kanVitt = s => lagen(s).includes('color_temp') || kanFarg(s);
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const namnet = (e, s) => e.name || (s && s.attributes && s.attributes.friendly_name) || e.original_name || e.entity_id;

/**
 * Vilka enheter hör till vilken ljuskarta? rum = [{a: område, n: namn, k: [kanaler, den första är rummets taklampor]}],
 * kanaler = {kanal: {typ: 'lampa' | 'tv', sok: 'mönster för lampans namn'}}, reg = {areas, devices, entities, states}.
 * Ger {kanal: [entity_id …]} och {område: [högtalare …]}.
 */
export function koppla(rum, kanaler, reg) {
  const dev = Object.fromEntries(reg.devices.map(d => [d.id, d])), K = {}, H = {};
  const litet = t => String(t || '').trim().toLowerCase();
  for (const r of rum) {
    const ar = reg.areas.find(x => x.area_id === r.a) || reg.areas.find(x => [x.name, ...(x.aliases || [])].some(n => litet(n) === litet(r.n)));
    for (const k of r.k) K[k] = [];
    H[r.a] = [];
    if (!ar) continue;
    const har = reg.entities.filter(e => !e.disabled_by && !e.hidden_by && !e.entity_category && reg.states[e.entity_id]
      && (e.area_id || (dev[e.device_id] || {}).area_id) === ar.area_id);
    let ljus = har.filter(e => e.entity_id.startsWith('light.'));
    // En grupp vars lampor redan är med skulle räkna samma lampa två gånger
    const med = new Set(ljus.map(e => e.entity_id));
    ljus = ljus.filter(e => { const g = reg.states[e.entity_id].attributes.entity_id; return !(Array.isArray(g) && g.length && g.every(x => med.has(x) && x !== e.entity_id)); });
    const [tak, ...fler] = r.k.filter(k => kanaler[k].typ !== 'tv');
    for (const e of ljus) {
      const n = litet(namnet(e, reg.states[e.entity_id]) + ' ' + e.entity_id);
      K[fler.find(k => kanaler[k].sok && new RegExp(kanaler[k].sok, 'i').test(n)) || tak].push(e.entity_id);
    }
    const media = har.filter(e => e.entity_id.startsWith('media_player.'));
    const arTv = e => /^(samsungtv|webostv|androidtv_remote|androidtv)$/.test(e.platform) || reg.states[e.entity_id].attributes.device_class === 'tv';
    const tv = r.k.find(k => kanaler[k].typ === 'tv');
    if (tv) { const t = media.filter(arTv); const b = t.find(e => e.platform === 'samsungtv') || t[0]; if (b) K[tv] = [b.entity_id]; }
    H[r.a] = media.filter(e => !arTv(e)).map(e => e.entity_id);
  }
  return {K, H};
}

/** Läget för en ljuskarta ur lampornas tillstånd. finns = har enheter, nas = minst en svarar. */
export function lasKanal(ids, states, tv) {
  const alla = ids.map(i => states[i]).filter(Boolean), nas = alla.filter(s => !BORTA.test(s.state));
  const ut = {finns: alla.length > 0, nas: nas.length > 0, pa: false, v: null, f: null, vit: true, dimra: nas.some(kanDimra), vitt: nas.some(kanVitt), farg: nas.some(kanFarg)};
  if (tv) { ut.pa = nas.some(s => !/^(off|standby)$/.test(s.state)); return ut; }
  const pa = nas.filter(s => s.state === 'on'); ut.pa = pa.length > 0;
  if (!pa.length) return ut;
  const styrka = s => typeof s.attributes.brightness === 'number' ? s.attributes.brightness / 2.55 : 100;
  ut.v = Math.max(1, Math.round(pa.reduce((a, s) => a + styrka(s), 0) / pa.length));
  const ljusast = pa.reduce((a, s) => styrka(s) > styrka(a) ? s : a), c = ljusast.attributes.rgb_color;
  if (Array.isArray(c) && c.length === 3) { ut.f = hex(c); ut.vit = ljusast.attributes.color_mode === 'color_temp' || Math.min(...c) > 150; }
  return ut;
}

/** Anropen för att sätta en ljuskarta: [[domän, tjänst, data] …]. v = 0–100 eller null (som sist), f = färg ur FARG eller null. */
export function ljusAnrop(ids, states, v, f) {
  ids = ids.filter(i => states[i] && !BORTA.test(states[i].state));
  if (!ids.length) return [];
  if (v === 0) return [['light', 'turn_off', {entity_id: ids}]];
  const grupper = new Map(), ton = f && FARG.find(x => x[1] === f);
  for (const i of ids) {   // lampor som kan samma sak får ett gemensamt anrop
    const s = states[i], a = s.attributes, d = {};
    if (v !== null && v !== undefined && kanDimra(s)) d.brightness_pct = v;
    if (f) {
      if (ton && ton[2] && lagen(s).includes('color_temp')) d.color_temp_kelvin = Math.min(a.max_color_temp_kelvin || 6500, Math.max(a.min_color_temp_kelvin || 2000, ton[2]));
      else if (kanFarg(s)) d.rgb_color = rgb(f);
    }
    const k = JSON.stringify(d); if (!grupper.has(k)) grupper.set(k, {...d, entity_id: []}); grupper.get(k).entity_id.push(i);
  }
  return [...grupper.values()].map(d => ['light', 'turn_on', d]);
}

/** Den högtalare som ska visas i rummet: den som spelar, annars en som svarar. */
export function valjHogtalare(ids, states) {
  const nas = ids.filter(i => states[i] && !BORTA.test(states[i].state));
  return nas.find(i => states[i].state === 'playing') || nas.find(i => states[i].state === 'paused') || nas[0] || null;
}

/**
 * Kontakten med Home Assistant. Ansluter igen av sig själv. vid.klar(reg) när allt är läst, vid.andrad(entity_id) vid en
 * ändring, vid.lage('ansluter' | 'pa' | 'borta' | 'nekad').
 */
export function kontakt(url, token, vid, WS = globalThis.WebSocket) {
  let ws = null, id = 1, vantar = {}, slut = false, forsok = 0, klocka = 0;
  const reg = {areas: [], devices: [], entities: [], states: {}};
  function fraga(msg) {
    return new Promise((ok, nej) => {
      if (!ws || ws.readyState !== 1) { nej(new Error('Når inte Home Assistant')); return; }
      const i = id++, t = setTimeout(() => { delete vantar[i]; nej(new Error('Inget svar från Home Assistant')); }, 10000);
      vantar[i] = {ok: v => { clearTimeout(t); ok(v); }, nej: e => { clearTimeout(t); nej(e); }};
      ws.send(JSON.stringify({...msg, id: i}));
    });
  }
  function bort(igen) {
    if (ws) { ws.onopen = ws.onclose = ws.onerror = ws.onmessage = null; try { ws.close(); } catch { /* redan stängd */ } ws = null; }
    const v = vantar; vantar = {}; for (const i in v) v[i].nej(new Error('Kontakten med Home Assistant bröts'));
    clearTimeout(klocka); if (igen && !slut) { vid.lage('borta'); klocka = setTimeout(anslut, Math.min(30000, 1000 * 2 ** forsok++)); }
  }
  async function las() {
    const [a, d, e, , s] = await Promise.all([fraga({type: 'config/area_registry/list'}), fraga({type: 'config/device_registry/list'}), fraga({type: 'config/entity_registry/list'}),
      fraga({type: 'subscribe_events', event_type: 'state_changed'}), fraga({type: 'get_states'})]);
    Object.assign(reg, {areas: a, devices: d, entities: e, states: Object.fromEntries(s.map(x => [x.entity_id, x]))});
    forsok = 0; vid.lage('pa'); vid.klar(reg);
  }
  function anslut() {
    bort(false); vid.lage('ansluter');
    klocka = setTimeout(() => bort(true), 12000);
    try { ws = new WS(url.replace(/^http/i, 'ws') + '/api/websocket'); } catch { bort(true); return; }
    ws.onclose = ws.onerror = () => bort(true);
    ws.onmessage = m => {
      let d; try { d = JSON.parse(m.data); } catch { return; }
      if (d.type === 'auth_required') ws.send(JSON.stringify({type: 'auth', access_token: token}));
      else if (d.type === 'auth_invalid') { slut = true; bort(false); vid.lage('nekad'); }
      else if (d.type === 'auth_ok') { clearTimeout(klocka); las().catch(() => bort(true)); }
      else if (d.type === 'result' || d.type === 'pong') {
        const q = vantar[d.id]; delete vantar[d.id];
        if (q) { if (d.type === 'pong' || d.success) q.ok(d.result); else q.nej(new Error((d.error && d.error.message) || 'Home Assistant sa nej')); }
      } else if (d.type === 'event' && d.event && d.event.data) {
        const {entity_id: i, new_state: n} = d.event.data; if (!i) return;
        if (n) reg.states[i] = n; else delete reg.states[i];
        vid.andrad(i);
      }
    };
  }
  anslut();
  return {
    reg,
    /** Ett anrop. Allt utom lampor och media stoppas här, vad som än skickas in. */
    styr(doman, tjanst, data) {
      const ids = [].concat(data.entity_id || []);
      if (!(TILLATNA[doman] || []).includes(tjanst) || !ids.length || !ids.every(i => i.startsWith(doman + '.'))) return Promise.reject(new Error('Det går inte att styra härifrån'));
      return fraga({type: 'call_service', domain: doman, service: tjanst, service_data: data});
    },
    /** Tillbaka till sidan: telefonen stänger ofta kontakten i bakgrunden utan att säga till. */
    vakna() {
      if (slut) return;
      if (!ws || ws.readyState !== 1) { forsok = 0; anslut(); return; }
      let svar = false; fraga({type: 'ping'}).then(() => { svar = true; }, () => {}); setTimeout(() => { if (!svar && !slut) { forsok = 0; anslut(); } }, 3000);
    },
    stang() { slut = true; bort(false); }
  };
}
