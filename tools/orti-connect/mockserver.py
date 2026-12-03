"""Testserver: repots filer på / och en liten ntfy-kopia på /ntfy/ (POST /ntfy/<ämne>, GET /ntfy/<a,b>/sse?since=).
Loggar varje meddelande i /tmp/ntfy.log. Bara för tester i Chrome."""
import json, sys, time, threading, os, random, string
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

ROOT = sys.argv[1]
FWD = os.environ.get('FORWARD', '').rstrip('/')   # skicka /ntfy/ vidare till en riktig server (t.ex. wrangler dev)
import urllib.request
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8800
msgs = []          # {id, time, topic, message}
cond = threading.Condition()
LOG = open('/tmp/ntfy.log', 'a')


def rid():
    return ''.join(random.choice(string.ascii_letters + string.digits) for _ in range(12))


class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def log_message(self, *a):
        pass

    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.end_headers()

    def do_POST(self):
        u = urlparse(self.path)
        if not u.path.startswith('/ntfy/'):
            self.send_response(404); self.end_headers(); return
        topic = u.path[len('/ntfy/'):].strip('/')
        body = self.rfile.read(int(self.headers.get('Content-Length') or 0)).decode('utf-8', 'replace')
        if FWD:
            req = urllib.request.Request(FWD + '/' + topic + ('?' + u.query if u.query else ''), data=body.encode(), method='POST')
            try: out = urllib.request.urlopen(req, timeout=10).read(); code = 200
            except urllib.error.HTTPError as e: out = e.read(); code = e.code
            if code == 200:
                LOG.write(json.dumps(dict(json.loads(out), nocache='cache=no' in (u.query or '')), ensure_ascii=False) + '\n'); LOG.flush()
            self.send_response(code); self.cors(); self.send_header('Content-Type', 'application/json'); self.end_headers(); self.wfile.write(out); return
        m = {'id': rid(), 'time': int(time.time()), 'event': 'message', 'topic': topic, 'message': body,
             'nocache': 'cache=no' in (u.query or '')}
        with cond:
            msgs.append(m); cond.notify_all()
        LOG.write(json.dumps(m, ensure_ascii=False) + '\n'); LOG.flush()
        self.send_response(200); self.cors(); self.send_header('Content-Type', 'application/json'); self.end_headers()
        self.wfile.write(json.dumps({'id': m['id']}).encode())

    def do_GET(self):
        u = urlparse(self.path)
        if FWD and u.path.startswith('/ntfy/') and u.path.endswith('/sse'):
            try:
                up = urllib.request.urlopen(FWD + '/' + u.path[len('/ntfy/'):] + ('?' + u.query if u.query else ''), timeout=3600)
            except urllib.error.HTTPError as e:
                self.send_response(e.code); self.cors(); self.end_headers(); return
            self.send_response(200); self.cors(); self.send_header('Content-Type', 'text/event-stream'); self.end_headers()
            try:
                while True:
                    line = up.readline()
                    if not line: return
                    self.wfile.write(line); self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError):
                return
        if u.path.startswith('/ntfy/') and u.path.endswith('/sse'):
            topics = u.path[len('/ntfy/'):-len('/sse')].split(',')
            if len(topics) > 8:   # som det egna reläet (proxy/relay/worker.js, topicsOf) före 2026-12-03
                self.send_response(404); self.cors(); self.end_headers(); return
            since = (parse_qs(u.query).get('since') or [''])[0]
            self.send_response(200); self.cors()
            self.send_header('Content-Type', 'text/event-stream'); self.end_headers()
            with cond:
                start = len(msgs)
                if since:
                    if since.endswith('m') and since[:-1].isdigit():
                        cut = time.time() - int(since[:-1]) * 60
                        start = next((i for i, m in enumerate(msgs) if m['time'] >= cut), len(msgs))
                    else:
                        ids = [m['id'] for m in msgs]
                        start = ids.index(since) + 1 if since in ids else len(msgs)
            try:
                self.wfile.write(('data: ' + json.dumps({'event': 'open', 'topic': ','.join(topics)}) + '\n\n').encode()); self.wfile.flush()
                i = start
                while True:
                    with cond:
                        while i >= len(msgs):
                            if not cond.wait(15):
                                break
                        batch = msgs[i:]; i = len(msgs)
                    if not batch:
                        self.wfile.write(b': keepalive\n\n'); self.wfile.flush(); continue
                    for m in batch:
                        if m['topic'] in topics and not (m['nocache'] and m['time'] < time.time() - 2 and False):
                            out = {k: m[k] for k in ('id', 'time', 'event', 'topic', 'message')}
                            self.wfile.write(('data: ' + json.dumps(out, ensure_ascii=False) + '\n\n').encode())
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError):
                return
        return super().do_GET()


ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
