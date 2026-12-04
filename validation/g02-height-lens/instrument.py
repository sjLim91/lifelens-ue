from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
a="      workerInfo:()=> (fieldRenderer as any)?.terrainPainter.previewStats?.().worker??null,"
b=a+"""
      seamMesh:()=>{
        const t=(fieldRenderer as any).terrainPainter, c=t.projectedLayer.canvas as HTMLCanvasElement;
        const rgba=c.getContext('2d')!.getImageData(0,0,c.width,c.height).data;
        let bytes='';
        for(let i=0;i<rgba.length;i+=8192)bytes+=String.fromCharCode(...rgba.subarray(i,i+8192));
        return {triangles:t.triangles,contact:(globalThis as any).__g04ContactFrame,width:c.width,height:c.height,b64:btoa(bytes),drawn:[...(t.adaptive?.rendered??[])],view:{...t.projectedLayer.view},depth:.77};
      },
"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))



p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
def insert(a,b):
  global s
  assert s.count(a)==1, a
  s=s.replace(a,b,1)

a="  for(const item of items) {"
insert(a,"""  const contactMeasure=new URLSearchParams(globalThis.location?.search??'').get('g04probe')==='1';
  const measuredNames=new Set(['pine','cedar','oak','bush','rock','cliff']);
  const contactRows:Array<readonly unknown[]>=[];
  let contactShadowCpu=0,usedRamp=false;
