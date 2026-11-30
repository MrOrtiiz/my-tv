// Gör en kamerabild (y4m) med en QR-kod: node mkqr.js "<text>" ut.y4m
const qrcode = require('/tmp/node_modules/qrcode-generator'), fs = require('fs'), { execSync } = require('child_process');
const q = qrcode(0, 'M'); q.addData(process.argv[2]); q.make();
const n = q.getModuleCount(), cell = 9, quiet = 4, side = (n + quiet * 2) * cell, W = 1280, H = 720;
const img = Buffer.alloc(W * H, 200);   // grå bakgrund, som en TV-skärm i ett rum
const ox = Math.floor((W - side) / 2), oy = Math.floor((H - side) / 2);
for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
  const r = Math.floor(y / cell) - quiet, c = Math.floor(x / cell) - quiet;
  img[(oy + y) * W + ox + x] = (r >= 0 && c >= 0 && r < n && c < n && q.isDark(r, c)) ? 15 : 250;
}
fs.writeFileSync('/tmp/qr.pgm', Buffer.concat([Buffer.from(`P5 ${W} ${H} 255\n`), img]));
execSync(`ffmpeg -loglevel error -y -loop 1 -i /tmp/qr.pgm -t 3 -r 10 -pix_fmt yuv420p ${process.argv[3]}`);
console.log('ok', n, 'moduler');
