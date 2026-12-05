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

# Candidate samples the exact same noise corners as before via a local
# numeric lattice. This is a read-only QA change, not a new material.
p=Path('repo/web/src/render/field-terrain-compositor.ts');s=p.read_text()
a='/** One illumination function on both sides of a shared chunk edge. */'
assert s.count(a)==1
s=s.replace(a,'''/** A typed local table for the same deterministic pigment corners. */
function qaPigmentLattice(x0:number,x1:number,y0:number,y1:number,salt:number){
  const sx=Math.floor(x0),sy=Math.floor(y0);
  const width=Math.floor(x1)-sx+2,height=Math.floor(y1)-sy+2;
  const data=new Float64Array(width*height);
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const x=i+sx,y=j+sy;
    let hash=Math.imul(x^salt,0x9e3779b1)^Math.imul(y,0x85ebca77);
    hash=Math.imul(hash^(hash>>>16),0x7feb352d);
    data[j*width+i]=((hash^(hash>>>15))>>>0)/4294967295;
  }
  return (x:number,y:number)=>{
    const ix=Math.floor(x),iy=Math.floor(y),dx=ix-sx,dy=iy-sy;
    if(dx<0||dx+1>=width||dy<0||dy+1>=height)return terrainPigment(x,y,salt);
    const u=smooth(x-ix),v=smooth(y-iy),j=dy*width+dx;
    const top=data[j]*(1-u)+data[j+1]*u;
    const bottom=data[j+width]*(1-u)+data[j+width+1]*u;
    return top*(1-v)+bottom*v-.5;
  };
}

'''+a)
a='    const mineral=new Float32Array(81),duff=new Float32Array(81),leaves=new Float32Array(81);'
assert s.count(a)==1
s=s.replace(a,'''    const qaMemo=artSubstrate&&new URLSearchParams(location.search).get('qasubcache')==='1';
    const cacheOne=(sx:number,xy:number,sy:number,slop:number,key:number)=>{
      if(!qaMemo)return (x:number,y:number)=>terrainPigment(x,y,key);
      const x=chunk.x*sx+chunk.y*xy,y=chunk.y*sy,rx=(sx+xy)*.5+slop,ry=sy*.5+slop;
      return qaPigmentLattice(x-rx-1e-6,x+rx+1e-6,y-ry-1e-6,y+ry+1e-6,key);
    };
    const twistArt=cacheOne(1.1,0,1.1,0,salt^567),grainArt=cacheOne(21,0,25,2,salt^8820),
      darkArt=cacheOne(6.4,.77,9.1,0,salt^55),flakeArt=cacheOne(35,0,26,0,salt^710),
      bladeArt=cacheOne(46,15,15,0,salt^308),smokeArt=cacheOne(9,0,7,0,salt^913);
'''+a)
for a,b in [
 ('terrainPigment(gx*1.1,gy*1.1,salt^567)','twistArt(gx*1.1,gy*1.1)'),
 ('terrainPigment((gx+twist)*21,(gy-twist)*25,salt^8820)','grainArt((gx+twist)*21,(gy-twist)*25)'),
 ('terrainPigment(gx*6.4+gy*.77,gy*9.1,salt^55)','darkArt(gx*6.4+gy*.77,gy*9.1)'),
 ('terrainPigment(gx*35,gy*26,salt^710)','flakeArt(gx*35,gy*26)'),
 ('terrainPigment(gx*46+gy*15,gy*15,salt^308)','bladeArt(gx*46+gy*15,gy*15)'),
 ('terrainPigment(gx*9,gy*7,salt^913)','smokeArt(gx*9,gy*7)'),
]:
 assert s.count(a)==1, a
 s=s.replace(a,b)
p.write_text(s)
