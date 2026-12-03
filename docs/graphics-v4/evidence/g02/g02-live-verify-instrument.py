from pathlib import Path
p=Path('repo/web/src/observer-engine.ts');s=p.read_text()
k='  const resizeObserver = new ResizeObserver(resizeCanvas);'
assert s.count(k)==1
s=s.replace(k,'''  if(new URLSearchParams(location.search).has('g02probe')){
    const eventLog:unknown[]=[];
    for(const type of ['wheel','pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture']){
      canvas.addEventListener(type,(raw)=>{
        const e=raw as PointerEvent;
        eventLog.push({type:e.type,trusted:e.isTrusted,x:e.clientX,y:e.clientY,pointer:e.pointerType??null});
      },true);
    }
    (window as any).__g02live={
      status:()=>({world:observerStore.getSnapshot().world,ready:!!worldSession&&!!terrain?.available&&!!fieldRenderer,
        mode:effectiveRenderMode,centerX,centerY,zoom,panX:localPanX,panZ:localPanZ,hidden:worldViewOccluded,
        stats:(fieldRenderer as any)?.terrainPainter.previewStats(),canvas:canvas.getBoundingClientRect().toJSON(),buffer:[canvas.width,canvas.height]}),
      reset:(x:number,y:number)=>{setSimulationSpeed(0);move(x-centerX,y-centerY);eventLog.length=0;},
      read:(x:number,y:number)=>{const q=groundPointAtClient(x,y);return q?{x:q.x+centerX*8,z:q.z+centerY*8}:null;},
      sampleCore:()=>JSON.stringify(terrain?.chunks),
      events:()=>[...eventLog],
      bench:()=>{
        const cache=(fieldRenderer as any)?.terrainPainter, out=[];
        if(!cache)return null;
        for(let i=0;i<4;i++){
          cache.invalidateProjectedLayer();
          const s=performance.now();drawWorld();const cold=performance.now()-s;
          const t=performance.now();drawWorld();const hot=performance.now()-t;
          out.push({cold,hot,preview:cache.previewStats()});
        }
        return out;
      },
      pairs:()=>{
        const cache=(fieldRenderer as any)?.terrainPainter,layer=cache?.projectedLayer?.canvas;
        if(!cache||!layer||!terrain)return null;
        const pixels=layer.getContext('2d').getImageData(0,0,layer.width,layer.height).data;
        const by=new Map(terrain.chunks.map(c=>[c.x+':'+c.y,c]));
        const values=[];
        for(let y=12;y<layer.height;y+=29)for(let x=12;x<layer.width;x+=29){
          const own=cache.pick(x+.5,y+.5);if(!own)continue;
          const cx=Math.floor(own.x+.5),cy=Math.floor(own.y+.5),u=own.x-cx+.5,v=own.y-cy+.5,c=by.get(cx+':'+cy);
          if(!c||Math.min(u,1-u,v,1-v)<.14)continue;
          const i=(y*layer.width+x)*4;
          values.push([x,y,cx,cy,c.waterKind,c.waterFootprintRadiusCells??0,...pixels.slice(i,i+4)]);
        }
        return values;
      },
      groundImage:()=> (fieldRenderer as any)?.terrainPainter.projectedLayer?.canvas.toDataURL('image/png'),
    };
  }
'''+k)
k2="      observerStore.setRuntime('ready');\n      startSimulationClock();"
assert s.count(k2)==1
s=s.replace(k2,"      observerStore.setRuntime('ready');\n      if(new URLSearchParams(location.search).has('g02probe'))setSimulationSpeed(0);\n      startSimulationClock();")
p.write_text(s)
