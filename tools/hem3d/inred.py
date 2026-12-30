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
AZ, EL, PPM = math.radians(-52 + 90 * SIDA), math.radians(50), 1380 / 21 * 2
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
    if os.environ.get('DELBILD'):   # bara en bit görs om, resten är som förut
        bx = [int(float(v) * w) for v, w in zip(os.environ['DELBILD'].split(','), (W2, H2, W2, H2))]; gam = np.asarray(Image.open(UT + 'hus-z%s.png' % ('-s%d' % SIDA if SIDA else ''))).copy(); Z, T = gam[..., 0], gam[..., 1]
        Z[bx[1]:bx[3], bx[0]:bx[2]], T[bx[1]:bx[3], bx[0]:bx[2]] = stralar(bx[2] - bx[0], bx[3] - bx[1], mx - W2 / 2 + bx[0], my - H2 / 2 + bx[1], visa)
    else: Z, T = stralar(W2, H2, mx - W2 / 2, my - H2 / 2, visa)
    Image.merge('RGB', [Image.fromarray(Z), Image.fromarray(T), Image.fromarray(np.zeros_like(Z))]).save(UT + 'hus-z%s.png' % ('-s%d' % SIDA if SIDA else '')); json.dump(namn, open(UT + 'hus-z.json', 'w')); print('KLAR golv', namn); sys.exit()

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
def yuri_utesoffa_del():   # en lös del ur samma soffa: sits med ryggdyna, utan armstöd (Yuri 2026-12-30: "utesoffa ge mig en lös del")
    o = nolla(); e = 2.0 / 3; A, B = tyg('sand', '#B3A08E'), tyg('sand2', '#BBA997'); flata(o, 0, 0, e - .012, e - .012, .07, .31)
    for sx in (-1, 1):
        for sy in (-1, 1): o.box(sx * (e / 2 - .06), sy * (e / 2 - .06), .035, .035, 0, .08, SVART, .002)
    o.box(0, 0, e - .01, e - .01, .31, .43, A, .035, 5); o.box(0, -e / 2 + .08, e - .02, .15, .42, .8, B, .05, 5)
def yuri_hornsoffa():   # ljusbeige hörnsoffa 349 x 179 x 83 cm: hörn och armstöd till vänster, två sitsar, schäslong till höger (241 cm = utdragen till säng)
    o = nolla(); T, S, R_ = tyg('hornsoffa', '#C6C3BE'), tyg('hornsoffa2', '#CCC9C4'), tyg('hornsoffa3', '#C1BEB9'); B, D = 3.49, 1.79; x0, x1, y0, y1 = -B / 2, B / 2, -D / 2, D / 2
    def r(a, b, c, d, z0, z1, m, bev=.03): o.box((a + b) / 2, (c + d) / 2, b - a, d - c, z0, z1, m, bev, 5)
    hx, sx, ys, yc = x0 + .98, x1 - .15 - .81, y0 + .98, y0 + 1.64   # hörndelens kant, schäslongens kant, sitsarnas framkant, schäslongens framkant
    r(x0 + .02, x1 - .02, y0 + .02, ys - .02, .05, .29, T); r(x0 + .02, hx - .02, y0 + .02, y1 - .05, .05, .29, T); r(sx + .005, x1 - .15, y0 + .02, yc - .01, .05, .29, T)   # socklar
    r(x0 + .155, x1 - .155, y0, y0 + .15, .05, .655, T); r(x0, x0 + .15, y0, y1 - .155, .05, .655, T); r(x0, hx, y1 - .15, y1, .05, .66, T); r(x1 - .15, x1, y0, ys, .05, .66, T)   # rygg och armstöd
    m = (hx + sx) / 2; k = .006
    r(x0 + .15, hx - k, y0 + .15, ys - k, .28, .46, S, .045); r(x0 + .15, hx - k, ys + k, y1 - .155, .28, .46, S, .045)   # hörnets sitsar
    for a, b in ((hx, m), (m, sx)): r(a + k, b - k, y0 + .15, ys, .28, .46, S, .045)
    r(sx + k, x1 - .155, y0 + .15, yc, .28, .46, S, .045)
    for a, b in ((x0 + .36, hx), (hx, m), (m, sx), (sx, x1 - .155)): r(a + k, b - k, y0 + .1, y0 + .34, .44, .83, R_, .075)   # ryggdynor
    for a, b in ((y0 + .12, ys), (ys, y1 - .155)): r(x0 + .1, x0 + .34, a + k, b - k, .44, .83, R_, .075)
    for x, y in ((x0 + .1, y0 + .1), (x1 - .08, y0 + .1), (x0 + .1, y1 - .08), (hx - .1, y1 - .08), (hx, ys - .1), (sx + .08, yc - .08), (x1 - .23, yc - .08), (x1 - .08, ys - .08)): o.cyl(x, y, .02, 0, .06, SVART, .002)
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
ny('yuri-hornsoffa', 'Hörnsoffa med schäslong', MM, 3.49, 1.79, .83, 'sofa', 4, yuri_hornsoffa); ny('yuri-garderob-tom', 'Garderob runt sängen, utan säng', MM, 3.0, .62, 2.2, 'storage', 4, lambda: yuri_garderob()); ny('yuri-sang', 'Säng med klädd gavel', MM, 1.8, 2.15, 1.15, 'bed', 4, lambda: yuri_sang()); ny('yuri-utesoffa', 'Utesoffa, hörn', MM, 2.0, 1.35, .8, 'sofa', 4, yuri_utesoffa); ny('yuri-utesoffa-del', 'Utesoffa, lös del', MM, .667, .667, .8, 'sofa', 4, yuri_utesoffa_del); ny('yuri-utebord', 'Runt utebord', MM, .7, .7, .41, 'table', 1, yuri_utebord)
ny('yuri-vaning', 'Våningssäng, tre plan', MM, 1.93, .92, 1.92, 'bed', 4, yuri_vaning); ny('yuri-langskank', 'Lång skänk, ljus ek', MM, 3.0, .414, .654, 'storage', 4, yuri_langskank)
ny('yuri-garderob', 'Garderob, spegeldörrar', MM, 2.198, .604, 2.364, 'storage', 4, yuri_garderob); ny('yuri-kallax', 'Hylla, 8 fack', MM, .765, .39, 1.465, 'storage', 4, yuri_kallax)
ny('yuri-skoskap', 'Skoskåp', MM, .49, .28, 1.35, 'storage', 4, yuri_skoskap); ny('yuri-hemnes', 'Byrå, 6 lådor', MM, 1.08, .5, 1.31, 'storage', 4, yuri_hemnes)
# Andra omgången foton (30 dec kväll): växter, lampor, spegel, tavla, sminkbord, djurens saker, lampknappar. Alla mått är gissade.
SK = .654   # långa skänkens höjd: växterna och bordslampan står på den
def nat(q, f_, m, slat=False):   # fritt nät av punkter i möbelns egna mått
    o = nolla(); me = bpy.data.meshes.new('o'); me.from_pydata([(o.pt(a, b)[0], -o.pt(a, b)[1], c) for a, b, c in q], [], f_); me.materials.append(m)
    if slat:
        for p in me.polygons: p.use_smooth = True
    C.objects.link(bpy.data.objects.new('o', me))
def blad(p, v, L, w, upp_, ner, m, n=7):   # blad från punkten p åt hållet v: reser sig upp_ och böjer sig ner
    V = []; c, s = math.cos(v), math.sin(v)
    for i in range(n + 1):
        t = i / n; r = L * t; z = p[2] + upp_ * t - ner * t * t; b = w * math.sin(math.pi * min(1, .1 + .9 * t) ** .8) if i < n else 0
        for k in (-1, 0, 1): V.append((p[0] + r * c - s * b / 2 * k, p[1] + r * s + c * b / 2 * k, z + abs(k) * b * .18))
    nat(V, [(i * 3 + k, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3) for i in range(n) for k in (0, 1)], m, True)
def korg(x, y, r, z, h):   # flätad korg med jord
    o = nolla(); a, b = mat('korg', '#B08C5C', .9), mat('korg2', '#8D6C42', .95); n = max(4, round(h / .022))
    for i in range(n): o.cyl(x, y, r * (.88 + .12 * math.sin(math.pi * (i + 1) / (n + 1))) + (.004 if i % 2 else 0), z + h * i / n, z + h * (i + 1) / n, a if i % 2 else b, .005, n=28)
    o.cyl(x, y, r * .8, z + h - .01, z + h + .002, mat('jord', '#2B221B', 1), 0)
GRN = lambda: [mat('blad%d' % i, c, .45) for i, c in enumerate(('#2C5A36', '#3A7044', '#234A2D'))]
def yuri_fredskalla():
    korg(0, 0, .11, SK, .19); g = GRN()
    for i in range(17):
        v = i * 2.4; q = .03 + .05 * (i % 3) / 2; h = .1 + .3 * ((i * 5) % 7) / 7; e = (q * 2.2 * math.cos(v), q * 2.2 * math.sin(v), SK + .19 + h); pinne(nolla(), (0, 0, SK + .18), e, .005, .004, g[1], 6); blad(e, v, .24 + .05 * (i % 3), .1, .1, .19 + .06 * (i % 2), g[i % 3])
def yuri_cordyline():
    korg(0, 0, .11, SK, .2); m = [mat('vin%d' % i, c, .5) for i, c in enumerate(('#4A2A30', '#5E3539', '#38222A'))]
    for i in range(26): blad((0, 0, SK + .2), i * 2.4, .2 + .13 * ((i * 3) % 5) / 5, .04, .5 - .013 * i, .12 + .013 * i, m[i % 3])
def yuri_murgrona():
    korg(0, 0, .09, SK, .15); g = GRN()
    for i in range(46): v = i * 2.4; q = .11 * math.sqrt(i / 46); blad((q * math.cos(v), q * math.sin(v), SK + .15 + .09 * random.random()), v, .07, .06, .03, .04, g[i % 3], 4)
    for v in (.8, 1.7, 2.5):
        for j in range(6): q = .09 + .022 * j; blad((q * math.cos(v), q * math.sin(v), SK + .16 - .035 * j), v + (j % 2 - .5) * 1.6, .06, .055, .01, .03, g[j % 3], 4)
def stallning(r, z, h, hojd):   # svart kruka i svart ställning med fyra ben
    o = nolla(); o.cyl(0, 0, r, z, z + h, SVART, .012); o.cyl(0, 0, r * .9, z + h - .005, z + h + .002, mat('jord', '#2B221B', 1), 0)
    for i in range(4): v = (i + .5) * math.pi / 2; c, s = (r + .012) * math.cos(v), (r + .012) * math.sin(v); pinne(o, (c, s, 0), (c, s, hojd), .009, .009, SVART, 8); w = v + math.pi / 2; pinne(o, (c, s, z - .03), ((r + .012) * math.cos(w), (r + .012) * math.sin(w), z - .03), .006, .006, SVART, 8)
def yuri_draktrad():
    stallning(.14, .3, .26, .5); o = nolla(); pinne(o, (0, 0, .55), (.02, .01, .86), .024, .02, EKM); m = [mat('drak%d' % i, c, .5) for i, c in enumerate(('#3B4A32', '#5A3A35', '#2F4030', '#6B4A3C'))]
    for i in range(70): blad((.02, .01, .84 + .002 * i), i * 2.4, .3 + .08 * (i % 4) / 4, .022, .02 + .0055 * i, .24 - .0012 * i, m[i % 4], 6)
