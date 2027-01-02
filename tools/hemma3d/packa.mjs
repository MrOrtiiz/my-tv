// Packar 3D-hemmets filer för Mac minin (webb/hemma3d.js, orti-core docs/HEMMET.md). Källan är privat och läggs aldrig i repot.
//   node tools/hemma3d/packa.mjs <källa> <mål>
// Källan: hem.json och hem.bin ur Blender, ljuskartorna (*.webp) och rum.json (rummens namn, lampor och lägen).
// Mac minin lämnar bara ut bilder och json, därför blir hem.bin form.json (gzip som text).
import {mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';

const [kalla, mal] = process.argv.slice(2);
if (!kalla || !mal) { console.error('Kör: node tools/hemma3d/packa.mjs <källa> <mål>'); process.exit(1); }
mkdirSync(mal, {recursive: true}); if (readdirSync(mal).length) { console.error('Mappen är inte tom: ' + mal); process.exit(1); }
const info = {...JSON.parse(readFileSync(join(kalla, 'hem.json'))), ...JSON.parse(readFileSync(join(kalla, 'rum.json')))};
const filer = {'form.json': Buffer.from(JSON.stringify({gz: gzipSync(readFileSync(join(kalla, 'hem.bin')), {level: 9}).toString('base64')}))};
for (const n of ['farg', 'dag', 'natt', ...info.kanaler.map(k => 'l-' + k)]) filer[n + '.webp'] = readFileSync(join(kalla, n + '.webp'));
info.filer = Object.fromEntries(Object.entries(filer).map(([n, d]) => [n, d.length]));
filer['hem.json'] = Buffer.from(JSON.stringify(info));
for (const n in filer) { if (filer[n].length > 8 * 1024 * 1024) throw new Error(n + ' är större än 8 MB'); writeFileSync(join(mal, n), filer[n]); }
console.log(Object.keys(filer).length + ' filer, ' + Math.round(Object.values(filer).reduce((a, d) => a + d.length, 0) / 1e5) / 10 + ' MB');
