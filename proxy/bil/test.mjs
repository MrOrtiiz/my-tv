// Tester för bilservern mot låtsade Peugeot- och Toyota-servrar: node --test proxy/bil/test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import worker, {_test} from './worker.js';

// MARK: - Låtsad omgivning

function kv() {
  const m = new Map();
  return {
    m,
    async get(k, t) { const v = m.get(k); return v == null ? null : t === 'json' ? JSON.parse(v) : v; },
    async put(k, v) { m.set(k, v); },
    async list({prefix}) { return {keys: [...m.keys()].filter(k => k.startsWith(prefix)).map(name => ({name})), list_complete: true}; }
  };
}
const ENV = () => ({
  BIL: kv(),
  BIL_KEY: 'a'.repeat(64),
  PEUGEOT_APP: JSON.stringify({client_id: 'pid', client_secret: 'psecret'}),
  TOYOTA_APP: JSON.stringify({api_key: 'tkey'})
});
const ID = 'b'.repeat(32), TOKEN = 'c'.repeat(64);
import {state, calls, install} from './mock-upstream.mjs';
install();

const req = (env, method, path, body) => worker.fetch(new Request('https://bil.test' + path, {
  method, headers: Object.assign({'X-Bil': TOKEN}, body ? {'Content-Type': 'application/json'} : {}), body: body ? JSON.stringify(body) : undefined}), env, {});
const j = r => r.json();

// MARK: - Testerna

test('peugeotCode tar ut koden ur det som klistras in', () => {
  assert.equal(_test.peugeotCode('ABCDEFGH12'), 'ABCDEFGH12');
  assert.equal(_test.peugeotCode('mymap://oauth2redirect/se?code=XYZ_123-abc&state=1'), 'XYZ_123-abc');
  assert.equal(_test.peugeotCode("Failed to launch 'mymap://oauth2redirect/se?code=Q1w2E3r4' because the scheme does not have a registered handler."), 'Q1w2E3r4');
  assert.equal(_test.peugeotCode('hej'), '');
});

test('Peugeots resor ger snittet (centiliter och km)', () => {
  assert.deepEqual(_test.peugeotTripAvg({_embedded: {trips: [{distance: 50, energyConsumptions: [{type: 'Fuel', consumption: 310}]}, {distance: 0.05}]}}), {snitt: 6.2, km: 50, liter: 3.1});
  assert.equal(_test.peugeotTripAvg({_embedded: {trips: [{distance: 3, energyConsumptions: [{type: 'Fuel', consumption: 20}]}]}}), null);
});

test('konto: skapas, fel nyckel nekas, okänd adress', async () => {
  const env = ENV();
  assert.equal((await j(await req(env, 'GET', '/'))).bil, 1);
  assert.equal((await req(env, 'GET', '/k/' + ID)).status, 404);
  assert.equal((await j(await req(env, 'POST', '/k/' + ID + '/konto'))).nytt, true);
  assert.equal((await req(env, 'POST', '/k/' + ID + '/konto')).status, 200);
  const bad = await worker.fetch(new Request('https://bil.test/k/' + ID, {headers: {'X-Bil': 'd'.repeat(64)}}), env, {});
  assert.equal(bad.status, 403);
  // Inget i klartext i lagringen
  assert.ok(![...env.BIL.m.values()].some(v => v.includes(TOKEN)));
});