def yuri_pengatrad():
    stallning(.16, .22, .3, .46); o = nolla(); g = GRN()
    for k in range(3):
        P = [(.026 * math.cos(k * 2.09 + t * .8), .026 * math.sin(k * 2.09 + t * .8), .5 + .045 * t) for t in range(13)]
        for a, b in zip(P, P[1:]): pinne(o, a, b, .017, .017, EKM, 8)
    for i in range(12): sph(*o.pt(.05 * math.cos(i * .9), .05 * math.sin(i * .9)), .56 + .045 * i, .008, mat('slinga', '#FFD98A', emit=6))
    for i in range(11):
        v = i * 2.4; R_ = .1 + .2 * ((i * 4) % 5) / 5; e = (R_ * math.cos(v), R_ * math.sin(v), .92 + .055 * i); pinne(o, (0, 0, .85 + .04 * i), e, .006, .005, g[1], 6)
        for j in range(6): blad(e, j * math.pi / 3 + i, .2, .075, .03, .1, g[(i + j) % 3], 5)
def yuri_orkide():   # två vita orkidéer i glaskrukor på en fönsterbräda
    o = nolla(); z = .85; g = GRN(); vi, gu = mat('orkvit', '#F6F1EA', .6), mat('orkgul', '#D9A441', .6); gl = mat('klar', '#C9D3D8', .1, trans=.35)
    for x, s in ((-.17, 1), (.15, -1)):
        o.cyl(x, 0, .06, z, z + .11, gl, .004); o.cyl(x, 0, .05, z + .01, z + .09, mat('jord', '#2B221B', 1), .004)
        for i in range(5): blad((x, 0, z + .1), i * 1.26 + .4, .19, .07, .08, .11, g[i % 3])
        for k in (0, 1):
            P = [(x + s * (.02 + .24 * (t / 9) ** 2), (k - .5) * .1 * t / 9, z + .1 + .5 * math.sin(t / 9 * 1.9) - .06 * k) for t in range(10)]
            for a, b in zip(P, P[1:]): pinne(o, a, b, .005, .004, g[1], 6)
            for t in (5, 6, 7, 8, 9):
                a = P[t]; y = a[1] + (.03 if t % 2 else -.03)
                for j in range(5): blad((a[0], y, a[2]), j * 1.257 + t, .055, .055, .02, .01, vi, 4)
                sph(*o.pt(a[0], y), a[2] + .012, .011, gu)
def yuri_bordslampa():
    o = nolla(); o.cyl(0, 0, .055, SK, SK + .2, mat('betong', '#A9A7A2', .9), .008); o.cyl(0, 0, .012, SK + .2, SK + .26, GRAF, 0); o.cyl(0, 0, .15, SK + .22, SK + .41, mat('oranslin', '#C67F4E', .9, emit=.25), .003); o.cyl(0, 0, .143, SK + .409, SK + .412, mat('lampljus', '#FFF1D6', emit=2.2), 0)
def yuri_fjaderlampa():   # rund fjäderlampa
    o = nolla(); z, r, h = 1.45, .27, .17; o.cyl(0, 0, .06, 2.05, 2.08, mat('krom', '#B9BDC2', .25, metal=.8), .003); pinne(o, (0, 0, z + h), (0, 0, 2.05), .004, .004, VIT, 8); m = [mat('fjad%d' % i, c, .95, emit=e) for i, (c, e) in enumerate((('#FFF3DC', .35), ('#FBE6C0', .5), ('#FFFAF0', .25)))]
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, location=(o.pt(0, 0)[0], -o.pt(0, 0)[1], z)); k = bpy.context.object; k.scale = (r * .93, r * .93, h * .93); k.data.materials.append(m[1])
    for i in range(420):
        t = 1 - 2 * (i + .5) / 420; v = i * 2.39996; q = math.sqrt(1 - t * t); blad((r * q * .93 * math.cos(v), r * q * .93 * math.sin(v), z + h * t * .95), v + random.uniform(-.7, .7), .075, .036, .045 * t + .01, .06, m[i % 3], 3)
def yuri_golvljus():   # hög svart ljusstake med ett batteriljus
    o = nolla(); o.cyl(0, 0, .11, 0, .012, SVART, .003); pinne(o, (0, 0, .01), (0, 0, 1.1), .011, .013, SVART); sph(*o.pt(0, 0), 1.125, .017, mat('laga', '#FFC46B', emit=7))
def platt(P, y, m): nat([(x, y, z) for x, z in P], [tuple(range(len(P)))], m)   # platt figur på väggen
def yuri_tavla():   # dansarna, förenklade till några färgfält
    o = nolla(); b, h, z = .95, .66, .57; o.box(0, -.005, b, .03, z, z + h, EK, .003); y = .0115; f_ = lambda n, c: mat('mal' + n, c, .8)
    platt([(-b / 2 + .03, z + .03), (b / 2 - .03, z + .03), (b / 2 - .03, z + h - .03), (-b / 2 + .03, z + h - .03)], y, f_('bla', '#2B2F6E')); platt([(-b / 2 + .03, z + .03), (b / 2 - .03, z + .03), (b / 2 - .03, z + .14), (-b / 2 + .03, z + .12)], y + .001, f_('golv', '#7A4526'))
    r, v, hy, sv, gr = f_('rod', '#A82B32'), f_('vit', '#EFE9DC'), f_('hy', '#C98E68'), f_('sv', '#1B1A1E'), f_('gra', '#5C6068'); R_ = lambda P, m, k=2: platt([(x, z + q) for x, q in P], y + .001 * k, m)
    def huvud(x, q, m=hy): R_([(x + .022 * math.cos(i * math.pi / 6), q + .027 * math.sin(i * math.pi / 6)) for i in range(12)], m, 5)
    R_([(-.25, .1), (-.02, .1), (-.06, .36), (-.13, .38), (-.2, .36)], r); R_([(-.25, .09), (-.02, .09), (-.03, .15), (-.24, .15)], v, 3); R_([(-.17, .35), (-.08, .35), (-.07, .47), (-.17, .47)], v, 3); R_([(-.08, .47), (.0, .4), (.01, .22), (-.05, .3)], r, 3); R_([(-.17, .46), (-.27, .47), (-.24, .33)], r, 3); huvud(-.12, .51); R_([(-.145, .52), (-.095, .52), (-.1, .56), (-.14, .56)], sv, 6)
    R_([(-.33, .1), (-.29, .1), (-.26, .24), (-.33, .25)], v, 4); R_([(-.35, .24), (-.26, .24), (-.25, .38), (-.33, .38)], v, 4); R_([(-.27, .36), (-.19, .43), (-.2, .45), (-.29, .39)], v, 5); huvud(-.29, .41, sv)
    R_([(.14, .12), (.17, .12), (.2, .28), (.15, .28)], gr); R_([(.19, .12), (.22, .12), (.23, .28), (.18, .28)], gr); R_([(.15, .28), (.23, .28), (.24, .42), (.16, .42)], sv, 3); R_([(.16, .41), (.08, .47), (.07, .45), (.15, .36)], v, 4); huvud(.2, .46); R_([(.16, .475), (.24, .475), (.22, .515), (.18, .515)], sv, 6)
    R_([(.16, .1), (.4, .12), (.37, .3), (.31, .32)], r, 4); R_([(.16, .09), (.4, .11), (.4, .14), (.17, .12)], sv, 5); R_([(.31, .3), (.37, .3), (.38, .42), (.31, .42)], r, 5); huvud(.34, .46); R_([(.37, .41), (.4, .55), (.35, .57), (.35, .555), (.385, .54), (.355, .41)], hy, 5)
def yuri_spegel_ruta():   # mässingsspegel med nio rutor
    o = nolla(); b, h, z = .62, 1.18, .05; m = mat('massing', '#A58A55', .35, metal=.7); o.box(0, -.004, b - .02, .008, z + .01, z + h - .01, mat('spegel', '#B4C3CC', .12), 0)
    for x in (-b / 2 + .01, -b * .2, b * .2, b / 2 - .01): o.box(x, .004, .02, .026, z, z + h, m, .002)
    for q in (.01, h * .25, h * .75, h - .01): o.box(0, .004, b, .025, z + q - .01, z + q + .01, m, .002)
def yuri_sminkbord():   # vitt bord med marmorskiva, två lådor och sminkspegel med lampor
    o = nolla(); b, d, h = 1.2, .48, .75; ma = mat('ljusmarmor', '#DDD0BE', .35); o.box(0, 0, b, d, h - .03, h, ma, .004); o.box(0, -.01, b - .03, d - .03, h - .14, h - .03, ma, .003); o.box(-.27, d / 2 - .014, .004, .004, h - .135, h - .035, GRAF, 0)
    for x in (-1, 1):
        for y in (-1, 1): pinne(o, (x * (b / 2 - .06), y * (d / 2 - .05), h - .1), (x * (b / 2 - .02), y * (d / 2 - .02), 0), .022, .015, VIT)
    B, H_ = .56, .76; o.box(0, -.19, B, .05, h + .01, h + .01 + H_, VIT, .006); o.box(0, -.163, B - .19, .006, h + .1, h + H_ - .08, mat('spegel', '#B4C3CC', .12), 0); gl = mat('sminkljus', '#FFF3DA', emit=1.6)
    for i in range(4): sph(*o.pt(-B / 2 + .05 + (B - .1) * i / 3, -.14), h + H_ - .035, .026, gl)
    for i in range(4):
        for s in (-1, 1): sph(*o.pt(s * (B / 2 - .05), -.14), h + .07 + .15 * i, .026, gl)
    o.cyl(-.42, .0, .05, h, h + .1, mat('korg', '#B08C5C', .9), .006); o.cyl(.4, -.08, .035, h, h + .15, mat('mugg', '#D9D2C6', .5), .006); o.cyl(.25, .08, .03, h, h + .06, TACK, .005)
def yuri_hylla_smal():   # smal vägghylla med sex plan
    o = nolla(); b, d, h = .3, .26, 1.9; o.box(0, -d / 2 + .012, b, .024, .06, h, VIT, .002); F = [BLA, GULD, TACK, EK, GRAF, mat('gronflaska', '#6FA05A', .3), mat('rosaflaska', '#D59A93', .4)]
    for i in range(6):
        z = .1 + .345 * i; o.box(0, 0, b, d, z, z + .05, VIT, .003); x = -.11
        while x < .11: w = random.uniform(.03, .05); o.cyl(x, random.uniform(-.03, .06), w / 2, z + .05, z + .05 + random.uniform(.06, .17), random.choice(F), .004, n=16); x += w + .012
def yuri_kokshylla():   # lång ekhylla med burkar, flaskor och glas
    o = nolla(); b, d, z = 1.9, .15, 1.1; o.box(0, 0, b, d, z, z + .03, EK, .003); o.box(0, -d / 2 + .008, b, .016, z + .03, z + .08, EK, .002); z += .03; gl = mat('klar', '#C9D3D8', .1, trans=.35); ko = mat('kork', '#B9793F', .9)
    o.cyl(-.84, .0, .065, z, z + .1, VIT, .006); g = GRN(); [blad((-.84, 0, z + .1), i * 2.4, .09, .05, .1, .04, g[i % 3], 4) for i in range(12)]
    for x, c in ((-.58, '#8FA07A'), (-.46, '#B79BC4'), (-.32, '#D8D5CC')): o.cyl(x, 0, .045, z, z + .13, mat('burk' + c, c, .4), .004)
    for x, c, h in ((-.2, '#5E6B2E', .15), (-.12, '#D98C96', .15), (-.05, '#26221F', .13), (.02, '#B4742D', .08)): o.cyl(x, 0, .024, z, z + h * .7, mat('fl' + c, c, .25), .004); o.cyl(x, 0, .01, z + h * .7, z + h, GRAF, 0)
    for x, h in ((.22, .3), (.33, .2), (.42, .2)): o.cyl(x, 0, .042, z, z + h, gl, .004); sph(*o.pt(x, 0), z + h + .012, .036, ko)
    o.cyl(.66, 0, .03, z, z + .22, SVART, .004)
    for x in (.79, .88): o.cyl(x, 0, .045, z, z + .1, gl, .004); o.cyl(x, 0, .04, z + .005, z + .05, SANG, 0); o.cyl(x, 0, .046, z + .1, z + .115, EK, .003)
