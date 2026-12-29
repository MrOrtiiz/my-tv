"""Möblerna var för sig till inredningsläget (hem3d.js): varje möbel i fyra vridningar, dag och natt, med skugga, plus höjden i varje bildpunkt.
Kameran är rak (ortografisk), så en möbel ser likadan ut var den än står: den klistras bara in på rätt plats, och höjden avgör vad som döljs.
  python inred.py dag|kvall [nyckel,nyckel]   bilderna → /home/user/pad3/mobler/<id>-<d|k>-<vridning>.png (+ <id>.json, <id>-z-<vridning>.png i dag)
  python inred.py golv                        höjd och rum för de tomma rummen → /home/user/pad3/mobler/hus-z.png"""
import sys, os, json, math
LAGE = sys.argv[1]; BARA = sys.argv[2].split(',') if len(sys.argv) > 2 else None
HAR = os.path.dirname(os.path.abspath(__file__)); UT = '/home/user/pad3/mobler/'; os.makedirs(UT, exist_ok=True)
sys.argv = ['lager.py', 'dag' if LAGE != 'kvall' else 'kvall', '2', 'tom']
src = open(os.path.join(HAR, 'lager.py')).read()
exec(compile(src[:src.index("LM={'vardagsrum'")] if LAGE != 'golv' else src[:src.index("LM={'vardagsrum'")], 'lager.py', 'exec'))
import numpy as np
from PIL import Image
AZ, EL, PPM = math.radians(-52), math.radians(50), 1380 / 21 * 2
f = Vector((-math.cos(AZ) * math.cos(EL), -math.sin(AZ) * math.cos(EL), -math.sin(EL)))
ho = Vector((f[1], -f[0], 0)).normalized(); upp = ho.cross(f)
def scr(x, y, z): v = Vector((x, -y, z)); return v.dot(ho) * PPM, -v.dot(upp) * PPM
def stralar(w, h, x0, y0, visa):
    """Höjden (cm, 0–254) i varje bildpunkt; 255 = inget. x0, y0 = bildens hörn i skärmkoordinater."""
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); Z = np.full((h, w), 255, np.uint8); T = np.zeros((h, w), np.uint8); d = Vector(f)
    for j in range(h):
        bas = ho * ((x0 + .5) / PPM) - upp * ((y0 + j + .5) / PPM) - d * 60
        for i in range(w):
            ok, p, n, ix, ob, _ = S.ray_cast(dg, bas + ho * (i / PPM), d)
            if ok: Z[j, i], T[j, i] = visa(p, n, ob, ix)
    return Z, T
if LAGE == 'golv':
    from shapely.geometry import Point
    from shapely.prepared import prep
    for o in list(C.objects):
        if o.type == 'MESH' and o.data.materials and o.data.materials[0].name == 'glas': bpy.data.objects.remove(o)
    ytor = [(g['a'], prep(Polygon(g['p']).buffer(.03))) for g in D['golv'] if g['a']]; namn = [a for a, _ in ytor]
    def visa(p, n, ob, ix):
        r = 0
        if ob.data.materials[0].name == 'vagg' and abs(n[2]) < .3:
            q = Point(p[0] + n[0] * .12, -(p[1] + n[1] * .12))
            for k, (a, y) in enumerate(ytor):
                if y.contains(q): r = k + 1; break
        return max(0, min(254, round(p[2] * 100))), r
    mx, my = scr(cx, -cy, .3); W2, H2 = 2760, 2272
    Z, T = stralar(W2, H2, mx - W2 / 2, my - H2 / 2, visa)
    Image.merge('RGB', [Image.fromarray(Z), Image.fromarray(T), Image.fromarray(np.zeros_like(Z))]).save(UT + 'hus-z.png'); json.dump(namn, open(UT + 'hus-z.json', 'w')); print('KLAR golv', namn); sys.exit()

# Allt utom solen, himlen och kameran bort; ett golv som bara tar emot skuggor
for o in list(C.objects):
    if o.type == 'MESH' or (o.type == 'LIGHT' and o.data.type != 'SUN'): bpy.data.objects.remove(o)
