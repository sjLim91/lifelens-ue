import {IsometricCanvasWorldRenderer as CandidateRegion} from './repo/web/src/render/isometric-painted-ground-local';
import {FieldObserverRenderer} from './repo/web/src/render/field-observer-renderer';
import {IsometricCanvasWorldRenderer} from './repo/web/src/render/isometric-canvas-world-renderer';
import {ResidentContinuity} from './repo/web/src/runtime/resident-continuity';
import {createIsometricProjection} from './repo/web/src/render/isometric-projection';
import {createTerrainElevationSampler} from './repo/web/src/render/terrain-geometry';
import {WORLD_GRID_CONTRACT} from './repo/web/src/runtime/lifelens-contract';

type Point={x:number,y:number};
const wU=WORLD_GRID_CONTRACT.worldUnitsPerChunk;
const gridU=wU/WORLD_GRID_CONTRACT.gridCellsPerChunk;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function bary(a:Point,b:Point,c:Point,p:Point){
 const dx=p.x-a.x,dy=p.y-a.y,bx=b.x-a.x,by=b.y-a.y,cx=c.x-a.x,cy=c.y-a.y;
 const d=bx*cy-by*cx;if(Math.abs(d)<1e-8)return null;
 const v=(dx*cy-dy*cx)/d,w=(bx*dy-by*dx)/d;
 return [1-v-w,v,w];
}
function inTriangle(a:Point,b:Point,c:Point,p:Point,epsilon=1e-8){
 const q=bary(a,b,c,p);return q!==null&&Math.min(...q)>=epsilon;
}
function inQuad(q:Point[],p:Point){return inTriangle(q[0],q[1],q[2],p,-1e-8)||inTriangle(q[0],q[2],q[3],p,-1e-8);}
const paintSig=(q:Point[])=>q.flatMap(p=>[p.x.toFixed(5),p.y.toFixed(5)]).join(':');
const fits=(c:HTMLCanvasElement,p:Point)=>p.x>=9&&p.y>=9&&p.x<=c.width-9&&p.y<=c.height-9;
function pick(renderer:any,c:HTMLCanvasElement,p:Point){
 const r=c.getBoundingClientRect();
 return renderer.groundPointAtClient(p.x*r.width/c.width+r.left,p.y*r.height/c.height+r.top);
}
function drawHistory(c:HTMLCanvasElement){
 const ctx=c.getContext('2d')! as any,history:Point[][]=[];
 let line:Point[]=[],simple=false;
 const intercept=(key:string,callback:(...args:any[])=>void)=>{
  const original=ctx[key].bind(ctx);
  ctx[key]=(...args:any[])=>{callback(...args);return original(...args);};
 };
 intercept('beginPath',()=>{line=[];simple=true;});
 intercept('moveTo',(x,y)=>{if(line.length)simple=false;line.push({x,y});});
 intercept('lineTo',(x,y)=>line.push({x,y}));
 for(const key of ['arc','ellipse','arcTo','rect','quadraticCurveTo','bezierCurveTo','roundRect'])if(typeof ctx[key]==='function')intercept(key,()=>{simple=false;});
 intercept('fill',()=>{if(simple&&line.length===4)history.push(line.map(p=>({...p})));});
 return history;
}
function record(r:any,c:HTMLCanvasElement,p:Point,expected:{x:number,z:number},projectBack?:(pos:{x:number,z:number})=>Point|null){
 const got=pick(r,c,p);
 if(!got)return {error:null,reprojection:null,point:p,expected,got:null};
 const error=Math.hypot(got.x-expected.x,got.z-expected.z);
 const re=projectBack?.(got);
 const residual=re?Math.hypot(re.x-p.x,re.y-p.y):null;
 return {error,reprojection:residual,point:p,expected,got};
}
function roll(rows:any[]){
 const es=rows.map(x=>x.error).filter(x=>x!==null).sort((a,b)=>a-b);
 const res=rows.map(x=>x.reprojection).filter(x=>x!==null).sort((a,b)=>a-b);
 const at=(a:number[],f:number)=>a.length?a[Math.max(0,Math.ceil(f*a.length)-1)]:null;
 return {n:rows.length,notPicked:rows.length-es.length,aboveOneCoreGridCell:es.filter(v=>v>gridU+1e-8).length,
  worldMedian:at(es,.5),worldP95:at(es,.95),worldMax:at(es,1),pixelReprojectionP95:at(res,.95),
  worst:rows.filter(x=>x.error!==null).sort((a,b)=>b.error-a.error)[0]??null};
}
function fieldCase(renderer:any,c:HTMLCanvasElement,center:[number,number]){
 const all=renderer.terrainPainter.triangles,rows=[];
 let clipped=0,overlap=0;
 for(const q of all){
  const [a,b,d]=q.points;
  const pt={x:(a.screen.x+b.screen.x+d.screen.x)/3,y:(a.screen.y+b.screen.y+d.screen.y)/3};
  if(!fits(c,pt)){clipped++;continue;}
  if(all.some(x=>x!==q&&inTriangle(x.points[0].screen,x.points[1].screen,x.points[2].screen,pt,-1e-7))){overlap++;continue;}
  const expected={x:(q.x-.5+(a.u+b.u+d.u)/3-center[0])*wU,z:(q.y-.5+(a.v+b.v+d.v)/3-center[1])*wU};
  rows.push(record(renderer,c,pt,expected));
 }
 return {painted:all.length,clipped,overlap,...roll(rows)};
}
function regionCase(renderer:any,c:HTMLCanvasElement,history:Point[][],options:any){
 const view=renderer.last.view,p=createIsometricProjection(view),terrain=options.terrain,sample=createTerrainElevationSampler(terrain);
 const ids=new Set(terrain.chunks.map(q=>q.x+':'+q.y));
 const center=[options.centerX,options.centerY];
 const step=p.tile<18?8:p.tile<38?4:2;
 const bounds=new Map(history.map(q=>[paintSig(q),q]));
 const quads=[];
 const pixels=(q,u,v)=>p.project(q.x+u-.5-center[0],q.y+v-.5-center[1],sample(q.x,q.y,u,v));
 let expectedCount=0;
 for(const q of terrain.chunks){
  const pt=p.project(q.x-center[0],q.y-center[1],q.elevation01);
  if(pt.x+p.tile*2<0||pt.x-p.tile*2>c.width||pt.y+p.tile*2<0||pt.y-p.tile*2>c.height)continue;
  for(let j=0;j<16;j+=step)for(let i=0;i<16;i+=step){
   const u=i/16,v=j/16,d=step/16;
   const exact=[pixels(q,u,v),pixels(q,u+d,v),pixels(q,u+d,v+d),pixels(q,u,v+d)];
   const seen=bounds.get(paintSig(exact));
   expectedCount++;
   if(seen)quads.push({q,poly:seen,u:u+d*.5,v:v+d*.5,step});
  }
 }
 if(quads.length!==expectedCount||!quads.length)throw Error('actual region terrain polygon count '+quads.length+' '+expectedCount+' '+history.length);
 const rows=[];let clipped=0,overlap=0,outsideRenderedSubquad=0;
 for(const k of quads){
  const pt=pixels(k.q,k.u,k.v);
  if(!fits(c,pt)){clipped++;continue;}
  if(!inQuad(k.poly,pt)){outsideRenderedSubquad++;continue;}
  if(quads.some(q=>q!==k&&inQuad(q.poly,pt))){overlap++;continue;}
  const expected={x:(k.q.x+k.u-.5-center[0])*wU,z:(k.q.y+k.v-.5-center[1])*wU};
  rows.push({...record(renderer,c,pt,expected,pos=>{
   const x=pos.x/wU+center[0]+.5,y=pos.z/wU+center[1]+.5,ix=Math.floor(x),iy=Math.floor(y);
   if(!ids.has(ix+':'+iy))return null;
   return p.project(pos.x/wU,pos.z/wU,sample(ix,iy,x-ix,y-iy));
  }),algorithm:renderer.lastGroundSourceLocal??'existing',chunk:[k.q.x,k.q.y],height:sample(k.q.x,k.q.y,k.u,k.v)});
 }
 return {painted:quads.length,clipped,overlap,outsideRenderedSubquad,step,algorithms:Object.fromEntries([...new Set(rows.map(r=>r.algorithm))].map(k=>[k,roll(rows.filter(r=>r.algorithm===k))])),...roll(rows)};
}

