from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
root=Path.cwd()/'web/dist'
class Exact(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(root),**kwargs)
 def do_GET(self):
  if urlsplit(self.path).path=='/gesture-setup.html':
   self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(b'<!doctype html><title>Preparation</title>');return
  super().do_GET()
ThreadingHTTPServer(('127.0.0.1',8974),Exact).serve_forever()
