"""Byter reläet (meddelandeservern) för alla TV:ar och O.R.T.I. Connect på en gång.

    python3 tools/orti-connect/set_relay.py https://orti-relay.<namn>.workers.dev/
    python3 tools/orti-connect/set_relay.py https://ntfy.sh/        # tillbaka till ntfy.sh

Ändrar tv/config.js (The Frame, Freestyle och barnens LG via lg/barn.js), android/kontor.js (jobbet),
android/kompis.js (kompisens projektor) och DEFAULT_RELAY i phone/connect.js. Dansen (CONFIG.danceRelay) rörs inte.
"""
import pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
url = (sys.argv[1] if len(sys.argv) > 1 else '').strip()
if not re.fullmatch(r'https://[A-Za-z0-9.-]+/', url):
    sys.exit('Ange adressen med https:// och / på slutet, t.ex. https://orti-relay.namn.workers.dev/')
ntfy = url == 'https://ntfy.sh/'
MARK = '// Reläet mellan TV:n och mobilen (proxy/relay), samma i alla grupper och i phone/connect.js.'


def tv_config():
    p = ROOT / 'tv/config.js'
    s = re.sub(r'\n' + re.escape(MARK) + r'\nwindow\.CONFIG\.relay = [^\n]*', '', p.read_text())
    if not ntfy:
        s = s.rstrip('\n') + '\n' + MARK + "\nwindow.CONFIG.relay = '%s';\n" % url
    p.write_text(s if s.endswith('\n') else s + '\n')


def android(name):
    p = ROOT / ('android/%s.js' % name)
    s = re.sub(r'\n  ' + re.escape(MARK) + r'\n  c\.relay = [^\n]*', '', p.read_text())
    if not ntfy:
        s = s.replace("  if (!c) return;\n", "  if (!c) return;\n  " + MARK + "\n  c.relay = '%s';\n" % url, 1)
    p.write_text(s)


def phone():
    p = ROOT / 'phone/connect.js'
    s, n = re.subn(r"var DEFAULT_RELAY = '[^']*';", "var DEFAULT_RELAY = '%s';" % url, p.read_text())
    assert n == 1
    p.write_text(s)


tv_config(); android('kontor'); android('kompis'); phone()
print('Reläet är nu', url, 'i tv/config.js, android/kontor.js, android/kompis.js och phone/connect.js.')
