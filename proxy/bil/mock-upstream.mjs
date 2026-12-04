// Låtsade Peugeot- och Toyota-servrar (som de svarar enligt Stellantis Vehicles och pytoyoda). Används av test.mjs och
// av provservern (prova-lokalt.mjs) som kör den riktiga bilservern mot dem.
import assert from 'node:assert/strict';
export const state = {fuel: 62, peugeotRefresh: 'r1', toyotaStatus: 200};
export const calls = [];

const PSTATUS = () => ({
  updatedAt: '2026-12-03T22:12:00Z',
  battery: {voltage: 87},
  environment: {air: {temp: -3}},
  odometer: {mileage: 18437.4},
  kinetic: {speed: 0, moving: false},
  ignition: {type: 'Stop'},
  energies: [{type: 'Fuel', level: state.fuel, autonomy: 412, extension: {fuel: {consumptions: {total: 148447.6, instant: 0}}}}],
  doorsState: {lockedStates: ['Locked'], opening: ['Driver', 'Passenger', 'RearLeft', 'RearRight', 'Trunk'].map(n => ({identifier: n, state: 'Closed'}))},
  engines: [{extension: {thermic: {oil: {temp: 18}, coolant: {temp: 16}}}}],
  alarm: {status: {activation: 'Activated'}},
  lastPosition: {geometry: {coordinates: [17.66, 59.86, 20]}, properties: {updatedAt: '2026-12-03T22:10:00Z'}}
});
const jwt = o => 'x.' + Buffer.from(JSON.stringify(o)).toString('base64url') + '.y';

function respond(o, status, headers) { return new Response(JSON.stringify(o), {status: status || 200, headers: Object.assign({'Content-Type': 'application/json'}, headers || {})}); }

