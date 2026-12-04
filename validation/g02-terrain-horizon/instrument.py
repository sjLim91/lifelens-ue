from pathlib import Path
p=Path('repo/web/src/render/field-projection.ts');s=p.read_text()
a='  const project = (localX: number, localY: number, elevation = .5) => {'
assert s.count(a)==1
s=s.replace(a,'''  // QA-only converging view: keep the observed terrain and recede through a
  // bounded homography, not a new yaw, background or artificial relief.
  const k=typeof location!=='undefined'&&zoom<=1.52
    &&new URLSearchParams(location.search).get('qaprojective')==='1'
      ? .155*Math.min(1,(1.52-zoom)/.43):0;
  const extent=3.05;
  const scaleAt=(y:number)=>1/(1-k*Math.min(extent,Math.max(-extent,y)));
'''+a)
a='''    return {
      x: ox + x * tile,
      y: oy + y * recede
        - (Number.isFinite(elevation) ? elevation - .5 : 0) * heightScale,
    };'''
assert s.count(a)==1
s=s.replace(a,'''    const scale=scaleAt(y);
    return {
      x: ox + x * tile * scale,
      y: oy + (y * recede
        - (Number.isFinite(elevation) ? elevation - .5 : 0) * heightScale)*scale,
      scale,
    };''')
a='''    return {
      x: ((screenX - ox) / tile + panX) * WORLD_GRID_CONTRACT.worldUnitsPerChunk,
      z: ((screenY - oy + (elevation - .5) * heightScale) / recede + panZ)
        * WORLD_GRID_CONTRACT.worldUnitsPerChunk,
    };'''
assert s.count(a)==1
s=s.replace(a,'''    const sy=screenY-oy,z=(elevation-.5)*heightScale;
    const low=(-extent*recede-z)*scaleAt(-extent),high=(extent*recede-z)*scaleAt(extent);
    const y=sy<low?(sy/scaleAt(-extent)+z)/recede
      :sy>high?(sy/scaleAt(extent)+z)/recede:(sy+z)/(recede+k*sy);
    return {
      x: ((screenX - ox) / (tile*scaleAt(y)) + panX) * WORLD_GRID_CONTRACT.worldUnitsPerChunk,
      z: (y + panZ) * WORLD_GRID_CONTRACT.worldUnitsPerChunk,
    };''')
p.write_text(s)
p=Path('repo/web/src/render/field-observer-renderer.ts');s=p.read_text()
a='const put=(name:FieldSpriteName|null,p:{x:number;y:number},w:number,h:number,'
assert s.count(a)==1
s=s.replace(a,'const put=(name:FieldSpriteName|null,p:{x:number;y:number;scale?:number},w:number,h:number,')
a='    if(!visible(p.x,p.y,Math.max(w,h)))return;'
assert s.count(a)==1
s=s.replace(a,'''    const size=p.scale??1;
    w*=size;h*=size;
    if(marker){marker.radius*=size;if(marker.bodyHeight!==undefined)marker.bodyHeight*=size;}
'''+a)
a='''          const sx=screen(c.x+u-.5,c.y+v-.5,.5).x;
          const r=Math.max(fieldArtworkWidth(name,h),h);'''
assert s.count(a)==1
s=s.replace(a,'''          const q=screen(c.x+u-.5,c.y+v-.5,.5),sx=q.x;
          const r=Math.max(fieldArtworkWidth(name,h),h)*q.scale;''')
