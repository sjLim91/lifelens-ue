from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a='  items.sort((a,b)=>a.depth-b.depth||a.x-b.x);'
assert s.count(a)==1
p.write_text(s.replace(a,a+'''
  if((globalThis as any).__qaVolumeProof&&terrainPainter?.hasProjectedMesh){
    const canDraw=(c:(typeof chunks)[number]|undefined):boolean=>!!c&&c.waterKind==='None'&&
      !c.waterFootprintLinear&&!(Number(c.waterFootprintRadiusCells)>0)&&c.elevationSamples?.length===289;
    const entire=(x:number,y:number)=>[-1,0,1].every(i=>[-1,0,1].every(j=>canDraw(terrainLookup(x+i,y+j))));
    const out=[];
    for(const c of chunks){
      if(!entire(c.x,c.y))continue;
      for(const [dx,dy,axis] of [[1,0,2],[0,1,8]]){
        if(!entire(c.x+dx,c.y+dy))continue;
        const n=terrainLookup(c.x+dx,c.y+dy)!;
        const here=c.elevationSamples!,there=n.elevationSamples!;
        const off=(i:number)=>(dx?i*17+16:272+i),other=(i:number)=>(dx?i*17:i);
        if(!Array.from({length:17},(_,i)=>here[off(i)]===there[other(i)]).every(Boolean))continue;
        for(let i=1;i<16;i++){
          if(i%4===0)continue;
          const k=4*Math.floor(i/4),raw=here[off(i)],t=(i-k)/4;
          const quarter=here[off(k)]*(1-t)+here[off(k+4)]*t;
          const deltaCss=Math.abs(raw-quarter)*tile*1.30/ratio;
          if(deltaCss<.30)continue;
          const gx=c.x+(dx ? .5 : i/16-.5),gy=c.y+(dy ? .5 : i/16-.5),px=screen(gx,gy,raw);
          if(px.x<5||px.y<5||px.x>=width-5||px.y>=height-5)continue;
          const hit=terrainPainter.pick(px.x,px.y);
          // Points can be hidden by overlapping terrain; never force a match.
          out.push({key:c.x+':'+c.y+':'+axis+':'+i,cx:c.x,cy:c.y,axis,gx,gy,raw,
            deltaCss,screen:[px.x,px.y],hit:hit?[hit.x,hit.y]:null});
        }
      }
    }
    (globalThis as any).__qaActualEdgePicks=out;
  }
'''))

g=Path('repo/web/src/render/field-g02-preview.ts')
t=g.read_text()
k='   this.eligibles.set(c,{lookup,mask,dryEdges});'
assert t.count(k)==1
g.write_text(t.replace(k,k+'''
   if(dryEdges){
    const w=globalThis as any;
    (w.__qaDryEdgeReceipts??={})[c.x+':'+c.y]=dryEdges;
   }
'''))