golv = prism([(-6, -6), (6, -6), (6, 6), (-6, 6)], -.05, 0, mat('fangare', '#C9B090', .9)); golv.is_shadow_catcher = True
def tyg(n, c): return mat('t' + n, c, .95, bump=200)
TY = {'beige': (tyg('beige', '#B9AFA2'), tyg('beige2', '#CFC6B9')), 'gra': (tyg('gra', '#5E656C'), tyg('gra2', '#767D84')), 'bla': (tyg('bla', '#2F4F6C'), tyg('bla2', '#3F6484')),
      'ockra': (tyg('ockra', '#B9852F'), tyg('ockra2', '#CE9A42')), 'vit': (tyg('vit', '#E4E0D8'), tyg('vit2', '#F1EEE8'))}
TR = {'ek': EK, 'vit': LUCKA, 'svart': mat('svartek', '#22262A', .5), 'valnot': EKM}
def nolla(b=1, d=1): return M({'yaw': VRID, 'z0': 0, 'c': [0, 0], 'b': b, 'd': d})
def soffa(b, d, farg, platser, horn=0):
    global TYG, TYG2
    o = nolla(); A, B = TY[farg]; rg, arm = .24, .18
    o.box(0, 0, b - .03, d - .03, .06, .3, A, .05, 5); o.box(0, -d / 2 + rg / 2, b - .01, rg, .2, .76, A, .09, 6)
    for s in (-1, 1): o.box(s * (b / 2 - arm / 2), 0, arm, d, .1, .58, A, .08, 6)
    w = (b - 2 * arm) / platser
    for i in range(platser):
        x = -b / 2 + arm + w * (i + .5); o.box(x, rg / 2, w - .015, d - rg - .02, .28, .46, B, .06, 6); o.box(x, -d / 2 + rg + .09, w - .05, .18, .43, .76, B, .08, 6)
    if horn:
        x = b / 2 - w / 2 - arm * .5; o.box(x, d / 2 + horn / 2 - .02, w + arm, horn, .06, .3, A, .05, 5); o.box(x, d / 2 + horn / 2 - .05, w + arm - .02, horn + .04, .28, .46, B, .06, 6)
def sang(b, d, farg, ram):
    o = nolla(); t = TY[farg][0]; o.box(0, 0, b, d, .06, .3, TR[ram], .02); o.box(0, .02, b - .06, d - .08, .3, .5, SANG, .06, 5); o.box(0, -d / 2 + .05, b + .04, .1, 0, .95, TR[ram], .03)
    for i in range(2 if b > 1.25 else 1): o.box((i * 2 - 1) * b / 4 if b > 1.25 else 0, -d / 2 + .34, (b / 2 if b > 1.25 else b) - .14, .4, .5, .64, SANG, .065, 6)
    o.box(0, d * .13, b + .03, d * .66, .42, .57, t, .06, 5); o.box(0, -d * .17, b + .03, .24, .53, .6, SANG, .03, 4)
def bord(b, d, h, tr):
    o = nolla(); o.box(0, 0, b, d, h - .045, h, TR[tr], .012)
    for x in (-1, 1):
        for y in (-1, 1): o.box(x * (b / 2 - .08), y * (d / 2 - .08), .06, .06, 0, h - .04, EKM if tr == 'ek' else TR[tr], .008)
def runt(r, h, m): o = nolla(); o.cyl(0, 0, r, h - .04, h, m, .012); o.cyl(0, 0, .05, .02, h - .04, GRAF); o.cyl(0, 0, r * .55, 0, .02, GRAF)
def skriv(): bord(1.4, .7, .74, 'ek'); o = nolla(); o.box(0, -.16, .62, .03, .84, 1.2, SVART, .008); o.box(0, -.16, .05, .05, .74, .86, GRAF); o.box(0, .1, .44, .15, .74, .755, GRAF)
def stol(tr):
    o = nolla()
    for x in (-1, 1):
        for y in (-1, 1): o.cyl(x * .17, y * .17, .018, 0, .43, TR[tr] if tr != 'ek' else EKM, 0, n=12)
    o.box(0, .02, .43, .44, .41, .49, TY['beige'][1] if tr == 'ek' else TY['gra'][0], .03, 5); o.box(0, -.21, .42, .05, .5, .84, TR[tr], .025, 5)