"""+a)
a="      if(!sceneryContact?.draw(ctx,item.name,item.x,item.y,item.w,item.variation)){"
insert(a,"""      const since=contactMeasure&&measuredNames.has(item.name)?performance.now():0;
      const stamped=sceneryContact?.draw(ctx,item.name,item.x,item.y,item.w,item.variation);
      usedRamp ||= Boolean(stamped);
      if(!stamped){""")
a="        0,0,Math.PI*2);ctx.fill();"
# Match the end of the fallback together with the following selection clause.
a="""          0,0,Math.PI*2);ctx.fill();
      }
    }
    if(item.selected) {"""
insert(a,"""          0,0,Math.PI*2);ctx.fill();
      }
      if(since)contactShadowCpu+=performance.now()-since;
    }
    if(item.selected) {""")
a='    result.sprites[item.name]++;\n    if(!drawn){'
insert(a,"""    if(contactMeasure&&measuredNames.has(item.name))
      contactRows.push([item.name,item.x,item.y,item.w,item.h,item.variation??null,drawn,opacity]);
"""+a)
a='  // Weather/light is drawn over the world, not over the UI controls.'
insert(a,"""  if(contactMeasure)(globalThis as any).__g04ContactFrame={
    items:contactRows,shadowMs:contactShadowCpu,option:!!sceneryContact,usedRamp,
  };
"""+a)
p.write_text(s)


from pathlib import Path
def edit(path,pairs):
 p=Path('repo/web/src/render')/path
 s=p.read_text()
 for a,b in pairs:
  assert s.count(a)==1,(path,a,s.count(a))
  s=s.replace(a,b)
 p.write_text(s)
edit('field-projection.ts',[
 ("  const project = (localX: number, localY: number, elevation = .5) => {",
  """  const enabled=new URLSearchParams(globalThis.location?.search??'').get('g02lens')==='altitude';
  const mix=enabled?Math.max(0,Math.min(1,(zoom-1.85)/1.75)):0;
  const strength=.78*mix*mix*(3-2*mix);
  const q=(height:number)=>strength===0?1:1/(1-strength*(height-.5));
  const project = (localX: number, localY: number, elevation = .5) => {"""),
 ("""    return {
      x: ox + x * tile,
      y: oy + y * recede
        - (Number.isFinite(elevation) ? elevation - .5 : 0) * heightScale,
    };""",
  """    const h=Number.isFinite(elevation)?elevation:.5;
    if(!strength)return {x:ox+x*tile,y:oy+y*recede-(h-.5)*heightScale};
    const scale=q(h);
    return {x:ox+x*tile*scale,y:oy+(y*recede-(h-.5)*heightScale)*scale,q:scale};"""),
 ("((screenX - ox) / tile + panX)","((screenX - ox) / tile / q(elevation) + panX)"),
 ("((screenY - oy + (elevation - .5) * heightScale) / recede + panZ)","(((screenY - oy) / q(elevation) + (elevation - .5) * heightScale) / recede + panZ)"),
])
edit('field-terrain-compositor.ts',[
 ('export interface GroundScreenPoint {x:number;y:number}','export interface GroundScreenPoint {x:number;y:number;q?:number}'),
 ("""      return {x:face.x-.5+wa*a.u+wb*b.u+wc*c.u,
        y:face.y-.5+wa*a.v+wb*b.v+wc*c.v};""",
  """      if(a.screen.q!==undefined||b.screen.q!==undefined||c.screen.q!==undefined){
        const fa=wa*(a.screen.q??1),fb=wb*(b.screen.q??1),fc=wc*(c.screen.q??1),sum=fa+fb+fc;
        return {x:face.x-.5+(fa*a.u+fb*b.u+fc*c.u)/sum,y:face.y-.5+(fa*a.v+fb*b.v+fc*c.v)/sum};
      }
      return {x:face.x-.5+wa*a.u+wb*b.u+wc*c.u,
        y:face.y-.5+wa*a.v+wb*b.v+wc*c.v};""")
])
edit('field-g02-preview.ts',[
 ('type Point={x:number;y:number};','type Point={x:number;y:number;q?:number};'),
 ("""     const a0=clamp((A.u*u+B.u*v+C.u*ww)*n-.5,0,n-1),a1=clamp((A.v*u+B.v*v+C.v*ww)*k-.5,0,k-1);""",
  """     let su=A.u*u+B.u*v+C.u*ww,sv=A.v*u+B.v*v+C.v*ww;
     if(a.q!==undefined||b.q!==undefined||c.q!==undefined){
      const U=u*(a.q??1),V=v*(b.q??1),W=ww*(c.q??1),sum=U+V+W;
      su=(A.u*U+B.u*V+C.u*W)/sum;sv=(A.v*U+B.v*V+C.v*W)/sum;
     }
     const a0=clamp(su*n-.5,0,n-1),a1=clamp(sv*k-.5,0,k-1);""")
])
p=Path('repo/web/src/observer-engine.ts');s=p.read_text()
a='      markerProof:()=> (fieldRenderer as any)?.last?.markers??[],'
b=a+"""
      lensMatches:()=>{
        const f=(fieldRenderer as any)?.terrainPainter;
        const layer=f?.projectedLayer;
        if(!f||!layer)return null;
        type V={u:number;v:number;screen:{x:number;y:number;q?:number}};
        type T={x:number;y:number;points:readonly [V,V,V]};
        const faces:T[]=f.triangles, w=layer.canvas.width,h=layer.canvas.height;
        let tested=0,bad=0,behind=0,nonlinear=0;
        for(let i=0;i<faces.length&&tested<240;i+=Math.max(1,Math.round(faces.length/380))){
           const face=faces[i],[a,b,c]=face.points,xy=[a.screen,b.screen,c.screen];
           const x=(xy[0].x+xy[1].x+xy[2].x)/3,y=(xy[0].y+xy[1].y+xy[2].y)/3;
           if(x<2||x>w-2||y<2||y>h-2)continue;
           // Require this triangle to be the top face in the actual renderer.
           let covered=false;
           for(let j=i+1;j<faces.length;j++){
             const [u,v,t]=faces[j].points.map(p=>p.screen);
             if(x<Math.min(u.x,v.x,t.x)||x>Math.max(u.x,v.x,t.x)||y<Math.min(u.y,v.y,t.y)||y>Math.max(u.y,v.y,t.y))continue;
             const ex=v.x-u.x,ey=v.y-u.y,fx=t.x-u.x,fy=t.y-u.y;
             const d=ex*fy-ey*fx;
             if(Math.abs(d)<1e-8)continue;
             const g=((x-u.x)*fy-(y-u.y)*fx)/d,k=(ex*(y-u.y)-ey*(x-u.x))/d;
             if(Math.min(g,k,1-g-k)>1e-6){covered=true;break;}
           }
           if(covered){behind++;continue;}
           const Q=[a.screen.q??1,b.screen.q??1,c.screen.q??1],sum=Q[0]+Q[1]+Q[2];
           const u=(a.u*Q[0]+b.u*Q[1]+c.u*Q[2])/sum;
           const v=(a.v*Q[0]+b.v*Q[1]+c.v*Q[2])/sum;
           const pick=f.pick(x,y);
           if(Math.abs(u-(a.u+b.u+c.u)/3)+Math.abs(v-(a.v+b.v+c.v)/3)>1e-5)nonlinear++;
           if(!pick||Math.max(Math.abs(pick.x-(face.x-.5+u)),Math.abs(pick.y-(face.y-.5+v)))>1e-5)bad++;
           tested++;
        }
        return {tested,bad,behind,nonlinear,raster:f.previewStats?.()};
      },
"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))