a='  const drawGround=(ctx:CanvasRenderingContext2D)=>{'
assert s.count(a)==1
s=s.replace(a,'''  const qaProjective=(globalThis as any).__qaTerrainCrossSection;
  const qaPins:Array<{x:number;y:number;sx:number;sy:number;scale:number;pick?:unknown}>=[];
  const checkQaPins=()=>{
    if(!qaProjective||!terrainPainter)return;
    const {x,y}=qaProjective;
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
      const cx=x+i,cy=y+j;
      if(!terrainLookup(cx,cy))continue;
      const p=screen(cx,cy,sample(cx,cy,.5,.5));
      if(p.x<12||p.x>width-12||p.y<12||p.y>height-12)continue;
      qaPins.push({x:cx,y:cy,sx:p.x,sy:p.y,scale:p.scale,pick:terrainPainter.pick(p.x,p.y)});
    }
    (globalThis as any).__qaProjection={pins:qaPins,coreOrigin:[options.centerX,options.centerY]};
  };
'''+a)
a='  const campAnchors:FieldCampAnchor[]='
assert s.count(a)==1
s=s.replace(a,'  checkQaPins();\n'+a)
p.write_text(s)


# Read-only receipts of the PRODUCT option. Never enable the feature here.
p=Path('repo/web/src/render/field-observer-renderer.ts');s=p.read_text()
a='export function paintFieldWorld('
assert s.count(a)==1
s=s.replace(a,'''const qaVolumeAnchors=new WeakMap<DrawItem,
  {gx:number;gy:number;h:number;pinX:number;pinY:number}>();
'''+a)
a='        let p=screen(worldX,worldY,height01);'
assert s.count(a)==1
s=s.replace(a,a+'\n        let qaHeight01=height01;')
a='            if(!visible(root.x,root.y,0))p=root;'
assert s.count(a)==1
s=s.replace(a,'            if(!visible(root.x,root.y,0)){qaHeight01=h;p=root;}')
a='        put(name,p,fieldArtworkWidth(name,h),h,undefined,false,undefined,undefined,undefined,variation);'
assert s.count(a)==1
s=s.replace(a,'''        const item=put(name,p,fieldArtworkWidth(name,h),h,undefined,false,undefined,undefined,undefined,variation);
        if(item)qaVolumeAnchors.set(item,{gx:worldX,gy:worldY,h:qaHeight01,pinX:p.x,pinY:p.y});
''')
a='  items.sort((a,b)=>a.depth-b.depth||a.x-b.x);'
assert s.count(a)==1
s=s.replace(a,a+'''
  if((globalThis as any).__qaVolumeProof){
    const local=chunks.filter(c=>Math.abs(options.centerX-c.x)<=5&&Math.abs(options.centerY-c.y)<=5);
    const plants=items.filter(x=>x.name&&['pine','cedar','oak','rock'].includes(x.name)).flatMap(x=>{
      const z=qaVolumeAnchors.get(x);return z?[{...z,species:x.name,width:x.w,height:x.h,variant:x.variation}]:[];
    });
    (globalThis as any).__qaVolumeScene={
      seed,view:{width,height,tile,zoom:view.zoom,x:options.centerX,y:options.centerY,panX:view.panX,panZ:view.panZ},
      plants,ground:local.map(c=>({x:c.x,y:c.y,moisture:c.moisture01,grass:c.grassCoverage01,forest:c.forestCoverage01,rock:c.rockCoverage01,biome:c.biome,water:c.waterKind,heights:c.elevationSamples})),
    };
  }
''')
p.write_text(s)
# Read actual terrain alpha, not the visible legacy background fill.
p=Path('repo/web/src/render/field-terrain-compositor.ts');s=p.read_text()
a='    this.projectedLayer={canvas,key,chunks:terrain.chunks,count,view:{...view}};'
assert s.count(a)==1
s=s.replace(a,a+'''
    if((globalThis as any).__qaVolumeProof){
      const pixels=layer.getImageData(0,0,canvas.width,canvas.height).data;
      let holes=0;
      for(let n=3;n<pixels.length;n+=4)if(pixels[n]===0)holes++;
      (globalThis as any).__qaTerrainCoverage={holes,total:canvas.width*canvas.height,drawn:count};
    }
''')
p.write_text(s)

