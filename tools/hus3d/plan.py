# Väggarna ur lägenhetens planritning (bilden Yuri skickade 2026-12-19): de grå väggarna blir rektanglar i meter.
# python3 plan.py <planbild.png> plan.json   (bilden ligger inte i repot)
# Skala: matsalens bredd (352 px i den visade bilden) = 3,92 m enligt skanningen, dvs. 100 bildpunkter per meter i
# originalbilden (1320 px bred). Origo: visade (40, 530), samma som RUM nedan.
import sys, json
import cv2, numpy as np
D = 1320 / 1186.0           # visad bild -> originalbild
PXM = 100.0                 # originalbildpunkter per meter
OX, OY = 40, 530            # origo i visade bildpunkter
def m(x, y): return [round((x - OX) * D / PXM, 3), round((y - OY) * D / PXM, 3)]

im = cv2.imread(sys.argv[1]); g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
Y0 = 520
mask = ((g[Y0:2290] > 80) & (g[Y0:2290] < 140)).astype(np.uint8)
mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((11, 11), np.uint8))   # jämna kanter: färre trappsteg
C = 6                       # rutor om 6 bildpunkter (6 cm)
H, W = mask.shape[0] // C, mask.shape[1] // C
cell = mask[:H * C, :W * C].reshape(H, C, W, C).mean(axis=(1, 3)) > 0.5
# rader -> rektanglar: en körning som fortsätter likadant nästa rad förlängs
oppna, rekt = {}, []
for y in range(H + 1):
    runs = set()
    if y < H:
        x = 0
        while x < W:
            if cell[y, x]:
                s = x
                while x < W and cell[y, x]: x += 1
                runs.add((s, x))
            else: x += 1
    for r in list(oppna):
        if r not in runs: rekt.append((r[0], oppna.pop(r), r[1], y))
    for r in runs:
        if r not in oppna: oppna[r] = y
def till(cx, cy):   # cellhörn -> meter
    ox, oy = cx * C, cy * C + Y0
    return m(ox / D, oy / D)
vaggar = []
for (x0, y0, x1, y1) in rekt:
    a, b = till(x0, y0), till(x1, y1)
    if (b[0] - a[0]) * (b[1] - a[1]) < 0.012: continue   # småbitar: text, dörrbågar, pilen
    vaggar.append([a[0], a[1], b[0], b[1]])
# Fönster (visade bildpunkter): glas i ytterväggen, och balkongens glasräcke
F = [(120, 543, 447, 557), (95, 565, 117, 645), (453, 565, 472, 645), (122, 752, 375, 778), (550, 652, 675, 683),
     (780, 652, 856, 683), (85, 1185, 120, 1302), (45, 1383, 82, 1570), (213, 1983, 335, 2015), (630, 1983, 750, 2015),
     (855, 1983, 978, 2015)]
fonster = [m(a, b) + m(c, d) for (a, b, c, d) in F]
# Rummen (visade bildpunkter), områdena i Home Assistant
def poly(*pts): return [c for p in pts for c in m(*p)]
RUM = {
  'balkong': poly((120, 557), (447, 557), (447, 752), (120, 752)),
  'matsal': poly((120, 782), (481, 782), (481, 1085), (120, 1085)),
  'huvudsovrum': poly((120, 1105), (472, 1105), (472, 1268), (425, 1340), (120, 1340)),
  'kok': poly((481, 690), (720, 690), (720, 1270), (481, 1270)),
  'bad': poly((735, 688), (930, 688), (930, 938), (735, 938)),
  'hallen': poly((481, 1270), (720, 1270), (720, 1350), (722, 1350), (722, 1470), (900, 1470), (900, 1360), (950, 1360),
                 (950, 1615), (481, 1615), (481, 1470), (472, 1470), (472, 1363), (425, 1363), (425, 1340), (472, 1268)),
  'entre': poly((722, 1282), (800, 1282), (800, 1348), (722, 1348)),
  'wc': poly((740, 1365), (897, 1365), (897, 1465), (740, 1465)),
  'badrum': poly((960, 1375), (1115, 1375), (1115, 1555), (960, 1555)),
  'vardagsrum': poly((82, 1363), (425, 1363), (472, 1363), (472, 1670), (82, 1670)),
  'jewel': poly((82, 1688), (355, 1688), (355, 1985), (82, 1985)),
  'sovrum': poly((490, 1630), (783, 1630), (783, 1985), (490, 1985)),
  'kimmi': poly((800, 1630), (1115, 1630), (1115, 1985), (800, 1985)),
}
TOMT = [poly((375, 1688), (472, 1688), (472, 1833), (375, 1833)), poly((375, 1850), (472, 1850), (472, 1985), (375, 1985)),
        poly((492, 1630), (540, 1630), (540, 1680), (492, 1680)), poly((960, 1575), (1115, 1575), (1115, 1625), (960, 1625))]
json.dump({'vaggar': vaggar, 'fonster': fonster, 'rum': RUM, 'tomt': TOMT}, open(sys.argv[2], 'w'))
print(len(vaggar), 'väggrektanglar', len(fonster), 'fönster')
