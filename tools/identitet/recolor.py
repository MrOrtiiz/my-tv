#!/usr/bin/env python3
"""O.R.T.I.:s visuella identitet (2026-12-01): flyttar alla färger i O.R.T.I.-delarna till den officiella paletten.

  Midnight Black #02060D · Deep Cosmic Navy #0C2033 · Steel Blue #487C9C · Ice Blue #C4E4F2
  Champagne Gold #D9A441 · Warm Luminous White #FFF1CF

Varje färg behåller sin ljushet (kontrasten blir densamma) men byter familj efter nyans:
  cyan/blå/grön/violett -> marinblå -> stålblå -> isblå;  gul/orange/rosa/magenta -> guld -> varmvitt;
  röd (fel och varningar) och neutrala vita/grå behålls (grått tonas svagt mot stålblått);  mörkt -> midnatt/marin.
Barças klubbfärger (rader med o3-barca, data-barca, PALETTE, blau:, barca: {name) rörs inte.
Kör:  python3 tools/identitet/recolor.py fil ...   (skriver filerna på plats och visar antal ändringar)
"""
import colorsys, re, sys

BLACK, NAVY, STEEL, ICE = (2, 6, 13), (12, 32, 51), (72, 124, 156), (196, 228, 242)
ICE_L, TOP_B = (230, 242, 248), (248, 252, 255)
GOLD, WARM, TOP_G = (217, 164, 65), (255, 241, 207), (255, 250, 238)

def Y(c): return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
def ramp(points, y):
    if y <= points[0][0]: return points[0][1]
    for (y0, c0), (y1, c1) in zip(points, points[1:]):
        if y <= y1:
            t = (y - y0) / (y1 - y0) if y1 > y0 else 0
            return tuple(round(a + (b - a) * t) for a, b in zip(c0, c1))
    return points[-1][1]
BLUE = [(0, BLACK), (Y(NAVY), NAVY), (Y(STEEL), STEEL), (Y(ICE), ICE), (Y(ICE_L), ICE_L), (255, TOP_B)]
WARMR = [(0, BLACK), (40, (38, 27, 10)), (198, GOLD), (Y(WARM), WARM), (255, TOP_G)]

def mapc(c):
    r, g, b = c
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    h *= 360; y = Y(c)
    if s < 0.14 or max(c) - min(c) < 10:                  # neutralt
        if y > 238 or y < 6: return c if y > 238 else BLACK
        if y < 40: return ramp(BLUE, y)
        t = ramp(BLUE, y); return tuple(round(a * 0.65 + b * 0.35) for a, b in zip(c, t))
    if y < 34: return ramp(BLUE, y) if not (15 <= h < 70) else ramp(WARMR, y) if y > 20 else ramp(BLUE, y)
    if h >= 345 or h < 15: return c                       # rött: fel och varningar
    if 290 <= h < 345: return ramp(WARMR, max(y, 175))    # rosa/magenta finns inte i paletten: guld
    if 15 <= h < 70: return ramp(WARMR, y)
    return ramp(BLUE, y)                                  # grönt, cyan, blått, violett

SKIP = re.compile(r'o3-barca|data-barca|var PALETTE|blau:|barca: \{name')
RGB = re.compile(r'(rgba?\(\s*)(\d{1,3})(\s*,\s*)(\d{1,3})(\s*,\s*)(\d{1,3})')
QUOTED = re.compile(r"(['\"])(\d{1,3})(,\s*)(\d{1,3})(,\s*)(\d{1,3})(['\"])")
CSSVAR = re.compile(r'(--[a-z0-9-]+:\s*)(\d{1,3})(,\s*)(\d{1,3})(,\s*)(\d{1,3})(\s*;)')
HEX6 = re.compile(r'#([0-9a-fA-F]{6})\b')
HEX3 = re.compile(r'(?<![\w-])#([0-9a-fA-F]{3})\b')

def hexout(c, like): s = '#%02X%02X%02X' % c; return s if like.isupper() or not like.isalpha() else s.lower()

def fix_line(line, css):
    n = [0]
    def tri(c):
        m = mapc(c)
        if m != tuple(c): n[0] += 1
        return m
    line = RGB.sub(lambda m: (lambda c: m.group(1) + str(c[0]) + m.group(3) + str(c[1]) + m.group(5) + str(c[2]))(
        tri((int(m.group(2)), int(m.group(4)), int(m.group(6))))), line)
    line = QUOTED.sub(lambda m: (lambda c: m.group(1) + str(c[0]) + m.group(3) + str(c[1]) + m.group(5) + str(c[2]) + m.group(7))(
        tri((int(m.group(2)), int(m.group(4)), int(m.group(6))))), line)
    if css:
        line = CSSVAR.sub(lambda m: (lambda c: m.group(1) + str(c[0]) + m.group(3) + str(c[1]) + m.group(5) + str(c[2]) + m.group(7))(
            tri((int(m.group(2)), int(m.group(4)), int(m.group(6))))), line)
    line = HEX6.sub(lambda m: (lambda h: hexout(tri(tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))), h))(m.group(1)), line)
    if css:
        def h3(m):
            h = m.group(1); c = tuple(int(x * 2, 16) for x in h); out = tri(c)
            return '#' + h if out == c else hexout(out, h)
        line = HEX3.sub(h3, line)
    return line, n[0]

def main(files):
    total = 0
    for f in files:
        src = open(f, encoding='utf-8').read().split('\n'); out = []; n = 0
        for line in src:
            if SKIP.search(line): out.append(line); continue
            l2, k = fix_line(line, f.endswith('.css') or f.endswith('.html')); out.append(l2); n += k
        if n: open(f, 'w', encoding='utf-8').write('\n'.join(out))
        print('%4d  %s' % (n, f)); total += n
    print('totalt', total)

if __name__ == '__main__':
    main(sys.argv[1:])
