import {FieldObserverRenderer as Product} from './repo/web/src/render/field-observer-renderer';
import {FieldObserverRenderer as Candidate} from './repo/web/src/render/field-observer-window-local';
import {ResidentContinuity} from './repo/web/src/runtime/resident-continuity';
const same=(x:any,y:any,tag:string)=>{if(JSON.stringify(x)!==JSON.stringify(y))throw Error(tag);};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const W=412,H=915;
const hash=async(s:string)=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('');
const xy=Array.from({length:13},(_,j)=>Array.from({length:9},(_,i)=>[20+i*45,180+j*45])).flat();
const timings=(xs:number[])=>{const v=xs.slice().sort((a,b)=>a-b);return {n:v.length,median:+v[Math.ceil(v.length/2)-1].toFixed(3),p95:+v[Math.ceil(v.length*.95)-1].toFixed(3)};};
(globalThis as any).probe=async()=>{
 const canvas=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;c.style.position='fixed';c.style.inset='0 auto auto 0';document.body.append(c);return c;};
 const canvases=[canvas(),canvas()];
 const baseline=new Product(canvases[0],new ResidentContinuity(10000,()=>0),()=>{});
 const candidate=new Candidate(canvases[1],new ResidentContinuity(10000,()=>0),()=>{});
 const arms=[baseline,candidate] as any[];
 const images=(r:any)=>[...r.atlas.images.values(),...r.atlas.wildlifeSheets.values(),...r.atlas.rigSheets.values()];
 await Promise.all(arms.flatMap(r=>images(r).map(x=>x.decode())));
 const rows=[];
 let firstOptions:any,lastOptions:any;
 for(const sId of ['2','12345']){
  const s=await fetch('/seed-'+sId+'.json').then(r=>r.json());
  const p=[...s.windows,s.windows[0]];
  for(const [phase,w] of p.entries()){
   const o={terrain:w.terrain,residents:s.residents,civilization:s.civilization,environment:w.environment,worldMinute:s.minute,centerX:w.x,centerY:w.y,zoom:2.3,panX:0,panZ:0,paused:true};
   firstOptions??=o;lastOptions=o;
   const before=candidate.canopyWindow.observed();
   for(const a of arms)a.draw(o);
   await Promise.all(arms.flatMap(r=>images(r).map(x=>x.decode())));await wait(45);
   const warm=candidate.canopyWindow.observed();
   const durations=[[],[]];
   for(let i=0;i<5;i++)for(const idx of (i%2===0?[0,1]:[1,0])){
    const t=performance.now();
    // A fresh observer wrapper next paint, but the same Core chunks identity.
    arms[idx].draw({...o,terrain:{...o.terrain}});
    durations[idx].push(performance.now()-t);
   }
   const after=candidate.canopyWindow.observed();
   const pixel=canvases.map(c=>c.toDataURL('image/png'));
   same(pixel[0],pixel[1],sId+' '+phase+' Canvas bytes');
   same(arms[0].last.markers,arms[1].last.markers,'marker equality');
   same(arms[0].terrainPainter.triangles,arms[1].terrainPainter.triangles,'projection equality');
   const picks=arms.map(r=>xy.map(([x,y])=>r.groundPointAtClient(x,y)));
   same(picks[0],picks[1],'ground coordinate equality');
   if(!picks[0].some(Boolean)||!arms[0].terrainPainter.triangles.length)throw Error('empty picking result');
   if(warm.scans!==before.scans+1||warm.scans!==after.scans||warm.miss!==after.miss||after.eligible!==after.size||after.bypass!==0)throw Error('cache invariant '+JSON.stringify({before,warm,after}));
   rows.push({seed:sId,x:w.x,y:w.y,phase,coreSha256:s.sha,totalChunks:w.terrain.chunks.length,cache:after,initialFill:warm.miss-before.miss,stalePruned:warm.pruned-before.pruned,steadyHit:after.hit-warm.hit,steadyMiss:after.miss-warm.miss,steadyScans:after.scans-warm.scans,actualTerrainPicks:picks[0].filter(Boolean).length,pickTests:xy.length,markerCount:arms[0].last.markers.length,pixelPngDataUrlSha256:await hash(pixel[0]),base:timings(durations[0]),candidate:timings(durations[1])});
  }
 }
 const beforeEmpty=candidate.canopyWindow.observed();
 candidate.draw({...lastOptions,terrain:null});
 const afterEmpty=candidate.canopyWindow.observed();if(afterEmpty.size||afterEmpty.eligible||afterEmpty.pruned-beforeEmpty.pruned!==beforeEmpty.size)throw Error('empty lifecycle');
 candidate.draw(firstOptions);
 const beforeDispose=candidate.canopyWindow.observed();if(!beforeDispose.size)throw Error('re-entry fixture');
 candidate.dispose();
 const afterDispose=candidate.canopyWindow.observed();if(afterDispose.size||afterDispose.eligible||afterDispose.pruned-beforeDispose.pruned!==beforeDispose.size)throw Error('dispose lifecycle');
 return {rows,empty:{before:beforeEmpty,after:afterEmpty},dispose:{before:beforeDispose,after:afterDispose}};
};
