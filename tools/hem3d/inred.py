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
# Bilderna han skickade 2026-12-30
def tra(n, c1, c2): return wood(n + str(VRID), c1, c2, False, 1, math.radians(VRID))   # ådringen följer med när möbeln vrids
def snett(o, x0, z0, x1, z1, w, y0, y1, m):   # en sned balk: från (x0, z0) till (x1, z1), w bred i sidled
    v = [o.pt(x, y) + (z,) for y in (y0, y1) for x, z in ((x0 - w / 2, z0), (x0 + w / 2, z0), (x1 + w / 2, z1), (x1 - w / 2, z1))]
    me = bpy.data.meshes.new('o'); me.from_pydata([(x, -y, z) for x, y, z in v], [], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]); me.materials.append(m)
    ob = bpy.data.objects.new('o', me); C.objects.link(ob); bpy.context.view_layer.objects.active = ob
    import bmesh; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
def yuri_xbord():   # massiv skiva med levande kant, svart stålben och träben i kryss på en svart bottenplatta (måtten gissade)
    o = nolla(); t = tra('xek', '#775A3C', '#B39470'); st = mat('xstal', '#1B1C1E', .45, metal=.3); b, d, h = 2.0, 1.0, .76; N = 40
    kant = lambda x, s: d / 2 - .02 + .018 * math.sin(x * 5.1 + s) + .010 * math.sin(x * 13 + 2 * s)
    P = [o.pt(-b / 2 + b * i / N, -kant(-b / 2 + b * i / N, 1)) for i in range(N + 1)] + [o.pt(b / 2 - b * i / N, kant(b / 2 - b * i / N, 3)) for i in range(N + 1)]
    prism(P, h - .045, h, t, .008); o.box(0, 0, 1.0, .5, 0, .02, st, .003)
    snett(o, -.36, .02, .36, h - .045, .24, 0, .19, st); snett(o, .36, .02, -.36, h - .045, .15, -.19, 0, t)
def yuri_runt(ut):   # skiva 118 cm, utdragen 158 cm, pelare av ribbor med två dörrar, 76,8 cm hög
    o = nolla(); t = tra('rek', '#856440', '#B08D62'); m2 = .2 if ut else 0; r, h = .59, .768; T = [mat('ribba%d' % i, c, .55) for i, c in enumerate(('#9A7A52', '#876843', '#A6875E'))]
    P = [o.pt((m2 if math.cos(v) >= 0 else -m2) + r * math.cos(v), r * math.sin(v)) for v in [(-90 + 180 * i / 40) * math.pi / 180 for i in range(41)] + [(90 + 180 * i / 40) * math.pi / 180 + 1e-9 for i in range(41)]]
    if not ut: P = [o.pt(r * math.cos(i * math.pi / 40), r * math.sin(i * math.pi / 40)) for i in range(80)]
    prism(P, h - .018, h, t, .004)
    for x in ((-.2, .2) if ut else (0,)): o.box(x, 0, .005, 2 * r - .01, h - .002, h + .0008, EKM, 0)
    o.box(0, 0, .86 if ut else .78, .66, h - .133, h - .018, T[1], .004); o.cyl(0, 0, .3, 0, .03, T[0], .008); o.cyl(0, 0, .268, .03, h - .133, T[1], 0)
    for i in range(46): v = i * 2 * math.pi / 46; o.cyl(.27 * math.cos(v), .27 * math.sin(v), .0185, .03, h - .133, T[(i * 7) % 3], 0, n=10)
    for x in (-.03, .03): o.box(x, .3, .016, .025, .36, .5, SVART, .003)
def flata(o, x, y, b, d, z0, z1):   # flätad låda: mörkare insida och ett rutnät av band
    r, r2 = mat('rotting', '#C9B795', .8), mat('rotting2', '#8E7C5E', .9); o.box(x, y, b - .03, d - .03, z0 + .01, z1 - .01, r2, .01)
    for z in [z0 + (z1 - z0 - .022) * i / 4 for i in range(5)]:
        w = .022 if z not in (z0,) else .03
        for s in (-1, 1): o.box(x, y + s * (d / 2 - .008), b, .016, z, z + w, r, 0); o.box(x + s * (b / 2 - .008), y, .016, d, z, z + w, r, 0)
    for s in (-1, 1):
        n = max(2, round(b / .055))
        for i in range(n + 1): o.box(x - b / 2 + .01 + (b - .02) * i / n, y + s * (d / 2 - .007), .02, .016, z0, z1, r, 0)
        n = max(2, round(d / .055))
        for i in range(n + 1): o.box(x + s * (b / 2 - .007), y - d / 2 + .01 + (d - .02) * i / n, .016, .02, z0, z1, r, 0)
