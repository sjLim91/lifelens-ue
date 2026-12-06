"""검증 전용. 같은 크기의 지면 캔버스와 경계 후보를 재사용한다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('wet-output-buffer.py')))
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
edit('  private readonly triangles:ProjectedTriangle[]=[];',"""  private readonly triangles:ProjectedTriangle[]=[];
  private readonly qaGroundPassIndex=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaGroundPassIndex')==='1';
  private readonly qaBoundaryTriangles:ProjectedTriangle[]=[];
  private readonly qaBoundaryGeometry=new WeakMap<object,boolean>();
  private qaAddTerrainTriangle(tri:ProjectedTriangle,key?:object){
    this.triangles.push(tri);
    if(!this.qaGroundPassIndex||!this.blendMixedEdges)return;
    let boundary=key?this.qaBoundaryGeometry.get(key):undefined;
    if(boundary===undefined){
      boundary=false;
      for(let i=0;i<3;i++){
        const a=tri.points[i],b=tri.points[(i+1)%3];
        if((a.u===b.u&&(a.u===0||a.u===1))||(a.v===b.v&&(a.v===0||a.v===1))){boundary=true;break;}
      }
      if(key)this.qaBoundaryGeometry.set(key,boundary);
    }
    if(boundary)this.qaBoundaryTriangles.push(tri);
  }""")
edit('  beginFrame(){this.triangles.length=0;this.adaptive?.beginFrame();}', '  beginFrame(){this.triangles.length=0;this.qaBoundaryTriangles.length=0;this.adaptive?.beginFrame();}')
edit("""    canvas.width=view.width;
    canvas.height=view.height;
    const layer=canvas.getContext('2d');
    if(!layer)return draw(ctx);""","""    const qpass=(globalThis as any).__qaGroundPassStats;
    const qt=qpass?performance.now():0;
    const sameSize=canvas.width===view.width&&canvas.height===view.height;
    const resettable=this.qaGroundPassIndex&&sameSize?canvas.getContext('2d'):null;
    const reused=typeof resettable?.reset==='function';
    // Canvas reset clears pixels, transforms, paths and all styles. A resize
    // or a browser without reset uses the original behavior without changes.
    if(resettable&&reused)resettable.reset();else{canvas.width=view.width;canvas.height=view.height;}
    const layer=resettable??canvas.getContext('2d');
    if(qpass){qpass.passes++;qpass.reused+=Number(reused);qpass.clearMs+=performance.now()-qt;}
    if(!layer)return draw(ctx);""")
edit('      paintMixedGroundUnderlay(layer,this.triangles,id=>raster.hasRenderedChunk(id));',"""      const edges=this.qaGroundPassIndex?this.qaBoundaryTriangles:this.triangles;
      if(qpass){qpass.allFaces+=this.triangles.length;qpass.scannedFaces+=edges.length;}
      const qstart=qpass?performance.now():0;
      paintMixedGroundUnderlay(layer,edges,id=>raster.hasRenderedChunk(id));
      if(qpass)qpass.underlayMs+=performance.now()-qstart;
      const audit=(globalThis as any).__qaGroundPassAudit;
      if(audit&&this.qaGroundPassIndex&&audit.checks<24){
        const expected=this.triangles.filter(t=>t.points.some((a,i)=>{
          const b=t.points[(i+1)%3];
          return (a.u===b.u&&(a.u===0||a.u===1))||(a.v===b.v&&(a.v===0||a.v===1));
        }));
        audit.checks++;
        if(expected.length!==edges.length||expected.some((t,i)=>t!==edges[i])){
          audit.bad++;throw Error('mixed terrain boundary index order changed');
        }
      }""")
edit('this.triangles.push({x:chunk.x,y:chunk.y,points,edgeTexture:this.blendMixedEdges?image:undefined});','this.qaAddTerrainTriangle({x:chunk.x,y:chunk.y,points,edgeTexture:this.blendMixedEdges?image:undefined});')
edit("""        this.triangles.push({x:chunk.x,y:chunk.y,points:[
          {screen:x,u:a.u,v:a.v},{screen:y,u:b.u,v:b.v},{screen:z,u:c.u,v:c.v}]});""","""        this.qaAddTerrainTriangle({x:chunk.x,y:chunk.y,points:[
          {screen:x,u:a.u,v:a.v},{screen:y,u:b.u,v:b.v},{screen:z,u:c.u,v:c.v}]},face.world);""")
p.write_text(s)
