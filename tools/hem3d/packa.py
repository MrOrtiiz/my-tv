"""Packar inredningsbilderna (lager.py … tom, inred.py) till tv/hem3d/inred/ och skriver tv/hem3d/inred-data.js. Kör sist, efter narbild.py."""
import json, os, re, sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from shapely.geometry import Polygon, MultiPoint
from shapely.ops import unary_union
DEL = sys.argv[1:]   # hus, sida1–sida3, mobler (inget = allt)
P3 = '/home/user/pad3/'; sys.argv = ['plan']; src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plan.py')).read()
ns = {}; exec(src[:src.index('D=json.load')], ns); q, W, H, R = ns['q'], ns['W'], ns['H'], ns['R']; UT = R + 'hem3d/inred/'; os.makedirs(UT, exist_ok=True)
D = json.load(open(P3 + 'scen.json')); K = json.load(open(P3 + 'mobler/katalog.json')); HD = open(R + 'hem3d/hus-data.js').read(); HD = json.loads(HD[HD.index('= ') + 2:].strip().rstrip(';'))
MITT = {'hallen': (6.0, 10.9), 'kok': (6.1, 4.6), 'vardagsrum': (2.7, 11.2), 'huvudsovrum': (2.8, 7.6)}   # som i plan.py
RUTA = {a: v['n'] for a, v in HD['plan'].items() if v.get('n')}
def spara(i, n, **k): i.save(UT + n, **k)
rund = lambda v: [round(x, 4) for x in v]
def qmat(q): o, ex, ey, ez = q(0, 0), q(1, 0), q(0, 1), q(0, 0, 1); return [rund(o), rund((ex[0] - o[0], ex[1] - o[1])), rund((ey[0] - o[0], ey[1] - o[1])), round(ez[1] - o[1], 4)]
namn = json.load(open(P3 + 'mobler/hus-z.json'))
def hus(sida=0):
    """De tomma rummen från ett av fyra håll (lager.py och inred.py golv med SIDA=1..3). Returnerar {q, plan, ljus} för sidan."""
    F, E = ('s%d-' % sida, '-s%d' % sida) if sida else ('', ''); qs = ns['proj'](-52 + 90 * sida, 50, W, H, 21) if sida else q; plan = {}; ruta = dict(RUTA)
    if sida:
        for g in D['golv']:
            a = g['a']
            if g.get('tomt') or not a: continue
            pts = list(Polygon(g['p']).buffer(.20, join_style=2).exterior.coords); ner, upp = [qs(x, y, 0) for x, y in pts], [qs(x, y, D['VH'] + .02) for x, y in pts]
            f = unary_union([Polygon(ner), Polygon(upp)] + [MultiPoint([ner[i], ner[i + 1], upp[i], upp[i + 1]]).convex_hull for i in range(len(pts) - 1)])
            x0, y0, x1, y1 = f.bounds; x0, y0, x1, y1 = max(0, int(x0) - 6), max(0, int(y0) - 6), min(W, int(x1) + 7), min(H, int(y1) + 7); ruta[a] = [x0, y0, x1 - x0, y1 - y0]
            m = Image.new('L', (2 * (x1 - x0), 2 * (y1 - y0))); ImageDraw.Draw(m).polygon([(2 * (x - x0), 2 * (y - y0)) for x, y in f.exterior.coords], fill=255); v = Image.new('RGBA', m.size, (0, 0, 0, 0)); v.putalpha(m.filter(ImageFilter.GaussianBlur(1.6))); spara(v, F + 'n-%s.webp' % a, quality=60, method=6)
            c = Polygon(g['p']).centroid; c = MITT.get(a, (c.x, c.y)); plan[a] = {'p': [round(v) for p in g['p'] for v in qs(*p)], 'c': [round(v) for v in qs(*c)], 'n': ruta[a]}
    z = Image.open(P3 + 'mobler/hus-z%s.png' % E); Z, G, _ = z.split(); namn = json.load(open(P3 + 'mobler/hus-z.json')); g = np.asarray(G).copy(); za = np.asarray(Z)
    golv = Image.new('L', z.size); dr = ImageDraw.Draw(golv)
    for y in D['golv']:
        if y['a']: dr.polygon([tuple(2 * v for v in qs(*p)) for p in Polygon(y['p']).buffer(.02, join_style=2).exterior.coords], fill=101 + namn.index(y['a']))
    gg = np.asarray(golv); g[(g == 0) & (za <= 1)] = gg[(g == 0) & (za <= 1)]
    zz = Image.merge('RGB', [Z, Image.fromarray(g), Image.new('L', z.size)])
    spara(zz.resize((W, H), Image.NEAREST), F + 'z.png', optimize=True)
    spara(zz, F + 'z2.png', optimize=True)
    las = lambda n: Image.open(P3 + 'lager-2x-tom' + E + '/' + n + '.png').convert('RGBA').resize((W * 2, H * 2), Image.LANCZOS)
    for fil, k in (('dag', 'd'), ('bas', 'k')):
        if not os.path.exists(P3 + 'lager-2x-tom' + E + '/' + fil + '.png'): print('saknas', fil, sida); continue
        b = las(fil); spara(b.resize((W, H), Image.LANCZOS), F + 'tom-' + k + '.webp', quality=84, method=4)
        for r, (x, y, w, h) in ruta.items(): spara(b.crop((x * 2, y * 2, (x + w) * 2, (y + h) * 2)), F + 'tom-%s-%s.webp' % (r, k), quality=82, method=4)
        spara(b, F + 'tom2-' + k + '.webp', quality=74, method=4)   # hela lägenheten i dubbel upplösning: för rum vars väggar har flyttats
        vi = P3 + 'lager-tom-vitt' + E + '/' + fil + '.png'   # ljuset på golven (alla golv i samma grå): andra golv målas med det i hem3d.js
        if os.path.exists(vi): spara(Image.open(vi).convert('RGB').resize((W, H), Image.LANCZOS), F + 'gl-' + k + '.webp', quality=72, method=4)
    if sida and os.path.exists(P3 + 'lager-2x-tom' + E + '/dag.png'):   # husets skugga på bakgrunden, som i plan.py
        m = 100; sk = Image.new('L', (W + 2 * m, H + 2 * m)); sk.paste(las('dag').resize((W, H), Image.LANCZOS).split()[3], (m, m + 34)); sk = sk.filter(ImageFilter.GaussianBlur(26)).point(lambda v: int(v * .32))
        o = Image.new('RGBA', sk.size, (40, 66, 92, 0)); o.putalpha(sk); o.resize((o.width // 4, o.height // 4)).save(R + 'hem3d/skugga%d.webp' % sida, quality=80, method=6)
    for r, (x, y, w, h) in ruta.items(): spara(zz.crop((x * 2, y * 2, (x + w) * 2, (y + h) * 2)), F + 'z-%s.png' % r, optimize=True)
    # Lampornas ljus i tomma rum
    lj = {}; las1 = lambda n: Image.open(P3 + 'lager-tom' + E + '/' + n + '.png').convert('RGBA').resize((W, H), Image.LANCZOS)
    if os.path.exists(P3 + 'lager-tom' + E + '/bas.png'):
        b = np.asarray(las1('bas')).astype(float); al = b[..., 3:] / 255
        for n in list(ruta) + ['tv']:
            if not os.path.exists(P3 + 'lager-tom' + E + '/%s.png' % n): print('saknas ljus', n); continue
            f = np.clip((np.asarray(las1(n)).astype(float)[..., :3] - b[..., :3]) * al - 3, 0, 255); ys, xs = np.where(np.asarray(Image.fromarray(f.max(-1).astype('uint8')).filter(ImageFilter.GaussianBlur(3))) > 5)
            if not len(xs): continue   # syns inte från det här hållet
            x0, x1, y0, y1 = int(xs.min()) // 2 * 2, int(xs.max()) + 2, int(ys.min()) // 2 * 2, int(ys.max()) + 2
            spara(Image.fromarray(f[y0:y1, x0:x1].astype('uint8')), F + 'l-%s.webp' % n, quality=76, method=4); lj[n] = [x0, y0, x1 - x0, y1 - y0]
    json.dump({'q': qmat(qs), 'plan': plan, 'ljus': lj}, open(P3 + ('sida-%d.json' % sida), 'w'))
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
for i in (1, 2, 3):
    if (not DEL or 'sida%d' % i in DEL) and os.path.exists(P3 + 'lager-tom-s%d/bas.png' % i): hus(i)
SIDOR = [json.load(open(P3 + 'sida-%d.json' % i)) if os.path.exists(P3 + 'sida-%d.json' % i) else None for i in range(4)]
def lyft(i):   # hur högt över golvet möbelns undersida sitter (m): väggsaker, taklampor och det som är byggt för att stå på en skänk
    z = np.asarray(Image.open(P3 + 'mobler/%s-z-0.png' % i)); z = z[z < 255]; v = float(z.min()) if len(z) else 0
    return round(v / 100, 2) if v >= 10 else 0
M = {i: {'n': v[0], 'g': v[1], 'b': v[2], 'd': v[3], 'h': v[4], 'k': v[5], 'l': lyft(i), 'r': json.load(open(P3 + 'mobler/%s.json' % i))} for i, v in K['k'].items() if os.path.exists(P3 + 'mobler/%s.json' % i)}
# Väggarna som lådor [x0, x1, y0, y1, z0, z1, glas] (höjden som i bilderna), och de som går att flytta (Yuri 2026-12-30: "jag vill kunna flytta väggar"):
# [id, rummet på den lägre sidan, rummet på den högre, axel den flyttas längs, biten [x0, x1, y0, y1], minst, mest (m)]
def lada(l): x, y = [p[0] for p in l['p']], [p[1] for p in l['p']]; return [round(v, 3) for v in (min(x), max(x), min(y), max(y), l['z0'], 1.35 if l['z1'] > 1 else l['z1'])] + [1 if l['glas'] else 0]
VAGGAR = [l for l in map(lada, D['vaggar']) if not (7.3 < l[0] < 7.4 and 5.3 < l[2] < 5.4 or 7.9 < l[0] < 8 and 8.7 < l[2] < 8.75)]   # stolparna finns inte (lager.py)
FLYTT = [['matsal-kok', 'matsal', 'kok', 'x', [4.83, 5.01, 2.78, 6.2], -2.6, 1.4], ['kok-bad', 'kok', 'bad', 'x', [7.59, 7.71, 1.76, 4.58], -1.4, 1.2], ['sovrum1-kok', 'huvudsovrum', 'kok', 'x', [4.83, 5.01, 6.38, 8.06], -2.4, 1.4],
    ['matsal-sovrum1', 'matsal', 'huvudsovrum', 'y', [.88, 4.83, 6.2, 6.38], -2.2, 1.6], ['sovrum1-vardagsrum', 'huvudsovrum', 'vardagsrum', 'y', [.88, 4.29, 9.08, 9.26], -1.6, 2.2], ['vardagsrum-hall', 'vardagsrum', 'hallen', 'x', [4.83, 5.01, 10.52, 12.08], -2, 1.2],
    ['kok-hall', 'kok', 'hallen', 'y', [5.01, 7.59, 7.82, 8.18], -1.6, .8], ['wc-hall', 'wc', 'hallen', 'y', [7.83, 9.57, 10.46, 10.58], -.2, .8], ['hall-sovrum', 'hallen', 'sovrum', 'y', [5.01, 8.31, 12.08, 12.2], -.8, 2.2], ['hall-kimmi', 'hallen', 'kimmi', 'y', [8.44, 10.23, 12.08, 12.2], -.8, 2],
    ['sovrum-kimmi', 'sovrum', 'kimmi', 'x', [8.26, 8.49, 12.2, 16.22], -1.6, 1.6], ['vardagsrum-jewel', 'vardagsrum', 'jewel', 'y', [.46, 4.83, 12.74, 12.86], -1.8, 1.8], ['jewel-klad', 'jewel', '', 'x', [3.58, 3.69, 12.86, 16.22], -1.8, .7], ['klad-sovrum', '', 'sovrum', 'x', [4.83, 5.01, 12.86, 16.22], -.7, 1.8]]
data = {'q': qmat(q), 'rum': namn, 'golv': {y['a']: [[round(c, 3) for c in p] for p in y['p']] for y in D['golv'] if y['a']}, 'ljus': SIDOR[0]['ljus'], 'vaggar': VAGGAR, 'flytt': FLYTT, 'sidor': SIDOR[1:] if all(SIDOR) else [], 'start': [s for s in K['start'] if s[1] in M], 'mobler': M}
open(R + 'hem3d/inred-data.js', 'w').write('/* Skapas av tools/hem3d/packa.py, ändra inte för hand. */\nwindow.HEM3D_INRED = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(len(M), 'möbler', sum(os.path.getsize(UT + f) for f in os.listdir(UT)) // 1024, 'kB')