def skap(b, d, h, tr, rader=1, ben=0):
    o = nolla(); o.box(0, 0, b, d, .05 + ben, h, TR[tr], .006); n = max(1, round(b / .55)); hh = (h - .08 - ben) / rader
    if ben: [o.box(x * (b / 2 - .08), y * (d / 2 - .06), .04, .04, 0, .06 + ben, EKM, .004) for x in (-1, 1) for y in (-1, 1)]
    for i in range(n):
        for j in range(rader): o.box(-b / 2 + b / n * (i + .5), d / 2 + .006, b / n - .014, .018, .065 + ben + hh * j, .05 + ben + hh * (j + 1), TR[tr], .004)
def bokhylla():
    o = nolla(); b, d, h = .9, .32, 1.3
    o.box(0, -d / 2 + .014, b - .046, .02, 0, h - .006, EK, .002)
    for x in (-1, 1): o.box(x * (b / 2 - .012), 0, .024, d, 0, h, EK, .003)
    for z in (.04, .45, .86, h - .016): o.box(0, .004, b - .046, d - .012, z - .012, z + .012, EK, .003)
    F = [BLA, GULD, GRAF, VIT, TACK]
    for z in (.052, .462, .872):
        x = -b / 2 + .05
        while x < b / 2 - .1: w = random.uniform(.025, .05); o.box(x + w / 2, .0, w, d * .68, z, z + random.uniform(.2, .31), random.choice(F), .002); x += w + (.12 if random.random() < .12 else .003)
def tvbank(): skap(1.8, .4, .45, 'ek', 1); o = nolla(); o.box(0, -.02, 1.35, .04, .5, 1.27, SVART, .01); o.box(0, -.02, .4, .16, .45, .5, GRAF, .005)
def matta(b, d, c, kant=None): o = nolla(); o.box(0, 0, b, d, .001, .012, mat('m' + c, c, 1, bump=160), .005)
def rundmatta(r, c): o = nolla(); o.cyl(0, 0, r, .001, .012, mat('m' + c, c, 1, bump=160), .005)
def lampa(): m = nolla(); m.cyl(0, 0, .14, 0, .02, GRAF); m.cyl(0, 0, .012, .02, 1.2, GRAF, 0, n=12); m.cyl(0, 0, .17, 1.2, 1.5, mat('skarm', '#F3E3CB', .8), .01)
def scenmobel(m): furn(dict(m, c=[0, 0], yaw=VRID))
# id: (namn, grupp, bredd, djup, höjd, typ i Huset, antal vridningar, bygg)
K = {}
def ny(i, namn, grupp, b, d, h, kat, vr, f): K[i] = (namn, grupp, b, d, h, kat, vr, f)
# Yuris egna möbler, byggda efter hans bilder och mått (gruppen "Mina möbler" står först)
def yuri_skank():   # 120 x 41,4 x 74 cm: en hög lucka till vänster, två lådor till höger (den nedre högre), ljus ek i breda stavar, ben 10 cm
    o = nolla(); T = [mat('ljusek%d' % i, c, .55) for i, c in enumerate(('#AFA18A', '#978870', '#BDB09A', '#A3947C', '#B5A78F'))]; b, d, h, ben = 1.2, .414, .74, .1
    o.box(0, -.01, b, d - .02, ben, h, T[2], .003)
    for x in (-1, 1):
        for y in (-1, 1): o.box(x * (b / 2 - .035), y * (d / 2 - .045), .045, .045, 0, ben, T[0], .003)
    o.box(0, .08, .04, .04, 0, ben, GRAF, .003)
    def front(x0, x1, z0, z1, k):
        n = max(1, round((x1 - x0) / .1)); w = (x1 - x0) / n
        for i in range(n): o.box(x0 + w * (i + .5), d / 2 - .009, w, .018, z0, z1, T[(k + i * 3) % 5], 0)
    m = .004; z = ben + (h - ben) * .59
    o.box(0, d / 2 - .019, b - .01, .004, ben + .004, h - .02, GRAF, 0)   # mörk springa mellan fronterna
    front(-b / 2 + .002, -m, ben + .002, h - .018, 0); front(m, b / 2 - .002, ben + .002, z - m, 2); front(m, b / 2 - .002, z + m, h - .018, 2)
