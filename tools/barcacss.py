import re, sys
# Nycklarna är holo4.css:s färger efter O.R.T.I.:s identitet (tools/identitet/recolor.py); värdena är Barças.
src = open(sys.argv[1]).read()
MAP = [('rgba(172, 208, 225,', 'rgba(96, 150, 255,'), ('#ACD0E1', '#FFC629'), ('#C8E6F3', '#A9C6FF'), ('#ECF6FB', '#FFF6E2'),
       ('#F3F9FD', '#FFF8EC'), ('#E8F3F9', '#FFEFD0'), ('rgba(228, 241, 248,', 'rgba(255, 240, 215,'), ('rgba(236, 246, 251,', 'rgba(255, 246, 226,'),
       ('rgba(5, 13, 23,', 'rgba(9, 6, 24,'), ('rgba(2, 6, 13,', 'rgba(8, 4, 20,'), ('#07121E', '#140A00'), ('#6191AD', '#9A8A7A')]
src = re.sub(r'/\*.*?\*/', '', src, flags=re.S)
# skip @keyframes blocks
src = re.sub(r'@(-webkit-)?keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}', '', src)
out = []
for m in re.finditer(r'([^{}]+)\{([^{}]*)\}', src):
    sel, body = m.group(1).strip(), m.group(2)
    decls = [d.strip() for d in body.split(';') if d.strip()]
    keep = []
    for d in decls:
        if any(a in d for a, b in MAP):
            for a, b in MAP: d = d.replace(a, b)
            keep.append(d)
    if not keep: continue
    sels = []
    for s1 in sel.split(','):
        s1 = s1.strip()
        if s1.startswith('body.v4'): s1 = 'body.v4.h4-barca' + s1[len('body.v4'):]
        elif s1.startswith('body'): continue
        else: s1 = 'body.v4.h4-barca ' + s1
        sels.append(s1)
    if sels: out.append(',\n'.join(sels) + ' { ' + '; '.join(keep) + '; }')
head = """/*
 * Barça-läget i Kontrollrum v4 (holo4.js sätter body.h4-barca hela matchdagen, om det inte är avstängt under
 * Hemskärm → Barça-läge på matchdag). Samma regler som holo4.css, med turkos bytt mot blått och guld.
 * GENERERAD av tools/barcacss.py från holo4.css: ändras holo4.css, kör skriptet igen.
 */
"""
extra = """
/* Rummet: mörkblått i mitten, granatrött mot kanterna (Barças färger från festive.js lyser igenom ovanpå) */
body.v4.h4-barca #holo4 { background: rgba(9, 6, 24, 0.9);
  background: radial-gradient(circle at 960px 468px, rgba(4, 4, 16, 0.97) 0, rgba(4, 4, 16, 0.85) 120px, rgba(4, 4, 16, 0) 230px),
    radial-gradient(ellipse at 50% 43%, rgba(10, 22, 60, 0.82) 0%, rgba(14, 8, 34, 0.86) 45%, rgba(30, 4, 24, 0.9) 80%, rgba(10, 2, 10, 0.95) 100%); }
/* Datumraden i guld på matchdagen (som i v4:s matchläge) */
body.v4.h4-barca.h4-match #clock .date, body.v4.h4-barca.ios.no-picks.h4-match #clock .date { color: #FFC629; }

/* Emblemet svagt bakom klockan (ESPN:s bild, som Barça-rutan), som andas */
#holo4 .h4-crest { display: none; }
body.v4.h4-barca #holo4 .h4-crest { display: block; position: absolute; left: 810px; top: 318px; width: 300px; height: 300px; opacity: 0.16;
  -webkit-animation: h4crest 7s ease-in-out infinite alternate; animation: h4crest 7s ease-in-out infinite alternate; }
@-webkit-keyframes h4crest { from { opacity: 0.1; } to { opacity: 0.22; } }
@keyframes h4crest { from { opacity: 0.1; } to { opacity: 0.22; } }
body.h4-low.h4-barca #holo4 .h4-crest { -webkit-animation: none; animation: none; }
"""
open(sys.argv[2], 'w').write(head + '\n'.join(out) + '\n' + extra)
print(len(out), 'rules')