def yuri_tavelhylla():   # två smala ekhyllor med ramar (ramarna är tomma)
    o = nolla(); d = .12; F = [mat('foto%d' % i, c, .7) for i, c in enumerate(('#8C8F92', '#C9C2B4', '#5F6468', '#D9D4C6'))]
    for z, L_ in ((.76, ((-.42, .3, .22), (-.12, .2, .28), (.12, .22, .17), (.4, .2, .26))), (1.12, ((-.38, .22, .3), (-.1, .24, .3), (.2, .24, .3), (.45, .16, .2)))):
        o.box(0, 0, 1.15, d, z, z + .016, EK, .002); o.box(0, d / 2 - .007, 1.15, .014, z, z + .045, EK, .002); o.box(0, -d / 2 + .007, 1.15, .014, z, z + .06, EK, .002)
        for i, (x, b, h) in enumerate(L_): o.box(x, -.02, b, .018, z + .016, z + .016 + h, EK, .002); o.box(x, -.0095, b - .03, .004, z + .031, z + h, F[(i + round(z * 10)) % 4], 0)
def yuri_kladhangare():   # svart stång med krokar och jackor
    o = nolla(); z = 1.62; b = 1.2; pinne(o, (-b / 2, .03, z), (b / 2, .03, z), .012, .012, SVART); [o.box(x * (b / 2 - .04), -.03, .04, .12, z - .05, z + .05, SVART, .003) for x in (-1, 1)]
    for i, c in enumerate(('#4A3A33', '#1D1E22', '#2A2B30', '#B79D74', '#1A1A1D')):
        x = -.46 + .23 * i; m = tyg('jacka%d' % i, c); L_ = (.72, .85, .78, .8, .7)[i]; o.box(x, .06, .2, .13, z - .06 - L_, z - .06, m, .05, 5); [o.box(x + s * .1, .07, .07, .09, z - .15 - L_ * .75, z - .12, m, .03, 4) for s in (-1, 1)]
def yuri_fontan():   # vattenfontän
    o = nolla(); o.cyl(0, 0, .105, 0, .16, VIT, .012); o.cyl(0, 0, .09, .155, .162, mat('fogg', '#9DA2A6', .5), 0); o.cyl(0, 0, .083, .16, .168, mat('vatten', '#DDE8EE', .08), .003); sph(*o.pt(0, 0), .168, .012, mat('vatten', '#DDE8EE', .08)); o.box(-.03, .1, .016, .012, .04, .11, GRAF, .003); sph(*o.pt(.05, .09), .02, .006, mat('blaled', '#4A7BFF', emit=6))
STAL = lambda: mat('krom', '#B9BDC2', .25, metal=.8)
def yuri_foder_solo():   # hög vit foderautomat med stålskål
    o = nolla(); o.box(0, -.07, .17, .17, 0, .3, VIT, .03, 5); o.box(0, -.07, .18, .18, .285, .31, VIT, .01, 4); o.box(0, .017, .09, .006, .06, .09, GRAF, .002); o.cyl(0, .09, .09, 0, .05, VIT, .01); o.cyl(0, .09, .08, .046, .053, STAL(), .003); o.cyl(0, .09, .06, .05, .054, mat('skalbotten', '#7C8084', .35, metal=.6), 0); o.box(.05, .0165, .012, .003, .12, .26, GRAF, 0)
def yuri_foder_stal():   # rund foderautomat, vit och stål
    o = nolla(); o.cyl(0, -.07, .105, 0, .19, VIT, .012); o.cyl(0, -.07, .1, .19, .275, STAL(), .002); o.cyl(0, -.07, .118, .275, .3, VIT, .008); o.cyl(0, .1, .095, 0, .07, VIT, .012); o.cyl(0, .1, .085, .066, .073, STAL(), .002); o.cyl(0, .1, .055, .07, .0745, mat('skalbotten', '#7C8084', .35, metal=.6), 0); [sph(*o.pt(x, .032), .15, .008, SVART) for x in (-.04, .04)]; sph(*o.pt(0, .034), .155, .005, mat('blaled', '#4A7BFF', emit=6))
def yuri_djurbadd():
    o = nolla(); m, m2 = tyg('badd', '#B9B4AC'), tyg('badd2', '#CFCAC1'); b, d = .8, .6; o.box(0, 0, b - .1, d - .1, .01, .1, m2, .04, 5)
    for s in (-1, 1): o.box(0, s * (d / 2 - .07), b, .14, 0, .2, m, .06, 6); o.box(s * (b / 2 - .07), 0, .14, d, 0, .2, m, .06, 6)
    for x, y, c in ((-.12, .05, '#B8322F'), (.08, -.06, '#4F8A4A'), (.18, .07, '#E5DDD0')): sph(*o.pt(x, y), .13, .035, mat('leksak' + c, c, .8))
def yuri_puff(): o = nolla(); o.cyl(0, 0, .23, .01, .43, mat('boucle', '#EFEBE3', 1, bump=90), .07)
def yuri_fluffmatta(): o = nolla(); o.box(0, 0, 2.0, 1.4, .001, .035, mat('fluff', '#DDD3C6', 1, bump=60), .016, 4)
def yuri_sang():   # säng med hög klädd gavel
    o = nolla(); m, m2 = tyg('taupe', '#978779'), tyg('taupe2', '#B5A493'); b, d = 1.8, 2.12; o.box(0, .04, b, d - .1, .04, .34, m, .03, 4); o.box(0, .05, b - .04, d - .14, .34, .56, SANG, .07, 5); o.box(0, -d / 2 + .06, b + .06, .12, 0, 1.18, m, .04, 5); o.box(0, .24, b + .03, 1.45, .47, .62, m2, .06, 5)
    for x in (-.44, .44): o.box(x, -.72, .72, .42, .56, .72, SANG, .07, 6); o.box(x * .8, -.5, .5, .2, .6, .86, m, .07, 6)
def yuri_stjarna():   # röd adventsstjärna i fönstret
    o = nolla(); z, m, m2 = 1.02, mat('stjr', '#A3222A', .8, emit=.25), mat('stjr2', '#7E1820', .8, emit=.15)
    for i in range(7):
        v = i * 2 * math.pi / 7 + math.pi / 2; w = math.pi / 7; q = lambda a, r: (r * math.cos(a), z + r * math.sin(a))
        for s, mm in ((1, m), (-1, m2)): A, B_ = q(v, .24), q(v + s * w, .09); nat([(0, .05, z), (A[0], 0, A[1]), (B_[0], 0, B_[1])], [(0, 1, 2)], mm); nat([(0, -.05, z), (A[0], 0, A[1]), (B_[0], 0, B_[1])], [(0, 1, 2)], mm)
    pinne(o, (0, 0, z + .2), (0, 0, z + .5), .003, .003, m, 6)
def yuri_strombrytare(ratt):   # svart fyrkantig ram, tryckknapp eller vridknapp
    o = nolla(); z = 1.05; o.box(0, -.004, .09, .008, z - .045, z + .045, mat('elsvart', '#17171A', .5), .002); lodrund(o, 0, z, .031, 0, .008, mat('elsvart2', '#2A2A2E', .45))
    if ratt: lodrund(o, 0, z, .021, .008, .026, mat('elsvart', '#17171A', .5))
for i_, n_, b_, d_, h_, k_, v_, f_ in (('spegel-ruta', 'Spegel med rutor, mässing', .62, .05, 1.23, 'storage', 4, yuri_spegel_ruta), ('tavla', 'Tavla, dansarna', .95, .05, 1.23, 'storage', 4, yuri_tavla), ('sminkbord', 'Sminkbord med spegel', 1.2, .48, 1.52, 'table', 4, yuri_sminkbord), ('hylla-smal', 'Smal vägghylla, vit', .3, .26, 1.9, 'storage', 4, yuri_hylla_smal),
    ('sang', 'Säng med klädd gavel', 1.86, 2.12, 1.18, 'bed', 4, yuri_sang), ('fjaderlampa', 'Taklampa, fjädrar', .6, .6, 2.08, 'lamp', 1, yuri_fjaderlampa), ('bordslampa', 'Bordslampa på skänken', .3, .3, 1.07, 'lamp', 1, yuri_bordslampa), ('golvljus', 'Hög ljusstake', .22, .22, 1.15, 'lamp', 1, yuri_golvljus),
    ('pengatrad', 'Pengaträd med ljusslinga', .7, .7, 1.55, 'plant', 1, yuri_pengatrad), ('draktrad', 'Drakträd i ställning', .7, .7, 1.25, 'plant', 1, yuri_draktrad), ('fredskalla', 'Fredskalla på skänken', .5, .5, 1.3, 'plant', 1, yuri_fredskalla), ('cordyline', 'Mörkröd växt på skänken', .5, .5, 1.3, 'plant', 1, yuri_cordyline), ('murgrona', 'Murgröna på skänken', .3, .3, .95, 'plant', 1, yuri_murgrona), ('orkide', 'Orkidéer på fönsterbrädan', .7, .3, 1.45, 'plant', 4, yuri_orkide),
    ('tavelhylla', 'Tavelhyllor, ek', 1.15, .12, 1.44, 'storage', 4, yuri_tavelhylla), ('kokshylla', 'Kökshylla, ek', 1.9, .15, 1.48, 'storage', 4, yuri_kokshylla), ('kladhangare', 'Klädhängare med jackor', 1.2, .22, 1.67, 'storage', 4, yuri_kladhangare), ('puff', 'Puff, vit', .46, .46, .43, 'chair', 1, yuri_puff), ('fluffmatta', 'Fluffig matta', 2.0, 1.4, .035, 'rug', 2, yuri_fluffmatta),
    ('djurbadd', 'Djurbädd', .8, .6, .2, 'storage', 2, yuri_djurbadd), ('fontan', 'Vattenfontän', .21, .21, .17, 'storage', 4, yuri_fontan), ('foder-solo', 'Foderautomat, hög', .18, .36, .31, 'storage', 4, yuri_foder_solo), ('foder-stal', 'Foderautomat, stål', .24, .4, .3, 'storage', 4, yuri_foder_stal), ('stjarna', 'Adventsstjärna, röd', .48, .1, 1.52, 'lamp', 2, yuri_stjarna),
    ('knapp', 'Lampknapp, svart', .09, .03, 1.1, 'storage', 4, lambda: yuri_strombrytare(False)), ('dimmer', 'Dimmer, svart', .09, .04, 1.1, 'storage', 4, lambda: yuri_strombrytare(True))): ny('yuri-' + i_, n_, MM, b_, d_, h_, k_, v_, f_)
# Tredje omgången foton (30 dec kväll): taklampor, garderoben runt sängen, städroboten, luftrenarna, barnens bord. Alla mått är gissade.
def yuri_golvljus():   # hög svart ljusstake: kula i golvet, smal stam, krage, mörkt ljus med låga
    o = nolla(); sph(*o.pt(0, 0), .055, .062, SVART); P = ((.1, .014), (.3, .011), (.62, .015), (.68, .012))
    for (a, r), (b, q) in zip(P, P[1:]): pinne(o, (0, 0, a), (0, 0, b), r, q, SVART)
    o.cyl(0, 0, .034, .68, .695, SVART, .004); o.cyl(0, 0, .022, .665, .705, SVART, .003); pinne(o, (0, 0, .7), (0, 0, 1.1), .017, .013, mat('vaxljus', '#3A2320', .5)); sph(*o.pt(0, 0), 1.125, .013, mat('laga', '#FFC46B', emit=7), 1.9)
