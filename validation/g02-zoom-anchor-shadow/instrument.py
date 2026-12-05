"""QA only: shadow the first zoom draw's anchor query without changing the original interaction."""
from pathlib import Path

p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a='  groundPointAtClient(clientX:number,clientY:number):{x:number;z:number}|null{'
assert s.count(a)==1
s=s.replace(a,'''  qaProjectedZoomAnchor(clientX:number,clientY:number,zoom:number,panX:number,panZ:number):{x:number;z:number}|null{
    const prior=this.last?.view,p=this.clientPoint(clientX,clientY);
    if(!prior||!p||!this.terrainPainter.hasProjectedMesh||!Number.isFinite(zoom))return null;
    if(prior.width!==this.canvas.width||prior.height!==this.canvas.height)return null;
    let next:FieldView={...prior,zoom,panX,panZ};
    if(this.preview.cacheChunks)next=fieldG02DisplayView(next);
    const previous=createFieldProjection(prior),future=createFieldProjection(next);
    const world=future.inverse(p.x,p.y,.5),units=WORLD_GRID_CONTRACT.worldUnitsPerChunk;
    const screen=previous.project(world.x/units,world.z/units,.5);
    if(screen.x<24||screen.y<24||screen.x>prior.width-24||screen.y>prior.height-24)return null;
    const ground=this.terrainPainter.pick(screen.x,screen.y);
    if(!ground)return null;
    return {x:(ground.x-prior.centerChunkX)*units,z:(ground.y-prior.centerChunkY)*units};
  }
'''+a)
p.write_text(s)
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
a='      const before = zoomAnchor ? groundPointAtClient(zoomAnchor.x, zoomAnchor.y) : null;'
assert s.count(a)==1
s=s.replace(a,a+'''
      const qaStarted=performance.now();
      const qaZoomBefore=zoom;
      const qaGuess=before&&zoomAnchor?fieldRenderer?.qaProjectedZoomAnchor(zoomAnchor.x,zoomAnchor.y,next.zoom,localPanX,localPanZ)??null:null;
      const qaGuessMs=performance.now()-qaStarted;
''')
a='        const after = groundPointAtClient(zoomAnchor.x, zoomAnchor.y);'
assert s.count(a)==1
s=s.replace(a,a+'''
        const q=globalThis as any,history=q.__qaProjectedAnchors??=[];
        history.push({from:qaZoomBefore,to:zoom,before,guess:qaGuess,actual:after,guessMs:qaGuessMs,
          maxDelta:after&&qaGuess?Math.max(Math.abs(after.x-qaGuess.x),Math.abs(after.z-qaGuess.z)):null,
          terrainCenter:[centerX,centerY],anchor:[zoomAnchor.x,zoomAnchor.y],firstDrawMs:sample?.firstMs??null});
''')
p.write_text(s)
