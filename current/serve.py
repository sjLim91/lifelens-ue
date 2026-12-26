from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import re
class Handler(SimpleHTTPRequestHandler):
 def do_POST(self):
  name=self.path.removeprefix('/write/'); n=int(self.headers.get('Content-Length','0'))
  if not self.path.startswith('/write/') or not re.fullmatch(r'(?:stock|candidate)-(?:874213954|17|42)-(?:480|1440)-[1-4]-(?:1|1\.6|3\.6)\.png|browser\.json|error\.txt',name) or not 0<n<=4000000: return self.send_error(400)
  out=Path('browser-evidence');out.mkdir(exist_ok=True);(out/name).write_bytes(self.rfile.read(n));self.send_response(204);self.end_headers()
ThreadingHTTPServer(('127.0.0.1',8179),Handler).serve_forever()