ny('yuri-skank', 'Skänk, ljus ek', 'Mina möbler', 1.2, .414, .74, 'storage', 4, yuri_skank)
for f_, n_ in (('beige', 'beige'), ('gra', 'grå'), ('bla', 'blå')):
    ny('soffa3-' + f_, 'Soffa, 3 platser, ' + n_, 'Soffor', 2.3, .95, .8, 'sofa', 4, lambda f_=f_: soffa(2.3, .95, f_, 3))
for f_, n_ in (('beige', 'beige'), ('gra', 'grå')):
    ny('soffa2-' + f_, 'Soffa, 2 platser, ' + n_, 'Soffor', 1.7, .9, .8, 'sofa', 4, lambda f_=f_: soffa(1.7, .9, f_, 2))
    ny('divan-' + f_, 'Divansoffa, ' + n_, 'Soffor', 2.6, 1.7, .8, 'sofa', 4, lambda f_=f_: divan_(f_))
def divan_(f_):   # mitten i hela möbelns mitt
    global nolla; gammal = nolla
    def flyttad(b=1, d=1): m = gammal(); m.c = m.pt(0, -.375); return m
    nolla = flyttad; soffa(2.6, .95, f_, 3, .75); nolla = gammal
for f_, n_ in (('beige', 'beige'), ('ockra', 'ockra'), ('bla', 'blå')): ny('fatolj-' + f_, 'Fåtölj, ' + n_, 'Soffor', .85, .85, .8, 'sofa', 4, lambda f_=f_: soffa(.85, .85, f_, 1))
for f_, n_ in (('vit', 'vit'), ('bla', 'blå')): ny('dubbel-' + f_, 'Dubbelsäng, ' + n_, 'Sängar', 1.8, 2.1, .6, 'bed', 4, lambda f_=f_: sang(1.8, 2.1, f_, 'ek'))
ny('dubbel-gra', 'Säng 140, grå', 'Sängar', 1.4, 2.1, .6, 'bed', 4, lambda: sang(1.4, 2.1, 'gra', 'svart'))
for f_, n_ in (('vit', 'vit'), ('ockra', 'ockra')): ny('enkel-' + f_, 'Enkelsäng, ' + n_, 'Sängar', .95, 2.05, .6, 'bed', 4, lambda f_=f_: sang(.95, 2.05, f_, 'vit' if f_ == 'vit' else 'ek'))
ny('matbord-ek', 'Matbord, ek', 'Bord', 1.8, .9, .75, 'table', 2, lambda: bord(1.8, .9, .75, 'ek')); ny('matbord-svart', 'Långt matbord, svart', 'Bord', 2.4, 1, .75, 'table', 2, lambda: bord(2.4, 1, .75, 'svart'))
ny('runt-ek', 'Runt matbord, ek', 'Bord', 1.2, 1.2, .75, 'table', 1, lambda: runt(.6, .75, EK)); ny('soffbord-rund', 'Runt soffbord, sten', 'Bord', .9, .9, .42, 'table', 1, lambda: runt(.45, .42, STEN))
ny('soffbord-ek', 'Soffbord, ek', 'Bord', 1.2, .6, .42, 'table', 2, lambda: bord(1.2, .6, .42, 'ek')); ny('skrivbord', 'Skrivbord med skärm', 'Bord', 1.4, .7, .75, 'table', 4, skriv)
ny('sangbord', 'Sängbord', 'Bord', .45, .4, .5, 'storage', 4, lambda: skap(.45, .4, .5, 'ek', 2, .12))
ny('stol-ek', 'Stol, ek', 'Stolar', .45, .5, .85, 'chair', 4, lambda: stol('ek')); ny('stol-svart', 'Stol, svart', 'Stolar', .45, .5, .85, 'chair', 4, lambda: stol('svart'))
ny('bokhylla', 'Bokhylla', 'Förvaring', .9, .32, 1.3, 'storage', 4, bokhylla); ny('byra-vit', 'Byrå, vit', 'Förvaring', .9, .48, .9, 'storage', 4, lambda: skap(.9, .48, .9, 'vit', 4)); ny('byra-ek', 'Byrå, ek', 'Förvaring', .9, .48, .9, 'storage', 4, lambda: skap(.9, .48, .9, 'ek', 4))
ny('skank', 'Skänk, ek', 'Förvaring', 1.6, .42, .75, 'storage', 4, lambda: skap(1.6, .42, .75, 'ek', 1, .14)); ny('garderob', 'Garderob, vit', 'Förvaring', 1.5, .6, 1.3, 'storage', 4, lambda: skap(1.5, .6, 1.3, 'vit')); ny('tvbank', 'Tv-bänk med tv', 'Förvaring', 1.8, .4, .45, 'television', 4, tvbank)
for i_, n_, c_ in (('beige', 'beige', '#D5C9B6'), ('bla', 'blå', '#3C5A76'), ('gra', 'grå', '#8D9397'), ('ockra', 'ockra', '#C08F3E')): ny('matta-' + i_, 'Matta, ' + n_, 'Mattor och annat', 2.0, 3.0, .01, 'rug', 2, lambda c_=c_: matta(2, 3, c_))
ny('matta-rund', 'Rund matta', 'Mattor och annat', 2.0, 2.0, .01, 'rug', 1, lambda: rundmatta(1, '#CFC2AD')); ny('gangmatta', 'Gångmatta', 'Mattor och annat', .8, 2.6, .01, 'rug', 2, lambda: matta(.8, 2.6, '#6F7F8C'))
ny('vaxt', 'Stor växt', 'Mattor och annat', .7, .7, 1.2, 'plant', 1, lambda: plant(0, 0, 1.1)); ny('vaxt-liten', 'Liten växt', 'Mattor och annat', .4, .4, .6, 'plant', 1, lambda: plant(0, 0, .6)); ny('golvlampa', 'Golvlampa', 'Mattor och annat', .35, .35, 1.5, 'lamp', 1, lampa)
# Det som står i lägenheten i dag (scen.json + mattor, växter och lampor ur lager.py): lika möbler delar bild
START = []; SC = json.load(open('/home/user/pad3/scen.json')); sedda = {}
for m in SC['mobler']:
    if fast(m) or m['z0'] >= 1.2 or (m['kat'] == 'storage' and m['d'] < .05): continue
    fri = m['rum'] in ('vardagsrum',) or m['kat'] == 'bed'; nyc = json.dumps([m['kat'], m['b'], m['d'], m['z0'], m['z1'], m['rum'] if m['kat'] != 'chair' else m['rum'] in ('kok', 'balkong'), m['nyckel'] if m['nyckel'] == 'vardagsrum:4' else ''])
    if nyc not in sedda:
        sedda[nyc] = 'h-' + m['nyckel'].replace(':', '-'); N_ = {'bed': 'Säng', 'sofa': 'Soffa' if m['b'] > 1.2 else 'Fåtölj', 'chair': 'Stol', 'table': 'Bord', 'storage': 'Förvaring', 'television': 'Tv'}
        ny(sedda[nyc], N_[m['kat']], '', m['b'], m['d'], m['z1'], m['kat'], 4, lambda m=m: scenmobel(m))
    START.append([m['nyckel'], sedda[nyc], round(m['c'][0], 3), round(m['c'][1], 3), round(m['yaw'] / 90) * 90 % 360])
