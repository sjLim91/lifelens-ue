from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import re
kinds={'pine','cedar','oak','bush','cliff','rock','flowers'}
class Handler(SimpleHTTPRequestHandler):
 def do_GET(self):
  p=self.path
  if p.startswith('/fallback/field/'):
   name=p.rsplit('/',1)[-1]
   if name.endswith('.webp') and name[:-5] in kinds:
    return self.send_error(404,'controlled existing SVG fallback')
  if p.startswith(('/normal/field/','/fallback/field/')):
   self.path=p[p.index('/field/'):]
  super().do_GET()
 def do_POST(self):
  name=self.path.removeprefix('/write/');n=int(self.headers.get('Content-Length','0'))
  if not self.path.startswith('/write/') or not re.fullmatch(r'(?:stock|candidate)-(?:normal|fallback)\.png|browser\.json|error\.txt',name) or not 0<n<=4000000:return self.send_error(400)
  out=Path('browser-evidence');out.mkdir(exist_ok=True);(out/name).write_bytes(self.rfile.read(n));self.send_response(204);self.end_headers()
ThreadingHTTPServer(('127.0.0.1',8179),Handler).serve_forever()
