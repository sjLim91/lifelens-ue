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
        let uniqueChecked=0,uniqueFailed=0;
        const step=Math.max(1,Math.floor(t.triangles.length/101));
        const inside=(f:any,x:number,y:number)=>{
          const [a,b,d]=f.points;
          const bx=b.screen.x-a.screen.x,by=b.screen.y-a.screen.y;
          const dx=d.screen.x-a.screen.x,dy=d.screen.y-a.screen.y;
          const xx=x-a.screen.x,yy=y-a.screen.y,det=bx*dy-by*dx;
          if(Math.abs(det)<1e-7)return false;
          const B=(xx*dy-yy*dx)/det,C=(bx*yy-by*xx)/det;
          return Math.min(B,C,1-B-C)>=-1e-8;
        };
        for(let i=0;i<t.triangles.length&&uniqueChecked<12;i+=step){
          const f=t.triangles[i];
          const [a,b,d]=f.points;
          const x=(a.screen.x+b.screen.x+d.screen.x)/3,y=(a.screen.y+b.screen.y+d.screen.y)/3;
          if(x<1||y<1||x>=c.width-1||y>=c.height-1)continue;
          if(rgba[(Math.floor(y)*c.width+Math.floor(x))*4+3]<254)continue;
          let overlaps=0;
          for(const t0 of t.triangles){if(inside(t0,x,y)&&++overlaps>1)break;}
          if(overlaps!==1)continue;
          const hit=t.pick(x,y);
          const qx=f.x-.5+(a.u+b.u+d.u)/3,qy=f.y-.5+(a.v+b.v+d.v)/3;
          uniqueChecked++;
          if(!hit||Math.abs(hit.x-qx)>1e-7||Math.abs(hit.y-qy)>1e-7)uniqueFailed++;
        }
        return {triangles:t.triangles,uniqueChecked,uniqueFailed,contact:(globalThis as any).__g04ContactFrame,width:c.width,height:c.height,b64:btoa(bytes),drawn:[...(t.adaptive?.rendered??[])],view:{...t.projectedLayer.view},depth:.77,yaw:new URLSearchParams(location.search).get('g02view')==='oblique' ? .21 : 0};
      },
"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))



p=Path('repo/web/src/render/field-projection.ts')
s=p.read_text()
def replace(a,b):
  global s
  assert s.count(a)==1,a
  s=s.replace(a,b,1)
replace("export function createFieldProjection(view: FieldView) {","""// Validation-only mild oblique view; all observed heights are unchanged.
const yaw=new URLSearchParams(globalThis.location?.search??'').get('g02view')==='oblique' ? .21 : 0;
const cos=Math.cos(yaw),sin=Math.sin(yaw);
export function createFieldProjection(view: FieldView) {""")
replace("""      x: ox + x * tile,
      y: oy + y * recede""","""      x: ox + (cos*x-sin*y) * tile,
      y: oy + (sin*x+cos*y) * recede""")
replace("""    return {
      x: ((screenX - ox) / tile + panX) * WORLD_GRID_CONTRACT.worldUnitsPerChunk,
      z: ((screenY - oy + (elevation - .5) * heightScale) / recede + panZ)
        * WORLD_GRID_CONTRACT.worldUnitsPerChunk,
    };""","""    const x=(screenX-ox)/tile,y=(screenY-oy+(elevation-.5)*heightScale)/recede;
    return {
      x: (cos*x+sin*y+panX)*WORLD_GRID_CONTRACT.worldUnitsPerChunk,
      z: (-sin*x+cos*y+panZ)*WORLD_GRID_CONTRACT.worldUnitsPerChunk,
    };""")
p.write_text(s)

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