K['yuri-golvljus'] = K['yuri-golvljus'][:7] + (yuri_golvljus,)
def yuri_brandvarnare():
    o = nolla(); z = 2.05; o.box(0, 0, .135, .135, z, z + .035, VIT, .022, 5); o.cyl(0, 0, .036, z - .003, z + .01, mat('larmring', '#C9CCCE', .5), .002); o.cyl(0, 0, .032, z - .005, z + .01, VIT, .002)
def yuri_ramhylla():   # ekhylla i svart metallram med ett kopparljus
    o = nolla(); z = .72; o.box(0, 0, .62, .2, z, z + .028, tra('ramek', '#A97C4C', '#CBA06C'), .003)
    for x in (-1, 1): o.box(x * .28, -.09, .022, .012, z - .02, z + .4, SVART, .002); o.box(x * .28, 0, .022, .19, z - .012, z, SVART, 0)
    o.box(0, -.09, .56, .012, z + .378, z + .4, SVART, .002); o.cyl(-.09, .01, .05, z + .028, z + .16, mat('koppar', '#B8704A', .25, metal=.8), .003); o.cyl(-.09, .01, .042, z + .155, z + .1605, mat('kopparin', '#6B3C28', .6), 0)
def yuri_spotlampa():   # svart skena med två lampor i nät
    o = nolla(); t = 2.05; o.cyl(0, 0, .05, t - .04, t, SVART, .004); o.box(0, 0, .52, .02, t - .05, t - .03, SVART, .003); g = mat('spotglod', '#FFE2B0', emit=2.4)
    for s in (-1, 1):
        a, b = (s * .2, .02, t - .1), (s * .3, .13, t - .2); pinne(o, (s * .2, 0, t - .05), (s * .2, .02, t - .12), .008, .008, SVART, 8); pinne(o, a, tuple(p + (q - p) * .12 for p, q in zip(a, b)), .055, .058, SVART, 20); pinne(o, a, b, .034, .034, g, 16)
        d = (Vector(b) - Vector(a)).normalized(); u = d.cross(Vector((0, 0, 1))).normalized(); w = d.cross(u)
        for i in range(14):
            q = (u * math.cos(i * math.pi / 7) + w * math.sin(i * math.pi / 7)) * .058; pinne(o, tuple(Vector(a) + q), tuple(Vector(b) + q), .003, .003, SVART, 5)
        for e in (.5, 1.0):
            k = [Vector(a) + (Vector(b) - Vector(a)) * e + (u * math.cos(i * math.pi / 8) + w * math.sin(i * math.pi / 8)) * .058 for i in range(17)]
            for p, q in zip(k, k[1:]): pinne(o, tuple(p), tuple(q), .004, .004, SVART, 5)
def yuri_kristall():   # liten rund taklampa med kristallstavar och mässing
    o = nolla(); t = 2.05; m = mat('massing', '#B98F48', .3, metal=.7); o.cyl(0, 0, .1, t, t + .03, m, .004); o.cyl(0, 0, .085, t - .03, t, m, .003); o.cyl(0, 0, .045, t - .17, t - .03, mat('kristallglod', '#FFE9BE', emit=2.6), .02)
    for i in range(16): v = i * math.pi / 8; o.cyl(.082 * math.cos(v), .082 * math.sin(v), .013, t - .23, t - .02, mat('kristall', '#EFE3C8', .08, trans=.3), .003, n=8)
    for i in range(16): v = i * math.pi / 8; sph(*o.pt(.082 * math.cos(v), .082 * math.sin(v)), t - .235, .011, m)
def yuri_fjaderboll():   # helt rund fjäderlampa
    o = nolla(); z, r = 1.5, .24; o.cyl(0, 0, .05, 2.03, 2.08, VIT, .01); pinne(o, (0, 0, z + r), (0, 0, 2.05), .004, .004, VIT, 8); m = [mat('fjad%d' % i, c, .95, emit=e) for i, (c, e) in enumerate((('#FFF3DC', .35), ('#FBE6C0', .5), ('#FFFAF0', .25)))]
    sph(*o.pt(0, 0), z, r * .94, m[1])
    for i in range(460): t = 1 - 2 * (i + .5) / 460; v = i * 2.39996; q = math.sqrt(1 - t * t); blad((r * q * .95 * math.cos(v), r * q * .95 * math.sin(v), z + r * t * .96), v + random.uniform(-.7, .7), .08, .042, .05 * t + .015, .055, m[i % 3], 3)
def yuri_stadrobot():   # vit städrobot i sin docka med två tankar
    o = nolla(); v = mat('robotvit', '#EDEEEE', .35); g = mat('robotgra', '#B9BDC0', .4); y = -.13
    o.box(0, .02, .36, .5, 0, .02, v, .01); o.box(0, y, .36, .24, .02, .16, mat('dockin', '#5A5E62', .7), .01)
    for s in (-1, 1): o.box(s * .165, y, .03, .25, .02, .2, v, .008)
    o.box(0, y, .36, .25, .15, .25, v, .015); o.box(0, y, .362, .252, .25, .29, g, .004); o.box(0, y, .36, .25, .29, .5, v, .018)
    for s in (-1, 1): o.cyl(s * .085, y, .068, .5, .512, v, .004); o.box(s * .085, y, .09, .014, .512, .522, g, .003)
    o.cyl(0, .09, .172, .025, .098, v, .012); o.cyl(0, .06, .042, .098, .118, v, .006); o.cyl(0, .06, .03, .118, .121, SVART, 0); o.box(0, .258, .2, .01, .04, .07, SVART, .003)
def yuri_luftrenare():
    o = nolla(); v = mat('robotvit', '#EDEEEE', .35); o.cyl(0, 0, .125, 0, .02, GRAF, .003); o.cyl(0, 0, .13, .02, .565, v, .006); o.cyl(0, 0, .128, .565, .58, mat('rentopp', '#3B3F44', .5), .004); o.cyl(0, 0, .05, .58, .584, SVART, .001)
    for j in range(9):
        for i in range(40): w = i * math.pi / 20; o.box(.1295 * math.cos(w), .1295 * math.sin(w), .006, .006, .05 + .02 * j, .058 + .02 * j, mat('hal', '#9DA2A6', .7), 0)
def yuri_tornflakt():   # vit tornfläkt som renar luften, med avlång öppning
    o = nolla(); v = mat('robotvit', '#EDEEEE', .35); o.cyl(0, 0, .105, 0, .2, v, .006); o.cyl(0, 0, .1, .2, .235, mat('robotgra', '#B9BDC0', .4), .002); o.cyl(0, 0, .105, .235, .36, v, .006); lodrund(o, 0, .29, .026, .098, .107, mat('displ', '#1D3C66', .2))
    n = 48; P = []
    for i in range(n): w = i * 2 * math.pi / n; c, s = math.cos(w), math.sin(w); P.append((.092 * c, .74 + (.27 if s > 0 else -.27) + .092 * s if abs(s) > 1e-6 else .74))
    P = [(.092 * math.cos(math.pi * i / 16), 1.0 + .092 * math.sin(math.pi * i / 16)) for i in range(17)] + [(-.092, .42), (-.05, .38), (.05, .38), (.092, .42)]
    for a, b in zip(P, P[1:] + P[:1]):
        V = [(a[0], -.055, a[1]), (b[0], -.055, b[1]), (b[0], .055, b[1]), (a[0], .055, a[1])]; k = .8; W_ = [(x * k, y, .74 + (z - .74) * (.95 if z > .74 else .98)) for x, y, z in V]
        nat(V + W_, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (3, 2, 6, 7)], v)
def yuri_sanglampa():   # hylla vid sängen med svart platta och böjlig läslampa
    o = nolla(); z = .8; o.box(0, 0, .34, .16, z, z + .025, tra('morkhylla', '#5A2F20', '#7C4630'), .003); o.box(0, -.074, .3, .012, z, z + .2, SVART, .003)
    P = [(-.09 - .02 * math.sin(t * 1.0) - .05 * (t / 3) ** 2, -.05 + .11 * (1 - math.cos(t)) / 2, z + .12 + .2 * math.sin(t)) for t in [i * .27 for i in range(11)]]
    for a, b in zip(P, P[1:]): pinne(o, a, b, .008, .008, SVART, 8)
    a = P[-1]; pinne(o, a, (a[0] - .01, a[1] + .02, a[2] - .1), .012, .032, SVART, 18)
TAUPE = lambda: mat('taupe', '#A79C92', .55)
def sanggarderob_skap(D):   # platsbyggda skåp runt sängen, y räknas från väggen
    o = nolla(); t = TAUPE(); k = mat('knopp', '#C09A55', .3, metal=.7); y = -D / 2 + .3; h = 2.2; sp = mat('taupe2', '#6E655D', .8)
    for s in (-1, 1):
        o.box(s * 1.2, y - .01, .6, .58, 0, h, t, .003); o.box(s * 1.2, y + .28, .004, .004, .06, h, sp, 0)
        for x in (-1, 1): o.box(s * 1.2 + x * .15, y + .288, .29, .018, .07, h - .54, t, .003); o.box(s * 1.2 + x * .15, y + .288, .29, .018, h - .53, h - .01, t, .003); sph(*o.pt(s * 1.2 + x * .03, y + .31), 1.0, .013, k); sph(*o.pt(s * 1.2 + x * .03, y + .31), h - .48, .013, k)
    o.box(0, y - .01, 1.8, .58, h - .6, h, t, .003)
    for i in range(4): x = -.675 + .45 * i; o.box(x, y + .288, .44, .018, h - .59, h - .01, t, .003); sph(*o.pt(x + (.19 if i % 2 == 0 else -.19), y + .31), h - .54, .013, k)
    o.box(0, y + .18, 2.96, .03, h, h + .014, mat('ledband', '#F4F7FF', emit=2.2), 0); o.box(0, -D / 2 + .01, 1.8, .02, 0, h - .6, t, 0)
def sanggarderob_sang(D):   # klädd gavel med knappar och säng
    o = nolla()
    g = tyg('taupetyg', '#A08F84'); o.box(0, -D / 2 + .08, 1.78, .1, .1, 1.15, g, .035, 5)
    for j in range(4):
        for i in range(8 - j % 2): sph(*o.pt(-.77 + .22 * i + (.11 if j % 2 else 0), -D / 2 + .131), .62 + .14 * j, .012, tyg('taupeknapp', '#7F7067'))
    b0 = -D / 2 + .13; L = D - .13; m = b0 + L / 2; o.box(0, m, 1.78, L, .05, .32, g, .02); o.box(0, m, 1.74, L - .04, .32, .55, SANG, .06, 5); o.box(0, m + L * .17, 1.8, L * .64, .47, .6, tyg('overkast', '#C0B0A3'), .05, 5)
    for s in (-1, 1): o.box(s * .44, b0 + .24, .72, .42, .55, .69, SANG, .065, 6); o.box(s * .36, b0 + .5, .46, .2, .57, .83, tyg('taupekudde', '#B9A79A'), .07, 6)
def yuri_sanggarderob(): sanggarderob_skap(2.15); sanggarderob_sang(2.15)
def yuri_garderob(): sanggarderob_skap(.62)   # Yuri 2026-12-30: "gerderob runt sängen vill jag ha utan sängen och den sängen vill jag ha för sig"
def yuri_sang(): sanggarderob_sang(2.15)
def yuri_projektor():   # rund liten projektor på fot
    o = nolla(); v = mat('robotvit', '#EDEEEE', .35); o.cyl(0, 0, .055, 0, .012, v, .003)
    for s in (-1, 1): o.box(s * .058, 0, .008, .04, .005, .1, v, .003)
    pinne(o, (0, -.085, .1), (0, .085, .1), .05, .05, v, 36); pinne(o, (0, .085, .1), (0, .088, .1), .045, .045, GRAF, 36); pinne(o, (0, .088, .1), (0, .09, .1), .025, .025, SVART, 24)
