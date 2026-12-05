import type {FieldSpriteName,FieldSpritePainter} from './field-asset-atlas';
import type {FieldTerrainLookup,GroundProject,GroundElevation} from './field-terrain-compositor';
type Root ={index:number; kind:FieldSpriteName; gx:number; gy:number; h:number; width:number; height:number;};
type V={x:number;y:number;z:number;mask:number;kind:FieldSpriteName};
type C=[number,number,number];
const tree=(p:Root)=>p.kind==='pine'||p.kind==='cedar'||p.kind==='oak';
const key=(x:number,y:number)=>x+':'+y;
const paletteCache=new WeakMap<FieldSpritePainter,Map<FieldSpriteName,C>>();
function color(art:FieldSpritePainter,name:FieldSpriteName):C|null{
  let store=paletteCache.get(art);
  if(!store){store=new Map();paletteCache.set(art,store);}
  const prior=store.get(name);if(prior)return prior;
  const c=document.createElement('canvas');c.width=42;c.height=60;
  const ctx=c.getContext('2d');
  if(!ctx||!art.draw(ctx,name,0,0,42,60))return null;
  const data=ctx.getImageData(0,5,42,24).data;
  const sums=[0,0,0];let count=0;
  for(let i=0;i<data.length;i+=4){
    const alpha=data[i+3];
    if(alpha<220)continue;
    sums[0]+=data[i];sums[1]+=data[i+1];sums[2]+=data[i+2];count++;
  }
  if(!count)return null;
  const rgb:C=[sums[0]/count,sums[1]/count,sums[2]/count];
  store.set(name,rgb);
  return rgb;
}
/** QA-only: an aggregated crown surface in root-space, excluding real shore
 * neighborhoods. Chunks and tree/prop positions remain untouched. */
export function drawQaForestShell(ctx:CanvasRenderingContext2D,art:FieldSpritePainter,
  roots:readonly Root[],lookup:FieldTerrainLookup,sample:GroundElevation,project:GroundProject,tile:number){
  const dry=(x:number,y:number)=>{
    const p=lookup(x,y);
    return p?.waterKind==='None'&&!p.waterFootprintLinear&&!(Number(p.waterFootprintRadiusCells)>0);
  };
  const allDry=(x:number,y:number)=>{
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)if(!dry(x+i,y+j))return false;
    return true;
  };
  const radius=(p:Root)=>Math.min(.34,p.width/tile*.42);
  const trees=roots.filter(p=>tree(p)&&allDry(Math.floor(p.gx+.5),Math.floor(p.gy+.5))
    &&color(art,p.kind));
  // Keep isolated and near-perimeter trees in their original artwork.
  const selected=trees.filter(p=>trees.some(q=>q!==p&&Math.hypot(p.gx-q.gx,p.gy-q.gy)<radius(p)+radius(q)-.07));
  const cells=new Map<string,{x:number;y:number;roots:Root[]}>();
  for(const p of selected){
    const r=radius(p);
    for(let y=Math.floor(p.gy-r+.5);y<=Math.floor(p.gy+r+.5);y++)
      for(let x=Math.floor(p.gx-r+.5);x<=Math.floor(p.gx+r+.5);x++){
        if(!allDry(x,y))continue;
        const k=key(x,y);let c=cells.get(k);if(!c){c={x,y,roots:[]};cells.set(k,c);}
        c.roots.push(p);
      }
  }
  const painted=new Set<number>(), paths=new Map<string,Path2D>();
  let faces=0,visibleFaces=0;
  const n=12;
  for(const cell of cells.values()){
    const cx=cell.x,cy=cell.y;
    const at=(i:number,j:number):V=>{
      const u=i/n,v=j/n,x=cx+u-.5,y=cy+v-.5;
      const h=sample(cx,cy,u,v);let best=0,kind:FieldSpriteName='pine',lift=0;
      for(const a of cell.roots){
        const r=radius(a),q=((x-a.gx)**2+(y-a.gy)**2)/(r*r);
        if(q>=1)continue;
        const w=(1-q)**1.4;
        if(w>best){best=w;kind=a.kind;}
        lift=Math.max(lift,w*Math.min(.052,a.height/tile*.031));
      }
      return {x,y,z:h+lift,mask:best,kind};
    };
    const vertices=Array.from({length:(n+1)**2},(_,i)=>at(i%(n+1),Math.floor(i/(n+1))));
    const submit=(a:V,b:V,c:V)=>{
      if(Math.min(a.mask,b.mask,c.mask)<.06)return;
      const chosen=[a,b,c].sort((a,b)=>b.mask-a.mask)[0];
      const tone=color(art,chosen.kind);if(!tone)return;
      const z=(b.z-a.z)*.7+(c.z-a.z)*.38;
      const value=Math.max(.64,Math.min(1.43,1.02-z*13.6));
      const mult=Math.round(value*15)/15;
      const [u,v,w]=[project(a.x,a.y,a.z),project(b.x,b.y,b.z),project(c.x,c.y,c.z)];
      if([u,v,w].every(p=>p.x<0)||[u,v,w].every(p=>p.x>ctx.canvas.width)
        ||[u,v,w].every(p=>p.y<0)||[u,v,w].every(p=>p.y>ctx.canvas.height))return;
      const rgba='rgb('+tone.map(t=>Math.round(Math.max(0,Math.min(255,t*mult)))).join(',')+')';
      let path=paths.get(rgba);if(!path){path=new Path2D();paths.set(rgba,path);}
      path.moveTo(u.x,u.y);path.lineTo(v.x,v.y);path.lineTo(w.x,w.y);path.closePath();
      faces++;
      const corex=(a.x+b.x+c.x)/3,corey=(a.y+b.y+c.y)/3;
      for(const t of cell.roots)if(Math.hypot(t.gx-corex,t.gy-corey)<radius(t)*.76)painted.add(t.index);
      visibleFaces++;
    };
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const k=j*(n+1)+i;
      const [a,b,c,d]=[vertices[k],vertices[k+1],vertices[k+n+2],vertices[k+n+1]];
      submit(a,b,c);submit(a,c,d);
    }
  }
  ctx.save();
  for(const [rgba,path] of paths){ctx.fillStyle=rgba;ctx.fill(path);}
  ctx.restore();
  return {skip:painted,sourceTrees:roots.length,selected:selected.length,cells:cells.size,faces,visibleFaces};
}