export async function fakeFetch(url, opt) {
  url = String(url); opt = opt || {};
  calls.push({url, method: opt.method || 'GET', headers: opt.headers || {}, body: opt.body});
  // Peugeot
  if (url.startsWith('https://idpcvs.peugeot.com/am/oauth2/access_token')) {
    assert.equal(opt.headers.Authorization, 'Basic ' + btoa('pid:psecret'));
    if (url.includes('grant_type=authorization_code')) {
      if (!url.includes('code=GOODCODE')) return respond({error: 'invalid_grant'}, 400);
      return respond({access_token: 'pa1', refresh_token: state.peugeotRefresh, expires_in: 3600});
    }
    if (url.includes('refresh_token=' + state.peugeotRefresh)) { state.peugeotRefresh = state.peugeotRefresh + 'x'; return respond({access_token: 'pa2', refresh_token: state.peugeotRefresh, expires_in: 3600}); }
    return respond({error: 'invalid_grant'}, 400);
  }
  if (url.startsWith('https://api.groupe-psa.com/connectedcar/v4/user/vehicles')) {
    assert.ok(url.includes('client_id=pid') && url.includes('locale=sv-SE'));
    assert.equal(opt.headers['x-introspect-realm'], 'clientsB2CPeugeot');
    if (url.includes('/status')) return respond(PSTATUS());
    if (url.includes('/trips')) return respond({_embedded: {trips: [{distance: 120, energyConsumptions: [{type: 'Fuel', consumption: 744}]}]}});
    if (url.includes('/alerts')) return respond({_embedded: {alerts: [{type: 'WasherFluidLow', active: true, start: '2026-12-01T10:00:00Z'}]}});
    return respond({_embedded: {vehicles: [{id: 'V1', vin: 'VR3PEUGEOT408', brand: 'Peugeot', label: '408 GT', links: {maintenance: {href: 'https://api.groupe-psa.com/connectedcar/v4/user/vehicles/V1/maintenance'}}}]}});
  }
  // Toyota
  if (url.startsWith('https://b2c-login.toyota-europe.com/json/')) {
    const b = JSON.parse(opt.body);
    if (!b.callbacks) return respond({authId: 'a', callbacks: [
      {type: 'NameCallback', output: [{name: 'prompt', value: 'User Name'}], input: [{name: 'IDToken1', value: ''}]},
      {type: 'PasswordCallback', output: [{name: 'prompt', value: 'Password'}], input: [{name: 'IDToken2', value: ''}]}]});
    const user = b.callbacks[0].input[0].value, pass = b.callbacks[1].input[0].value;
    if (user !== 'yuri@example.se' || pass !== 'hemligt') return respond({code: 401, reason: 'Unauthorized'}, 401);
    return respond({tokenId: 'TID'});
  }
  if (url.startsWith('https://b2c-login.toyota-europe.com/oauth2/realms/root/realms/tme/authorize')) {
    assert.equal(opt.headers.cookie, 'iPlanetDirectoryPro=TID');
    assert.equal(opt.redirect, 'manual');
    return new Response(null, {status: 302, headers: {location: 'com.toyota.oneapp:/oauth2Callback?code=TCODE&state=x'}});
  }
  if (url.startsWith('https://b2c-login.toyota-europe.com/oauth2/realms/root/realms/tme/access_token')) {
    const f = new URLSearchParams(opt.body);
    assert.ok(f.get('grant_type') === 'authorization_code' ? f.get('code') === 'TCODE' : f.get('refresh_token') === 'trefresh');
    return respond({access_token: 'ta', refresh_token: 'trefresh', id_token: jwt({uuid: 'U-1'}), expires_in: 3600});
  }
  if (url.startsWith('https://ctpa-oneapi.tceu-ctp-prd.toyotaconnectedeurope.io')) {
    const h = opt.headers, path = url.slice('https://ctpa-oneapi.tceu-ctp-prd.toyotaconnectedeurope.io'.length);
    assert.equal(h['x-api-key'], 'tkey'); assert.equal(h['x-guid'], 'U-1'); assert.match(h['x-client-ref'], /^[a-f0-9]{64}$/);
    if (path === '/v2/vehicle/guid') return respond({payload: [
      {vin: 'JTBZ4X', modelName: 'bZ4X', fuelType: 'E', nickName: '', extendedCapabilities: {evBattery: true}, remoteServiceCapabilities: {dlockUnlockCapable: true, hazardCapable: true}},
      {vin: 'JTYARIS', modelName: 'Yaris', fuelType: 'H', remoteServiceCapabilities: {dlockUnlockCapable: true}}]});
    if (path === '/v1/remote/status') return respond({payload: {returnCode: '000000'}});
    if (path === '/v3/telemetry') return respond({payload: h.vin === 'JTBZ4X'
      ? {fuelType: 'E', odometer: {value: 23000, unit: 'km'}, batteryLevel: 71, distanceToEmpty: {value: 290, unit: 'km'}, timestamp: '2026-12-03T22:00:00Z'}
      : {fuelType: 'H', odometer: {value: 54000, unit: 'km'}, fuelLevel: 40, distanceToEmpty: {value: 380, unit: 'km'}, timestamp: '2026-12-03T21:00:00Z'}});
    if (path === '/v1/location') return respond({payload: {vehicleLocation: {latitude: 59.85, longitude: 17.64, displayName: h.vin === 'JTYARIS' ? 'Last Parked' : 'Uppsala'}}});
    if (path === '/v1/vehicle/status') {
      if (state.toyotaStatus !== 200) return respond({}, state.toyotaStatus);
      return respond({payload: {overallWarningCounts: 0, doors: {driver: {lockStatus: {status: 'locked'}, openStatus: {status: 'close'}}, passenger: {lockStatus: {status: 'locked'}, openStatus: {status: 'close'}}}, windows: {driver: {status: 'close'}}}});
    }
    if (path === '/v1/vehiclehealth/status') return respond({payload: {warning: h.vin === 'JTYARIS' ? [{name: 'Low fuel', status: 'on', category: 'fuel'}, {name: 'ABS', status: 'off'}] : [], quantityOfEngOilIcon: []}});
    if (path === '/v1/vehicle/electric/status') return respond({payload: {batteryLevel: 71, evRange: {value: 290, unit: 'km'}, chargingStatus: 'none'}});
    if (path.startsWith('/v1/trips')) return respond({payload: {summary: [{year: 2026, month: 12, summary: {length: 320000, fuelConsumption: 14400}}]}});
    if (path === '/v1/global/remote/command') { assert.deepEqual(JSON.parse(opt.body), {command: 'door-lock', beepCount: 0}); return respond({status: {messages: []}}); }
    return respond({}, 404);
  }
  throw new Error('oväntat anrop ' + url);
}
export function install() { globalThis.fetch = fakeFetch; }