def yuri_barnbord():
    o = nolla(); o.box(0, 0, .75, .5, .45, .475, mat('barnvit', '#EFEAE2', .5), .012); b = tra('barntra', '#B9905F', '#D8B585')
    for x in (-1, 1):
        for y in (-1, 1): pinne(o, (x * .3, y * .18, .45), (x * .34, y * .22, 0), .02, .014, b)
def yuri_barnstol():
    o = nolla(); v = mat('barnvit', '#EFEAE2', .5); o.box(0, .01, .28, .28, .27, .295, v, .01); o.box(0, -.125, .27, .02, .42, .56, v, .009)
    for x in (-1, 1): pinne(o, (x * .1, .11, .27), (x * .13, .14, 0), .014, .011, v); pinne(o, (x * .115, -.115, .56), (x * .13, -.15, 0), .013, .012, v)
def yuri_tunnfatolj():   # liten rund vit fåtölj
    o = nolla(); g = tyg('teddy', '#EFEAE1'); n = 40; r = .24; o.cyl(0, 0, r - .02, .03, .27, g, .03); o.cyl(0, .02, r - .075, .25, .31, g, .025)
    Y, I = [], []
    for i in range(n + 1): v = math.radians(-215 + 250 * i / n); Y.append((r * math.cos(v), r * math.sin(v))); I.append(((r - .07) * math.cos(v), (r - .07) * math.sin(v)))
    prism([o.pt(*p) for p in Y + I[::-1]], .06, .46, g, .025, 4)
for i_, n_, b_, d_, h_, k_, v_, f_ in (('spotlampa', 'Taklampa, två spottar', .6, .3, 2.07, 'lamp', 4, yuri_spotlampa), ('kristall', 'Taklampa, kristall', .2, .2, 2.08, 'lamp', 1, yuri_kristall), ('fjaderboll', 'Taklampa, rund fjäderboll', .5, .5, 2.08, 'lamp', 1, yuri_fjaderboll), ('sanggarderob', 'Garderob runt sängen, med säng', 3.0, 2.15, 2.21, 'bed', 4, yuri_sanggarderob), ('sanglampa', 'Hylla med läslampa', .34, .16, 1.15, 'storage', 4, yuri_sanglampa),
    ('stadrobot', 'Städrobot med docka', .36, .5, .52, 'storage', 4, yuri_stadrobot), ('luftrenare', 'Luftrenare, rund', .26, .26, .58, 'storage', 1, yuri_luftrenare), ('tornflakt', 'Tornfläkt, vit', .21, .21, 1.09, 'storage', 4, yuri_tornflakt), ('ramhylla', 'Hylla i ek med svart ram', .62, .2, 1.12, 'storage', 4, yuri_ramhylla), ('brandvarnare', 'Brandvarnare', .14, .14, 2.09, 'storage', 1, yuri_brandvarnare),
    ('projektor', 'Projektor', .17, .18, .15, 'storage', 4, yuri_projektor), ('barnbord', 'Barnbord', .75, .5, .48, 'table', 2, yuri_barnbord), ('barnstol', 'Barnstol, vit', .3, .32, .56, 'chair', 4, yuri_barnstol), ('tunnfatolj', 'Liten fåtölj, vit', .48, .48, .46, 'chair', 4, yuri_tunnfatolj)): ny('yuri-' + i_, n_, MM, b_, d_, h_, k_, v_, f_)
# Köket och badrummen (Yuri 30 dec: "Jag vill kunna ändra köket också och toaletterna"): lösa delar som står där de satt. Köket är byggt efter hans foton.
# Luckorna finns i flera färger: id slutar på färgen, och hem3d.js (LUCKOR) låter honom byta färg på det som står i rummet.
LF = {'greige': ('#DAD5CB', 'greige'), 'vit': ('#F1F1EF', 'vit'), 'ek': (None, 'ek'), 'gron': ('#5F7263', 'grön'), 'svart': ('#2B2D30', 'svart')}
def lucka(f): return tra('luckek', '#A67C50', '#C9A272') if f == 'ek' else mat('lucka-' + f, LF[f][0], .5)
def knopp(o, x, z, y, f): m = mat('lucksilver', '#C9CCCE', .3, metal=.7) if f == 'svart' else SVART; pinne(o, (x, y, z), (x, y + .018, z), .005, .005, m, 8); o.box(x, y + .021, .034, .009, z - .005, z + .005, m, .002)
H_, D_ = .915, .62; YF = D_ / 2 - .03
def stomme(o, b, f, topp=True, h=H_):
    m = lucka(f); o.box(0, -.02, b, D_ - .06, .08, h - (.03 if topp else .021), mat('stomme' + f, {'ek': '#8F6B45', 'svart': '#1C1D1F'}.get(f, '#B5B0A7'), .7), 0); o.box(0, -.04, b, D_ - .12, 0, .08, m, 0)
    if topp: o.box(0, YF - .003, b - .02, .008, h - .038, h - .03, mat('ledband', '#F4F7FF', emit=2.2), 0); o.box(0, 0, b, D_, h - .03, h, mat('bankskiva', '#B9AFA2', .45), .002)
    return m
def front(o, x, b, z0, z1, f, m, kx=0, kz=None): o.box(x, YF, b - .005, .02, z0 + .002, z1 - .002, m, .002); knopp(o, x + kx, z1 - .06 if kz is None else kz, YF + .01, f)
def kok_disk(f):
    o = nolla(); b = 2.1; m = stomme(o, b, f)
    for i in range(4): front(o, -b / 2 + b / 4 * (i + .5), b / 4, .08, H_ - .04, f, m, .2 if i % 2 == 0 else -.2)
    x = .15; o.box(x, .02, .56, .42, H_, H_ + .004, SVART, .002); o.box(x, .035, .48, .33, H_ + .003, H_ + .005, mat('hoin', '#050607', .7), 0); o.cyl(x, .035, .03, H_ + .005, H_ + .007, STAL(), 0, n=20)
    P = [(x, -.2, H_)] + [(x, -.2 + .1 * (1 - math.cos(t * math.pi / 8)), H_ + .24 + .1 * math.sin(t * math.pi / 8)) for t in range(9)] + [(x, 0, H_ + .18)]
    for a, c in zip(P, P[1:]): pinne(o, a, c, .011, .011, SVART, 12)
    pinne(o, (x + .02, -.2, H_ + .06), (x + .08, -.2, H_ + .09), .006, .006, SVART, 8)
def kok_spis(f):
    o = nolla(); b = .75; m = stomme(o, b, f); z = (.08, .36, .64, H_ - .04)
    for j in range(3): front(o, 0, b, z[j], z[j + 1], f, m)
    o.box(0, .005, .7, .51, H_, H_ + .006, SVART, .002)
    for x, y, r in ((-.17, .12, .09), (-.17, -.12, .07), (.17, .12, .07), (.17, -.12, .09)): o.cyl(x, y, r, H_ + .006, H_ + .0066, mat('ring', '#5B5F63', .4), 0); o.cyl(x, y, r - .005, H_ + .0066, H_ + .0072, SVART, 0)
def kok_skap(f): o = nolla(); m = stomme(o, .52, f); front(o, 0, .52, .08, H_ - .04, f, m, .2)
def kok_lador(f):
    o = nolla(); m = stomme(o, .8, f); z = (.08, .4, .68, H_ - .04)
    for j in range(3): front(o, 0, .8, z[j], z[j + 1], f, m)
def kok_diskm(f): o = nolla(); m = stomme(o, .6, f); front(o, 0, .6, .08, H_ - .04, f, m); o.box(0, YF - .002, .56, .015, H_ - .042, H_ - .036, SVART, 0)
def kok_kyl(f):   # kyl och frys bakom höga luckor med svarta handtag
    o = nolla(); b, h = 1.53, 1.24; m = stomme(o, b, f, False, h); o.box(0, -.01, b, D_ - .02, h - .02, h, m, 0)
    for s in (-1, 1): o.box(s * b / 4, YF, b / 2 - .006, .02, .082, h - .022, m, .002); o.box(s * .05, YF + .03, .014, .014, .72, 1.12, SVART, .003); o.box(s * .05, YF + .018, .014, .02, .74, .755, SVART, 0); o.box(s * .05, YF + .018, .014, .02, 1.085, 1.1, SVART, 0)
def kok_ugn(f):   # två svarta ugnar över två lådor
    o = nolla(); b, h = .62, 1.24; m = stomme(o, b, f, False, h); o.box(0, -.01, b, D_ - .02, h - .02, h, m, 0); front(o, 0, b, .08, .24, f, m); front(o, 0, b, .24, .4, f, m); g = glasruta()
    for z0, z1 in ((.41, .84), (.85, 1.21)): o.box(0, YF + .002, b - .02, .026, z0, z1, SVART, .003); o.box(0, YF + .0155, b - .1, .003, z0 + .05, z1 - .1, g, 0); o.box(0, YF + .035, b - .12, .012, z1 - .09, z1 - .078, STAL(), .002); o.box(0, YF + .0155, .1, .003, z1 - .05, z1 - .025, mat('ugndisp', '#7FB4D8', emit=.6), 0)
def kok_vin(f):   # smal svart vinkyl och två stora lådor
    o = nolla(); b = 1.12; m = stomme(o, b, f); x = -b / 2 + .15; o.box(x, YF, .295, .024, .082, H_ - .042, SVART, .003); o.box(x, YF + .0125, .22, .002, .13, H_ - .1, glasruta(), 0); o.box(x + .1, YF + .025, .012, .014, .3, .75, STAL(), .003)
    for i in range(5): o.box(x, YF + .0138, .2, .001, .2 + .12 * i, .206 + .12 * i, mat('vinhylla', '#8A6A48', .6), 0)
    for z0, z1 in ((.08, .48), (.48, H_ - .04)): front(o, .15, b - .3, z0, z1, f, m, -.2); knopp(o, .35, z1 - .06, YF + .01, f)
def kok_o(f):
    o = nolla(); b, d = 1.6, .9; m = lucka(f); o.box(0, 0, b - .1, d - .1, 0, .08, m, 0); o.box(0, 0, b - .04, d - .04, .08, H_ - .03, m, .002); o.box(0, 0, b, d, H_ - .03, H_, mat('bankskiva', '#B9AFA2', .45), .003)
    for i in range(3): x = (i - 1) * (b - .04) / 3; o.box(x, d / 2 - .012, (b - .04) / 3 - .006, .02, .084, H_ - .04, m, .002); knopp(o, x, H_ - .1, d / 2 - .002, f)
def kok_vitrin(f):   # väggskåp med tre glasdörrar
    o = nolla(); b, d, z0, z1 = 1.2, .35, 1.3, 1.95; m = lucka(f); o.box(0, -.01, b, d - .02, z0, z1, m, .002); g = mat('vitrin', '#B7C4C9', .1); y = d / 2 - .008
    for i in range(3):
        x = (i - 1) * .4; o.box(x, y, .394, .016, z0 + .003, z1 - .003, m, .002); o.box(x, y + .009, .31, .002, z0 + .05, z1 - .05, g, 0); o.box(x, y + .0105, .012, .002, z0 + .05, z1 - .05, m, 0); o.box(x, y + .0105, .31, .002, (z0 + z1) / 2 - .006, (z0 + z1) / 2 + .006, m, 0)
