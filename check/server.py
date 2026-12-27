import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
class H(SimpleHTTPRequestHandler):
 def do_POST(self):
  if not self.path.startswith('/out/') or '/' in self.path[5:] or '..' in self.path: self.send_error(400);return
  length=int(self.headers['Content-Length'])
  if not 0<length<3500000: self.send_error(400);return
  with open('out/'+self.path[5:],'wb') as f:f.write(self.rfile.read(length))
  self.send_response(200);self.end_headers()
ThreadingHTTPServer(('127.0.0.1',8179),H).serve_forever()