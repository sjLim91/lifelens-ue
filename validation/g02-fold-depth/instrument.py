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


p=Path('repo/web/src/observer-engine.ts');s=p.read_text()
a='      markerProof:()=> (fieldRenderer as any)?.last?.markers??[],'
b=a+"""
      foldDepthAudit:()=>{
        const t=(fieldRenderer as any)?.terrainPainter, layer=t?.projectedLayer;
        if(!t||!layer)return null;
        type V={u:number;v:number;screen:{x:number;y:number}};
        type Face={x:number;y:number;points:readonly [V,V,V]};
        type Hit={x:number;y:number;index:number};
        const faces:Face[]=t.triangles, width=layer.canvas.width,height=layer.canvas.height;
        const finals=layer.canvas.getContext('2d')!.getImageData(0,0,width,height).data;
        const projected=(p:readonly [V,V,V])=>{
          const [a,b,c]=p;return (b.screen.x-a.screen.x)*(c.screen.y-a.screen.y)-(b.screen.y-a.screen.y)*(c.screen.x-a.screen.x);
        };
        const world=(p:readonly [V,V,V])=>{
          const [a,b,c]=p;return (b.u-a.u)*(c.v-a.v)-(b.v-a.v)*(c.u-a.u);
        };
        const ell=[[.34,.33,.33],[.60,.20,.20],[.20,.60,.20],[.20,.20,.60],[.44,.43,.13],[.43,.13,.44],[.13,.44,.43]];
        const points=new Map<string,{x:number;y:number}>();
        let folded=0;
        for(const f of faces){
          if(projected(f.points)*world(f.points)>=0)continue;
          folded++;
          for(const w of ell){
            const row=f.points;
            const x=Math.floor(w[0]*row[0].screen.x+w[1]*row[1].screen.x+w[2]*row[2].screen.x);
            const y=Math.floor(w[0]*row[0].screen.y+w[1]*row[1].screen.y+w[2]*row[2].screen.y);
            if(x>=1&&x<width-1&&y>=1&&y<height-1)points.set(x+':'+y,{x,y});
          }
        }
        let overlap=0,different=0,pickMatchesPhysical=0,pickMatchesLast=0,uncovered=0,opaque=0;
        let maxDelta=0;
        const examples=[];
        for(const q of points.values()){
          const x=q.x+.5,y=q.y+.5, stack:Hit[]=[];
          for(let i=0;i<faces.length;i++){
            const f=faces[i], [a,b,c]=f.points;
            if(Math.min(a.screen.x,b.screen.x,c.screen.x)>x||Math.max(a.screen.x,b.screen.x,c.screen.x)<x
               ||Math.min(a.screen.y,b.screen.y,c.screen.y)>y||Math.max(a.screen.y,b.screen.y,c.screen.y)<y)continue;
            const ux=b.screen.x-a.screen.x,uy=b.screen.y-a.screen.y,vx=c.screen.x-a.screen.x,vy=c.screen.y-a.screen.y;
            const det=ux*vy-uy*vx;if(Math.abs(det)<1e-5)continue;
            const dx=x-a.screen.x,dy=y-a.screen.y, h=(dx*vy-dy*vx)/det,k=(ux*dy-uy*dx)/det,g=1-h-k;
            if(Math.min(g,h,k)<=1e-6)continue;
            stack.push({x:f.x-.5+g*a.u+h*b.u+k*c.u,y:f.y-.5+g*a.v+h*b.v+k*c.v,index:i});
          }
          const alpha=finals[(q.y*width+q.x)*4+3];
          if(alpha===255)opaque++;
          if(!stack.length||alpha===0)uncovered++;
          if(stack.length<2)continue;
          overlap++;
          const last=stack[stack.length-1], physical=stack.reduce((a,b)=>b.y>a.y?b:a);
          const diff=physical.y-last.y;
          const pick=t.pick(x,y);
          const physicalOK=!!pick&&Math.max(Math.abs(pick.x-physical.x),Math.abs(pick.y-physical.y))<1e-5;
          const lastOK=!!pick&&Math.max(Math.abs(pick.x-last.x),Math.abs(pick.y-last.y))<1e-5;
          if(physicalOK)pickMatchesPhysical++;
          if(lastOK)pickMatchesLast++;
          if(diff>1e-5){
            different++;
            if(examples.length<10)examples.push({screen:[x,y],depthDelta:diff,physical,last,pick,alpha,overlap:stack.length});
          }
          maxDelta=Math.max(maxDelta,diff);
        }
        return {folded,samples:points.size,opaque,overlap,different,maxDelta,pickMatchesLast,pickMatchesPhysical,uncovered,examples};
      },
"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))