def kok_overskap(f):
    o = nolla(); b, d, z0, z1 = 1.2, .37, 1.3, 1.95; m = lucka(f); o.box(0, -.01, b, d - .02, z0, z1, m, .002)
    for i in range(3): x = (i - 1) * .4; o.box(x, d / 2 - .008, .394, .018, z0 + .003, z1 - .003, m, .002); knopp(o, x + .15, z0 + .05, d / 2, f)
KOK = 'Kök'
for i_, n_, b_, d_, h_, f_, FF in (('disk', 'Diskbänk', 2.1, D_, 1.25, kok_disk, 0), ('spis', 'Spis med lådor', .75, D_, .92, kok_spis, 0), ('skap', 'Underskåp', .52, D_, H_, kok_skap, 0), ('lador', 'Lådskåp', .8, D_, H_, kok_lador, 0), ('diskm', 'Diskmaskin', .6, D_, H_, kok_diskm, 0), ('kyl', 'Kyl och frys', 1.53, D_, 1.24, kok_kyl, 0), ('ugn', 'Högskåp med två ugnar', .62, D_, 1.24, kok_ugn, 0), ('vin', 'Vinkyl och lådor', 1.12, D_, H_, kok_vin, 0), ('o', 'Köksö', 1.6, .9, H_, kok_o, 0), ('vitrin', 'Vitrinskåp på väggen', 1.2, .35, 1.95, kok_vitrin, 0), ('overskap', 'Väggskåp', 1.2, .37, 1.95, kok_overskap, 0)):
    for c_ in LF: ny('kok-%s-%s' % (i_, c_), n_, KOK, b_, d_, h_, 'storage', 4, lambda f_=f_, c_=c_: f_(c_))
def kran(o, x, y, z, m): pinne(o, (x, y, z), (x, y, z + .13), .014, .014, m, 16); o.box(x, y + .055, .022, .13, z + .125, z + .145, m, .004)
KROM = lambda: mat('krom2', '#C4C9CD', .18, metal=.85)
VT = lambda: mat('badvatten', '#DDE6EA', .1)
def handfat(b, d, f):
    o = nolla(); m = lucka(f); o.box(0, -.01, b - .02, d - .03, .18, .72, m, .002); n = 2 if b < .6 else 2
    if b > .6: [(o.box(0, d / 2 - .018, b - .03, .018, z, z + .262, m, .002), knopp(o, 0, z + .21, d / 2 - .009, f)) for z in (.185, .452)]
    else: o.box(0, d / 2 - .018, b - .03, .018, .185, .715, m, .002); knopp(o, b / 2 - .06, .65, d / 2 - .009, f)
    for x in (-1, 1): o.box(x * (b / 2 - .05), d / 2 - .06, .03, .03, 0, .18, m, .003); o.box(x * (b / 2 - .05), -d / 2 + .05, .03, .03, 0, .18, m, .003)
    o.box(0, 0, b, d, .72, .82, PORS, .015, 4); o.cyl(0, .03, min(b * .36, .25), .8195, .8205, VT(), 0, ry=d * .3); o.cyl(0, .03, .018, .8205, .8215, KROM(), 0, n=16); kran(o, 0, -d / 2 + .055, .82, KROM())
def badbank(f):
    o = nolla(); b, d, h = 1.3, .45, .86; m = lucka(f); o.box(0, -.01, b, d - .03, .08, h - .025, m, .002); o.box(0, -.03, b, d - .1, 0, .08, m, 0); o.box(0, 0, b, d, h - .025, h, mat('bankskiva', '#B9AFA2', .45), .002)
    for i in range(3): x = (i - 1) * b / 3; o.box(x, d / 2 - .016, b / 3 - .006, .018, .084, h - .03, m, .002); knopp(o, x + .14, h - .1, d / 2 - .007, f)
def hogskap(f):
    o = nolla(); b, d, h = .4, .35, 1.24; m = lucka(f); o.box(0, -.01, b, d - .02, .06, h, m, .002)
    for z0, z1 in ((.064, .62), (.626, h - .004)): o.box(0, d / 2 - .009, b - .006, .018, z0, z1, m, .002); knopp(o, .15, (z1 - .06) if z0 < .1 else z0 + .06, d / 2, f)
def toalett(vagg):
    o = nolla(); d = .56 if vagg else .68; y = d / 2 - .235
    if vagg: o.cyl(0, y - .01, .15, .12, .3, PORS, .05, ry=.2); o.box(0, -d / 2 + .1, .3, .2, .14, .36, PORS, .04); o.box(0, -d / 2 + .006, .24, .012, .86, 1.02, mat('spol', '#D9DCDE', .3), .002); [o.box(x, -d / 2 + .014, .09, .006, .89, .99, KROM(), .002) for x in (-.055, .055)]
    else: o.cyl(0, y - .04, .13, 0, .3, PORS, .03, ry=.21); o.box(0, -d / 2 + .09, .36, .17, .36, .8, PORS, .035, 5); o.box(0, -d / 2 + .15, .24, .28, 0, .38, PORS, .04); o.cyl(0, -d / 2 + .09, .028, .8, .808, KROM(), .002, n=24)
    o.cyl(0, y, .185, .28, .4, PORS, .03, ry=.235); o.cyl(0, y, .18, .4, .428, VIT, .012, ry=.23); o.box(0, y - .2, .3, .06, .4, .43, VIT, .01)
def badkar(fri):
    o = nolla(); b, d = (1.7, .78) if fri else (1.5, .7)
    if fri:
        for i in range(10): t = i / 10; k = .82 + .18 * t ** .7; o.cyl(0, 0, b / 2 * k, .02 + .056 * i, .02 + .056 * (i + 1) + .002, PORS, 0, ry=d / 2 * k)
        o.cyl(0, 0, b / 2, .56, .59, PORS, .012, ry=d / 2); o.cyl(0, 0, b / 2 - .045, .59, .5915, VT(), 0, ry=d / 2 - .045); pinne(o, (0, -d / 2 - .02, 0), (0, -d / 2 - .02, .95), .014, .014, KROM()); pinne(o, (0, -d / 2 - .02, .94), (0, -.2, .92), .012, .012, KROM())
    else:
        o.box(0, 0, b, d, 0, .56, PORS, .03, 5); P = []
        for cx_, cy_, a0 in ((b / 2 - .2, d / 2 - .19, 0), (-b / 2 + .2, d / 2 - .19, 90), (-b / 2 + .2, -d / 2 + .19, 180), (b / 2 - .2, -d / 2 + .19, 270)):
            for t in range(9): a = math.radians(a0 + t * 11.25); P.append(o.pt(cx_ + .13 * math.cos(a), cy_ + .13 * math.sin(a)))
        prism(P, .56, .5615, VT(), 0); o.cyl(-b / 2 + .3, 0, .025, .5615, .563, KROM(), 0, n=20); kran(o, b / 2 - .06, 0, .56, KROM())
def dusch():   # duschhörna med två glasväggar
    o = nolla(); b = .9; g = mat('duschglas', '#BFD5DD', .05, trans=.72); h = 1.24; o.box(0, 0, b, b, 0, .035, PORS, .01); o.box(0, 0, .5, .06, .035, .037, STAL(), 0); o.box(b / 2 - .006, 0, .012, b - .02, .035, h, g, 0); o.box(-.2, b / 2 - .006, b - .42, .012, .035, h, g, 0)
    for x, y in ((b / 2 - .006, b / 2 - .006), (b / 2 - .006, -b / 2 + .01), (-b / 2 + .01, b / 2 - .006)): o.box(x, y, .02, .02, .03, h, SVART, .002)
    o.box(b / 2 - .006, 0, .02, b - .02, h - .015, h, SVART, 0); o.box(-.2, b / 2 - .006, b - .42, .02, h - .015, h, SVART, 0); pinne(o, (-.1, -b / 2 + .04, .7), (-.1, -b / 2 + .04, 1.9), .01, .01, SVART); pinne(o, (-.1, -b / 2 + .04, 1.9), (-.1, -b / 2 + .32, 1.9), .01, .01, SVART); o.cyl(-.1, -b / 2 + .32, .11, 1.86, 1.875, SVART, .003); o.box(-.1, -b / 2 + .04, .22, .04, .98, 1.02, SVART, .008)
def maskin(o, z, tork):
    o.box(0, 0, .6, .58, z, z + .845, VIT, .012); y = .29; lodrund(o, 0, z + .42, .19, y, y + .02, mat('luckring', '#C7CBCE', .3)); lodrund(o, 0, z + .42, .145, y + .02, y + .026, glasruta()); o.box(0, y + .001, .57, .006, z + .71, z + .83, mat('panel', '#E1E3E4', .4), 0); lodrund(o, .0 if tork else -.05, z + .77, .032, y, y + .02, KROM()); o.box(.17, y + .006, .13, .004, z + .745, z + .795, SVART, 0)
def tvattpelare(): o = nolla(); maskin(o, 0, False); maskin(o, .855, True)
def handdukstork():
    o = nolla(); m = KROM()
    for x in (-1, 1): pinne(o, (x * .24, 0, .45), (x * .24, 0, 1.23), .012, .012, m)
    for i in range(9): z = .48 + .09 * i; pinne(o, (-.24, 0, z), (.24, 0, z), .008, .008, m, 10)
    h = tyg('handduk', '#CFC0AE'); o.box(-.03, .02, .3, .018, .62, 1.03, h, .008); o.box(-.03, -.018, .3, .014, .75, 1.03, h, .006); o.box(-.03, 0, .3, .05, 1.02, 1.035, h, .008)
def spegelskap(): o = nolla(); o.box(0, 0, .7, .13, .9, 1.24, VIT, .002); [o.box(x * .175, .066, .345, .006, .904, 1.236, mat('spegel', '#B4C3CC', .12), 0) for x in (-1, 1)]
def tvattkorg():
    o = nolla(); a, b = mat('korg', '#B08C5C', .9), mat('korg2', '#8D6C42', .95)
    for i in range(24): o.cyl(0, 0, .19 + (.004 if i % 2 else 0), .022 * i, .022 * (i + 1), a if i % 2 else b, .005, n=36)
    o.cyl(0, 0, .2, .528, .555, a, .01)
BAD = 'Badrum'
for c_ in LF:
    ny('bad-stort-' + c_, 'Tvättställ med lådor', BAD, .8, .46, 1.0, 'storage', 4, lambda c_=c_: handfat(.8, .46, c_)); ny('bad-litet-' + c_, 'Litet tvättställ', BAD, .45, .36, 1.0, 'storage', 4, lambda c_=c_: handfat(.45, .36, c_)); ny('bad-bank-' + c_, 'Bänkskåp', BAD, 1.3, .45, .86, 'storage', 4, lambda c_=c_: badbank(c_)); ny('bad-hog-' + c_, 'Högskåp', BAD, .4, .35, 1.24, 'storage', 4, lambda c_=c_: hogskap(c_))
for i_, n_, b_, d_, h_, v_, f_ in (('toalett', 'Toalett', .38, .68, .81, 4, lambda: toalett(False)), ('toalett-vagg', 'Vägghängd toalett', .38, .56, 1.02, 4, lambda: toalett(True)), ('badkar', 'Badkar', 1.5, .7, .73, 4, lambda: badkar(False)), ('badkar-fri', 'Fristående badkar', 1.7, .82, .95, 4, lambda: badkar(True)), ('dusch', 'Duschhörna', .9, .9, 1.9, 4, dusch), ('tvattmaskin', 'Tvättmaskin', .6, .62, .85, 4, lambda: maskin(nolla(), 0, False)), ('torktumlare', 'Torktumlare', .6, .62, .85, 4, lambda: maskin(nolla(), 0, True)),
    ('tvattpelare', 'Tvättmaskin och torktumlare', .6, .62, 1.7, 4, tvattpelare), ('handdukstork', 'Handdukstork', .5, .1, 1.24, 4, handdukstork), ('spegelskap', 'Spegelskåp', .7, .14, 1.24, 4, spegelskap), ('tvattkorg', 'Tvättkorg', .4, .4, .56, 1, tvattkorg)): ny('bad-' + i_, n_, BAD, b_, d_, h_, 'storage', v_, f_)