def yuri_utesoffa():   # tre delar längs väggen och en fram till vänster, beige dynor (måtten gissade)
    o = nolla(); e = 2.0 / 3; A, B = tyg('sand', '#B3A08E'), tyg('sand2', '#BBA997'); D = 1.35; y0 = -D / 2 + e / 2
    for x, y in ((-e, y0), (0, y0), (e, y0), (-e, y0 + D - e)):
        flata(o, x, y, e - .012, e - .012, .07, .31)
        for sx in (-1, 1):
            for sy in (-1, 1): o.box(x + sx * (e / 2 - .06), y + sy * (e / 2 - .06), .035, .035, 0, .08, SVART, .002)
        o.box(x, y, e - .01, e - .01, .31, .43, A, .035, 5)
    for x in (-e + .06, 0, e): o.box(x, -D / 2 + .08, e - (.13 if x < -.1 else .02), .15, .42, .8, B, .05, 5)
    o.box(-1 + .08, y0 + .07, .15, e - .16, .42, .8, B, .05, 5); o.box(-1 + .08, y0 + D - e, .15, e - .02, .42, .8, B, .05, 5)
def yuri_utebord():   # runt flätat bord med glasskiva (måtten gissade)
    o = nolla(); r, r2 = mat('rotting', '#C9B795', .8), mat('rotting2', '#8E7C5E', .9); R_ = .35; o.cyl(0, 0, R_ - .012, .2, .385, r2, 0)
    for z in (.19, .24, .29, .34, .378): o.cyl(0, 0, R_, z, z + .02, r, 0)
    for i in range(44): v = i * 2 * math.pi / 44; o.cyl(R_ * math.cos(v), R_ * math.sin(v), .0095, .19, .395, r, 0, n=8)
    o.cyl(0, 0, R_ - .012, .398, .406, mat('glasbord', '#DCE3DF', .08), .002)
    for v in (45, 135, 225, 315): o.cyl(.27 * math.cos(math.radians(v)), .27 * math.sin(math.radians(v)), .013, 0, .2, SVART, 0, n=12)
def yuri_vaning():   # våningssäng i tre plan av vit metall, 193 x 92 x 192 cm
    o = nolla(); v = mat('vitmetall', '#F1F2F3', .35); L, B, H = 1.93, .92, 1.92; r = .011
    def ror(x0, x1, y, z): o.box((x0 + x1) / 2, y, x1 - x0, 2 * r, z - r, z + r, v, .006, 2)
    def rory(x, y0, y1, z): o.box(x, (y0 + y1) / 2, 2 * r, y1 - y0, z - r, z + r, v, .006, 2)
    def stolpe(x, y, z0, z1): o.box(x, y, 2 * r, 2 * r, z0, z1, v, .006, 2)
    for x in (-1, 1):
        for y in (-1, 1): o.cyl(x * (L / 2 - .025), y * (B / 2 - .025), .025, 0, H, v, .004, n=20)
    X, Y = L / 2 - .025, B / 2 - .025
    for z in (.10, .745, 1.56):
        for s in (-1, 1): o.box(0, s * Y, L - .05, .025, z, z + .05, v, .004); o.box(s * X, 0, .025, B - .05, z, z + .05, v, .004)
        o.box(0, 0, L - .07, B - .07, z + .035, z + .15, SANG, .04, 5); o.box(-X + .24, 0, .34, .56, z + .14, z + .23, tyg('kudde', '#E6E2DA'), .045, 5)
    for s in (-1, 1): o.box(s * X, 0, .02, B - .05, .27, .31, v, .004)
    for z in (.745, 1.56):
        for h_ in (.17, .25, .33):
            ror(-X, X, -Y, z + h_)
            for s in (-1, 1): rory(s * X, -Y, Y, z + h_)
            if z > 1: ror(-X + .36, X, Y, z + h_)
            else: ror(-X, X - .36, Y, z + h_)
        x = (-X + .36, 0, .5) if z > 1 else (X - .36, 0, -.5)
        for q in x: stolpe(q, Y, z, z + .34)
        for q in (-.5, 0, .5): stolpe(q, -Y, z, z + .34)
        for s in (-1, 1): stolpe(s * X, 0, z, z + .34)
    for q in (-X + .05, -X + .36): stolpe(q, Y + .012, .05, 1.6)
    for i in range(6): ror(-X + .05, -X + .36, Y + .012, .33 + .23 * i)
    for q in (X - .36, X - .05): stolpe(q, Y + .012, .1, .8)
    for z in (.33, .56): ror(X - .36, X - .05, Y + .012, z)
def yuri_langskank():   # fem luckor 60 cm, låg, grå glasskiva: 300 x 41,4 x 65,4 cm
    o = nolla(); T = [mat('ljusek%d' % i, c, .55) for i, c in enumerate(('#AFA18A', '#978870', '#BDB09A', '#A3947C', '#B5A78F'))]; b, d, h = 3.0, .414, .654
    o.box(0, -.01, b, d - .02, .012, h - .012, T[2], .002); o.box(0, 0, b, d, h - .01, h, mat('svartmarmor', '#2B2C2F', .3), .002); o.box(0, d / 2 - .019, b - .01, .004, .014, h - .012, GRAF, 0); o.box(0, 0, b - .1, d - .08, 0, .014, GRAF, 0)
    for l in range(5):
        for i in range(6): o.box(-b / 2 + .6 * l + .004 + .0987 * (i + .5), d / 2 - .009, .0987, .018, .016, h - .014, T[(l * 2 + i * 3) % 5], 0)
