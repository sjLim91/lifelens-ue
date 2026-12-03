type Point={x:number;y:number};
type Corner={screen:Point;u:number;v:number};
type Triangle={x:number;y:number;points:readonly Corner[]};
type Edge={id:string;a:Point;b:Point;c:Point};
const TILE=16,LIMIT=96;
const cross=(a:Point,b:Point,c:Point)=>(b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y);
const inside=(p:Point,e:Edge)=>{
 const q=[cross(e.a,e.b,p),cross(e.b,e.c,p),cross(e.c,e.a,p)];
 return q.every(x=>x>=-1e-6)||q.every(x=>x<=1e-6);
};
export function fixMixedAlpha(ctx:CanvasRenderingContext2D,triangles:readonly Triangle[],adaptive:ReadonlySet<string>){
 const started=performance.now(),rects=new Map<string,{x:number;y:number;p:Set<number>}>();
 const edges=new Map<string,Edge>();
 const {width,height}=ctx.canvas;
 let pairs=0,edited=0,capped=false;
 function store(x:number,y:number){
  const ox=x&~15,oy=y&~15,key=ox+':'+oy;
  let r=rects.get(key);
  if(!r){if(rects.size>=LIMIT){capped=true;return;}r={x:ox,y:oy,p:new Set()};rects.set(key,r);}
  r.p.add(y*width+x);
 }
 for(const t of triangles)for(let i=0;i<3;i++){
  const [a,b,c]=[t.points[i],t.points[(i+1)%3],t.points[(i+2)%3]];
  if(!((a.u===b.u&&(a.u===0||a.u===1))||(a.v===b.v&&(a.v===0||a.v===1))))continue;
  const p=(q:Corner)=>(t.x+q.u)+':'+(t.y+q.v);
  const pa=p(a),pb=p(b),asc=pa<pb;
  const k=asc?pa+'|'+pb:pb+'|'+pa,id=t.x+':'+t.y;
  const te={id,a:asc?a.screen:b.screen,b:asc?b.screen:a.screen,c:c.screen};
  const prev=edges.get(k);
  if(!prev){edges.set(k,te);continue;}
  if(prev.id===id||adaptive.has(prev.id)===adaptive.has(id))continue;
  if(Math.hypot(te.a.x-prev.a.x,te.a.y-prev.a.y)>1e-6||Math.hypot(te.b.x-prev.b.x,te.b.y-prev.b.y)>1e-6)continue;
  const dx=te.b.x-te.a.x,dy=te.b.y-te.a.y,len=Math.hypot(dx,dy);
  if(len<1)continue;
  const vertical=Math.abs(dx)<Math.abs(dy);
  const lo=Math.max(0,Math.floor(Math.min(vertical?te.a.y:te.a.x,vertical?te.b.y:te.b.x))-1);
  const hi=Math.min((vertical?height:width)-1,Math.ceil(Math.max(vertical?te.a.y:te.a.x,vertical?te.b.y:te.b.x))+1);
  if(hi<lo)continue;
  pairs++;
  for(let f=lo;f<=hi;f++){
   const u=vertical?(f+.5-te.a.y)/dy:(f+.5-te.a.x)/dx;
   if(u<0||u>1)continue;
   const near=Math.floor(vertical?te.a.x+u*dx:te.a.y+u*dy);
   for(let v=near-1;v<=near+1;v++){
    const x=vertical?v:f,y=vertical?f:v;
    if(x<0||y<0||x>=width||y>=height)continue;
    const p={x:x+.5,y:y+.5};
    if(Math.abs(cross(te.a,te.b,p))/len<=.85&&(inside(p,prev)||inside(p,te))) store(x,y);
   }
  }
 }
 for(const r of rects.values()){
  const w=Math.min(TILE,width-r.x),h=Math.min(TILE,height-r.y);
  const img=ctx.getImageData(r.x,r.y,w,h);
  let changed=false;
  for(const index of r.p){
   const x=index%width,y=Math.floor(index/width),a=((y-r.y)*w+x-r.x)*4+3;
   if(img.data[a]>0&&img.data[a]<254){img.data[a]=255;edited++;changed=true;}
  }
  if(changed)ctx.putImageData(img,r.x,r.y);
 }
 return {pairs,edited,tiles:rects.size,capped,ms:performance.now()-started};
}
