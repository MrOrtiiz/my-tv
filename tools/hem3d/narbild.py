"""Rummen förstorade (n-<rum>-d.webp i dagsljus, n-<rum>-k.webp på natten) i dubbel upplösning, utskurna ur lager-2x/dag.png och bas.png
(lager.py dag 2, lager.py kvall 2 bas). Fyller i PLAN[rum].n = [x, y, bredd, höjd] i tv/hem3d/hus-data.js. Kör efter plan.py."""
import json, os, re, sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops
from shapely.geometry import Polygon, MultiPoint
from shapely.ops import unary_union
sys.argv = ['plan']; src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plan.py')).read()
ns = {}; exec(src[:src.index('D=json.load')], ns); q, W, H, R = ns['q'], ns['W'], ns['H'], ns['R']
D = json.load(open('/home/user/pad3/scen.json')); VH = D['VH']; Z = 2
def las(n):
    p = '/home/user/pad3/lager-2x/' + n + '.png'
    return Image.open(p if os.path.exists(p) else '/home/user/pad3/lager/' + n + '.png').convert('RGBA').resize((W * Z, H * Z), Image.LANCZOS)
bilder = {'d': las('dag'), 'k': las('bas')}
js = open(R + 'hem3d/hus-data.js').read(); i0 = js.index('= ') + 2; hd = json.loads(js[i0:].strip().rstrip(';')); tot = 0
for g in D['golv']:
    a = g['a']
    if g.get('tomt') or not a: continue
    pts = list(Polygon(g['p']).buffer(.20, join_style=2).exterior.coords)
    ner, upp = [q(x, y, 0) for x, y in pts], [q(x, y, VH + .02) for x, y in pts]
    f = unary_union([Polygon(ner), Polygon(upp)] + [MultiPoint([ner[i], ner[i + 1], upp[i], upp[i + 1]]).convex_hull for i in range(len(pts) - 1)])
    x0, y0, x1, y1 = f.bounds; x0, y0, x1, y1 = max(0, int(x0) - 6), max(0, int(y0) - 6), min(W, int(x1) + 7), min(H, int(y1) + 7)
    m = Image.new('L', ((x1 - x0) * Z, (y1 - y0) * Z)); ImageDraw.Draw(m).polygon([((x - x0) * Z, (y - y0) * Z) for x, y in f.exterior.coords], fill=255)
    m = m.filter(ImageFilter.GaussianBlur(1.2))
    for k, b in bilder.items():
        c = b.crop((x0 * Z, y0 * Z, x1 * Z, y1 * Z)); c.putalpha(ImageChops.multiply(c.split()[3], m))
        fil = R + 'hem3d/n-%s-%s.webp' % (a, k); c.save(fil, quality=82, method=6); tot += os.path.getsize(fil)
    hd['plan'][a]['n'] = [x0, y0, x1 - x0, y1 - y0]; print(a, x1 - x0, y1 - y0)
open(R + 'hem3d/hus-data.js', 'w').write(js[:i0] + json.dumps(hd, ensure_ascii=False, separators=(',', ':')) + ';\n'); print(tot // 1024, 'kB')
