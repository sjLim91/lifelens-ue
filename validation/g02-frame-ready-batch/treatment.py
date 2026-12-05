"""Isolate queue's admission snapshot per actual terrain draw; test-only flag."""
from pathlib import Path
d=Path('repo/web/src/render')
p=d/'field-g02-worker-queue.ts'
s=p.read_text()
a=' private generation=0;'
assert s.count(a)==1
s=s.replace(a,''' private qaFramePermit=-1;
 qaBeginTerrainDraw(){
  this.qaFramePermit=(globalThis as any).__qaFrameBatch===true&&!this.busy&&!this.pending.length&&this.ready.size>0?this.generation:-1;
 }
'''+a)
a='  if(this.busy||this.pending.length){this.traceQa("take-blocked",key);return undefined;}'
assert s.count(a)==1
s=s.replace(a,'''  if(this.busy||this.pending.length){
   if(this.qaFramePermit!==this.generation){this.traceQa("take-blocked",key);return undefined;}
   if(this.ready.has(key)){
    const q=globalThis as any;q.__qaFrameBypass=(q.__qaFrameBypass??0)+1;
    this.traceQa("take-after-offer",key);
   }
  }''')
p.write_text(s)
p=d/'field-g02-preview.ts'
s=p.read_text()
a=' beginFrame(){this.pipe?.traceQa("frame",null);'
assert s.count(a)==1
p.write_text(s.replace(a,' beginFrame(){this.pipe?.qaBeginTerrainDraw();this.pipe?.traceQa("frame",null);'))
