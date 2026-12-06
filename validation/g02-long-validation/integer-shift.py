from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def e(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
e('class QaDryTriangleTarget {','''function qaIntegralTranslation(a:readonly QaDrawPiece[],b:readonly QaDrawPiece[],dx:number,dy:number){
 const moved=(x:number,y:number,d:number)=>Object.is(x+d,y)&&Object.is(y-d,x);
 const shifted=(x:readonly PixelFace[],y:readonly PixelFace[])=>{
  if(x.length!==y.length)return false;
  for(let i=0;i<x.length;i++){
   const u=x[i],v=y[i];
   if(!Object.is(u.area,v.area))return false;
   for(let j=0;j<3;j++){
    const q=u.points[j],p=v.points[j],s=u.world[j],t=v.world[j];
    if(!moved(q.x,p.x,dx)||!moved(q.y,p.y,dy)||!Object.is(s.u,t.u)||!Object.is(s.v,t.v)||!Object.is(s.h,t.h))return false;
   }
  }
  return true;
 };
 return a.length===b.length&&a.every((x,i)=>{
  const y=b[i];
  if(x.image!==y.image||x.edgeMask!==y.edgeMask||!shifted(x.faces,y.faces))return false;
  const s=x.world,t=y.world;
  if(!s||!t)return s===t;
  return s.key===t.key&&s.camera.length===t.camera.length&&s.camera.every((v,j)=>j===0?moved(v,t.camera[j],dx):j===1?moved(v,t.camera[j],dy):Object.is(v,t.camera[j]))
      &&shifted(s.complete,t.complete);
 });
}
class QaDryTriangleTarget {''')
e(' private readonly qaDryProtect=',' private readonly qaDryShift=new URLSearchParams(location.search).get(\'qaDryShift\')===\'1\';\n private readonly qaDryProtect=')
a='  const hit=entry&&qaSameDryCommands(entry.pieces,pieces)?entry:undefined;'
e(a,'''  let hit=entry&&qaSameDryCommands(entry.pieces,pieces)?entry:undefined;
  let reuseKey=key, shifted=false;
  const shiftStats=qaGlobal.__qaShiftStats;
  const tail=(k:string)=>k.slice(k.indexOf(':',k.indexOf(':')+1)+1);
  if(!hit&&key&&this.qaDryShift&&!gpu?.gl.isContextLost()){
   if(shiftStats)shiftStats.lookups++;
   const sig=tail(key);
   for(const [old,src] of this.qaDryImages){
    if(old===key||tail(old)!==sig)continue;
    if(shiftStats)shiftStats.similarSize++;
    const [x,y]=old.split(':',2).map(Number),dx=l-x,dy=t-y;
    if(!Number.isInteger(dx)||!Number.isInteger(dy)||(!dx&&!dy)||!qaIntegralTranslation(src.pieces,pieces,dx,dy))continue;
    reuseKey=old;shifted=true;hit=src;
    if(shiftStats){shiftStats.shiftHits++;shiftStats.logicalArea+=w*h;if(shiftStats.keys.length<20)shiftStats.keys.push([dx,dy,w,h]);}
    break;
   }
  }''')
e('this.qaDryImages.delete(key);this.qaDryImages.set(key,hit);this.qaProtectDry(key);','this.qaDryImages.delete(reuseKey);this.qaDryImages.set(reuseKey,hit);this.qaProtectDry(reuseKey);')
e('   if(audit&&audit.compares<10&&gpu?.paint','   const prove=shifted?qaGlobal.__qaShiftAudit:audit;\n   if(prove&&prove.compares<10&&gpu?.paint')
e('     audit.compares++;audit.pixels+=w*h;','     prove.compares++;prove.pixels+=w*h;')
e('     audit.changed+=changed;','     prove.changed+=changed;')
e("if(changed){this.qaRemoveDryImage(key);throw Error('dry reuse changed '+changed+' pixels');}","if(changed){this.qaRemoveDryImage(reuseKey);throw Error('dry reuse changed '+changed+' pixels');}")
p.write_text(s)
