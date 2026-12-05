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

# Timing receipt for the actual product texture cache miss, both arms.
p=Path('repo/web/src/render/field-terrain-compositor.ts');s=p.read_text()
a='      const created=this.create(seed,chunk,lookup,elev,radial);'
assert s.count(a)==1
s=s.replace(a,'''      const qaBegin=performance.now();
      const created=this.create(seed,chunk,lookup,elev,radial);
      const qa=(globalThis as any).__qaSubstrate??=[];
      qa.push({ms:performance.now()-qaBegin,chunk:[chunk.x,chunk.y]});''')
p.write_text(s)



# QA-only ready-key with actual Core lower-layer texture source.
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
a='    ctx.putImageData(img,0,0);'
assert s.count(a)==1
s=s.replace(a,a+'''
    const qaAtlas=(globalThis as any).__qaDryAtlas;
    if(qaAtlas?.image?.naturalWidth>0&&qaAtlas?.meta?.atlasFootprintAware===true
      &&qaAtlas.seed===seed&&this.projectedZoom<1.05&&chunk.waterKind==='None'
      &&!chunk.waterFootprintLinear&&!(Number(chunk.waterFootprintRadiusCells)>0)) {
      const d=qaAtlas.meta.pixelsPerChunk;
      const x=(chunk.x-.5-qaAtlas.meta.origin[0])*d;
      const y=(chunk.y-.5-qaAtlas.meta.origin[1])*d;
      if(x>=0&&y>=0&&x+d<qaAtlas.image.naturalWidth&&y+d<qaAtlas.image.naturalHeight){
        ctx.drawImage(qaAtlas.image,x,y,d,d,0,0,this.size,this.size);
        const counted=(globalThis as any).__qaDryAtlasRows??={};
        const active=qaAtlas.meta.affectedChunks?.[chunk.x+':'+chunk.y];
        if(active>0)counted[chunk.x+':'+chunk.y]=active;
      }
    }
''')
a='    const key=JSON.stringify([seed,chunk.x,chunk.y,...neighbors,radial]);'
assert s.count(a)==1
s=s.replace(a,'''    const qa=(globalThis as any).__qaDryAtlas;
    const qaAtlasKey=this.projectedZoom<1.05&&qa?.seed===seed&&qa?.image?.naturalWidth>0?'real-dry-atlas':'stock';
    const key=JSON.stringify([seed,chunk.x,chunk.y,...neighbors,radial,qaAtlasKey]);''')
p.write_text(s)
