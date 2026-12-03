from pathlib import Path
p=Path('repo/web/src/render/isometric-painted-ground-local.ts')
s=p.read_text()
needle='  paintedPointLocal(clientX: number, clientY: number, detail?:{reason:string}) {'
assert s.count(needle)==1
s=s.replace(needle,'''  zoomViewLocal(clientX:number,clientY:number) {
    const point=this.canvasPoint(clientX,clientY),view=this.last?.view;
    if(!point||!view)return null;
    return {point,view,projection:createIsometricProjection(view)};
  }

'''+needle)
p.write_text(s)
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
def rep(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
rep('      queriesLocal=[];\n      const before = zoomAnchor ?', '''      const anchorView=groundMethodLocal==='affine'&&zoomAnchor?isometricRenderer?.zoomViewLocal(zoomAnchor.x,zoomAnchor.y):null;
      queriesLocal=[];
      const before = zoomAnchor&&!anchorView ?''')
rep('      if (before && zoomAnchor) {\n        const after', '''      if(anchorView&&zoomAnchor&&isometricRenderer){
        const actual=isometricRenderer.zoomViewLocal(zoomAnchor.x,zoomAnchor.y);
        if(actual){
          const view=anchorView.view,ratio=actual.projection.tile/anchorView.projection.tile;
          const px=actual.view.width*.5+(anchorView.point.x-view.width*.5)*ratio;
          const py=actual.view.height*.56+(anchorView.point.y-view.height*.56)*ratio;
          const a=actual.projection.inverse(px,py,.5),b=actual.projection.inverse(actual.point.x,actual.point.y,.5);
          const uncompensated=traceLocal(isometricRenderer,zoomAnchor.x,zoomAnchor.y);
          applyCameraPan({x:a.x-b.x,z:a.z-b.z});
          zoomsLocal.push({anchor:zoomAnchor,before:shownBefore,uncompensated,ratio,
            final:traceLocal(isometricRenderer,zoomAnchor.x,zoomAnchor.y),queries:[...queriesLocal]});
          return;
        }
      }
      if (before && zoomAnchor) {
        const after''')
p.write_text(s)
