"""QA only: count recent discarded visible worker jobs with compatible keys."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-worker-queue.ts')
s=p.read_text()
site=' private clearGeneration(){'
assert s.count(site)==1
s=s.replace(site,''' // Geometry/texture IDs and axes must match before testing translated coverage.
 private readonly qaHistory:{key:string;state:string;gen:number}[]=[];
 private readonly qaLife={requested:0,revokedReady:0,revokedBusy:0,revokedQueued:0,
   sameSource:0,integerShift:0,readyCovers:0,busyCovers:0,queuedCovers:0,
   examples:[] as {id:string;state:string;genAge:number;dx:number;dy:number;w:number;h:number}[]};
 private qaLost(){
   for(const key of this.ready.keys()){
     this.qaHistory.push({key,state:'ready',gen:this.generation});this.qaLife.revokedReady++;
   }
   if(this.busy?.generation===this.generation){
     this.qaHistory.push({key:this.busy.key,state:'busy',gen:this.generation});this.qaLife.revokedBusy++;
   }
   for(const j of this.pending){
     this.qaHistory.push({key:j.key,state:'queued',gen:this.generation});this.qaLife.revokedQueued++;
   }
   this.qaHistory.splice(0,Math.max(0,this.qaHistory.length-192));
 }
 private qaRequest(key:string){
   this.qaLife.requested++;
   const k=JSON.parse(key) as (string|number)[];
   const at=k.length-4, x=Number(k[at]),y=Number(k[at+1]),w=Number(k[at+2]),h=Number(k[at+3]);
   let source=false,integer=false;
   const matched=new Set<string>();
   for(const old of this.qaHistory){
     if(this.generation-old.gen>10||matched.has(old.state))continue;
     const a=JSON.parse(old.key) as (string|number)[];
     if(a.length!==k.length||a.some((v,i)=>i<at&&i!==3&&i!==4&&k[i]!==v))continue;
     source=true;
     const dx=Number(k[3])-Number(a[3]),dy=Number(k[4])-Number(a[4]);
     if(!Number.isInteger(dx)||!Number.isInteger(dy))continue;
     integer=true;
     const ox=Number(a[at])+dx,oy=Number(a[at+1])+dy;
     if(ox>x||oy>y||ox+Number(a[at+2])<x+w||oy+Number(a[at+3])<y+h)continue;
     matched.add(old.state);
     if(this.qaLife.examples.length<32)this.qaLife.examples.push({id:String(k[0]),state:old.state,
       genAge:this.generation-old.gen,dx,dy,w,h});
   }
   if(source)this.qaLife.sameSource++;
   if(integer)this.qaLife.integerShift++;
   if(matched.has('ready'))this.qaLife.readyCovers++;
   if(matched.has('busy'))this.qaLife.busyCovers++;
   if(matched.has('queued'))this.qaLife.queuedCovers++;
   (globalThis as any).__qaWorkerLifetime=this.qaLife;
 }
'''+site)
site='  this.clearGeneration();this.current={pose,revision};'
assert s.count(site)==1
s=s.replace(site,'  if(moved)this.qaLost();\n'+site)
site='  if(!this.ensure())return;\n  const pending='
assert s.count(site)==1
s=s.replace(site,'  if(!this.ensure())return;\n  this.qaRequest(key);\n  const pending=')
p.write_text(s)