(globalThis as any).probe=async()=>{
 const fixtures=await fetch('/fixture.json').then(r=>r.json());
 const results=[], modes=['field','region','candidate'];
 for(const f of fixtures)for(const [width,height,zoom,panX,panZ] of [[412,915,1.65,0,0],[412,915,2.3,2.375,-3.125],[915,412,2.3,-1.5,4.625]]){
  const input=JSON.stringify(f),rows={};
  for(const mode of modes){
   const c=document.createElement('canvas');c.width=width;c.height=height;c.style.width=width*.9+'px';c.style.height=height*.9+'px';document.body.append(c);
   const options={terrain:f.terrain,residents:f.residents,civilization:f.civilization,environment:f.environment,worldMinute:f.minute,centerX:f.x,centerY:f.y,zoom,panX,panZ,paused:true};
   if(mode==='field'){
    const r=new FieldObserverRenderer(c,new ResidentContinuity(10000,()=>0),()=>{});
    const x=r as any;
    const images=()=>[...x.atlas.images.values(),...x.atlas.wildlifeSheets.values(),...x.atlas.rigSheets.values()];
    await Promise.all(images().map(v=>v.decode()));
    r.draw(options);await Promise.all(images().map(v=>v.decode()));await wait(40);r.draw(options);
    rows.field=fieldCase(x,c,[f.x,f.y]);r.dispose();
   }else{
    const history=drawHistory(c);
    const R=mode==='region'?IsometricCanvasWorldRenderer:CandidateRegion;
    const r=new R(c,new ResidentContinuity(10000,()=>0));
    r.draw(options);
    const png=c.toDataURL('image/png');
    if(mode==='region'){rows.regionPng=png;}
    else if(png!==rows.regionPng)throw Error('candidate altered rendered pixels');
    rows[mode]=regionCase(r as any,c,history,options);
    if(mode==='candidate'){rows.pixelIdentical=true;delete rows.regionPng;}
   }
   c.remove();
  }
  if(JSON.stringify(f)!==input)throw Error('Core snapshot mutation');
  if(rows.field.n<10||rows.region.n<10||rows.field.notPicked||rows.field.worldMax>1e-8)throw Error('field or fixture not meaningful '+JSON.stringify(rows));
  results.push({seed:f.seed,coreHash:f.sha,minute:f.minute,center:[f.x,f.y],width,height,zoom,panX,panZ,...rows});
 }
 return {gridCellWorldUnits:gridU,results};
};
