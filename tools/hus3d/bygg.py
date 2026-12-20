# Sätter ihop RoomPlan-skanningarna efter planritningen (tv/hemstyr.js RUM, px; 90 px per meter) till en modell i meter.
import json, math, sys
d = json.load(open('data.json'))   # från las.py: python3 las.py <mapp med uppackade skanningar> data.json
# Rummens rektanglar på den riktiga planritningen (plan.py, meter). Markör: (typ, sida) där den ska hamna.
PLAN = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'plan.json'))
PX = 1.0
def bbox(a):
    p = PLAN['rum'][a]; xs = p[0::2]; ys = p[1::2]
    return (min(xs), min(ys), max(xs), max(ys))
SK = {'matsal': ('2026_12_20_12_32_45', ('Window', 'top')), 'kok': ('2026_12_20_13_10_18', ('Window', 'top')),
      'bad': ('2026_12_19_03_51_37', ('Window', 'top')), 'vardagsrum': ('2026_12_20_12_57_59', ('Window', 'left')),
      'hallen': ('2026_12_20_13_13_06', None), 'wc': ('2026_12_20_12_56_26', ('Door', 'bottom')),
      'badrum': ('2026_12_20_12_55_00', ('Door', 'left')), 'sovrum': ('2026_12_20_12_51_26', ('Window', 'bottom')),
      'kimmi': ('2026_12_20_12_53_29', ('Window', 'bottom')), 'huvudsovrum': ('2026_12_20_13_15_34', ('Window', 'left'))}
RUM = dict((a, (k, bbox(a), mk)) for a, (k, mk) in SK.items())
VRID = {}   # handpåläggning: område -> extra 180
TVING = {'vardagsrum': 0}   # vridning som kontrollerats mot ritningen (fönstret till vänster, soffan längs det)
def hörn2(c, w, dd, yaw):
    a = math.radians(yaw); ux, uz = math.cos(a), math.sin(a); vx, vz = -uz, ux
    return [(c[0] + sx*w*ux + sz*dd*vx, c[1] + sx*w*uz + sz*dd*vz) for sx, sz in ((-1,-1),(1,-1),(1,1),(-1,1))]
modell = {'px': PX, 'rum': {}}
for a, (k, rect, mark) in RUM.items():
    S = d[k]['saker']
    golv = [s for s in S if s['kat'] == 'Floor'][0]
    fy = golv['y'][0]
    yaw0 = golv['yaw']; cx0, cz0 = golv['c'][0], golv['c'][2]
    W, H = (rect[2]-rect[0])/PX, (rect[3]-rect[1])/PX
    def tf(p, rot):
        x, z = p[0]-cx0, p[1]-cz0
        t = math.radians(-yaw0 + rot)
        return (x*math.cos(t) - z*math.sin(t), x*math.sin(t) + z*math.cos(t))
    bäst = None
    for rot in ((TVING[a],) if a in TVING else (0, 90, 180, 270)):
        pts = [tf(p, rot) for p in hörn2((cx0, cz0), golv['storlek'][0]/2, golv['storlek'][1]/2, yaw0)]
        # golvets lokala axlar: x och y (golvet ligger i sitt xy-plan); ta alla väggars hörn i stället för säkerhet
        vp = []
        for s in S:
            if s['namn'].startswith('Wall'):
                vp += [tf(p, rot) for p in hörn2((s['c'][0], s['c'][2]), s['storlek'][0]/2, s['storlek'][2]/2, s['yaw'])]
        xs = [p[0] for p in vp]; ys = [p[1] for p in vp]
        w, h = max(xs)-min(xs), max(ys)-min(ys)
        cost = abs(w-W) + abs(h-H)
        msc = 0
        if mark:
            m = [s for s in S if s['namn'].startswith(mark[0])]
            if m:
                mc = tf((m[0]['c'][0], m[0]['c'][2]), rot); mx = (max(xs)+min(xs))/2; my = (max(ys)+min(ys))/2
                dx, dy = mc[0]-mx, mc[1]-my
                msc = {'left': dx, 'right': -dx, 'top': dy, 'bottom': -dy}[mark[1]]   # negativt = rätt sida
        score = cost + (0.8 if msc > 0 else 0)
        if bäst is None or score < bäst[0]: bäst = (score, rot, (max(xs)+min(xs))/2, (max(ys)+min(ys))/2, w, h)
    score, rot, mx, my, w, h = bäst
    if VRID.get(a): rot = (rot + VRID[a]) % 360; mx, my = -mx, -my if VRID[a] == 180 else (mx, my)
    ox, oy = (rect[0]+rect[2])/2/PX - mx, (rect[1]+rect[3])/2/PX - my
    def P(p): q = tf(p, rot); return [round(q[0]+ox, 3), round(q[1]+oy, 3)]
    rum = {'skanning': k, 'rot': rot, 'storlek': [round(w,2), round(h,2)], 'plan': [round(W,2), round(H,2)], 'vaggar': [], 'oppningar': [], 'saker': []}
    for s in S:
        n = s['namn']
        if s['kat'] == 'Floor': continue
        yaw = s['yaw'] - yaw0 + rot
        c = P((s['c'][0], s['c'][2]))
        y0 = round(s['c'][1] - s['storlek'][1]/2 - fy, 2); y1 = round(s['c'][1] + s['storlek'][1]/2 - fy, 2)
        if n.startswith('Wall'):
            L = s['storlek'][0]/2; a_ = math.radians(yaw)
            rum['vaggar'].append({'p': [round(c[0]-L*math.cos(a_),3), round(c[1]-L*math.sin(a_),3), round(c[0]+L*math.cos(a_),3), round(c[1]+L*math.sin(a_),3)], 'h': round(s['storlek'][1],2)})
        elif n.startswith(('Door', 'Window', 'Opening')):
            L = s['storlek'][0]/2; a_ = math.radians(yaw)
            rum['oppningar'].append({'typ': n.rstrip('0123456789').lower(), 'p': [round(c[0]-L*math.cos(a_),3), round(c[1]-L*math.sin(a_),3), round(c[0]+L*math.cos(a_),3), round(c[1]+L*math.sin(a_),3)], 'y': [y0, y1]})
        else:
            rum['saker'].append({'kat': s['kat'].lower(), 'c': c, 'b': round(s['storlek'][0],2), 'd': round(s['storlek'][2],2), 'h': [max(0, y0), y1], 'yaw': round(yaw % 360, 1)})
    modell['rum'][a] = rum
    print(a, 'rot', rot, 'skannat %.2fx%.2f plan %.2fx%.2f' % (w, h, W, H), 'poäng %.2f' % score)
