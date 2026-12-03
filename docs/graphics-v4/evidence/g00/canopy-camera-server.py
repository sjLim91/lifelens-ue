import os
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
original=Path('pages/assets/index-C1Da1osw.js').read_text()
old="function f2(a,t,e){if(a.has(t))return a.get(t);const n=e();if(a.size>=Bz){const r=a.keys().next().value;r!==void 0&&a.delete(r)}return a.set(t,n),n}"
new="function f2(a,t,e){const z=a===jz?(globalThis.__canopyCtr??={hit:0,miss:0,evict:0,peak:0}):null;if(a.has(t)){if(z)z.hit++;return a.get(t)}if(z)z.miss++;const n=e();if(a.size>=Bz){const r=a.keys().next().value;if(r!==void 0){a.delete(r);if(z)z.evict++}}a.set(t,n);if(z)z.peak=Math.max(z.peak,a.size);return n}"
assert original.count(old)==1
limit=int(os.environ.get('CAP_LIMIT','384'))
assert limit in (384,512)
a="function Qz(a,t,e,n,r,o,c=0,h,f){"
b=a+"if(e.terrain?.available){const q=e.terrain,k=q.chunks;globalThis.__canopyView={x:e.centerX,y:e.centerY,zoom:e.zoom,tx:q.centerChunkX,ty:q.centerChunkY,count:k.length,spanX:Math.max(...k.map(z=>z.x))-Math.min(...k.map(z=>z.x))+1,spanY:Math.max(...k.map(z=>z.y))-Math.min(...k.map(z=>z.y))+1};}"
assert original.count(a)==1
if limit==512:new=new.replace("a.size>=Bz","a.size>=(a===jz?512:Bz)")
payload=original.replace(old,new).replace(a,b).encode()
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kw):super().__init__(*args,directory='public',**kw)
 def do_GET(self):
  if self.path.split('?')[0]=='/lifelens-ue/assets/index-C1Da1osw.js':
   self.send_response(200);self.send_header('Content-Type','text/javascript');self.send_header('Content-Length',str(len(payload)));self.end_headers();self.wfile.write(payload)
  else:super().do_GET()
ThreadingHTTPServer(('127.0.0.1',8892),Handler).serve_forever()