def yuri_garderob():   # fyra spegeldörrar 50 cm och en öppen gavel i ek med hyllor: 219,8 x 60,4 x 236,4 cm
    o = nolla(); ek = mat('gavelek', '#AC8C63', .5); ek2 = mat('gavelek2', '#94754E', .6); sp = mat('spegel', '#B4C3CC', .12); b, d, h = 2.198, .604, 2.364; x0 = -b / 2; xg = x0 + 2.0
    o.box((x0 + xg) / 2, -.012, 2.0, d - .024, 0, h, ek, .003); o.box((x0 + xg) / 2, d / 2 - .02, 1.99, .012, .07, h, SVART, 0); o.box((x0 + xg) / 2, d / 2 - .025, 1.98, .02, 0, .07, mat('sockel', '#7F7264', .6), .002)
    for i in range(4): o.box(x0 + .5 * i + .25, d / 2 - .008, .486, .016, .078, h - .008, sp, .002)
    for i in (1, 3): o.box(x0 + .5 * i, d / 2 + .004, .022, .02, .98, 1.12, SVART, .003)
    w = b - 2.0; o.box(xg + .006, 0, .012, d, 0, h, ek2, 0)
    for s in (-1, 1): o.box(xg + w / 2, s * (d / 2 - .011), w, .022, 0, h, ek, .002)
    for z in (0, .33, 1.65, 1.87, 2.08, h - .022): o.box(xg + w / 2, 0, w, d - .044, z, z + (.09 if z == 0 else .022), ek, .002)
def yuri_kallax():   # 2 x 4 fack, öppen rakt igenom: 76,5 x 39 x 146,5 cm
    o = nolla(); b, d, h, t, i_ = .765, .39, 1.465, .038, .016
    for s in (-1, 1): o.box(s * (b / 2 - t / 2), 0, t, d, 0, h, VIT, .002); 
    for z in (0, h - t): o.box(0, 0, b - 2 * t, d, z, z + t, VIT, .002)
    o.box(0, 0, i_, d - .006, t, h - t, VIT, 0); f = (h - 2 * t) / 4
    for j in range(1, 4): o.box(0, 0, b - 2 * t, d - .006, t + f * j - i_ / 2, t + f * j + i_ / 2, VIT, 0)
def yuri_skoskap():   # tre fack: 49 x 28 x 135 cm
    o = nolla(); b, d, h = .49, .28, 1.35; o.box(0, -.02, b - .036, d - .04, 0, h - .02, VIT, 0); o.box(0, 0, b, d, h - .02, h, VIT, .002); o.box(0, d / 2 - .022, b - .04, .008, .05, h - .03, mat('sko', '#7C8185', .7), 0)
    for s in (-1, 1): o.box(s * (b / 2 - .009), 0, .018, d, 0, h - .02, VIT, .002)
    f = (h - .1) / 3
    for j in range(3):
        z = .06 + f * j; o.box(0, d / 2 - .009, b - .042, .018, z, z + f - .034, LUCKA, .002)
        o.box(-(b - .042) * .33, d / 2 - .009, (b - .042) * .34, .018, z + f - .036, z + f - .006, LUCKA, 0)
def yuri_hemnes():   # två små och fyra breda lådor, svarta knoppar: 108 x 50 x 131 cm
    o = nolla(); b, d, h = 1.08, .5, 1.31; v = mat('vitbets', '#ECEBE7', .55); sp = mat('sko', '#7C8185', .7); bb = b - .06
    o.box(0, 0, b, d, h - .025, h, v, .005); o.box(0, -.01, bb - .02, d - .07, .17, h - .025, v, .002); o.box(0, d / 2 - .043, bb - .1, .01, .19, h - .04, sp, 0)
    for x in (-1, 1):
        for y in (-1, 1): o.box(x * (bb / 2 - .025), y * (d / 2 - .045), .05, .05, 0, h - .025, v, .003)
    def lada(x0, x1, z0, z1):
        o.box((x0 + x1) / 2, d / 2 - .032, x1 - x0 - .01, .022, z0 + .005, z1 - .005, v, .003); w = x1 - x0
        for q in (.14, .86) if w < .6 else (.17, .83): sph(*o.pt(x0 + w * q, d / 2 - .005), (z0 + z1) / 2, .017, SVART)
    X = bb / 2 - .055; lada(-X, 0, 1.13, 1.265); lada(0, X, 1.13, 1.265); z = 1.13
    for f in (.27, .22, .22, .22): lada(-X, X, z - f, z); z -= f
