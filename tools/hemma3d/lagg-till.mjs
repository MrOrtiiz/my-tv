// Lägger 3D-hemmets filer till lägenhetens filer på Mac minin, som en ny mapp med ny lista (orti-core docs/HEMMET.md).
//   node lagg-till.mjs <dagens mapp> <packad hemma3d-mapp> <ny mapp>
// Dagens mapp ändras aldrig. Sedan: bash ~/ORTI-server/orti-core/drift/lagg-in-hemmet.sh <ny mapp>
import {createHash} from 'node:crypto';
import {cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const [gammal, nya, mal] = process.argv.slice(2);
if (!gammal || !nya || !mal) { console.error('Kör: node lagg-till.mjs <dagens mapp> <packad hemma3d-mapp> <ny mapp>'); process.exit(1); }
if (existsSync(mal)) { console.error('Mappen finns redan: ' + mal); process.exit(1); }
const sum = d => createHash('sha256').update(d).digest('hex');
const lista = JSON.parse(readFileSync(join(gammal, 'lista.json'), 'utf8')), filer = {};
if (lista.orti !== 'hemmet/1') throw new Error('lista.json är inte en lista över hemmet');
for (const n in lista.filer) if (!n.startsWith('hemma3d/')) filer[n] = lista.filer[n];
cpSync(gammal, mal, {recursive: true}); rmSync(join(mal, 'hemma3d'), {recursive: true, force: true}); mkdirSync(join(mal, 'hemma3d'));
for (const n of readdirSync(nya).sort()) {
  if (!/^[a-z0-9][a-z0-9_-]*\.(webp|json)$/.test(n)) throw new Error('Otillåtet filnamn: ' + n);
  const d = readFileSync(join(nya, n)); writeFileSync(join(mal, 'hemma3d', n), d); filer['hemma3d/' + n] = sum(d).slice(0, 16);
}
const version = sum(JSON.stringify(filer)).slice(0, 12);
writeFileSync(join(mal, 'lista.json'), JSON.stringify({orti: 'hemmet/1', version, filer}));
console.log(Object.keys(filer).length + ' filer, version ' + version);
