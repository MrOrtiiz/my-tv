// Test av Hemma i levande 3D:s koppling till Home Assistant, med en låtsad server:  node tools/hemma3d/test.mjs
import assert from 'node:assert/strict';
import {koppla, lasKanal, ljusAnrop, valjHogtalare, kontakt} from '../../webb/hemma3d-ha.js';

const s = (id, state, attributes = {}) => [id, {entity_id: id, state, attributes}];
const states = Object.fromEntries([
  s('light.tak1', 'on', {brightness: 255, supported_color_modes: ['color_temp'], color_mode: 'color_temp', rgb_color: [255, 200, 120], min_color_temp_kelvin: 2202, max_color_temp_kelvin: 4000}),
  s('light.tak2', 'on', {brightness: 51, supported_color_modes: ['brightness']}), s('light.grupp', 'on', {entity_id: ['light.tak1', 'light.tak2'], supported_color_modes: ['brightness']}),
  s('light.golv', 'off', {friendly_name: 'Golvlampa', supported_color_modes: ['xy']}), s('light.enkel', 'on', {supported_color_modes: ['onoff']}), s('light.borta', 'unavailable'),
  s('media_player.tv', 'on'), s('media_player.cast', 'playing', {volume_level: .2}), s('media_player.cast2', 'idle'), s('lock.dorr', 'locked')]);
const e = (entity_id, area_id, m = {}) => ({entity_id, area_id, platform: 'x', ...m});
const reg = {areas: [{area_id: 'a', name: 'Rum A'}, {area_id: 'b_2', name: 'Rum B'}], devices: [{id: 'd', area_id: 'b_2'}], states,
  entities: [e('light.tak1', 'a'), e('light.tak2', 'a'), e('light.grupp', 'a'), e('light.golv', 'a'), e('light.dold', 'a', {hidden_by: 'user'}), e('light.enkel', null, {device_id: 'd'}), e('light.borta', 'b_2'),
    e('media_player.tv', 'a', {platform: 'samsungtv'}), e('media_player.cast', 'a'), e('media_player.cast2', 'a'), e('lock.dorr', 'a')]};
const rum = [{a: 'a', n: 'Rum A', k: ['a', 'stor', 'tv']}, {a: 'b', n: 'rum b', k: ['b']}, {a: 'c', n: 'Rum C', k: ['c']}];
const {K, H} = koppla(rum, {a: {typ: 'lampa'}, stor: {typ: 'lampa', sok: 'golv'}, tv: {typ: 'tv'}, b: {typ: 'lampa'}, c: {typ: 'lampa'}}, reg);
assert.deepEqual(K, {a: ['light.tak1', 'light.tak2'], stor: ['light.golv'], tv: ['media_player.tv'], b: ['light.enkel', 'light.borta'], c: []});
assert.deepEqual(H.a, ['media_player.cast', 'media_player.cast2']);
const a = lasKanal(K.a, states); assert.equal(a.v, 60); assert.equal(a.f, '#FFC878'); assert.ok(a.pa && a.vit && a.dimra && !a.farg);
assert.ok(!lasKanal(K.c, states).finns); assert.ok(!lasKanal(['light.borta'], states).nas); assert.ok(lasKanal(K.tv, states, true).pa); assert.ok(!lasKanal(K.b, states).dimra);
assert.deepEqual(ljusAnrop(K.a, states, 40, '#DCEBFF'), [['light', 'turn_on', {brightness_pct: 40, color_temp_kelvin: 4000, entity_id: ['light.tak1']}], ['light', 'turn_on', {brightness_pct: 40, entity_id: ['light.tak2']}]]);
assert.deepEqual(ljusAnrop(K.stor, states, null, '#4B7BFF'), [['light', 'turn_on', {rgb_color: [75, 123, 255], entity_id: ['light.golv']}]]);
assert.deepEqual(ljusAnrop(K.b, states, 0), [['light', 'turn_off', {entity_id: ['light.enkel']}]]); assert.deepEqual(ljusAnrop(['light.borta'], states, 50), []);
assert.equal(valjHogtalare(H.a, states), 'media_player.cast'); assert.equal(valjHogtalare([], states), null);

// Kontakten: inloggning, läsning, ändring, spärren och ny anslutning när den bryts
const skickat = [], lage = [], andrat = []; let klara = 0, sock;
class WS { constructor() { sock = this; this.readyState = 1; setTimeout(() => this.ta({type: 'auth_required'})); } close() { this.readyState = 3; } ta(d) { if (this.onmessage) this.onmessage({data: JSON.stringify(d)}); }
  send(t) { const m = JSON.parse(t); skickat.push(m); const r = {'config/area_registry/list': reg.areas, 'config/device_registry/list': reg.devices, 'config/entity_registry/list': reg.entities, get_states: Object.values(states)}[m.type];
    setTimeout(() => this.ta(m.type === 'auth' ? {type: 'auth_ok'} : {type: 'result', id: m.id, success: m.service !== 'turn_off', result: r || null, error: {message: 'nej'}})); } }
const vila = ms => new Promise(r => setTimeout(r, ms));
const ha = kontakt('https://x.test', 'hemlig', {klar: () => klara++, andrad: i => andrat.push(i), lage: l => lage.push(l)}, WS);
await vila(50); assert.equal(klara, 1); assert.deepEqual(lage, ['ansluter', 'pa']); assert.equal(skickat[0].access_token, 'hemlig');
sock.ta({type: 'event', event: {data: {entity_id: 'light.tak1', new_state: {entity_id: 'light.tak1', state: 'off', attributes: {}}}}}); assert.deepEqual(andrat, ['light.tak1']); assert.equal(ha.reg.states['light.tak1'].state, 'off');
await ha.styr('light', 'turn_on', {entity_id: ['light.tak1']}); await assert.rejects(ha.styr('light', 'turn_off', {entity_id: 'light.tak1'}), /nej/);
const n = skickat.length;
for (const x of [['lock', 'unlock', {entity_id: 'lock.dorr'}], ['light', 'turn_on', {entity_id: ['light.tak1', 'lock.dorr']}], ['light', 'turn_on', {}], ['homeassistant', 'turn_on', {entity_id: 'light.tak1'}], ['media_player', 'play_media', {entity_id: 'media_player.tv'}]]) await assert.rejects(ha.styr(...x), /inte att styra/);
assert.equal(skickat.length, n); sock.onclose(); assert.equal(lage.at(-1), 'borta'); await vila(1100); assert.equal(klara, 2); ha.stang();
console.log('Allt klart: kopplingen till Home Assistant');