test('Peugeot: koden byts mot token, bilen hämtas och normaliseras, refresh-token går till valvet', async () => {
  const env = ENV();
  await req(env, 'POST', '/k/' + ID + '/konto');
  const start = await j(await req(env, 'GET', '/k/' + ID + '/peugeot/start'));
  assert.match(start.url, /^https:\/\/idpcvs\.peugeot\.com\/am\/oauth2\/authorize\?client_id=pid&response_type=code&redirect_uri=mymap%3A%2F%2Foauth2redirect%2Fse/);
  const fel = await req(env, 'POST', '/k/' + ID + '/peugeot', {kod: 'BADCODE123'});
  assert.equal(fel.status, 502);
  const r = await j(await req(env, 'POST', '/k/' + ID + '/peugeot', {kod: 'mymap://oauth2redirect/se?code=GOODCODE'}));
  assert.equal(r.ok, true);
  assert.ok(r.refresh);
  const b = r.bilar[0];
  assert.equal(b.bil, 'peugeot:VR3PEUGEOT408');
  assert.equal(b.namn, 'Peugeot 408 GT');
  assert.equal(b.drivmedel, 'bensin');
  assert.deepEqual(b.bransle, {procent: 62, km: 412});
  assert.equal(b.snitt, 6.2); assert.equal(b.snittKalla, '30 dagar'); assert.equal(b.forbrukat, 1484.476); assert.equal(b.last, 'last'); assert.equal(b.batteri12, 87); assert.equal(b.olja, 18);
  assert.equal(b.pos.lat, 59.86); assert.equal(b.dorrar.length, 5);
  assert.deepEqual(b.varningar.map(v => v.namn), ['WasherFluidLow']);
  assert.equal(r.konton.peugeot.on, true); assert.equal(r.konton.peugeot.fel, '');
  // Lagringen är krypterad: VIN och position syns inte i klartext
  assert.ok(![...env.BIL.m.values()].some(v => v.includes('VR3PEUGEOT408') || v.includes('59.86')));
  // Nycklar till valvet
  const n = await j(await req(env, 'GET', '/k/' + ID + '/nycklar'));
  assert.equal(n.peugeot.refresh, r.refresh);
});

test('Toyota: inloggning, båda bilarna (bZ4X el, Yaris hybrid), kommando med PIN', async () => {
  const env = ENV();
  await req(env, 'POST', '/k/' + ID + '/konto');
  const fel = await req(env, 'POST', '/k/' + ID + '/toyota', {epost: 'yuri@example.se', losen: 'fel'});
  assert.equal(fel.status, 502);
  assert.equal((await j(await req(env, 'GET', '/k/' + ID))).konton.toyota.on, false);
  const r = await j(await req(env, 'POST', '/k/' + ID + '/toyota', {epost: 'yuri@example.se', losen: 'hemligt'}));
  assert.equal(r.ok, true);
  const bz = r.bilar.find(b => b.vin === 'JTBZ4X'), ya = r.bilar.find(b => b.vin === 'JTYARIS');
  assert.equal(bz.drivmedel, 'el'); assert.equal(bz.snitt, null); assert.equal(bz.el.procent, 71); assert.equal(bz.el.km, 290); assert.equal(bz.bransle, null);
  assert.equal(ya.drivmedel, 'hybrid'); assert.equal(ya.bransle.procent, 40); assert.equal(ya.km, 54000);
  assert.deepEqual(ya.varningar.map(w => w.namn), ['Low fuel']); assert.equal(ya.pos.plats, ''); assert.equal(bz.pos.plats, 'Uppsala');
  assert.equal(ya.snitt, 4.5); assert.deepEqual(ya.manad, {km: 320, liter: 14.4});
  assert.equal(ya.last, 'last'); assert.equal(bz.kan.las, true); assert.equal(bz.kan.blinkers, true);
  assert.ok(![...env.BIL.m.values()].some(v => v.includes('hemligt')));
  // Kommandon kräver PIN
  assert.equal((await req(env, 'POST', '/k/' + ID + '/kommando', {bil: 'toyota:JTBZ4X', kommando: 'las', pin: '1234'})).status, 400);
  assert.equal((await j(await req(env, 'POST', '/k/' + ID + '/pin', {pin: '1234'}))).ok, true);
  assert.equal((await req(env, 'POST', '/k/' + ID + '/pin', {pin: '9999', gammal: '0000'})).status, 403);
  assert.equal((await req(env, 'POST', '/k/' + ID + '/kommando', {bil: 'toyota:JTBZ4X', kommando: 'las', pin: '0000'})).status, 403);
  const ok = await j(await req(env, 'POST', '/k/' + ID + '/kommando', {bil: 'toyota:JTBZ4X', kommando: 'las', pin: '1234'}));
  assert.equal(ok.ok, true);
  assert.equal((await req(env, 'POST', '/k/' + ID + '/kommando', {bil: 'peugeot:X', kommando: 'las', pin: '1234'})).status, 400);
});

