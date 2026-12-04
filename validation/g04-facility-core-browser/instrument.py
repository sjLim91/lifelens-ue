from pathlib import Path
p=Path('repo/web/src/observer-engine.ts');s=p.read_text()
a='      markerProof:()=> (fieldRenderer as any)?.last?.markers??[],'
b=a+"""
      clearFacilitySelection:()=>selectHumanTrace(null),
      facilitySceneProof:()=>({
        trace:terrain?.humanTraces?.entries.filter(t=>t.kind==='Facility')??[],
        selected:observerStore.getSnapshot().selectedHumanTraceId??null,
        residents:residentSnapshot.map(r=>[r.id,r.gridX,r.gridY]),
      }),
      facilityTapPoint:(id:string)=>{
        if(!fieldRenderer)return null;
        const marker=((fieldRenderer as any).last?.markers??[]).find((m:any)=>m.kind==='trace'&&m.id===id);
        if(!marker)return null;
        const rect=canvas.getBoundingClientRect();
        const offsets=[[0,0]];
        for(const r of [.32,.55,.77,.93])for(let i=0;i<16;i++){
          offsets.push([r*Math.cos(i*Math.PI/8),r*Math.sin(i*Math.PI/8)]);
        }
        for(const v of offsets){
          const x=rect.left+(marker.x+v[0]*marker.radius)*rect.width/canvas.width;
          const y=rect.top+(marker.y+v[1]*marker.radius)*rect.height/canvas.height;
          if(document.elementFromPoint(x,y)===canvas&&!fieldRenderer.pickResident(x,y)&&fieldRenderer.pickHumanTrace(x,y)===id)return {x,y};
        }
        return null;
      },
"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))
