// Gör mappen med lägenhetens filer som ska ligga på Mac minin (orti-core docs/HEMMET.md, tv/hemmet.js).
//   node tools/hem3d/hemmet.mjs <källa> <mål>
// Källan är en mapp som tv/hem3d/ (bilderna, inred/, inred-data.js, hus-data.js) med hus3d-modell.js i eller bredvid sig.
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const [kalla, mal] = process.argv.slice(2);
if (!kalla || !mal) { console.error('Kör: node tools/hem3d/hemmet.mjs <källa> <mål>'); process.exit(1); }
if (existsSync(mal) && readdirSync(mal).length) { console.error('Mappen finns redan och är inte tom: ' + mal); process.exit(1); }
const PRIVAT = /^(dag|kvall|skugga\d?|l-[a-z]+|n-[a-z]+-[dk])\.webp$/;   // samma som i tv/hemmet.js
const NAMN = /^(?:[a-z0-9][a-z0-9-]*\/)?[a-z0-9][a-z0-9_-]*\.(webp|png|json)$/;
const filer = {};
function skriv(namn, data) {
  if (!NAMN.test(namn)) throw new Error('Otillåtet filnamn: ' + namn);
  writeFileSync(join(mal, namn), data);
  filer[namn] = createHash('sha256').update(data).digest('hex').slice(0, 16);
}
function json(fil) {   // window.X = {…};
  const s = readFileSync(fil, 'utf8'), i = s.indexOf('= ') < 0 ? s.indexOf('=') + 1 : s.indexOf('=', s.indexOf('window.')) + 1;
  return JSON.stringify(JSON.parse(s.slice(i).trim().replace(/;$/, '')));
}
mkdirSync(join(mal, 'inred'), {recursive: true});
for (const f of readdirSync(kalla).sort()) if (PRIVAT.test(f)) skriv(f, readFileSync(join(kalla, f)));
for (const f of readdirSync(join(kalla, 'inred')).sort()) skriv('inred/' + f, readFileSync(join(kalla, 'inred', f)));
// Webbens Hemma i 3D (grenen webb, webb/hemma3d.js, packad med tools/hemma3d/packa.mjs) följer med om den ligger i källan
if (existsSync(join(kalla, 'hemma3d'))) { mkdirSync(join(mal, 'hemma3d')); for (const f of readdirSync(join(kalla, 'hemma3d')).sort()) skriv('hemma3d/' + f, readFileSync(join(kalla, 'hemma3d', f))); }
else console.warn('OBS: hemma3d/ saknas i källan, så Hemma i 3D på webben slutar fungera om mappen läggs in.');
skriv('hus-data.json', json(join(kalla, 'hus-data.js')));
skriv('inred-data.json', json(join(kalla, 'inred-data.js')));
skriv('hus3d-modell.json', json([join(kalla, 'hus3d-modell.js'), join(kalla, '..', 'hus3d-modell.js')].find(existsSync)));
const version = createHash('sha256').update(JSON.stringify(filer)).digest('hex').slice(0, 12);
writeFileSync(join(mal, 'lista.json'), JSON.stringify({orti: 'hemmet/1', version, filer}));
console.log(Object.keys(filer).length + ' filer, version ' + version);