test('Toyota: status som ger 429 behåller senast kända lås och dörrar', async () => {
  const env = ENV();
  await req(env, 'POST', '/k/' + ID + '/konto');
  await req(env, 'POST', '/k/' + ID + '/toyota', {epost: 'yuri@example.se', losen: 'hemligt'});
  state.toyotaStatus = 429;
  try {
    const d = await _test.refresh(env, ID, {});
    const ya = d.bilar.find(b => b.vin === 'JTYARIS');
    assert.equal(ya.last, 'last');
    assert.equal(ya.dorrar.length, 2);
  } finally { state.toyotaStatus = 200; }
});

test('cron: tankning upptäcks när bränslet stiger, händelsen kan markeras klar', async () => {
  const env = ENV();
  await req(env, 'POST', '/k/' + ID + '/konto');
  state.fuel = 14;
  await req(env, 'POST', '/k/' + ID + '/peugeot', {kod: 'GOODCODE'});
  state.fuel = 96;
  // Ny mätning via cron (samma tidsstämpel från låtsasservern: upptäckten går på bränslenivån)
  await worker.scheduled({}, env, {});
  let v = await j(await req(env, 'GET', '/k/' + ID));
  assert.equal(v.handelser.length, 1, 'tankningen upptäcks på bränslenivån även med samma tidsstämpel');
  const h = v.handelser[0];
  assert.equal(h.typ, 'tankning'); assert.equal(h.fran, 14); assert.equal(h.till, 96); assert.equal(h.pos.lat, 59.86);
  await worker.scheduled({}, env, {});
  assert.equal((await j(await req(env, 'GET', '/k/' + ID))).handelser.length, 1, 'samma tankning räknas inte två gånger');
  v = await j(await req(env, 'POST', '/k/' + ID + '/handelse/' + h.id));
  assert.equal(v.handelser.length, 0);
  state.fuel = 62;
});

test('hämta nu: högst en gång per minut', async () => {
  const env = ENV();
  await req(env, 'POST', '/k/' + ID + '/konto');
  await req(env, 'POST', '/k/' + ID + '/peugeot', {kod: 'GOODCODE'});
  const before = calls.length;
  await req(env, 'POST', '/k/' + ID + '/hamta');
  assert.equal(calls.length, before, 'inget nytt anrop till Peugeot inom en minut');
});

test('ta bort en koppling tar bort dess bilar', async () => {
  const env = ENV();
  await req(env, 'POST', '/k/' + ID + '/konto');
  await req(env, 'POST', '/k/' + ID + '/peugeot', {kod: 'GOODCODE'});
  await req(env, 'POST', '/k/' + ID + '/toyota', {epost: 'yuri@example.se', losen: 'hemligt'});
  let v = await j(await req(env, 'GET', '/k/' + ID));
  assert.equal(v.bilar.length, 3);
  v = await j(await req(env, 'DELETE', '/k/' + ID + '/peugeot'));
  assert.equal(v.bilar.length, 2); assert.equal(v.konton.peugeot.on, false);
});

test('Peugeot: utgången inloggning syns som fel, bilen ligger kvar', async () => {
  const env = ENV();
  await req(env, 'POST', '/k/' + ID + '/konto');
  await req(env, 'POST', '/k/' + ID + '/peugeot', {kod: 'GOODCODE'});
  state.peugeotRefresh = 'nytt-som-servern-inte-har';
  const now = Date.now; Date.now = () => now() + 2 * 3600000;   // access-token har gått ut
  let d;
  try { d = await _test.refresh(env, ID, {}); } finally { Date.now = now; }
  assert.match(d.fel.peugeot, /koppla igen/);
  assert.equal(d.bilar.length, 1);
  state.peugeotRefresh = 'r1';
});
