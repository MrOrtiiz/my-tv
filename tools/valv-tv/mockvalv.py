"""Låtsas-valv (proxy/valv/worker.js): GET/PUT /v/<id> med rev och 409, CORS."""
import json, sys, hashlib
from http.server import BaseHTTPRequestHandler, HTTPServer
DB = {}
class H(BaseHTTPRequestHandler):
    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, X-Valv')
    def out(self, code, o):
        b = json.dumps(o).encode(); self.send_response(code); self.cors(); self.send_header('Content-Type', 'application/json'); self.end_headers(); self.wfile.write(b)
    def do_OPTIONS(self): self.send_response(204); self.cors(); self.end_headers()
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path == '/_db': return self.out(200, DB)
        id = self.path.split('/')[-1]; h = hashlib.sha256(self.headers.get('X-Valv', '').encode()).hexdigest(); rec = DB.get(id)
        if not rec: return self.out(404, {'ok': False, 'nytt': True})
        if rec['h'] != h: return self.out(403, {'ok': False, 'error': 'fel nyckel'})
        self.out(200, {'ok': True, 'rev': rec['rev'], 'at': 1, 'iv': rec['iv'], 'data': rec['data']})
    def do_PUT(self):
        id = self.path.split('/')[-1]; h = hashlib.sha256(self.headers.get('X-Valv', '').encode()).hexdigest()
        body = json.loads(self.rfile.read(int(self.headers['Content-Length']))); rec = DB.get(id)
        if self.path.startswith('/_seed/'):
            DB[id] = {'h': h, 'rev': 1, 'iv': body['iv'], 'data': body['data']}; return self.out(200, {'ok': True})
        if rec:
            if rec['h'] != h: return self.out(403, {'ok': False})
            if body.get('rev') != rec['rev']: return self.out(409, {'ok': False, 'konflikt': True})
        DB[id] = {'h': h, 'rev': (rec['rev'] if rec else 0) + 1, 'iv': body['iv'], 'data': body['data']}
        self.out(200, {'ok': True, 'rev': DB[id]['rev'], 'at': 2})
HTTPServer(('localhost', int(sys.argv[1])), H).serve_forever()