# Ytterdörren, badrummen och toaletten efter Yuris bilder 2026-12-30 (måtten uppskattade ur fotona)
def yuri_ytterdorr():   # hans foton: slät dörr i mörkt trä, vit karm, brevinkast, två lås, handtag och krans utåt, ringklocka med kamera på karmen
    o = nolla(); k = mat('karm', '#EDEBE6', .5); b, h = .775, 2.08; t = mat('dorrblad', '#38200F', .45); T = [mat('dorrtra%d' % i, c, .45) for i, c in enumerate(('#3A2013', '#2F190E', '#432718', '#351D11'))]
    for s in (-1, 1):
        o.box(s * (b / 2 - .03), 0, .06, .27, 0, h, k, .004)
        for y in (-.142, .142): o.box(s * (b / 2 - .012), y, .11, .014, 0, h + .03, k, .003)
    o.box(0, 0, b - .122, .268, h - .06, h - .001, k, .003); o.box(0, 0, b - .122, .2, .001, .025, EKM, .003)
    for y in (-.142, .142): o.box(0, y, b - .136, .013, h - .05, h + .029, k, .003)
    B = b - .126; o.box(0, -.06, B, .05, .026, h - .062, t, .002)
    for i in range(24):   # stående ådring
        x = -B / 2 + B * (i + .5) / 24
        for y in (-.0865, -.0335): o.box(x, y, B / 24, .003, .028, h - .064, T[(i * 7 + i // 3) % 4], 0)
    for y, s in ((-.089, -1), (-.031, 1)):   # handtaget sitter till höger utifrån (här -x), gångjärnen till vänster
        o.box(-.265, y + s * .004, .045, .008, .98, 1.05, KROM(), .003); pinne(o, (-.265, y, 1.015), (-.265, y + s * .05, 1.015), .01, .01, KROM()); o.box(-.215, y + s * .05, .12, .016, 1.005, 1.025, KROM(), .005)
        for z in (1.13, 1.52): pinne(o, (-.265, y, z), (-.265, y + s * .015, z), .024, .022, KROM(), 20)
    o.box(.02, -.093, .24, .012, .78, .87, KROM(), .003); o.box(.02, -.1, .2, .006, .825, .85, STAL(), .001); pinne(o, (0, -.086, 1.53), (0, -.095, 1.53), .008, .008, KROM())
    random.seed(7); g = [mat('gran%d' % i, c, .9) for i, c in enumerate(('#24402E', '#1B3324', '#33543B'))]
    for i in range(70): v = random.uniform(0, 6.283); r = random.uniform(.11, .185); x, z = .02 + r * math.cos(v), 1.26 + r * math.sin(v); w = v + random.uniform(-.9, .9); pinne(o, (x, -.1, z), (x + .06 * math.cos(w), -.115, z + .06 * math.sin(w)), .014, .004, g[i % 3], 6)
    for i in range(9): v = i * .7 + .3; pinne(o, (.02 + .15 * math.cos(v), -.115, 1.26 + .15 * math.sin(v)), (.02 + .15 * math.cos(v), -.13, 1.26 + .15 * math.sin(v)), .013, .008, (VIT, mat('kransband', '#B5623A', .8))[i % 2], 10)
    o.box(-b / 2 + .012, -.158, .045, .018, 1.18, 1.34, VIT, .008); o.box(-b / 2 + .012, -.168, .04, .006, 1.285, 1.33, SVART, .003)
def yuri_trapphus():   # trapphuset utanför dörren, efter hans foton: gråspräckligt stengolv, trappan ner och upp med svart räcke, hissen
    o = nolla(); B, D = 4.3, 4.32   # x från dörrväggen, y från badrumsväggen till toalettväggen
    X, Y = lambda x: x - B / 2, lambda y: y - D / 2
    def r(x0, x1, y0, y1, z0, z1, m, bev=0): o.box(X((x0 + x1) / 2), Y((y0 + y1) / 2), x1 - x0, y1 - y0, z0, z1, m, bev)
    S = [mat('terrazzo%d' % i, c, .55, bump=90) for i, c in enumerate(('#8B8783', '#817D7A', '#918E89'))]; ST = mat('trappsten', '#7C7876', .6, bump=90); FOG = mat('terrafog', '#66625F', .8); GUL, VI = mat('trappgul', '#E3BE8A', .7), mat('trappvit', '#E6E1D8', .7)
    r(0, B, 2.78, D, .0005, .012, FOG)
    n, m = 14, 5
    for i in range(n):
        for j in range(m): r(B * i / n + .004, B * (i + 1) / n - .004, 2.78 + (D - 2.78) * j / m + .004, 2.78 + (D - 2.78) * (j + 1) / m - .004, .002, .016, S[(i * 5 + j * 3 + i * j) % 3])
    for i in range(8):   # ner: varje steg mörkare, djupet går inte att visa under golvet
        c = max(.16, 1 - .115 * (i + 1)); q = '#%02X%02X%02X' % tuple(int(v * c) for v in (124, 120, 118)); r(.06, 1.02, 2.775 - .27 * (i + 1) + .006, 2.775 - .27 * i, .0005, .014 - .0012 * i, mat('ner%d' % i, q, .8))
    r(0, .055, .05, 2.77, .0005, 1.35, VI); r(.0005, .062, .06, 2.765, .001, 1.05, GUL)
    for i in range(8): r(1.12, 2.1, 2.7 - .27 * (i + 1), 2.7 - .27 * i + .025, .001, .165 * (i + 1), ST, .008)   # upp
    r(1.06, 1.115, .54, 2.76, .001, .05, ST); r(2.104, 2.2, .05, 2.76, .001, 1.35, GUL)
    for x in (1.09,):
        for i in range(12): y = 2.72 - .19 * i; z = max(.05, .165 * (2.7 - y) / .27); pinne(o, (X(x), Y(y), z - .02), (X(x), Y(y), z + .86), .008, .008, SVART, 8)
        pinne(o, (X(x), Y(2.76), .9), (X(x), Y(.63), .9 + .165 * 2.07 / .27), .02, .02, SVART, 12); pinne(o, (X(x), Y(2.76), .02), (X(x), Y(2.76), .9), .016, .016, SVART, 12)
    x0, x1 = 2.2, B; r(x0, x1, 1.2, 2.62, .001, 1.35, GUL); r(x0 + .35, x1 - .25, 2.621, 2.65, .012, 1.349, STAL()); w = (x1 - x0 - .72) / 4   # hissen
    for i in range(4): r(x0 + .41 + w * i + .004, x0 + .41 + w * (i + 1) - .004, 2.651, 2.662, .014, 1.345, mat('hissdorr%d' % (i % 2), ('#9C9791', '#8B867F')[i % 2], .35, metal=.6))
    r(x0 + .15, x0 + .27, 2.621, 2.633, .92, 1.1, STAL()); r(x0 + .185, x0 + .235, 2.6335, 2.636, 1.0, 1.06, mat('hissljus', '#7FC4FF', .4, emit=1.2)); r(x0 + .3, x1 - .2, 2.663, 2.78, .001, .02, STAL())
def fronter(o, b, d, z0, z1, delar, m):   # lådor med vita greppflikar överst
    z = z0
    for i, a in enumerate(delar):
        h = (z1 - z0) * a; o.box(0, d / 2 - .012, b, .018, z + .002, z + h - .003, m, .002); o.box(0, d / 2 + .003, min(.14, b * .3), .014, z + h - .026, z + h - .012, PORS, .004); z += h
def yuri_tvattstall(b, d, kran_x=0):   # hängande, vita lådor, tjockt handfat med rektangulär ho
    o = nolla(); m = lucka('vit'); o.box(0, -.012, b - .04, d - .04, .28, .74, m, .002); fronter(o, b - .04, d - .012, .28, .738, (.5, .5), m); o.box(0, 0, b, d, .74, .84, PORS, .014, 4)
    hx, hb = (.06, b * .56) if kran_x else (0, b * .62); o.box(hx, .03, hb, d * .56, .8395, .8415, VT(), .0009, 1); o.cyl(hx, .03, .018, .8415, .8425, KROM(), 0, n=20); kran(o, kran_x, -d / 2 + .06 if not kran_x else -.02, .84, KROM())
def yuri_bank():   # vit bänk med ekskiva och två släta luckor
    o = nolla(); b, d, h = 1.4, .5, .9; m = lucka('vit'); o.box(0, -.012, b - .02, d - .05, .07, h - .03, m, .002); o.box(0, -.04, b - .06, d - .12, 0, .07, GRAF, 0); o.box(0, 0, b, d, h - .03, h, tra('bankek', '#A67C50', '#C9A272'), .002)
    for x0, x1 in ((-b / 2 + .012, .13), (.134, b / 2 - .012)): o.box((x0 + x1) / 2, d / 2 - .026, x1 - x0, .018, .074, h - .034, m, .002)
def yuri_bankskap():   # väggskåpet över bänken med två korgar ovanpå
    o = nolla(); m = lucka('vit'); b, d, z0, z1 = 1.25, .35, 1.4, 1.85; o.box(0, -.01, b, d - .02, z0, z1, m, .002)
    for x0, x1 in ((-b / 2 + .002, .1), (.104, b / 2 - .002)): o.box((x0 + x1) / 2, d / 2 - .01, x1 - x0, .018, z0 + .002, z1 - .002, m, .002)
    k = mat('repkorg', '#CDBCA3', .95, bump=120)
    for x in (.02, .4): o.box(x, 0, .34, .27, z1 + .002, z1 + .24, k, .05, 5); o.box(x, 0, .27, .2, z1 + .2, z1 + .243, mat('repkorg2', '#8F7E68', .95), .02)
def yuri_badkar():   # emaljerat badkar på fötter, duschdraperi vid tvättmaskinen, blandare och duschstång i andra änden
    o = nolla(); b, d = 1.5, .7; o.box(0, 0, b, d, .5, .56, PORS, .025, 5); o.box(0, 0, b - .16, d - .14, .18, .52, PORS, .1, 6)
    for x in (-.52, .52):
        for y in (-.2, .2): o.box(x, y, .06, .06, 0, .24, PORS, .012)
    P = []
    for cx_, cy_, a0 in ((b / 2 - .2, d / 2 - .19, 0), (-b / 2 + .2, d / 2 - .19, 90), (-b / 2 + .2, -d / 2 + .19, 180), (b / 2 - .2, -d / 2 + .19, 270)):
        for t in range(9): a = math.radians(a0 + t * 11.25); P.append(o.pt(cx_ + .13 * math.cos(a), cy_ + .12 * math.sin(a)))
    prism(P, .56, .5615, VT(), 0); o.cyl(b / 2 - .36, 0, .025, .5615, .563, KROM(), 0, n=20); s = 1
    pinne(o, (s * (b / 2 - .03), -.05, .8), (s * (b / 2 - .03), -.05, 1.9), .011, .011, KROM()); o.box(s * (b / 2 - .05), -.05, .05, .28, .8, .845, KROM(), .012); pinne(o, (s * (b / 2 - .03), -.05, 1.8), (s * (b / 2 - .16), -.05, 1.76), .012, .012, KROM()); pinne(o, (s * (b / 2 - .16), -.05, 1.775), (s * (b / 2 - .17), -.05, 1.75), .05, .055, KROM(), 24)
    c = tyg('draperi', '#B5A598')
    for i in range(7): o.cyl(-b / 2 + .035 + .045 * i, d / 2 + .02 + (.012 if i % 2 else -.012), .032, .1, 1.92, c, .01, n=20)
    pinne(o, (-b / 2, d / 2 + .02, 1.94), (b / 2, d / 2 + .02, 1.94), .011, .011, KROM())
    o.box(.12, d / 2 + .006, .42, .02, .3, .585, tyg('badhandduk', '#A2958A'), .008); o.box(.12, d / 2 - .03, .42, .09, .561, .585, tyg('badhandduk', '#A2958A'), .008)
def yuri_toalettlada():   # vägghängd toalett på låda med spolknapp, två flätade korgar ovanpå
    o = nolla(); D = .76; y = D / 2 - .235; bak = -D / 2 + .1; w = mat('wclada', '#EFECE4', .6); o.box(0, bak, .58, .2, 0, 1.14, w, .002); o.box(0, bak + .104, .25, .012, .88, 1.04, mat('spol', '#D9DCDE', .3), .003)
    for x in (-.06, .06): o.box(x, bak + .112, .1, .005, .9, 1.02, PORS, .002)
    o.cyl(0, y - .02, .15, .14, .32, PORS, .05, ry=.2); o.box(0, bak + .2, .28, .22, .16, .37, PORS, .04); o.cyl(0, y, .185, .29, .41, PORS, .03, ry=.235); o.cyl(0, y, .18, .41, .438, VIT, .012, ry=.23); o.box(0, y - .2, .3, .06, .41, .44, VIT, .01)
    for x, r, c in ((-.14, .1, '#B79A70'), (.13, .085, '#A07A48')):
        for i in range(8): o.cyl(x, bak, r + (.004 if i % 2 else 0), 1.142 + .018 * i, 1.142 + .018 * (i + 1), mat('wckorg' + c, c, .95), .004, n=30)
        o.cyl(x, bak, r + .008, 1.286, 1.305, mat('wclock' + c, c, .95), .006, n=30)
def yuri_dusch():   # duschhörna i glas med snedställd dörr, kromade stolpar, takdusch. Hörnet ligger bak till höger, som i badrummet
    o = nolla(); b = .92; g = mat('duschglas2', '#C6D8D8', .05, trans=.78); h = 1.9; c = KROM(); e = b / 2; s = .5   # väggarna: baksidan (y = -e) och höger (x = e)
    o.cyl(.05, .0, .07, .001, .006, STAL(), .001, n=32)
    def glas(x0, y0, x1, y1):
        n_ = math.hypot(x1 - x0, y1 - y0); tx, ty = -(y1 - y0) / n_ * .004, (x1 - x0) / n_ * .004
        prism([o.pt(x0 + tx, y0 + ty), o.pt(x1 + tx, y1 + ty), o.pt(x1 - tx, y1 - ty), o.pt(x0 - tx, y0 - ty)], .012, h, g, 0)
        for z in (.006, h): pinne(o, (x0, y0, z), (x1, y1, z), .007, .007, c)
    P = [(-e, -e + .02), (-e, .04), (-.04, e), (e - .02, e)]
    for p, q in zip(P, P[1:]): glas(*p, *q)
    for i, (x, y) in enumerate(P): pinne(o, (x, y, 0), (x, y, h + .02), .02 if i in (0, 3) else .01, .02 if i in (0, 3) else .01, c, 20)
    pinne(o, (-.2, .27, .95), (-.2, .27, 1.12), .012, .012, c)
    x = e - .05; pinne(o, (x, -.1, .95), (x, -.1, 2.05), .011, .011, c); pinne(o, (x, -.1, 2.05), (x - .3, -.1, 2.05), .011, .011, c); o.cyl(x - .3, -.1, .12, 2.01, 2.03, c, .004); o.box(x, -.1, .05, .3, .95, .995, c, .012); o.box(x - .01, .08, .09, .2, .5, .52, c, .003); o.box(x - .01, .08, .06, .16, .521, .68, mat('flaskor', '#46637F', .4), .02)
def yuri_ljusspegel():   # spegelskåp med ljuslist och hylla nertill
    o = nolla(); b, z0, z1 = .8, 1.02, 1.95; o.box(0, 0, b, .15, z0, z1, VIT, .003); o.box(0, .0765, b - .02, .004, z0 + .17, z1 - .01, mat('spegelljus', '#FFFFFF', .4, emit=1.4), 0)
    for x in (-1, 1): o.box(x * (b / 4 - .013), .08, b / 2 - .032, .005, z0 + .19, z1 - .035, mat('spegel', '#B4C3CC', .12), 0)
    o.box(0, .0765, b - .05, .003, z0 + .02, z0 + .15, mat('hyllskugga', '#C9CBCB', .8), 0)
def yuri_pall(): o = nolla(); m = mat('pall', '#B8B3AA', .5); o.box(0, 0, .36, .26, .19, .23, m, .018, 5); [o.box(x * .13, 0, .1, .27, 0, .2, m, .03, 5) for x in (-1, 1)]; o.box(0, 0, .05, .025, .2295, .231, GRAF, .0004)
def yuri_filtkorg():
    o = nolla(); a, b = mat('filt', '#83715F', .95, bump=120), mat('filt2', '#6F5F50', .95, bump=120)
    for i in range(5):
        for s in (-1, 1):
            for j in range(5): o.box(-.18 + .09 * j, s * .165, .088, .02, .075 * i, .075 * i + .073, a if (i + j) % 2 else b, .006)
            for j in range(4): o.box(s * .225, -.12 + .08 * j, .02, .078, .075 * i, .075 * i + .073, b if (i + j) % 2 else a, .006)
    o.box(0, 0, .43, .31, .005, .03, b, 0)
def yuri_nisch():   # den höga öppna hyllan i ek i hallen, med plattan på väggen
    o = nolla(); t = tra('nischek', '#8F7550', '#B39870'); b, d, h = .95, .36, 2.4; o.box(0, -d / 2 + .008, b - .05, .014, .001, h - .001, t, 0)
    for s in (-1, 1): o.box(s * (b / 2 - .012), 0, .024, d, 0, h, t, .002)
    for z in (.1, .46, 1.72, 2.05, h - .024): o.box(0, .003, b - .05, d - .012, z, z + .022, t, .001)
    o.box(0, d / 2 - .02, b - .05, .015, 0, .099, t, 0); o.box(-.02, -d / 2 + .03, .34, .024, 1.28, 1.51, SVART, .006); o.box(-.02, -d / 2 + .043, .3, .003, 1.3, 1.49, mat('plattskarm', '#5D86C9', .3, emit=.5), 0)
    for x, r in ((-.1, .055), (.16, .07)): o.cyl(x, .02, r, .483, .75, mat('nischvas', '#3B3E42', .25), .02, n=32)
    for x in (-.18, 0, .16): o.cyl(x, .02, .045, 1.743, 1.86, mat('ljuslykta', '#8A7457', .2, emit=.25), .004, n=28)
    o.box(-.24, .02, .24, .2, .123, .27, mat('nischkorg', '#C8B594', .95, bump=120), .02); o.cyl(.2, .02, .12, .123, .28, mat('nischkorg2', '#A98F68', .95, bump=120), .03)
def yuri_wchylla():   # svart ram med hyllplan i trä
    o = nolla(); b, d, z0, z1 = .6, .15, 1.0, 1.35
    for y in (-d / 2 + .008, d / 2 - .008):
        for z in (z0, z1 - .014): o.box(0, y, b, .014, z, z + .014, SVART, .001)
        for s in (-1, 1): o.box(s * (b / 2 - .007), y, .0138, .0138, z0 + .0145, z1 - .0145, SVART, .001)
    o.box(0, 0, b - .03, d - .034, z0 + .05, z0 + .07, tra('wcek', '#A67C50', '#C9A272'), .002)
    for x, h, c in ((-.18, .05, '#C98F7A'), (.0, .06, '#B4543F'), (.2, .19, '#2A2C2F')): o.box(x, 0, .1, .07, z0 + .071, z0 + .071 + h, mat('wcburk' + c, c, .4), .01)
for i_, n_, b_, d_, h_, v_, f_ in (('ytterdorr', 'Ytterdörr', .8, .3, 2.1, 4, yuri_ytterdorr), ('trapphus', 'Trapphuset', 4.3, 4.32, 1.9, 4, yuri_trapphus), ('tvattstall-stort', 'Tvättställ med två lådor', 1.0, .48, .98, 4, lambda: yuri_tvattstall(1.0, .48)), ('tvattstall-mellan', 'Tvättställ, 65 cm', .65, .46, .98, 4, lambda: yuri_tvattstall(.65, .46)), ('tvattstall-litet', 'Litet tvättställ', .45, .3, .98, 4, lambda: yuri_tvattstall(.45, .3, -.15)),
        ('bank', 'Vit bänk med ekskiva', 1.4, .5, .9, 4, yuri_bank), ('bankskap', 'Väggskåp med korgar', 1.25, .35, 2.09, 4, yuri_bankskap), ('badkar', 'Badkar med draperi', 1.5, .76, 1.95, 4, yuri_badkar), ('toalettlada', 'Toalett på låda', .58, .76, 1.31, 4, yuri_toalettlada), ('dusch', 'Duschhörna i glas', .92, .92, 2.05, 4, yuri_dusch),
        ('ljusspegel', 'Spegelskåp med ljus', .8, .16, 1.95, 4, yuri_ljusspegel), ('pall', 'Pall', .36, .27, .23, 2, yuri_pall), ('filtkorg', 'Flätad filtkorg', .47, .35, .38, 2, yuri_filtkorg), ('nisch', 'Hög öppen hylla med plattan', .95, .36, 2.4, 4, yuri_nisch), ('wchylla', 'Svart hylla', .6, .15, 1.35, 4, yuri_wchylla)):
    ny('yuri-' + i_, n_, MM if i_ not in ('ytterdorr', 'trapphus') else '', b_, d_, h_, 'storage', v_, f_)
FASTA = [['kok-1', 'kok-disk-greige', 7.074, 6.6, 90], ['kok-2', 'kok-spis-greige', 7.074, 5.165, 90], ['kok-3', 'kok-skap-greige', 7.074, 4.53, 90], ['kok-4', 'kok-kyl-greige', 5.31, 6.95, 270], ['kok-5', 'kok-ugn-greige', 5.31, 5.875, 270], ['kok-6', 'kok-vin-greige', 5.31, 5.0, 270],
    ['bad-1', 'bad-tvattpelare', 9.45, 2.3, 90], ['bad-2', 'yuri-tvattstall-stort', 8.43, 4.28, 180], ['bad-3', 'yuri-badkar', 9.52, 3.74, 90], ['bad-4', 'yuri-bank', 7.99, 2.5, 270], ['wc-1', 'yuri-toalettlada', 9.15, 9.84, 90], ['wc-2', 'yuri-tvattstall-litet', 8.42, 9.45, 0],
    ['badrum-1', 'yuri-tvattstall-mellan', 10.62, 9.64, 0], ['badrum-2', 'yuri-dusch', 11.495, 9.87, 0], ['badrum-3', 'bad-toalett-vagg', 11.68, 10.95, 90], ['dorr-1', 'yuri-ytterdorr', 7.71, 8.75, 90], ['dorr-2', 'yuri-trapphus', 10.0, 7.02, 0]]   # dorr-1 går inte att ta bort (hem3d.js)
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
START += [['fast:' + i] + v for i, *v in FASTA]   # köket och badrummen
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
        info = []; S.cycles.samples = 20 if v[1] in (KOK, BAD) else 40   # släta ytor klarar sig med färre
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
