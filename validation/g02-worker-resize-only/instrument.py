"""QA keeps extra worker batches exclusive to viewport stabilization and reverts on actual input."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-worker-queue.ts')
s=p.read_text()
def patch(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
patch(' private qaNotifies=0;', ''' private qaNotifies=0;
 private qaResizeActivations=0;
 private qaWideOffers=0;
 private qaDimensions='';
 private qaResizeEpoch=-1;
 private qaResizeCutoff=0;
 private inputEpoch(){return Number((globalThis as any).__qaFieldInputEpoch??0);}
 private allowWide(){
  return this.qaWide&&performance.now()<this.qaResizeCutoff&&this.qaResizeEpoch===this.inputEpoch();
 }''')
patch('qaWide:this.qaWide,qaNotifies:this.qaNotifies,','qaWide:this.qaWide,qaResizeActivations:this.qaResizeActivations,qaWideOffers:this.qaWideOffers,qaReadyKeys:[...this.ready.keys()],qaNotifies:this.qaNotifies,')
patch('  const moved=!!this.current;','''  if(this.qaWide&&pose.startsWith('[')){
   const [,width,height]=JSON.parse(pose);
   const size=String(width)+'x'+String(height);
   if(this.qaDimensions&&size!==this.qaDimensions){
    this.qaResizeEpoch=this.inputEpoch();
    this.qaResizeCutoff=performance.now()+2500;
    this.qaResizeActivations++;
   }
   this.qaDimensions=size;
  }
  const moved=!!this.current;''')
patch('  const bytes=w*h*4;','  const wide=this.allowWide();\n  const bytes=w*h*4;')
patch('this.qaWide?8:cap','wide?8:cap')
patch('if(this.qaWide&&bytes','if(wide&&bytes')
patch('  this.pending.push(pending);','  if(wide)this.qaWideOffers++;\n  this.pending.push(pending);')
p.write_text(s)
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
a="  const canvas = requireCanvas('#worldCanvas');"
assert s.count(a)==1
s=s.replace(a,a+'''
  const qaInputEpoch=(e:Event)=>{
    if(!e.isTrusted)return;
    const q=globalThis as any;
    q.__qaFieldInputEpoch=(q.__qaFieldInputEpoch??0)+1;
  };
  for(const kind of ['pointerdown','pointermove','wheel']) canvas.addEventListener(kind,qaInputEpoch,{capture:true,passive:true});
''')
p.write_text(s)
