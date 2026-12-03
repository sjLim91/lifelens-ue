from pathlib import Path
p=Path('repo/web/src/render/isometric-painted-ground-local.ts')
s=p.read_text()
start=s.index('    const hit=renderedGroundHit(point,paintedGround);')
end=s.index('    const projector',start)
s=s[:start]+s[end:]
key='  groundPointAtClient(clientX: number, clientY: number): { x: number; z: number } | null {'
s=s.replace(key,'''  paintedPointLocal(clientX: number, clientY: number, detail?:{reason:string}) {
    const point=this.canvasPoint(clientX,clientY);
    return point&&this.last ? renderedGroundHit(point,this.last.paintedGround,detail) : null;
  }

'''+key)
s=s.replace('p:ScreenPoint,surfaces:GroundPatch[]','p:ScreenPoint,surfaces:GroundPatch[],detail?:{reason:string}')
s=s.replace('    if(!s.convex)return null;', "    if(!s.convex){if(detail)detail.reason='folded-or-concave';return null;}")
s=s.replace('  lastGroundSourceLocal: string|null=null;','')
s=s.replace('const { view, sample, chunks, paintedGround }','const { view, sample, chunks }')
p.write_text(s)
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
def rep(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
rep("from './render/isometric-canvas-world-renderer';","from './render/isometric-painted-ground-local';")
rep('  function groundPointAtClient(x:', '''  let groundMethodLocal='legacy';
  let queriesLocal:unknown[]=[];
  const eventsLocal:unknown[]=[];
  const zoomsLocal:unknown[]=[];
  const startingZoomLocal=zoom;
  const traceLocal=(isometricRendererInput: IsometricCanvasWorldRenderer|null,x:number,y:number)=>{
    const detail={reason:'no-painted-quad'};
    const painted=isometricRendererInput?.paintedPointLocal(x,y,detail)??null;
    const canon=(p:{x:number;z:number}|null)=>p?{x:p.x+centerX*8,z:p.z+centerY*8}:null;
    return {painted:canon(painted),reason:painted?'painted':detail.reason,
      legacy:canon(isometricRendererInput?.groundPointAtClient(x,y)??null),
      centerX,centerY,zoom,panX:localPanX,panZ:localPanZ};
  };
  canvas.addEventListener('wheel', e=>eventsLocal.push({type:e.type,trusted:e.isTrusted,x:e.clientX,y:e.clientY}),true);
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel']) canvas.addEventListener(type,(raw)=>{
    const e=raw as PointerEvent;
    eventsLocal.push({type:e.type,trusted:e.isTrusted,pointer:e.pointerType,x:e.clientX,y:e.clientY,id:e.pointerId});
  },true);
  function groundPointAtClient(x:''')
rep('    return fieldRenderer?.groundPointAtClient(x, y)', '''    if(isometricRenderer){
      const t=performance.now();
      const hit=groundMethodLocal==='legacy'?null:isometricRenderer.paintedPointLocal(x,y);
      const out=hit??isometricRenderer.groundPointAtClient(x,y);
      queriesLocal.push({painted:!!hit,ms:performance.now()-t});
      return out;
    }
    return fieldRenderer?.groundPointAtClient(x, y)''')
rep('      const before = zoomAnchor ?', '''      const shownBefore=zoomAnchor?traceLocal(isometricRenderer,zoomAnchor.x,zoomAnchor.y):null;
      queriesLocal=[];
      const before = zoomAnchor ?''')
rep('        if (after) applyCameraPan({ x: before.x - after.x, z: before.z - after.z });','''        const uncompensated=traceLocal(isometricRenderer,zoomAnchor.x,zoomAnchor.y);
        if (after) applyCameraPan({ x: before.x - after.x, z: before.z - after.z });
        zoomsLocal.push({anchor:zoomAnchor,before:shownBefore,uncompensated,
          final:traceLocal(isometricRenderer,zoomAnchor.x,zoomAnchor.y),queries:[...queriesLocal]});''')
rep('  const resizeObserver = new ResizeObserver(resizeCanvas);', '''  (window as any).__g01={
    status:()=>({data:observerStore.getSnapshot().world,ready:!!worldSession && !!terrain?.available && !!isometricRenderer,
      mode:effectiveRenderMode,centerX,centerY,zoom,hidden:worldViewOccluded,
      rect:canvas.getBoundingClientRect().toJSON(), canvas:[canvas.width,canvas.height],
      dpr:devicePixelRatio,preview:document.elementFromPoint(innerWidth/2,innerHeight/2)?.id}),
    reset:(x:number,y:number,method:string)=>{
      setSimulationSpeed(0);
      zoom=startingZoomLocal;
      (cameraInput as any).zoom=zoom;
      move(x-centerX,y-centerY);
      groundMethodLocal=method;
      eventsLocal.length=zoomsLocal.length=0;
    },
    read:(x:number,y:number)=>traceLocal(isometricRenderer,x,y),
    result:()=>({zoom,events:[...eventsLocal],zooms:[...zoomsLocal]}),
  };
  const resizeObserver = new ResizeObserver(resizeCanvas);''')
s=s.replace('      ?? isometricRenderer?.groundPointAtClient(x, y)\n','')
p.write_text(s)
