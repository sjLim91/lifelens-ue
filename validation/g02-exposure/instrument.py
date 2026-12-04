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
        return {triangles:t.triangles,uniqueChecked,uniqueFailed,contact:(globalThis as any).__g04ContactFrame,width:c.width,height:c.height,b64:btoa(bytes),drawn:[...(t.adaptive?.rendered??[])],view:{...t.projectedLayer.view},depth:.77,yaw:0};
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

insert("type DrawItem={depth:number;","type DrawItem={terrainFoot?:{y:number;h:number};depth:number;")
a="        const p=screen(c.x+u-.5,c.y+v-.5,sample(c.x,c.y,u,v));"
insert(a,"""        const groundH=sample(c.x,c.y,u,v);
        const p=screen(c.x+u-.5,c.y+v-.5,groundH);""")
a="        put(name,p,fieldArtworkWidth(name,h),h,undefined,false,undefined,undefined,undefined,variation);"
insert(a,"""        const item=put(name,p,fieldArtworkWidth(name,h),h,undefined,false,undefined,undefined,undefined,variation);
        if(item)item.terrainFoot={y:c.y+v-.5,h:groundH};""")
a="  for(const item of items) {"
insert(a,"""  const drawGroundCover=contactMeasure&&new URLSearchParams(location.search).get('g02sceneryCover')==='cut';
  const coverArt=new Map<FieldSpriteName,Uint8ClampedArray>();
  const groundCover={checked:0,marked:0,cells:0,applied:0,samples:[] as number[][]};
  const opaqueAt=(name:FieldSpriteName)=>{
    const stored=coverArt.get(name);
    if(stored)return stored;
    const test=ctx.canvas.ownerDocument.createElement('canvas');
    test.width=24;test.height=24;
    const g=test.getContext('2d',{willReadFrequently:true});
    if(!g||!art.draw(g,name,0,0,24,24))return undefined;
    const rgba=g.getImageData(0,0,24,24).data;
    coverArt.set(name,rgba);
    return rgba;
  };
"""+a)
a="    if(!drawn){\n      if(varyPlant){"
insert(a,"""    if(!drawn){
      let clipped=false;
      const foot=item.terrainFoot;
      if(contactMeasure&&foot&&terrainPainter?.hasProjectedMesh&&measuredNames.has(item.name)
        &&item.w>=16&&item.h>=22&&groundCover.checked<120&&ctx.canvas?.ownerDocument){
        const alpha=opaqueAt(item.name);
        if(alpha){
          groundCover.checked++;
          const rows=4,cols=8,cw=item.w/cols,ch=item.h*.38/rows,y0=item.y-item.h*.38;
          const mirrored=varyPlant&&(item.variation??0)>.51;
          const cells:number[][]=[];
          for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
            const x=left+(col+.5)*cw,y=y0+(row+.5)*ch;
            if(x<0||x>=width||y<0||y>=height)continue;
            const u=Math.floor((mirrored?1-(col+.5)/cols:(col+.5)/cols)*24);
            const v=Math.floor((.62+(row+.5)*.38/rows)*24);
            if(alpha[(v*24+u)*4+3]<185)continue;
            const hit=terrainPainter.pick(x,y);
            if(!hit||hit.y<=foot.y+.09)continue;
            const gx=Math.floor(hit.x+.5),gy=Math.floor(hit.y+.5),owner=terrainLookup(gx,gy);
            if(!owner||owner.waterKind!=='None'||(owner.waterFootprintRadiusCells??0)>0)continue;
            if(sample(gx,gy,hit.x-gx+.5,hit.y-gy+.5)<=foot.h+.025)continue;
            cells.push([x-cw*.5,y-ch*.5,cw,ch]);
            if(groundCover.samples.length<10)groundCover.samples.push([x,y,foot.y,hit.y,foot.h]);
          }
          if(cells.length){
            groundCover.marked++;
            groundCover.cells+=cells.length;
            if(drawGroundCover){
              ctx.save();
              ctx.beginPath();ctx.rect(left,top,item.w,item.h);
              for(const [x,y,w,h] of cells)ctx.rect(x,y,w,h);
              ctx.clip('evenodd');
              clipped=true;
              groundCover.applied++;
            }
          }
        }
      }
      if(varyPlant){""")
a="      if(varyPlant)ctx.restore();\n    }"
insert(a,"""      if(varyPlant)ctx.restore();
      if(clipped)ctx.restore();
    }""")
insert("items:contactRows,shadowMs:contactShadowCpu,option:!!sceneryContact,usedRamp,",
       "items:contactRows,shadowMs:contactShadowCpu,option:!!sceneryContact,usedRamp,groundCover,")
p.write_text(s)
