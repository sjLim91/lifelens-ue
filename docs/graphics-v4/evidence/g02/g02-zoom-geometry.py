from pathlib import Path
root=Path('web/src')
def change(file,old,new):
 p=root/file
 s=p.read_text()
 assert s.count(old)==1,(file,old,s.count(old))
 p.write_text(s.replace(old,new))
f='render/field-g02-preview.ts'
change(f,'constructor(private readonly cacheChunks=false,worker=false,private readonly preferBitmap=false,quietMs=0)', 'constructor(private readonly cacheChunks=false,worker=false,private readonly preferBitmap=false,private readonly quietMs=0)')
change(f,' onReady(cb:()=>void){this.pipe?.connect(cb);}', ''' onReady(cb:()=>void){this.pipe?.connect(cb);}
 canPredictBaseAt(tile:number):boolean {
  // A new projection cancels old replies. A synchronous renderer (including
  // zero quiet-window mode) is intentionally out of scope. Conservatively
  // decline if any retained chunk could already have this horizontal scale.
  return !!this.pipe && this.quietMs>0
    && ![...this.cached.values()].some(c=>Math.abs(c.axes[0]-tile)<1e-5);
 }''')
f='render/field-terrain-compositor.ts'
change(f,"import type {FieldView} from './field-projection';","import {createFieldProjection,type FieldView} from './field-projection';")
p=root/f
s=p.read_text()
b=s.index('  private paintMesh(')
e=s.index('  warm(onReady:',b)
old=s[b:e]
v=old.index('    const vertices:')
w=old.index('    const paintTriangle=')
f1=old.index('      const bu=',w)
f2=old.index('      this.triangles.push',f1)
f3=old.index('    for(let row=0;row<meshResolution;',f2)
body=old[v:f1].replace('const paintTriangle=', 'const visit=').replace('ctx.canvas.width','width').replace('ctx.canvas.height','height')
loops=old[f3:].replace('paintTriangle(', 'visit(')
render=old[f1:f2]
s=s[:b]+'''  pickGuaranteedBaseForZoom(view:FieldView,terrain:TerrainWindow,elev:GroundElevation,
    x:number,y:number):GroundScreenPoint|null {
    const previous=this.projectedLayer;
    const projection=createFieldProjection(view);
    if(!previous||previous.chunks!==terrain.chunks||previous.view.width!==view.width
      ||previous.view.height!==view.height||previous.view.centerChunkX!==view.centerChunkX
      ||previous.view.centerChunkY!==view.centerChunkY||previous.view.zoom===view.zoom
      ||!this.adaptive?.canPredictBaseAt(projection.tile)||x<2||y<2||x>view.width-2||y>view.height-2)return null;
    const chunks=[...terrain.chunks].filter(c=>Number.isFinite(c.x+c.y+c.elevation01))
      .sort((a,b)=>b.y-a.y||b.x-a.x);
    const project:GroundProject=(qx,qy,h)=>projection.project(qx-view.centerChunkX,qy-view.centerChunkY,h);
    const tile=projection.tile;
    for(const chunk of chunks){
      const center=project(chunk.x,chunk.y,chunk.elevation01),r=tile*1.7;
      if(center.x+r<0||center.x-r>view.width||center.y+r<0||center.y-r>view.height)continue;
      if(x<center.x-tile*.5-1e-6||x>center.x+tile*.5+1e-6)continue;
      let pick:GroundScreenPoint|null=null;
      this.visitBaseFaces(chunk,project,elev,view.width,view.height,points=>{
        // Last hit wins inside a chunk; chunks are already front to back.
        pick=this.pickFace({x:chunk.x,y:chunk.y,points},x,y)??pick;
      });
      if(pick)return pick;
    }
    return null;
  }

  private visitBaseFaces(chunk:TerrainChunk,project:GroundProject,elev:GroundElevation,
    width:number,height:number,accept:(p:ProjectedTriangle['points'])=>void){
'''+body+'''      accept(points);
    };
'''+loops+'''  private paintMesh(ctx:CanvasRenderingContext2D,image:HTMLCanvasElement,
    chunk:TerrainChunk,project:GroundProject,elev:GroundElevation){
    this.visitBaseFaces(chunk,project,elev,ctx.canvas.width,ctx.canvas.height,points=>{
      const [a,b,c]=points;
      const sx=b.screen.x-a.screen.x,sy=b.screen.y-a.screen.y;
      const tx=c.screen.x-a.screen.x,ty=c.screen.y-a.screen.y;
'''+render+'''      this.triangles.push({x:chunk.x,y:chunk.y,points});
    });
  }

'''+s[e:]
b=s.index('  pick(x:number,y:number)')
e=s.index('  pickGuaranteedBaseForZoom(',b)
old=s[b:e]
k=old.index('    const dx=')
v=old.index('      return {x:')
f2=old.index('\n    }\n    return null;',v)
pred=old[k:f2].replace("continue;","return null;")
s=s[:b]+'''  private pickFace(face:ProjectedTriangle,x:number,y:number):GroundScreenPoint|null {
    const [a,b,c]=face.points;
'''+pred+'''
  }

  pick(x:number,y:number):GroundScreenPoint|null {
    for(let i=this.triangles.length-1;i>=0;i--){
      const hit=this.pickFace(this.triangles[i],x,y);
      if(hit)return hit;
    }
    return null;
  }

'''+s[e:]
p.write_text(s)
f='render/field-observer-renderer.ts'
change(f,"  groundPointAtClient(clientX:number",'''  zoomGroundWithoutPaint(clientX:number,clientY:number,zoom:number,panX:number,panZ:number){
    const last=this.last,p=this.clientPoint(clientX,clientY);
    if(!last||!p||!this.preview.worker||!this.preview.quietMs)return null;
    const view0={...last.view,zoom,panX,panZ};
    const view=this.preview.cacheChunks?fieldG02DisplayView(view0):view0;
    const hit=this.terrainPainter.pickGuaranteedBaseForZoom(view,last.terrain,
      createTerrainElevationSampler(last.terrain),p.x,p.y);
    const u=WORLD_GRID_CONTRACT.worldUnitsPerChunk;
    return hit?{x:(hit.x-view.centerChunkX)*u,z:(hit.y-view.centerChunkY)*u}:null;
  }
  groundPointAtClient(clientX:number''')