# Fotona från telefonen 2026-12-30 (bilderna av hemmet ligger inte i repot). Det som hänger på väggen sitter lägre än på riktigt: 3D-väggarna är kapade vid 1,25 m.
def pinne(o, a, b, r0, r1, m, n=14):   # rund stav mellan två punkter, r0 vid a och r1 vid b
    A, B = Vector((o.pt(a[0], a[1])[0], -o.pt(a[0], a[1])[1], a[2])), Vector((o.pt(b[0], b[1])[0], -o.pt(b[0], b[1])[1], b[2])); d = (B - A).normalized(); u = d.cross(Vector((0, 1, 0)) if abs(d.y) < .9 else Vector((1, 0, 0))).normalized(); w = d.cross(u)
    v = [p + (u * math.cos(t * 2 * math.pi / n) + w * math.sin(t * 2 * math.pi / n)) * r for p, r in ((A, r0), (B, r1)) for t in range(n)]
    me = bpy.data.meshes.new('o'); me.from_pydata(v, [], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))]); me.materials.append(m)
    for q in me.polygons[:n]: q.use_smooth = True
    C.objects.link(bpy.data.objects.new('o', me))
def skal(o, prof, m, tj=.035, bukt=0, x=0):   # mjukt skal: prof = [(y, z, halva bredden, hur mycket kanterna viker sig framåt/uppåt)]
    nu, V = 13, []; P = []
    for i in range(len(prof) - 1):
        for k in range(6): f_ = k / 6; f_ = f_ * f_ * (3 - 2 * f_) if False else f_; P.append([a + (b - a) * f_ for a, b in zip(prof[i], prof[i + 1])])
    P.append(list(prof[-1]))
    for i, (y, z, w, l) in enumerate(P):
        j, k = P[max(0, i - 1)], P[min(len(P) - 1, i + 1)]; ty, tz = k[0] - j[0], k[1] - j[1]; L_ = math.hypot(ty, tz) or 1; ny_, nz = -tz / L_, ty / L_
        if nz < 0 and ny_ < 0: ny_, nz = -ny_, -nz
        for t in range(nu): q = t / (nu - 1) * 2 - 1; V.append((x + w * q, y + abs(q) ** 2.2 * l * SKN(ny_, nz)[0], z + abs(q) ** 2.2 * l * SKN(ny_, nz)[1]))
    vv = [(o.pt(a, b)[0], -o.pt(a, b)[1], c) for a, b, c in V]; n = len(P)
    me = bpy.data.meshes.new('o'); me.from_pydata(vv, [], [(i * nu + t, i * nu + t + 1, (i + 1) * nu + t + 1, (i + 1) * nu + t) for i in range(n - 1) for t in range(nu - 1)]); me.materials.append(m)
    for q in me.polygons: q.use_smooth = True
    ob = bpy.data.objects.new('o', me); C.objects.link(ob); md = ob.modifiers.new('s', 'SOLIDIFY'); md.thickness = tj; md.offset = 0; md = ob.modifiers.new('u', 'SUBSURF'); md.levels = md.render_levels = 1
def SKN(a, b): return (abs(a), abs(b))   # kanterna viker sig alltid framåt (+y) och uppåt
def yuri_tv(b, h):
    o = nolla(); z = 1.24 - h; o.box(0, -.005, b, .04, z, z + h, mat('tvram', '#17181A', .4), .004); o.box(0, .017, b - .02, .006, z + .012, z + h - .01, glasruta(), 0)
def yuri_tvbank():   # svävande ekbänk med rundade ändar
    o = nolla(); t = tra('bek', '#94734F', '#BC9A70'); b, d, r = 2.4, .36, .18
    P = [o.pt(-b / 2 + r - r * math.sin(i * math.pi / 40), d / 2 - r + r * math.cos(i * math.pi / 40)) for i in range(21)] + [o.pt(-b / 2, -d / 2), o.pt(b / 2, -d / 2)] + [o.pt(b / 2 - r + r * math.cos(i * math.pi / 40), d / 2 - r + r * math.sin(i * math.pi / 40)) for i in range(21)]
    prism(P, .16, .40, t, .004)
    for x in (-.51, .51): o.box(x, d / 2 - .001, .006, .006, .165, .385, EKM, 0)
    o.box(0, d / 2 - .001, b - .4, .006, .378, .384, EKM, 0)
def yuri_stol_romb():   # skalstol i gråbeige sammet med rutsöm, svarta ben
    o = nolla(); m = tyg('sammet1', '#94877C'); so = mat('som', '#74685E', .9)
    skal(o, [(.25, .43, .15, .01), (.22, .455, .205, .02), (.05, .45, .225, .035), (-.12, .455, .215, .04), (-.2, .52, .205, .045), (-.235, .68, .205, .045), (-.255, .8, .185, .035), (-.262, .855, .13, .02)], m)
    for x in (-1, 1):
        for y in (.17, -.15): pinne(o, (x * .14, y, .43), (x * .21, y + (.05 if y > 0 else -.07), 0), .014, .009, SVART)
