// 격리 시험용: 현행 옵저버가 불러오지 않는 명시적 기능 플래그.
import { adaptG01Scene } from './g01-scene-draft-local';
type Scene=Extract<ReturnType<typeof adaptG01Scene>,{available:true}>;
type Why='canvas-unavailable'|'invalid-ground'|'lost-context';
type Health={state:'unchanged'}|{state:'fallback';reason:Why}|{
  state:'active';canvas:HTMLCanvasElement; resize:(width:number,height:number,dpr:number)=>boolean;
  draw:()=>boolean; dispose:()=>void; diagnostics:()=>{draws:number; disposed:boolean};
};
export function mountG01Canvas(
  host:HTMLElement, source:ReturnType<typeof adaptG01Scene>, enabled:boolean,
  onFallback:(why:Why)=>void, newCanvas:()=>HTMLCanvasElement=()=>document.createElement('canvas'),
):Health{
  if(!enabled)return {state:'unchanged'};
  const failed=(reason:Why)=>{onFallback(reason);return {state:'fallback' as const,reason};};
  if(!source.available)return failed('invalid-ground');
  const scene:Scene=source;
  const canvas=newCanvas();
  let context:CanvasRenderingContext2D|null;
  try{context=canvas.getContext('2d');}catch{return failed('canvas-unavailable');}
  if(!context)return failed('canvas-unavailable');
  const g=context;
  let disposed=false,draws=0;
  function dispose(){
    if(disposed)return;
    disposed=true;
    canvas.removeEventListener('contextlost',lost);
    canvas.width=0;canvas.height=0;
    canvas.remove();
  }
  function lost(){if(disposed)return;dispose();onFallback('lost-context');}
  canvas.className='g01-proof';
  canvas.addEventListener('contextlost',lost);
  host.append(canvas);
  return {state:'active',canvas,dispose,diagnostics:()=>({disposed,draws}),
    resize(width,height,dpr){
      if(disposed||![width,height,dpr].every(Number.isFinite)||Math.min(width,height,dpr)<=0)return false;
      const scale=Math.min(2,dpr);
      canvas.style.width=width+'px';canvas.style.height=height+'px';
      canvas.width=Math.max(1,Math.round(width*scale));
      canvas.height=Math.max(1,Math.round(height*scale));
      return true;
    },
    draw(){
      if(disposed)return false;
      const w=canvas.width,h=canvas.height;
      g.fillStyle='#172a31';g.fillRect(0,0,w,h);
      const extent=Math.max(1,(scene.terrain.radiusChunks??2)*2+1);
      const scale=Math.min(w,h)*scene.camera.zoom/extent;
      const size=scene.coordinate.worldUnitsPerChunk;
      const ox=scene.coordinate.originChunkX,oy=scene.coordinate.originChunkY;
      const box=scale*.8;
      for(const c of scene.terrain.chunks){
        const x=c.x-ox-scene.camera.panX/size,z=c.y-oy-scene.camera.panZ/size;
        g.fillStyle=c.waterKind==='Ocean'||c.waterKind==='Lake'?'#3e7395':'#788a55';
        g.fillRect(w*.5+(x-z)*scale*.5-box*.5,h*.54+(x+z)*scale*.25-box*.5,box,box);
      }
      draws++;return true;
    }};
}
