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

# QA-only wet-safe substrate composition: neighboring Core cover values
# select the material family, while its shapes are drawn in world space.
p=Path('repo/web/src/render/field-terrain-compositor.ts');s=p.read_text()
a="    const protectedTiles=radial?offsets.filter(([dx,dy])=>{"
assert s.count(a)==1
s=s.replace(a,'''    const artSubstrate=this.hasG02Preview&&revised
      &&chunk.waterKind==='None'&&!chunk.waterFootprintLinear&&!(Number(chunk.waterFootprintRadiusCells)>0)
      &&new URLSearchParams(location.search).get('qasubstrate')==='1';
    const protectedTiles=radial||artSubstrate?offsets.filter(([dx,dy])=>{''')
a='    const relief=new Float32Array(81);'
assert s.count(a)==1
s=s.replace(a,'''    // Bilinear across authoritative adjacent observations. A dry corner
    // cannot pull substrate from an ocean or a missing chunk.
    const coverAt=(wx:number,wy:number)=>{
      const x0=Math.floor(wx),y0=Math.floor(wy),u=wx-x0,v=wy-y0;
      const c=(x:number,y:number)=>{const n=lookup(x,y);return n&&n.waterKind==='None'?n:chunk;};
      const[a,b,c0,d]=[c(x0,y0),c(x0+1,y0),c(x0,y0+1),c(x0+1,y0+1)];
      const blend=(k:'rockCoverage01'|'forestCoverage01'|'grassCoverage01')=>
        ((a[k]??0)*(1-u)+(b[k]??0)*u)*(1-v)+((c0[k]??0)*(1-u)+(d[k]??0)*u)*v;
      return [blend('rockCoverage01'),blend('forestCoverage01'),blend('grassCoverage01')];
    };
    const mineral=new Float32Array(81),duff=new Float32Array(81),leaves=new Float32Array(81);
    if(artSubstrate)for(let j=0;j<=8;j++)for(let i=0;i<=8;i++){
      const x=chunk.x+i/8-.5,y=chunk.y+j/8-.5,k=j*9+i;
      const [r,f,g]=coverAt(x,y),surface=terrainPigment(x*3.05,y*3.05,salt^8923);
      mineral[k]=smooth((r+.19*surface-.25)/.36);
      duff[k]=smooth((f+.12*surface-.18)/.32)*(1-mineral[k]*.58);
      leaves[k]=smooth((g-.28)/.50)*(1-duff[k]*.74);
    }
    let materialMarks=0,stoneMarks=0;
'''+a)
a='      // Recede open-water pigment inside known water and leave a softly'
assert s.count(a)==1
s=s.replace(a,'''      let artR=0,artG=0,artB=0;
      if(artSubstrate){
        let margin=1;
        for(const [dx,dy] of protectedTiles){
          const qx=limit(u-dx)+dx,qy=limit(v-dy)+dy;
          margin=Math.min(margin,smooth((Math.hypot(u-qx,v-qy)-.16)/.46));
        }
        const read=(v:Float32Array)=>(v[n]*(1-fx)+v[n+1]*fx)*(1-fy)+(v[n+9]*(1-fx)+v[n+10]*fx)*fy;
        const rock=read(mineral),forest=read(duff),grass=read(leaves);
        const twist=terrainPigment(gx*1.1,gy*1.1,salt^567)*.14;
        // Mineral = broken matrix grains. Leaf litter = irregular brush
        // fragments. Grass = narrow directional marks. This is not an
        // extra prop and cannot put a rock/grass silhouette off the mesh.
        const grain=terrainPigment((gx+twist)*21,(gy-twist)*25,salt^8820);
        const cleft=smooth((grain+.085)/.09)-smooth((grain-.14)/.16);
        const darkCell=terrainPigment(gx*6.4+gy*.77,gy*9.1,salt^55);
        const flakes=smooth((terrainPigment(gx*35,gy*26,salt^710)+.11)/.19)-.50;
        const blade=terrainPigment(gx*46+gy*15,gy*15,salt^308);
        const smoke=terrainPigment(gx*9,gy*7,salt^913);
        const stone=rock*(.53+.47*smooth((darkCell+.34)/.50));
        const litter=forest*(.48+.52*smooth((smoke+.27)/.52));
        pigment*=1-margin*Math.max(stone,litter)*.66;
        artR=margin*(stone*(30+28*grain-15*cleft)+litter*(12+23*flakes)+grass*(9*blade));
        artG=margin*(stone*(19+24*grain-12*cleft)+litter*(-5+18*flakes)+grass*(12*blade));
        artB=margin*(stone*(15+17*grain-9*cleft)+litter*(-8+11*flakes)+grass*(5*blade));
        if(Math.abs(artR)>6)materialMarks++;
        if(stone*margin>.45)stoneMarks++;
      }
'''+a)
for a,b in [('r+light+pigment','r+light+pigment+artR'),('g+light+pigment*.87','g+light+pigment*.87+artG'),('b+light*.8+pigment*.65','b+light*.8+pigment*.65+artB')]:
 assert s.count(a)==1
 s=s.replace(a,b)
a='    ctx.putImageData(img,0,0);'
assert s.count(a)==1
s=s.replace(a,a+'''
    if(artSubstrate&&materialMarks){
      const g=globalThis as any;
      (g.__qaSubstrate??={})[chunk.x+':'+chunk.y]={materialMarks,stoneMarks};
    }
''')
p.write_text(s)