def yuri_stol_rund():   # rund sits och rundad rygg i grå sammet, svarta ben
    o = nolla(); m, m2 = tyg('sammet2', '#807A71'), tyg('sammet3', '#8D877E'); o.cyl(0, .02, .235, .41, .5, m, .035, .225)
    skal(o, [(-.13, .42, .2, .16), (-.18, .5, .235, .2), (-.215, .62, .235, .17), (-.24, .73, .2, .11), (-.25, .79, .13, .05), (-.252, .805, .07, .02)], m2, .045)
    for x in (-1, 1):
        for y in (-1, 1): pinne(o, (x * .13, .02 + y * .13, .42), (x * .215, .02 + y * .215, 0), .015, .009, SVART)
def lodrund(o, x, z, r, y0, y1, m): pinne(o, (x, y0, z), (x, y1, z), r, r, m, 64)
def yuri_spegel_rund(): o = nolla(); lodrund(o, 0, .72, .5, -.02, .012, SVART); lodrund(o, 0, .72, .485, .012, .016, mat('spegel', '#B4C3CC', .12))
def yuri_spegel_golv():
    o = nolla(); b, h = .5, 1.6
    for x in (-1, 1): snettyz(o, x * (b / 2 - .02), .04, .12, 0, -.12, h, .03, VIT)
    for z in (.03, h - .03): f_ = z / h; o.box(0, .12 - .24 * f_, b, .03, z - .025, z + .02, VIT, .002)
    snettyz(o, 0, b - .07, .12, .02, -.12, h - .03, .012, mat('spegel', '#B4C3CC', .12))
def snettyz(o, x, bx, y0, z0, y1, z1, t, m):   # lutande skiva i djupled
    v = [o.pt(x + a * bx / 2, y + k * t / 2) + (z,) for a in (-1, 1) for y, z, k in ((y0, z0, -1), (y0, z0, 1), (y1, z1, 1), (y1, z1, -1))]
    me = bpy.data.meshes.new('o'); me.from_pydata([(p[0], -p[1], p[2]) for p in v], [], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]); me.materials.append(m)
    import bmesh; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); C.objects.link(bpy.data.objects.new('o', me))
def yuri_pendel(glas):   # tre lampor i olika höjd från en rund svart takplatta
    o = nolla(); topp = 2.05; o.cyl(0, 0, .17, topp, topp + .03, SVART, .004); L_ = mat('glod', '#FFC98A', emit=3 if glas else 1.6); rk = mat('rokglas', '#A98A58', .08, trans=.45) if glas else mat('barnsten', '#D9A35C', .08, trans=.35)
    for (x, y), z in zip(((-.1, .06), (.02, -.1), (.1, .07)), (1.24, 1.44, 1.32)):
        r = .115 if glas else .075; pinne(o, (x, y, z + r), (x * .9, y * .9, topp), .006, .006, SVART, 8); X = o.pt(x * (1.5 if glas else 1.2), y * (1.5 if glas else 1.2))
        x, y = x * (1.5 if glas else 1.2), y * (1.5 if glas else 1.2); o.cyl(x, y, .03, z + r - .01, z + r + (.03 if glas else .09), SVART, .003, n=20); sph(*X, z, r, rk); sph(*X, z - .01, r * .42, L_)
def yuri_speldesk():   # svart spelbord med K-ben, skärm och en liten vit låda
    o = nolla(); s = mat('spelsvart', '#1C1D21', .6); b, d, h = 1.2, .6, .75; o.box(0, 0, b, d, h - .03, h, s, .01)
    for x in (-1, 1): o.box(x * .5, 0, .05, .5, 0, .03, SVART, .004); pinne(o, (x * .5, .22, .02), (x * .5, -.18, h - .03), .022, .022, SVART); pinne(o, (x * .5, -.22, .02), (x * .5, .18, h - .03), .022, .022, SVART)
    o.box(.05, -.17, .5, .16, h, h + .07, SVART, .004); o.box(.05, -.17, .6, .035, h + .1, h + .46, SVART, .006); o.box(.05, -.151, .58, .004, h + .115, h + .445, glasruta(), 0); o.box(-.36, -.15, .14, .14, h, h + .05, VIT, .012); o.box(.03, .1, .42, .14, h, h + .02, GRAF, .004); o.box(.34, .12, .06, .1, h, h + .025, GRAF, .012)
