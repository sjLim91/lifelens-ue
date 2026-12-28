from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import re
kinds={'hut','fire','workbench','storage-shell-authored','sleeping','furnace','farm','site','flag','furnace-off'}
class Handler(SimpleHTTPRequestHandler):
 def do_GET(self):
  p=self.path
  if p.startswith('/fallback/field/'):
   name=p.rsplit('/',1)[-1]
   if name.endswith('.webp') and (name[:-5] in kinds or name.startswith('dwell-')):
    return self.send_error(404,'controlled existing SVG fallback')
  if p.startswith(('/normal/field/','/fallback/field/')):
   self.path=p[p.index('/field/'):]
  super().do_GET()
 def do_POST(self):
  name=self.path.removeprefix('/write/');n=int(self.headers.get('Content-Length','0'))
  if not self.path.startswith('/write/') or not re.fullmatch(r'(?:stock|candidate)-(?:normal|fallback)-(?:art|main|site)\.png|browser\.json|raw\.json|error\.txt',name) or not 0<n<=8000000:return self.send_error(400)
  out=Path('browser-evidence');out.mkdir(exist_ok=True);(out/name).write_bytes(self.rfile.read(n));self.send_response(204);self.end_headers()
ThreadingHTTPServer(('127.0.0.1',8179),Handler).serve_forever()
