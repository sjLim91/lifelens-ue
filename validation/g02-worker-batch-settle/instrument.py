"""QA: bounded wider same-generation work batches. Same raster algorithm and dimensions."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-worker-queue.ts')
s=p.read_text()
def patch(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
patch(' private readonly totals={',''' private readonly qaWide=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaBatchWide')==='1';
 private qaNotifies=0;
 private qaPeakQueueBytes=0;
 private qaPeakPending=0;
 private queuedBytes(){
  return this.pending.reduce((n,p)=>n+p.request.w*p.request.h*4+p.request.texture.byteLength+p.request.faces.byteLength,0);
 }
 private readonly totals={''')
patch('    busy:!!this.busy,pending:', '    qaWide:this.qaWide,qaNotifies:this.qaNotifies,qaPeakQueueBytes:this.qaPeakQueueBytes,qaPeakPending:this.qaPeakPending,\n    busy:!!this.busy,pending:')
patch('if(!this.stopped)this.callback?.();','if(!this.stopped){this.qaNotifies++;this.callback?.();}')
patch('this.pending.length>=cap||','this.pending.length>=(this.qaWide?8:cap)||')
patch('  const pending={key,generation:this.generation,id:++this.next,request:build()};','''  const request=build();
  if(this.qaWide&&bytes+request.texture.byteLength+request.faces.byteLength+this.queuedBytes()>maxQueueBytes){this.totals.skipped++;return;}
  const pending={key,generation:this.generation,id:++this.next,request};''')
patch('  this.pending.push(pending);','''  this.pending.push(pending);
  this.qaPeakPending=Math.max(this.qaPeakPending,this.pending.length);
  this.qaPeakQueueBytes=Math.max(this.qaPeakQueueBytes,this.queuedBytes());''')
p.write_text(s)