# QA-only renderer experiment: terrain occluding a low, extended light source.
# Never generate a terrain feature or change a terrain/water vertex.
p=Path('repo/web/src/render/field-terrain-compositor.ts');s=p.read_text()
a="    const protectedTiles=radial?offsets.filter(([dx,dy])=>{"
assert s.count(a)==1
s=s.replace(a,'''    const qaSun=this.hasG02Preview&&revised
      &&chunk.waterKind==='None'&&!chunk.waterFootprintLinear&&!(Number(chunk.waterFootprintRadiusCells)>0)
      &&new URLSearchParams(location.search).get('qasunhorizon')==='1';
    const protectedTiles=radial||qaSun?offsets.filter(([dx,dy])=>{''')
a='    const relief=new Float32Array(81);'
assert s.count(a)==1
s=s.replace(a,'''    // The horizon comes from the observed field along three actual rays
    // covering a soft light source. A missing span is unknown, not a cliff.
    const horizon=new Float32Array(81),distances=[.22,.37,.55,.82,1.13,1.52,1.96,2.38];
    const heightAt=(x:number,y:number)=>{
      const cx=Math.floor(x+.5),cy=Math.floor(y+.5),c=lookup(cx,cy);
      if(c?.elevationSamples?.length!==289)return NaN;
      return elev(cx,cy,x-cx+.5,y-cy+.5);
    };
    let receiverCount=0,farReceivers=0,maxShadow=0;
    if(qaSun)for(let j=0;j<=8;j++)for(let i=0;i<=8;i++){
      const x=chunk.x+i/8-.5,y=chunk.y+j/8-.5,base=heightAt(x,y);
      if(!Number.isFinite(base))continue;
      let shade=0,far=0;
      for(const angle of [-.84,-.68,-.52]){
        const dx=Math.sin(angle),dy=-Math.cos(angle);
        let top=-Infinity,last=0,peak=0;
        for(const d of distances){
          const h=heightAt(x+dx*d,y+dy*d);
          if(!Number.isFinite(h))break;
          const slope=(h-base-.008)/d;last=d;
          if(slope>top){top=slope;peak=d;}
        }
        if(last<1.13)continue;
        const shadow=smooth((top-.075)/.15)*smooth((last-.55)/1.2);
        shade+=shadow/3;
        if(peak>=.82)far+=shadow/3;
      }
      horizon[j*9+i]=shade;
      if(shade>.05)receiverCount++;
      if(far>.05)farReceivers++;
      maxShadow=Math.max(maxShadow,shade);
    }
    if(qaSun&&receiverCount){
      const g=globalThis as any;
      (g.__qaTerrainSun??={})[chunk.x+':'+chunk.y]={receiverCount,farReceivers,maxShadow};
    }
'''+a)
a='      let pigment=stock;'
assert s.count(a)==1
s=s.replace(a,a+'''
      let occlusion=0;
      if(qaSun){
        let margin=1;
        for(const [dx,dy] of protectedTiles){
          const qx=limit(u-dx)+dx,qy=limit(v-dy)+dy;
          margin=Math.min(margin,smooth((Math.hypot(u-qx,v-qy)-.16)/.49));
        }
        occlusion=((horizon[n]*(1-fx)+horizon[n+1]*fx)*(1-fy)
          +(horizon[n+9]*(1-fx)+horizon[n+10]*fx)*fy)*margin;
      }
''')
for a,b in [('r+light+pigment','r+light+pigment-43*occlusion'),('g+light+pigment*.87','g+light+pigment*.87-37*occlusion'),('b+light*.8+pigment*.65','b+light*.8+pigment*.65-26*occlusion')]:
 assert s.count(a)==1
 s=s.replace(a,b)
a='    const key=JSON.stringify([seed,chunk.x,chunk.y,...neighbors,radial]);'
assert s.count(a)==1
s=s.replace(a,'''    const qaSun=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qasunhorizon')==='1';
    const span=qaSun?[-3,-2,-1,0,1,2,3].flatMap(dy=>[-3,-2,-1,0,1,2,3].map(dx=>
      this.elevationKey(lookup(chunk.x+dx,chunk.y+dy)?.elevationSamples))):[];
    const key=JSON.stringify([seed,chunk.x,chunk.y,...neighbors,radial,...span]);''')
p.write_text(s)