rn = 0
for x0, y0, x1, y1, c_ in ((1.05, 9.75, 3.75, 12.2, '#D5C9B6'), (1.7, 7.0, 4.1, 8.7, '#3C5A76'), (1.5, 3.5, 4.2, 5.1, '#D5C9B6'), (6.0, 13.2, 7.6, 15.2, '#3C5A76'), (9.2, 13.5, 10.6, 15.2, '#D5C9B6'), (1.2, 13.4, 2.6, 14.5, '#3C5A76'), (5.6, 9.0, 6.4, 11.6, '#D5C9B6')):
    b, d = round(x1 - x0, 2), round(y1 - y0, 2); ny('h-matta-%d' % rn, 'Matta', '', b, d, .01, 'rug', 2, lambda b=b, d=d, c_=c_: matta(b, d, c_)); START.append(['matta:%d' % rn, 'h-matta-%d' % rn, (x0 + x1) / 2, (y0 + y1) / 2, 0]); rn += 1
for i, (x, y, h) in enumerate(((.8, 12.35, 1.25), (4.45, 12.35, 1.0), (1.2, .75, .9), (4.2, .75, 1.0), (1.25, 5.8, 1.1), (3.2, 15.8, .8), (11.5, 15.8, 1.0))): START.append(['vaxt:%d' % i, 'vaxt' if h > .85 else 'vaxt-liten', x, y, 0])
START += [['lampa:0', 'golvlampa', .75, 9.6, 0], ['lampa:1', 'golvlampa', 4.35, 6.75, 0]]
R.engine = 'CYCLES'; S.cycles.samples = 40; S.cycles.use_denoising = True; S.cycles.max_bounces = 6; S.cycles.sample_clamp_indirect = 4; R.film_transparent = True
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = .35 if LAGE == 'dag' else .6; R.image_settings.file_format = 'PNG'; R.image_settings.color_mode = 'RGBA'
SOL = [(v.x / -v.z, v.y / -v.z) for v in [o.matrix_world.to_3x3() @ Vector((0, 0, -1)) for o in C.objects if o.type == 'LIGHT']] + [(0, 0)]
for a_, b_ in ((38, -28), (35, -30)):
    from mathutils import Euler
    v = Euler((math.radians(a_), math.radians(b_), 0)).to_matrix() @ Vector((0, 0, -1)); SOL.append((v.x / -v.z, v.y / -v.z))
