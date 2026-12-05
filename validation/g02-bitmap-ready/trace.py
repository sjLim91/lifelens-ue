"""Read-only worker key ownership trace. No new callbacks, flushes or changes to raster policy."""
from pathlib import Path
d=Path('repo/web/src/render')
def patch(path, replacements):
 s=path.read_text()
 for a,b in replacements:
  assert s.count(a)==1,(a,s.count(a))
  s=s.replace(a,b)
 path.write_text(s)
patch(d/'field-g02-worker-queue.ts',[
 (' stats(){', ''' traceQa(event:string,value:unknown){
  const log=(globalThis as any).__qaReadyEvents;
  if(Array.isArray(log)&&log.length<24000)log.push([this.generation,event,value]);
 }
 stats(){'''),
 ('    busy:!!this.busy,pending:', '    qaReadyKeys:[...this.ready.keys()],busy:!!this.busy,pending:'),
 ('this.qaNotifies++;this.callback?.();','this.qaNotifies++;this.traceQa("notify",[...this.ready.keys()]);this.callback?.();'),
 ('  if(this.busy||this.pending.length)return undefined;', '  if(this.busy||this.pending.length){this.traceQa("take-blocked",key);return undefined;}'),
 ('  const r=this.ready.get(key);','  const r=this.ready.get(key);this.traceQa(r?"take-hit":"take-miss",key);'),
 ('   this.ready.set(j.key,','   this.traceQa("complete",j.key);this.ready.set(j.key,'),
])
patch(d/'field-g02-preview.ts',[
 (' beginFrame(){this.rendered.clear();',' beginFrame(){this.pipe?.traceQa("frame",null);this.rendered.clear();'),
 ('  if(x1<=x0||y1<=y0)return true;','  if(x1<=x0||y1<=y0){this.pipe?.traceQa("out-of-view",id);return true;}'),
 ('    this.cached.delete(id);this.cached.set(id,cached);\n    ctx.drawImage', '    this.pipe?.traceQa("cache-hit",id);this.cached.delete(id);this.cached.set(id,cached);\n    ctx.drawImage'),
])
