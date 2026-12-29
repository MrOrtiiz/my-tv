"""Packar inredningsbilderna (lager.py … tom, inred.py) till tv/hem3d/inred/ och skriver tv/hem3d/inred-data.js. Kör sist, efter narbild.py."""
import json, os, re, sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from shapely.geometry import Polygon
DEL = sys.argv[1:]   # hus, mobler (inget = allt)
P3 = '/home/user/pad3/'; sys.argv = ['plan']; src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plan.py')).read()
ns = {}; exec(src[:src.index('D=json.load')], ns); q, W, H, R = ns['q'], ns['W'], ns['H'], ns['R']; UT = R + 'hem3d/inred/'; os.makedirs(UT, exist_ok=True)
D = json.load(open(P3 + 'scen.json')); K = json.load(open(P3 + 'mobler/katalog.json')); js = open(R + 'hem3d.js').read()
RUTA = {m[0]: [int(v) for v in m[1].split(', ')] for m in re.findall(r'\n    (\w+): \{.*?n: \[([^\]]*)\]', js)}
def spara(i, n, **k): i.save(UT + n, **k)
LJ = {}; namn = json.load(open(P3 + 'mobler/hus-z.json'))
def hus():
    # De tomma rummen
    z = Image.open(P3 + 'mobler/hus-z.png'); Z, G, _ = z.split(); namn = json.load(open(P3 + 'mobler/hus-z.json')); g = np.asarray(G).copy(); za = np.asarray(Z)
    golv = Image.new('L', z.size); dr = ImageDraw.Draw(golv)
    for y in D['golv']:
        if y['a']: dr.polygon([tuple(2 * v for v in q(*p)) for p in Polygon(y['p']).buffer(.02, join_style=2).exterior.coords], fill=101 + namn.index(y['a']))
    gg = np.asarray(golv); g[(g == 0) & (za <= 1)] = gg[(g == 0) & (za <= 1)]
    zz = Image.merge('RGB', [Z, Image.fromarray(g), Image.new('L', z.size)])
    spara(zz.resize((W, H), Image.NEAREST), 'z.png', optimize=True)
    las = lambda n: Image.open(P3 + 'lager-2x-tom/' + n + '.png').convert('RGBA').resize((W * 2, H * 2), Image.LANCZOS)
    for fil, k in (('dag', 'd'), ('bas', 'k')):
        if not os.path.exists(P3 + 'lager-2x-tom/' + fil + '.png'): print('saknas', fil); continue
        b = las(fil); spara(b.resize((W, H), Image.LANCZOS), 'tom-' + k + '.webp', quality=84, method=4)
        for r, (x, y, w, h) in RUTA.items(): spara(b.crop((x * 2, y * 2, (x + w) * 2, (y + h) * 2)), 'tom-%s-%s.webp' % (r, k), quality=82, method=4)
    for r, (x, y, w, h) in RUTA.items(): spara(zz.crop((x * 2, y * 2, (x + w) * 2, (y + h) * 2)), 'z-%s.png' % r, optimize=True)
    # Lampornas ljus i tomma rum
    las1 = lambda n: Image.open(P3 + 'lager-tom/' + n + '.png').convert('RGBA').resize((W, H), Image.LANCZOS)
    if os.path.exists(P3 + 'lager-tom/bas.png'):
        b = np.asarray(las1('bas')).astype(float); al = b[..., 3:] / 255
        for n in list(RUTA) + ['tv']:
            if not os.path.exists(P3 + 'lager-tom/%s.png' % n): print('saknas ljus', n); continue
            f = np.clip((np.asarray(las1(n)).astype(float)[..., :3] - b[..., :3]) * al - 3, 0, 255); ys, xs = np.where(np.asarray(Image.fromarray(f.max(-1).astype('uint8')).filter(ImageFilter.GaussianBlur(3))) > 5)
            x0, x1, y0, y1 = int(xs.min()) // 2 * 2, int(xs.max()) + 2, int(ys.min()) // 2 * 2, int(ys.max()) + 2
            spara(Image.fromarray(f[y0:y1, x0:x1].astype('uint8')), 'l-%s.webp' % n, quality=76, method=4); LJ[n] = [x0, y0, x1 - x0, y1 - y0]
    json.dump(LJ, open(P3 + 'ljus.json', 'w'))
# Möblerna: vridningarna bredvid varandra i en remsa. Hoppar över det som redan är packat ur samma bilder.
def mobel(i):
    if not os.path.exists(P3 + 'mobler/%s.json' % i): return
    info = json.load(open(P3 + 'mobler/%s.json' % i)); hm = max(r[3] for r in info); wt = sum(r[2] for r in info); n = len(info)
    zf = [P3 + 'mobler/%s-z-%d.png' % (i, t) for t in range(n)]
    gammal = lambda ut, kallor: not os.path.exists(UT + ut) or os.path.getmtime(UT + ut) < max(os.path.getmtime(f) for f in kallor)
    for k in 'dk':
        kf = [P3 + 'mobler/%s-%s-%d.png' % (i, k, t) for t in range(n)]
        if not all(os.path.exists(f) for f in kf) or not gammal('%s-%s.webp' % (i, k), kf): continue
        rem = Image.new('RGBA', (wt, hm)); x = 0
        for t, r in enumerate(info):
            a = np.asarray(Image.open(kf[t]).convert('RGBA')).copy(); sk = np.asarray(Image.open(zf[t])) == 255
            al = a[..., 3].astype(float); al[sk] = np.clip((al[sk] - 16) * 255 / 239, 0, 255); a[..., 3] = al; rem.paste(Image.fromarray(a), (x, 0)); x += r[2]
        spara(rem, '%s-%s.webp' % (i, k), quality=82, method=4)
    if gammal(i + '-z.png', zf):
        rz = Image.new('L', (wt, hm), 255); x = 0
        for t, r in enumerate(info): rz.paste(Image.open(zf[t]), (x, 0)); x += r[2]
        spara(rz, i + '-z.png', optimize=True)
from concurrent.futures import ThreadPoolExecutor
if not DEL or 'mobler' in DEL:
    with ThreadPoolExecutor(4) as ex_: list(ex_.map(mobel, K['k']))
if not DEL or 'hus' in DEL: hus()
if os.path.exists(P3 + 'ljus.json'): LJ = json.load(open(P3 + 'ljus.json'))
M = {i: {'n': v[0], 'g': v[1], 'b': v[2], 'd': v[3], 'h': v[4], 'k': v[5], 'r': json.load(open(P3 + 'mobler/%s.json' % i))} for i, v in K['k'].items() if os.path.exists(P3 + 'mobler/%s.json' % i)}
o, ex, ey, ez = q(0, 0), q(1, 0), q(0, 1), q(0, 0, 1); rund = lambda v: [round(x, 4) for x in v]
data = {'q': [rund(o), rund((ex[0] - o[0], ex[1] - o[1])), rund((ey[0] - o[0], ey[1] - o[1])), round(ez[1] - o[1], 4)], 'rum': namn, 'golv': {y['a']: [[round(c, 3) for c in p] for p in y['p']] for y in D['golv'] if y['a']}, 'ljus': LJ, 'start': [s for s in K['start'] if s[1] in M], 'mobler': M}
open(R + 'hem3d/inred-data.js', 'w').write('/* Skapas av tools/hem3d/packa.py, ändra inte för hand. */\nwindow.HEM3D_INRED = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(len(M), 'möbler', sum(os.path.getsize(UT + f) for f in os.listdir(UT)) // 1024, 'kB')
