import {LifeLensCoreBridge} from './runtime/core-bridge';import {WorldSession} from './runtime/world-session';import {ResidentContinuity} from './runtime/resident-continuity';
const mode=location.pathname.split('/')[1],rows:any[]=[],plant='8830580813408763938',local='618';
const assert=(c:any,m:string)=>{if(!c)throw Error(m)};
const sha=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
const enc=(b:Uint8Array)=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)};
const hsave=async session=>sha(Uint8Array.from(atob(session.saveWorld()),x=>x.charCodeAt(0)));
(async()=>{try{
 const core=await LifeLensCoreBridge.connect(),session=new WorldSession(core,new ResidentContinuity());
 assert(!core.usesCompatibilityFloor,'not primary runtime');
 for(const f of ['red-case-input.bin','before-17-1.bin']){
  const b=new Uint8Array(await(await fetch('/input/'+f)).arrayBuffer());assert(session.restoreWorld(enc(b)),'restore');
  for(let i=0;i<2;i++){
    if(i===1)session.runMinutes(1);
    let snap=session.refresh(true);const dossier=core.civilizationWorld(0);
    const sample=(r:any)=>r?[r.id,r.gridX,r.gridY,r.accessGridX,r.accessGridY,r.quantity]:null;
    const items=(o:any,id:string)=>o.resources.find((r:any)=>r.id===id);const old=f==='red-case-input.bin',sum=(d:any)=>[d.resourceNodeCount,d.totalResourceUnits];
    const row:any={f,stage:i,minute:snap.overview.minute,full:sample(items(dossier,plant)),local:sample(items(dossier,local)),agg:sum(dossier),before:await hsave(session)};
    for(const [key,x,y] of [['owner',26,27],['historical',2,2]] as const){
      session.moveObserver(x-snap.centerX,y-snap.centerY);snap=session.refresh(true);
      assert(snap.centerX===x && snap.centerY===y,'camera failed');let coarse=core.civilizationWorldWindow(0,x,y,0);
      row[key]={pos:[snap.centerX,snap.centerY],plant:sample(items(snap.civilization,plant)),local:sample(items(snap.civilization,local)),radius0:sample(items(coarse,plant)),radius0local:sample(items(coarse,local)),agg:sum(snap.civilization),total:snap.civilization.resources.length,wholeDigest:await sha(new TextEncoder().encode(JSON.stringify(snap.civilization)))};
      assert(JSON.stringify(sum(snap.civilization))===JSON.stringify(sum(dossier)),'window aggregate');
    }
    if(old){
      const grid=mode==='baseline'?[80,80]:[846,870];assert(JSON.stringify(row.full.slice(1,3))===JSON.stringify(grid),'plant full grid');
      assert(JSON.stringify(row.full.slice(3,5))===JSON.stringify([846,870]),'plant access');
      assert(row.full[5]===(i?91:84)&&row.local[5]===(i?11:10),'stock');
      assert(!!row.owner.plant===(mode==='candidate')&&!!row.historical.plant===(mode==='baseline'),'live camera visibility');
      assert(!!row.owner.radius0===(mode==='candidate')&&!!row.historical.radius0===(mode==='baseline'),'small camera visibility');
      assert(!row.owner.local&&!!row.historical.local&&!!row.historical.radius0local,'independent local');
    }
    row.after=await hsave(session);assert(row.before===row.after,'moving observer changed world');rows.push(row);
  }
  const saved=session.saveWorld(), restored=await LifeLensCoreBridge.connect(),again=new WorldSession(restored,new ResidentContinuity());
  assert(again.restoreWorld(saved)&&again.saveWorld()===saved,'round trip');session.runMinutes(5);again.runMinutes(5);
  assert(again.saveWorld()===session.saveWorld(),'5min replay');rows.at(-1).replay=await hsave(again);restored.dispose();
 }
 core.dispose();await fetch('/result/'+mode,{method:'POST',body:JSON.stringify({ok:true,rows,ua:navigator.userAgent,width:innerWidth,height:innerHeight})})
}catch(e){await fetch('/result/'+mode,{method:'POST',body:JSON.stringify({ok:false,rows,error:String(e),stack:e.stack})})}})();
