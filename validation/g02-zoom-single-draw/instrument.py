"""QA-only guarded one-draw zoom candidate, with unchanged baseline fallback."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).resolve().parents[1]/'g02-zoom-anchor-shadow/instrument.py'))
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
a='  get hasProjectedMesh(){return this.triangles.length>0;}'
assert s.count(a)==1
p.write_text(s.replace(a,'''  qaProjectionReady(view:FieldView,terrain:TerrainWindow):boolean {
    const old=this.projectedLayer;
    return !this.previewDirty&&!!old&&old.chunks===terrain.chunks&&
      old.view.width===view.width&&old.view.height===view.height&&old.view.zoom===view.zoom&&
      old.view.centerChunkX===view.centerChunkX&&old.view.centerChunkY===view.centerChunkY&&
      old.view.panX===view.panX&&old.view.panZ===view.panZ&&this.hasProjectedMesh;
  }
'''+a))
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a='  qaProjectedZoomAnchor(clientX:number,clientY:number,zoom:number,panX:number,panZ:number):{x:number;z:number}|null{'
assert s.count(a)==1
s=s.replace(a,'''  qaCanUsePriorGround(terrain:TerrainWindow|null|undefined):boolean{
    const last=this.last;
    return !!last&&!!terrain&&last.terrain===terrain&&this.terrainPainter.qaProjectionReady(last.view,terrain);
  }
'''+a)
p.write_text(s)
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
a='  let activeZoom:ZoomProfile|null=null;'
assert s.count(a)==1
s=s.replace(a,a+'''
  const qaSingleZoom=new URLSearchParams(location.search).get('qaZoomSingleDraw')==='1';
''')
a='      const qaGuessMs=performance.now()-qaStarted;'
assert s.count(a)==1
s=s.replace(a,a+'''
      const qaDelta=qaGuess&&before?{x:before.x-qaGuess.x,z:before.z-qaGuess.z}:null;
      const qaUnits=WORLD_GRID_CONTRACT.worldUnitsPerChunk;
      const qaEligible=qaSingleZoom&&zoomAnchor&&qaDelta&&before&&qaGuess&&worldSession&&
        !worldViewOccluded&&!document.hidden&&next.zoom>qaZoomBefore&&fieldRenderer?.qaCanUsePriorGround(terrain)&&
        Math.trunc((localPanX+qaDelta.x)/qaUnits)===0&&Math.trunc((localPanZ+qaDelta.z)/qaUnits)===0;
''')
a='      const first=performance.now();\n      drawWorld();'
assert s.count(a)==1
s=s.replace(a,'''      if(qaEligible&&qaDelta&&qaGuess&&before&&zoomAnchor){
        if(sample){sample.anchor=true;sample.dx=qaDelta.x;sample.dz=qaDelta.z;}
        applyCameraPan(qaDelta);
        const finalPoint=groundPointAtClient(zoomAnchor.x,zoomAnchor.y);
        if(sample){
          if(finalPoint)Object.assign(sample,{anchorResidualCells:Math.max(Math.abs(finalPoint.x-before.x),Math.abs(finalPoint.z-before.z))*WORLD_GRID_CONTRACT.gridCellsPerChunk/qaUnits});
          sample.ms=performance.now()-sample.start;sample.panAfter=sample.draws;
          zoomProfiles.push(sample);
        }
        const q=globalThis as any,history=q.__qaProjectedAnchors??=[];
        history.push({fast:true,from:qaZoomBefore,to:zoom,before,guess:qaGuess,actual:finalPoint,delta:qaDelta,guessMs:qaGuessMs,draws:sample?.draws??null,
          terrainCenter:[centerX,centerY],anchor:[zoomAnchor.x,zoomAnchor.y]});
        activeZoom=null;
        return;
      }
'''+a)
p.write_text(s)
