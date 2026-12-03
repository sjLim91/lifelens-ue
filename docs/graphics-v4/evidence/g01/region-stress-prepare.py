# 실행 전에 trusted-zoom-* 준비 절차를 임시 체크아웃에서 완료합니다.
from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
def rep(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
rep("const painted=isometricRendererInput?.paintedPointLocal(x,y,detail)??null;",
    "const painted=isometricRendererInput?.paintedPointLocal(x,y,detail)??null;\n    const projection=isometricRendererInput?.zoomViewLocal(x,y);")
rep("centerX,centerY,zoom,panX:localPanX,panZ:localPanZ};",
    "centerX,centerY,zoom,panX:localPanX,panZ:localPanZ,tile:projection?.projection.tile,extent:projection?.view.extent};")
rep("reset:(x:number,y:number,method:string)=>{","reset:(x:number,y:number,method:string,start?:number)=>{")
rep("zoom=startingZoomLocal;","zoom=start??startingZoomLocal;")
p.write_text(s)
