"""검증 전용: 같은 지면의 아핀 화면 변환에서 확대 고정점을 한 번에 맞춘다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('mesh-bounds.py')))
def edit(file,changes):
 p=Path('repo/web/src')/file
 s=p.read_text()
 for a,b in changes:
  assert s.count(a)==1,(file,a,s.count(a))
  s=s.replace(a,b)
 p.write_text(s)
edit('render/field-observer-renderer.ts',[
 ('  qaProjectedZoomAnchor(clientX:number,','''  qaAffineZoomPan(clientX:number,clientY:number,previousZoom:number,nextZoom:number,panX:number,panZ:number):{x:number;z:number}|null{
    const prior=this.last?.view,p=this.clientPoint(clientX,clientY);
    if(!prior||!p||!this.terrainPainter.hasProjectedMesh||!Number.isFinite(nextZoom+previousZoom+panX+panZ))return null;
    if(prior.width!==this.canvas.width||prior.height!==this.canvas.height||Math.abs(prior.zoom-previousZoom)>1e-9)return null;
    if(p.x<24||p.y<24||p.x>prior.width-24||p.y>prior.height-24)return null;
    const a=createFieldProjection(prior).inverse(p.x,p.y,.5);
    const b=createFieldProjection({...prior,zoom:nextZoom,panX,panZ}).inverse(p.x,p.y,.5);
    // 높이와 평면 좌표 모두 타일 배율을 공유하므로 같은 점의 높이 항이 상쇄된다.
    return {x:a.x-b.x,z:a.z-b.z};
  }
  qaProjectedZoomAnchor(clientX:number,''')
])
edit('observer-engine.ts',[
 ("  const qaSingleZoom=new URLSearchParams(location.search).get('qaZoomSingleDraw')==='1';","""  const qaSingleZoom=new URLSearchParams(location.search).get('qaZoomSingleDraw')==='1';
  const qaAffineAnchor=new URLSearchParams(location.search).get('qaAffineAnchor')==='1';"""),
 ("      const qaGuess=before&&zoomAnchor?fieldRenderer?.qaProjectedZoomAnchor(zoomAnchor.x,zoomAnchor.y,next.zoom,localPanX,localPanZ)??null:null;", """      const affine=qaAffineAnchor&&before&&zoomAnchor
        ?fieldRenderer?.qaAffineZoomPan(zoomAnchor.x,zoomAnchor.y,qaZoomBefore,next.zoom,localPanX,localPanZ)??null:null;
      const qaGuess=before&&zoomAnchor?(affine?{x:before.x-affine.x,z:before.z-affine.z}
        :fieldRenderer?.qaProjectedZoomAnchor(zoomAnchor.x,zoomAnchor.y,next.zoom,localPanX,localPanZ)??null):null;"""),
 ("      const qaDelta=qaGuess&&before?{x:before.x-qaGuess.x,z:before.z-qaGuess.z}:null;","      const qaDelta=affine??(qaGuess&&before?{x:before.x-qaGuess.x,z:before.z-qaGuess.z}:null);"),
 ("!worldViewOccluded&&!document.hidden&&next.zoom>qaZoomBefore&&fieldRenderer?.qaCanUsePriorGround(terrain)&&","!worldViewOccluded&&!document.hidden&&!(qaAffineAnchor&&(globalThis as any).__qaForceAnchorFallback)&&\n        (affine?next.zoom!==qaZoomBefore:next.zoom>qaZoomBefore)&&fieldRenderer?.qaCanUsePriorGround(terrain)&&"),
 ("history.push({fast:true,from:qaZoomBefore,to:zoom,before,guess:qaGuess,actual:finalPoint,","history.push({fast:true,affine:!!affine,from:qaZoomBefore,to:zoom,before,guess:qaGuess,actual:finalPoint,"),
 ("if(finalPoint)Object.assign(sample,{anchorResidualCells:Math.max(Math.abs(finalPoint.x-before.x),Math.abs(finalPoint.z-before.z))*WORLD_GRID_CONTRACT.gridCellsPerChunk/qaUnits});","""if(finalPoint){
            const cells=Math.max(Math.abs(finalPoint.x-before.x),Math.abs(finalPoint.z-before.z))*WORLD_GRID_CONTRACT.gridCellsPerChunk/qaUnits;
            Object.assign(sample,{anchorResidualCells:cells,anchorWorldResidualCells:cells,affine:!!affine});
          }""")
])