def yuri_spelstol():   # rosa och svart spelstol på stjärnfot
    o = nolla(); ro, sv = tyg('spelrosa', '#D9A096'), tyg('spelsv', '#26262A'); kr = mat('krom', '#B9BDC2', .25, metal=.8)
    for i in range(5): v = i * 2 * math.pi / 5 + .3; q = (.29 * math.cos(v), .29 * math.sin(v)); pinne(o, (0, 0, .13), q + (.075,), .025, .016, kr); sph(*o.pt(*q), .03, .03, SVART)
    o.cyl(0, 0, .03, .1, .4, SVART, 0, n=16); o.box(0, .02, .5, .5, .4, .5, ro, .04, 5); o.box(0, .03, .3, .46, .43, .515, sv, .03, 5); o.box(0, -.24, .5, .11, .48, 1.26, ro, .05, 5); o.box(0, -.2, .28, .09, .5, 1.05, sv, .035, 5); o.box(0, -.18, .26, .07, 1.06, 1.18, sv, .03, 4)
    for x in (-1, 1): o.box(x * .29, .0, .04, .05, .42, .66, SVART, .005); o.box(x * .29, .03, .08, .26, .66, .69, SVART, .012)
def yuri_byra3():   # vit byrå med tre släta lådor på träben
    o = nolla(); b, d, h = .7, .45, .84; o.box(0, -.008, b, d - .016, .1, h, VIT, .003); o.box(0, d / 2 - .02, b - .05, .02, .12, h - .025, mat('sko', '#7C8185', .7), 0); f_ = (h - .15) / 3
    for j in range(3): o.box(0, d / 2 - .01, b - .044, .018, .124 + f_ * j, .118 + f_ * (j + 1), VIT, .002)
    for x in (-1, 1):
        for y in (-1, 1): o.cyl(x * (b / 2 - .06), y * (d / 2 - .06), .018, 0, .1, EK, 0, n=16)
def yuri_dammsugare():   # skaftdammsugare på väggfäste
    o = nolla(); s = mat('damms', '#25282E', .4); o.box(0, -.09, .1, .03, .7, 1.05, s, .005); pinne(o, (0, -.02, .1), (0, -.02, .82), .018, .018, mat('krom', '#B9BDC2', .25, metal=.8)); pinne(o, (0, -.02, .78), (0, -.02, 1.08), .055, .06, s); pinne(o, (0, .03, .8), (0, .06, 1.0), .045, .045, GRAF); pinne(o, (0, .0, 1.08), (0, .12, 1.18), .025, .02, s); o.box(0, .02, .25, .11, .02, .08, s, .02, 4)
def yuri_rosasoffa():   # liten soffa i rosa sammet med rundad rygg
    o = nolla(); m, m2 = tyg('rosasam', '#B98A7E'), tyg('rosasam2', '#A97A70'); o.cyl(0, .02, .54, .2, .43, m2, .05, .29); o.box(0, -.02, 1.0, .46, .19, .3, m2, .04, 4)
    skal(o, [(-.24, .2, .54, .3), (-.26, .4, .58, .3), (-.28, .6, .56, .24), (-.29, .72, .47, .13), (-.29, .76, .36, .06)], m, .08)
    for x in (-1, 1):
        for y in (-.18, .2): pinne(o, (x * .4, y, .2), (x * .44, y * 1.1, 0), .016, .01, GULD)
def yuri_lekkok():   # vitt lekkök med bänkskiva i trä och hylla
    o = nolla(); b, d = .72, .36; o.box(0, 0, b, d, 0, .5, VIT, .004); o.box(0, .005, b + .02, d + .01, .5, .525, EK, .003); o.box(-.18, .0, .22, .2, .52, .528, GRAF, .003)
    for x in (-1, 1): o.box(x * (b / 2 - .01), -.1, .02, .14, .525, .98, VIT, .003)
    o.box(0, -.165, b, .012, .52, .98, LUCKA, .002); o.box(0, -.1, b - .03, .14, .8, .82, VIT, .002); pinne(o, (-.18, -.11, .525), (-.18, -.11, .66), .009, .009, GRAF); pinne(o, (-.18, -.11, .66), (-.18, -.02, .65), .009, .009, GRAF)
    for x in (-.24, .12): o.box(x + .06, d / 2 + .004, .32, .012, .04, .38, LUCKA, .003)
    for i in range(4): lodrund(o, -.24 + .16 * i, .44, .02, d / 2, d / 2 + .02, GULD)
def vagghylla(b, h, z, m, inne_):   # väggfast hylla av smala stänger
    o = nolla(); d = .2; r = .007
    for y in (-d / 2 + .01, d / 2 - .01):
        for x in (-b / 2, b / 2): pinne(o, (x, y, z), (x, y, z + h), r, r, m, 8)
        for q in (z, z + h): pinne(o, (-b / 2, y, q), (b / 2, y, q), r, r, m, 8)
        for x in inne_[0]: pinne(o, (x * b, y, z), (x * b, y, z + h), r, r, m, 8)
    for x0, x1, q in inne_[1]: o.box((x0 + x1) / 2 * b, 0, (x1 - x0) * b, d - .02, z + h * q - .006, z + h * q + .006, m, 0)
    F = [BLA, GULD, VIT, TACK, EK]
    for x0, x1, q in inne_[1]:
        x = x0 * b + .05
        while x < x1 * b - .06: w = random.uniform(.04, .07); o.box(x, 0, w, w, z + h * q + .006, z + h * q + random.uniform(.07, .15), random.choice(F), .006); x += w + random.uniform(.04, .12)
