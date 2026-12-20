// ORTI 3.0 på kommandoraden: kontrollerar statuskällan och skriver samma korta svar som hjärnan visar.
//   node tools/orti3/status.mjs            (läser webb/orti3-status.json)
//   node tools/orti3/status.mjs --json     (beräknat läge som JSON, för ChatGPT/Codex eller andra verktyg)
//   node tools/orti3/status.mjs fil.json   (en annan fil, till exempel ett förslag före commit)
import {createRequire} from 'module';
import {readFileSync} from 'fs';
import {fileURLToPath} from 'url';
import path from 'path';
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const O3 = require(path.join(here, '../../webb/neural/orti3.js'));
const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--')) || path.join(here, '../../webb/orti3-status.json');
const d = JSON.parse(readFileSync(file, 'utf8'));
const errs = O3.validate(d);
if (errs.length) { console.error('Statuskällan har fel:\n- ' + errs.join('\n- ')); process.exit(1); }
if (args.includes('--json')) {
  const c = O3.calc(d);
  const ids = l => l.map(u => u.id);
  console.log(JSON.stringify({roadmap: d.roadmap, uppdaterad: d.uppdaterad, verifierad: d.verifierad.tid, gammal: c.stale,
    viArHar: {etapp: c.current.id, namn: c.current.namn}, framstegProcent: c.progress, kvarTimmar: c.kvar, osakerhet: c.osakerhet,
    etapper: c.etapper.map(e => ({id: e.id, namn: e.namn, framstegProcent: e.progress, kvarTimmar: e.kvar, slutdatum: e.slutdatum, antal: e.cnt})),
    klara: ids(c.klara), pagar: ids(c.pagar), granskning: ids(c.granskning), blockerade: ids(c.blockerade), aterstarIOrdning: ids(c.aterstar),
    beslut: c.beslut.map(b => b.id), nastaSteg: c.nasta}, null, 2));
} else console.log(O3.summary(d));
