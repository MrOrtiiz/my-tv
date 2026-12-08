#!/usr/bin/env python3
"""Lägger appens sidor i en mapp (android/build.sh packar den som assets/):

    python3 android/assets.py <mapp> [kompis|kontor|padda|iptv]

- index.html: laddaren (android/index.html), som hämtar tv/ från GitHub vid varje start.
- app/: en inbyggd kopia av TV:ns mapp (kompis/, kontor/ eller tv/ för Paddan) för när TV:n saknar internet, med samma ändringar som laddaren gör
  (android/kompis.js efter config.js; Barça, IPTV, sök och spelen borttagna).
- iptv: IPTV-appen (io.freemytv.iptv). index.html är android/iptv.html, som hämtar iptv/ från GitHub; app/ är en kopia
  av iptv/ med android/iptv.js (Samsungs tizen-API på Android) före iptv/:s skript.
"""
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def iptv(out):
    loader = open(os.path.join(ROOT, 'android', 'iptv.html'), encoding='utf-8').read()
    version = re.search(r"VERSION = '([^']+)'", loader).group(1)
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(loader)
    app = os.path.join(out, 'app')
    if os.path.exists(app):
        shutil.rmtree(app)
    shutil.copytree(os.path.join(ROOT, 'iptv'), app)
    os.makedirs(os.path.join(app, 'android'))
    shutil.copy(os.path.join(ROOT, 'android', 'iptv.js'), os.path.join(app, 'android', 'iptv.js'))
    path = os.path.join(app, 'index.html')
    html = open(path, encoding='utf-8').read()
    info = '<script>window.FMTV_LOADER = {platform: "android", version: "%s", commit: "inbyggd"};</script>' % version
    for old, new in (('<head>', '<head>' + info),
                     ('<script src="lang.js"></script>', '<script src="android/iptv.js"></script><script src="lang.js"></script>')):
        assert old in html, old
        html = html.replace(old, new, 1)
    open(path, 'w', encoding='utf-8').write(html)
    print('assets:', out, '(iptv, version %s)' % version)


def main(out, profile='kompis'):
    if profile == 'iptv':
        return iptv(out)
    assert profile in ('kompis', 'kontor', 'padda'), profile
    folder = 'tv' if profile == 'padda' else profile   # Paddan hör till Hemma (tv/)
    loader = open(os.path.join(ROOT, 'android', 'index.html'), encoding='utf-8').read()
    loader = loader.replace("var PROFILE = 'kompis';", "var PROFILE = '%s';" % profile)
    assert "var PROFILE = '%s';" % profile in loader
    version = re.search(r"VERSION = '([^']+)'", loader).group(1)
    skip = re.findall(r"'([a-z]+\.(?:js|css))'", re.search(r"var SKIP = \[([^\]]*)\]", loader).group(1))
    assert skip, 'SKIP saknas i android/index.html'

    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(loader)

    app = os.path.join(out, 'app')
    if os.path.exists(app):
        shutil.rmtree(app)
    # Varje TV har sin egen mapp (kompis/, kontor/), samma som laddaren hämtar från GitHub.
    shutil.copytree(os.path.join(ROOT, folder), app, ignore=shutil.ignore_patterns(*skip))
    os.makedirs(os.path.join(app, 'android'))
    shutil.copy(os.path.join(ROOT, 'android', profile + '.js'), os.path.join(app, 'android', profile + '.js'))
    # Gemensamma filer för tv/ och kontor/ (etapp 1): kontor/index.html läser dem som ../shared/, alltså bredvid app/.
    if profile in ('kontor', 'padda'):
        shared = os.path.join(out, 'shared')
        if os.path.exists(shared):
            shutil.rmtree(shared)
        shutil.copytree(os.path.join(ROOT, 'shared'), shared)

    path = os.path.join(app, 'index.html')
    html = open(path, encoding='utf-8').read()
    for name in skip:
        html = html.replace('<script src="%s"></script>' % name, '').replace('<link rel="stylesheet" href="%s">' % name, '')
    info = '<script>window.FMTV_LOADER = {platform: "android", version: "%s", commit: "inbyggd"};</script>' % version
    for old, new in (('<head>', '<head>' + info),
                     ('<script src="config.js"></script>',
                      '<script src="config.js"></script><script src="android/%s.js"></script>' % profile)):
        assert old in html, old
        html = html.replace(old, new, 1)
    open(path, 'w', encoding='utf-8').write(html)
    print('assets:', out, '(%s, version %s, utan %s)' % (profile, version, ', '.join(skip)))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'kompis')
