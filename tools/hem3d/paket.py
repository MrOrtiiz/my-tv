"""Förhandsvisningens inredningsbilder i en enda fil: python3 paket.py <mål>/tv/hem3d/inred-data.js (i stället för 296 filer)."""
import base64, json, os, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../tv/hem3d/')
P = {'inred/' + f: 'data:image/%s;base64,' % f.rsplit('.', 1)[1] + base64.b64encode(open(R + 'inred/' + f, 'rb').read()).decode() for f in sorted(os.listdir(R + 'inred'))}
open(sys.argv[1], 'w').write(open(R + 'inred-data.js').read() + 'window.HEM3D_PAKET = ' + json.dumps(P, separators=(',', ':')) + ';\n')