def yuri_gran():   # julgranen med ljus, kulor och snömatta
    o = nolla(); o.cyl(0, 0, .5, 0, .03, SANG, .014); o.cyl(0, 0, .03, .02, .4, EKM, 0, n=12); gr = [mat('gran%d' % i, c, .9) for i, c in enumerate(('#1F4A33', '#2A5C40', '#18402C'))]
    for k in range(13):
        z = .28 + k * .115; R_ = .42 * (1 - k / 13.5) + .03; n = 26 - k
        for i in range(n): v = (i + random.random() * .6) * 2 * math.pi / n; q = R_ * random.uniform(.85, 1.08); pinne(o, (0, 0, z + .13), (q * math.cos(v), q * math.sin(v), z - .03), .045 * (1 - k / 20), .012, gr[(i + k) % 3], 6)
        for i in range(max(3, 9 - k // 2)):
            v = random.random() * 2 * math.pi; q = R_ * .98; sph(*o.pt(q * math.cos(v), q * math.sin(v)), z - .01, .022, mat('kula', '#A8322C', .25)) if i % 3 == 0 else sph(*o.pt(q * math.cos(v), q * math.sin(v)), z + .02, .011, mat('granljus', '#FFD98A', emit=6))
    sph(*o.pt(0, 0), 1.84, .05, GULD)
def yuri_krukvaxt():   # stor växt i svart kruka på svart ställning
    o = nolla(); o.cyl(0, 0, .15, .22, .48, SVART, .01); bl = [mat('vblad%d' % i, c, .5) for i, c in enumerate(('#2C5A3C', '#376B47', '#234C33'))]
    for i in range(4): v = (i + .5) * math.pi / 2; pinne(o, (.17 * math.cos(v), .17 * math.sin(v), 0), (.155 * math.cos(v), .155 * math.sin(v), .4), .008, .008, SVART, 8)
    pinne(o, (0, 0, .46), (.02, .01, .85), .022, .016, EKM)
    for i in range(9):
        v = i * 2.4; R_ = .12 + .2 * ((i * 7) % 5) / 5; z = .8 + .055 * i; x, y = R_ * math.cos(v), R_ * math.sin(v); pinne(o, (.02, .01, .7 + .03 * i), (x, y, z), .007, .005, bl[2], 6)
        for j in range(7):
            w = j * 2 * math.pi / 7; q = [(x, y, z), (x + .08 * math.cos(w - .28), y + .08 * math.sin(w - .28), z), (x + .19 * math.cos(w), y + .19 * math.sin(w), z - .06), (x + .08 * math.cos(w + .28), y + .08 * math.sin(w + .28), z)]
            me = bpy.data.meshes.new('o'); me.from_pydata([(o.pt(a, b_)[0], -o.pt(a, b_)[1], c) for a, b_, c in q], [], [(0, 1, 2, 3)]); me.materials.append(bl[(i + j) % 3]); C.objects.link(bpy.data.objects.new('o', me))
BANK = .915   # köksbänkens höjd
def yuri_kaffe():
    o = nolla(); z = BANK; o.box(0, -.02, .26, .38, z + .05, z + .36, SVART, .015); o.box(0, .03, .27, .44, z, z + .055, mat('spelsvart', '#1C1D21', .6), .008); o.box(0, .172, .08, .02, z + .13, z + .3, mat('krom', '#B9BDC2', .25, metal=.8), .005); o.box(0, .172, .09, .006, z + .3, z + .345, mat('disp', '#3C6FA8', emit=.8), 0); o.cyl(0, .17, .032, z + .055, z + .14, VIT, .006)
def yuri_airfryer():
    o = nolla(); z = BANK; s = mat('airf', '#1A1B1D', .35); o.box(0, 0, .29, .34, z, z + .3, s, .07, 6); lodrund(o, 0, z + .21, .04, .165, .178, GRAF); o.box(0, .19, .035, .06, z + .06, z + .15, GRAF, .012); o.box(0, .168, .27, .006, z + .165, z + .172, mat('krom', '#B9BDC2', .25, metal=.8), 0)
def yuri_brezza():
    o = nolla(); z = BANK; o.cyl(0, .03, .1, z, z + .025, VIT, .006); o.box(0, -.08, .19, .13, z, z + .36, VIT, .03, 5); o.box(0, .02, .19, .25, z + .22, z + .33, VIT, .04, 5); o.cyl(0, .02, .085, z + .33, z + .4, mat('klar', '#C9D3D8', .1, trans=.35), .004); o.cyl(0, .02, .088, z + .4, z + .415, VIT, .005); o.box(0, .146, .1, .004, z + .285, z + .31, SVART, 0)
def glasruta():   # släckt skärm: svart utan golvets varma spegling
    m = mat('tvglas', '#0B0F18', .9); m.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = .05; return m
MM = 'Mina möbler'
for t_, b_, h_ in ((75, 1.67, .95), (65, 1.45, .83), (55, 1.23, .71), (43, .97, .56)): ny('yuri-tv%d' % t_, 'Tv på väggen, %d tum' % t_, MM, b_, .06, 1.24, 'television', 4, lambda b_=b_, h_=h_: yuri_tv(b_, h_))
for i_, n_, b_, d_, h_, k_, v_, f_ in (('tvbank', 'Svävande tv-bänk, ek', 2.4, .36, .4, 'storage', 4, yuri_tvbank), ('stol-romb', 'Stol, gråbeige sammet', .47, .58, .86, 'chair', 4, yuri_stol_romb), ('stol-rund', 'Stol, grå sammet', .5, .56, .81, 'chair', 4, yuri_stol_rund),
    ('spegel-rund', 'Rund spegel', 1.0, .05, 1.22, 'storage', 4, yuri_spegel_rund), ('spegel-golv', 'Golvspegel', .5, .28, 1.6, 'storage', 4, yuri_spegel_golv), ('pendel-glas', 'Taklampa, tre glasklot', .45, .45, 2.08, 'lamp', 1, lambda: yuri_pendel(True)), ('pendel-lampor', 'Taklampa, tre glödlampor', .36, .36, 2.08, 'lamp', 1, lambda: yuri_pendel(False)),
    ('speldesk', 'Spelbord med skärm', 1.2, .6, .75, 'table', 4, yuri_speldesk), ('spelstol', 'Spelstol, rosa', .66, .66, 1.26, 'chair', 4, yuri_spelstol), ('byra3', 'Byrå, 3 lådor', .7, .45, .84, 'storage', 4, yuri_byra3), ('dammsugare', 'Skaftdammsugare', .25, .22, 1.2, 'storage', 4, yuri_dammsugare),
    ('rosasoffa', 'Liten soffa, rosa', 1.2, .68, .78, 'sofa', 4, yuri_rosasoffa), ('lekkok', 'Lekkök', .74, .37, .98, 'storage', 4, yuri_lekkok),
    ('hylla-svart', 'Vägghylla, svart', .9, .2, 1.2, 'storage', 4, lambda: vagghylla(.9, .55, .66, SVART, ([.05], [(-.5, .05, .0), (-.5, .05, .5), (.05, .5, .0), (.05, .5, .35), (.05, .5, .7)]))), ('hylla-vit', 'Vägghylla, vit', .9, .2, 1.2, 'storage', 4, lambda: vagghylla(.9, .75, .46, VIT, ([-.1], [(-.5, .5, .0), (-.5, .5, .36), (-.5, .5, .7)]))),
    ('gran', 'Julgran', 1.0, 1.0, 1.9, 'plant', 1, yuri_gran), ('krukvaxt', 'Växt i svart kruka', .7, .7, 1.3, 'plant', 1, yuri_krukvaxt), ('kaffe', 'Kaffemaskin', .27, .44, 1.28, 'storage', 4, yuri_kaffe), ('airfryer', 'Airfryer', .29, .4, 1.22, 'storage', 4, yuri_airfryer), ('brezza', 'Flaskmaskin', .19, .3, 1.33, 'storage', 4, yuri_brezza)):
    ny('yuri-' + i_, n_, MM, b_, d_, h_, k_, v_, f_)
ny('yuri-xbord', 'Matbord med kryssben', MM, 2.0, 1.0, .76, 'table', 2, yuri_xbord)
ny('yuri-runt-ut', 'Runt matbord, utdraget', MM, 1.58, 1.18, .768, 'table', 4, lambda: yuri_runt(True)); ny('yuri-runt', 'Runt matbord, ihopskjutet', MM, 1.18, 1.18, .768, 'table', 4, lambda: yuri_runt(False))
ny('yuri-utesoffa', 'Utesoffa, hörn', MM, 2.0, 1.35, .8, 'sofa', 4, yuri_utesoffa); ny('yuri-utebord', 'Runt utebord', MM, .7, .7, .41, 'table', 1, yuri_utebord)
ny('yuri-vaning', 'Våningssäng, tre plan', MM, 1.93, .92, 1.92, 'bed', 4, yuri_vaning); ny('yuri-langskank', 'Lång skänk, ljus ek', MM, 3.0, .414, .654, 'storage', 4, yuri_langskank)
ny('yuri-garderob', 'Garderob, spegeldörrar', MM, 2.198, .604, 2.364, 'storage', 4, yuri_garderob); ny('yuri-kallax', 'Hylla, 8 fack', MM, .765, .39, 1.465, 'storage', 4, yuri_kallax)
ny('yuri-skoskap', 'Skoskåp', MM, .49, .28, 1.35, 'storage', 4, yuri_skoskap); ny('yuri-hemnes', 'Byrå, 6 lådor', MM, 1.08, .5, 1.31, 'storage', 4, yuri_hemnes)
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