json.dump(modell, open('modell.json', 'w'), indent=0)

# Golvet: väggarnas ändpunkter i ordning (en sluten slinga); annars inget golv (planens rum används då).
def slinga(vaggar):
    seg = [((v['p'][0], v['p'][1]), (v['p'][2], v['p'][3])) for v in vaggar]
    if not seg: return None
    def nara(a, b): return math.hypot(a[0]-b[0], a[1]-b[1])
    kvar = seg[1:]; ut = [seg[0][0], seg[0][1]]
    while kvar:
        sist = ut[-1]; bäst = None
        for i, s in enumerate(kvar):
            for j in (0, 1):
                dd = nara(sist, s[j])
                if bäst is None or dd < bäst[0]: bäst = (dd, i, j)
        if bäst[0] > 0.35: return None
        s = kvar.pop(bäst[1]); ut.append(s[1 - bäst[2]])
    if nara(ut[0], ut[-1]) > 0.35: return None
    return [[round(p[0], 2), round(p[1], 2)] for p in ut[:-1]]
for a, r in modell['rum'].items():
    r['golv'] = slinga(r['vaggar'])
    print(a, 'golv', 'ok' if r['golv'] else 'saknas', len(r['golv'] or []))
json.dump(modell, open('modell.json', 'w'), indent=0)

# tv/hus3d-modell.js (kompakt): python3 bygg.py > logg; filen skrivs till ../../tv/hus3d-modell.js
# Det skannern missade, som Yuri berättat: [kategori, x, y, bredd, djup, underkant, överkant, vridning]
KB = bbox('kimmi')
TILLAGT = {'kimmi': [['bed', round(KB[2] - 1.02, 2), round((KB[1] + KB[3]) / 2 + 0.1, 2), 1.5, 2.0, 0.0, 0.5, 90]]}   # 2026-12-20: 150 × 200, mitt i rummet, mot väggen
JB, BB = bbox('jewel'), bbox('balkong')   # inte skannade än: en säng hos Jewel, bord och stolar på balkongen
TILLAGT['jewel'] = [['bed', round(JB[0] + 1.06, 2), round((JB[1] + JB[3]) / 2 + 0.6, 2), 0.9, 2.0, 0.0, 0.5, 270],
                    ['table', round(JB[2] - 0.45, 2), round(JB[1] + 0.9, 2), 1.2, 0.6, 0.0, 0.75, 90]]
bx, by = round((BB[0] + BB[2]) / 2, 2), round((BB[1] + BB[3]) / 2, 2)
TILLAGT['balkong'] = [['table', bx, by, 0.7, 0.7, 0.0, 0.72, 0], ['chair', round(bx - 0.6, 2), by, 0.45, 0.45, 0.0, 0.85, 90],
                      ['chair', round(bx + 0.6, 2), by, 0.45, 0.45, 0.0, 0.85, 270]]
ut = {'px': 90, 'skannat': '2026-12-20', 'rum': {}, 'plan': PLAN}
for a in TILLAGT:
    if a not in modell['rum']: modell['rum'][a] = {'golv': None, 'vaggar': [], 'oppningar': [], 'saker': []}
for a, r in modell['rum'].items():
    ut['rum'][a] = {'golv': r['golv'], 'v': [v['p'] for v in r['vaggar']],
                    'o': [[o['typ'][0]] + o['p'] + o['y'] for o in r['oppningar']],
                    's': [[s['kat'], s['c'][0], s['c'][1], s['b'], s['d'], round(s['h'][0], 2), round(s['h'][1], 2), s['yaw']] for s in r['saker']] + TILLAGT.get(a, [])}
import os
mal = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'tv', 'hus3d-modell.js')
huvud = open(mal).read().split('window.HUS3D_MODELL')[0]
open(mal, 'w').write(huvud + 'window.HUS3D_MODELL = ' + json.dumps(ut, separators=(',', ':'), ensure_ascii=False) + ';\n')
