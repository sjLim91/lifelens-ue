type P={x:number;y:number};
type V={screen:P;u:number;v:number};
type Tri={x:number;y:number;points:readonly [V,V,V];edgeTexture?:HTMLCanvasElement};
type Edge={id:string;a:P;b:P;tri:Tri};
const LIMIT=160;
export function paintMixedUnderlay(ctx:CanvasRenderingContext2D,triangles:readonly Tri[],adaptive:ReadonlySet<string>){
 const started=performance.now(),edges=new Map<string,Edge>();
 const {width,height}=ctx.canvas;
 let pairs=0,draws=0,capped=false;
 const polygon=(points:readonly P[])=>{
   ctx.moveTo(points[0].x,points[0].y);
   for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);
   ctx.closePath();
 };
 for(const t of triangles)for(let i=0;i<3;i++){
  const a=t.points[i],b=t.points[(i+1)%3];
  if(!((a.u===b.u&&(a.u===0||a.u===1))||(a.v===b.v&&(a.v===0||a.v===1))))continue;
  const p=(q:V)=>(t.x+q.u)+':'+(t.y+q.v);
  const pa=p(a),pb=p(b),asc=pa<pb,key=asc?pa+'|'+pb:pb+'|'+pa,id=t.x+':'+t.y;
  const ta=asc?a.screen:b.screen,tb=asc?b.screen:a.screen;
  const prev=edges.get(key);if(!prev){edges.set(key,{id,a:ta,b:tb,tri:t});continue;}
  if(prev.id===id||adaptive.has(prev.id)===adaptive.has(id))continue;
  if(Math.hypot(ta.x-prev.a.x,ta.y-prev.a.y)>1e-6||Math.hypot(tb.x-prev.b.x,tb.y-prev.b.y)>1e-6)continue;
  if(Math.max(ta.x,tb.x)<-2||Math.min(ta.x,tb.x)>width+2||
     Math.max(ta.y,tb.y)<-2||Math.min(ta.y,tb.y)>height+2)continue;
  const fallback=adaptive.has(id)?prev.tri:t,image=fallback.edgeTexture;
  if(!image)continue;
  const len=Math.hypot(tb.x-ta.x,tb.y-ta.y);if(len<1)continue;
  pairs++;if(draws>=LIMIT){capped=true;continue;}
  const [A,B,C]=fallback.points;
  const sx=B.screen.x-A.screen.x,sy=B.screen.y-A.screen.y,tx=C.screen.x-A.screen.x,ty=C.screen.y-A.screen.y;
  const bu=B.u-A.u,bv=B.v-A.v,cu=C.u-A.u,cv=C.v-A.v,det=bu*cv-bv*cu;
  if(Math.abs(det)<1e-8)continue;
  const xx=(sx*cv-tx*bv)/det,xy=(sy*cv-ty*bv)/det,yx=(tx*bu-sx*cu)/det,yy=(ty*bu-sy*cu)/det;
  const nx=-(tb.y-ta.y)*1.1/len,ny=(tb.x-ta.x)*1.1/len;
  ctx.save();
  ctx.beginPath();
  polygon([{x:ta.x+nx,y:ta.y+ny},{x:tb.x+nx,y:tb.y+ny},{x:tb.x-nx,y:tb.y-ny},{x:ta.x-nx,y:ta.y-ny}]);
  ctx.clip();
  ctx.beginPath();
  polygon(t.points.map(p=>p.screen));polygon(prev.tri.points.map(p=>p.screen));
  ctx.clip();
  ctx.globalCompositeOperation='destination-over';
  ctx.transform(xx,xy,yx,yy,A.screen.x-xx*A.u-yx*A.v,A.screen.y-xy*A.u-yy*A.v);
  // Small texture overdraw contributes only beneath non-opaque boundary pixels.
  ctx.drawImage(image,-.025,-.025,1.05,1.05);
  ctx.restore();draws++;
 }
 return {pairs,draws,capped,ms:performance.now()-started};
}
