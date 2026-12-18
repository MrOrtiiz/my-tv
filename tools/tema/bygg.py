"""Bygger tv/tema-mall.js: temana från data/orti-teman.js och färgreglerna ur tv/holo4.css och shared/apple-tv.css, för TV:arna hemma.

Kör från repots rot efter en ändring i data/orti-teman.js, tv/holo4.css eller shared/apple-tv.css:
    python3 tools/tema/bygg.py
tools/tema/test.py kontrollerar att filen är aktuell.

TV:arna laddar bara mappen tv/ (och har en inbyggd kopia utan nät), så temana kopieras hit i stället för att läsas
från data/. Färgreglerna är holo4.css:s regler som har färger, med body.v4 utbytt mot body.v4.tema-on; tv/tema.js
byter färgerna mot temats när det läggs in (samma idé som tools/barcacss.py, men vid körning, en stil för valt tema)."""
import json, os, re, subprocess, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PROP = re.compile(r'(-webkit-)?(color|background(-color|-image)?|border(-(top|right|bottom|left))?(-color)?|box-shadow|text-shadow|outline(-color)?|fill|stroke)\s*:')
COLOR = re.compile(r'#[0-9A-Fa-f]{6}\b|#[0-9A-Fa-f]{3}\b|rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+')


def teman():
    js = ("global.window = {}; require(%s); var T = window.OrtiTeman;"
          "process.stdout.write(JSON.stringify({lista: T.lista.filter(function (t) { return !t.baraWebb; }).map(function (t) { return {id: t.id, namn: t.namn, serie: t.serie,"
          " radie: t.radie, stil: t.stil, dark: t.dark, light: t.light, standardLage: t.standardLage}; }), standard: 'kontrollrum',"
          " matchdag: T.matchdag.dark, status: T.status}));") % json.dumps(os.path.join(ROOT, 'data', 'orti-teman.js'))
    return json.loads(subprocess.check_output(['node', '-e', js]))


def regler(path):
    src = open(path, encoding='utf-8').read()
    src = re.sub(r'/\*.*?\*/', '', src, flags=re.S)
    src = re.sub(r'@(-webkit-)?keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}', '', src)
    out = []
    for m in re.finditer(r'([^{}]+)\{([^{}]*)\}', src):
        sel, body = m.group(1).strip(), m.group(2)
        # Alla färgegenskaper i regeln (även none/transparent), så att reglerna sinsemellan gäller i samma ordning som förut
        keep = [d.strip() for d in body.split(';') if d.strip() and PROP.match(d.strip())]
        if not any(COLOR.search(d) or 'transparent' in d or 'none' in d for d in keep):
            continue
        if not keep:
            continue
        sels = []
        for s in sel.split(','):
            s = s.strip()
            if s.startswith('body.v4-pre'):
                continue
            if s.startswith('body.v4') or s.startswith('body.v5'):
                s = 'body.tema-on.' + s[len('body.'):]
            elif s.startswith('body'):
                continue
            else:
                s = 'body.tema-on.v4 ' + s
            sels.append(s)
        if sels:
            out.append([','.join(sels), '; '.join(keep)])
    return out


def main():
    # holo4.css och Apple-stilen (shared/apple-tv.css, läses efter holo4.css och har :not(#apple) för högre vikt)
    data = {'teman': teman(), 'css': regler(os.path.join(ROOT, 'tv', 'holo4.css')) + regler(os.path.join(ROOT, 'shared', 'apple-tv.css'))}
    text = ('/* GENERERAD av tools/tema/bygg.py från data/orti-teman.js, tv/holo4.css och shared/apple-tv.css: ändra där och kör skriptet igen. */\n'
            'window.ORTI_TEMA_MALL = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n')
    out = os.path.join(ROOT, 'tv', 'tema-mall.js')
    if '--kontroll' in sys.argv:
        ok = os.path.exists(out) and open(out, encoding='utf-8').read() == text
        print('tema-mall.js aktuell' if ok else 'tema-mall.js INTE aktuell: kör python3 tools/tema/bygg.py')
        sys.exit(0 if ok else 1)
    open(out, 'w', encoding='utf-8').write(text)
    print(len(data['teman']['lista']), 'teman,', len(data['css']), 'regler,', len(text) // 1024, 'kB')


if __name__ == '__main__':
    main()