KEEP = set(C.objects); q_ = lambda p: scr(p[0], -p[1], p[2])
if LAGE == 'dag': json.dump({'start': START, 'k': {i: v[:7] for i, v in K.items()}}, open(UT + 'katalog.json', 'w'), ensure_ascii=False)
if BARA != ['lista']:
    for i, v in K.items():
        if BARA and i not in BARA: continue
        info = []
        for t in range(v[6]):
            VRID = t * 90; random.seed(4)
            for o in set(C.objects) - KEEP: bpy.data.objects.remove(o)
            v[7](); bpy.context.view_layer.update()
            pk = [o.matrix_world @ Vector(c) for o in set(C.objects) - KEEP for c in o.bound_box]
            if not pk: continue
            sk = [Vector((p[0] + s[0] * max(0, p[2]), p[1] + s[1] * max(0, p[2]), 0)) for p in pk for s in SOL]   # plats för skuggan
            xy = [q_(p) for p in pk + sk]; x0, x1, y0, y1 = math.floor(min(p[0] for p in xy)) - 8, math.ceil(max(p[0] for p in xy)) + 8, math.floor(min(p[1] for p in xy)) - 8, math.ceil(max(p[1] for p in xy)) + 8
            w, h = x1 - x0, y1 - y0; R.resolution_x, R.resolution_y = w, h; cam.type = 'ORTHO'; cam.ortho_scale = max(w, h) / PPM
            mitt = ho * ((x0 + x1) / 2 / PPM) - upp * ((y0 + y1) / 2 / PPM); look(mitt - f * 30, mitt)
            fil = UT + '%s-%s-%d.png' % (i, 'd' if LAGE == 'dag' else 'k', t); R.filepath = fil; bpy.ops.render.render(write_still=True); info.append([x0, y0, w, h])
            if LAGE == 'dag':
                Z, _ = stralar(w, h, x0, y0, lambda p, n, ob, ix: (255, 0) if ob.name == golv.name else (max(1, min(254, round(p[2] * 100))), 0)); Image.fromarray(Z).save(UT + '%s-z-%d.png' % (i, t))
        if LAGE == 'dag': json.dump(info, open(UT + i + '.json', 'w'))
        print('KLAR', i, info[0][2:], flush=True)
