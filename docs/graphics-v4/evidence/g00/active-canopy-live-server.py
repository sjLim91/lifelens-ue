import os
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
source=Path('pages/assets/index-C1Da1osw.js').read_text()
anchor="function Qz(a,t,e,n,r,o,c=0,h,f){"
assert source.count(anchor)==1
prepare="""const cacheRoot=globalThis.__canopyLiveOwners??=new WeakMap();let active=cacheRoot.get(a.canvas);if(!active){active={seed:null,chunks:null,keys:new Set(),map:new Map()};cacheRoot.set(a.canvas,active);}globalThis.__canopyLiveCurrent=active;const terrain=e.terrain?.available&&e.terrain.chunks.length?e.terrain:null,seed=terrain?String(terrain.worldSeed??'0'):null,chunks=terrain?.chunks??null,stat=globalThis.__canopyCtr??={hit:0,miss:0,evict:0,peak:0,scans:0};if(active.seed!==seed||active.chunks!==chunks){if(active.seed!==seed){stat.evict+=active.map.size;active.map.clear();}active.seed=seed;active.chunks=chunks;stat.scans++;const keys=new Set();if(chunks)for(const q of chunks){if(!Number.isFinite(q.x+q.y+q.elevation01)||q.waterKind==='Ocean'||q.waterKind==='Lake')continue;const d=typeof q.forestCoverage01==='number'&&Number.isFinite(q.forestCoverage01)?Math.max(0,Math.min(1,q.forestCoverage01)):0;if(d>=.18)keys.add(JSON.stringify([seed,q.x,q.y,d,String(q.biome??'')]));}for(const k of active.map.keys())if(!keys.has(k)){active.map.delete(k);stat.evict++;}active.keys=keys;}"""
observe="""if(e.terrain?.available){const q=e.terrain,k=q.chunks,v=globalThis.__canopyView;if(!v||v.x!==e.centerX||v.y!==e.centerY||v.count!==k.length||v.tx!==q.centerChunkX||v.ty!==q.centerChunkY)globalThis.__canopyView={x:e.centerX,y:e.centerY,zoom:e.zoom,tx:q.centerChunkX,ty:q.centerChunkY,count:k.length,spanX:Math.max(...k.map(z=>z.x))-Math.min(...k.map(z=>z.x))+1,spanY:Math.max(...k.map(z=>z.y))-Math.min(...k.map(z=>z.y))+1};}"""
original="function f2(a,t,e){if(a.has(t))return a.get(t);"
assert source.count(original)==1
replacement="""function f2(a,t,e){if(a===jz){const local=globalThis.__canopyLiveCurrent,z=globalThis.__canopyCtr;if(!local?.keys.has(t))return e();if(local.map.has(t)){z.hit++;return local.map.get(t);}z.miss++;const v=e();local.map.set(t,v);z.peak=Math.max(z.peak,local.map.size);return v;}if(a.has(t))return a.get(t);"""
payload=source.replace(anchor,anchor+prepare+observe).replace(original,replacement).encode()
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kw):super().__init__(*args,directory='public',**kw)
 def do_GET(self):
  if self.path.split('?')[0] in ('/favicon.ico','/lifelens-ue/favicon.ico'):
   self.send_response(204);self.end_headers();return
  if self.path.split('?')[0]=='/lifelens-ue/assets/index-C1Da1osw.js':
   self.send_response(200);self.send_header('Content-Type','text/javascript');self.send_header('Content-Length',str(len(payload)));self.end_headers();self.wfile.write(payload)
  else:super().do_GET()
ThreadingHTTPServer(('127.0.0.1',8892),Handler).serve_forever()
