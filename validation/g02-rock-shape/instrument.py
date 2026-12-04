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

# QA only: try four sculpted silhouette shapes using the existing authored
# rock albedo. Original placements, world coordinates, footprint and scale.
p=Path('repo/web/src/render/field-asset-atlas.ts');s=p.read_text()
a='  draw(ctx: CanvasRenderingContext2D, name: FieldSpriteName,\n    x: number, y: number, width: number, height: number,\n    variation?: number): boolean {'
assert s.count(a)==1
s=s.replace(a,'''  private readonly qaRockForms=new Map<number,HTMLCanvasElement>();
  private qaRockForm(image:HTMLImageElement,index:number){
    const known=this.qaRockForms.get(index);if(known)return known;
    const [sx,sy,sw,sh]=artworkBounds.rock,src=document.createElement('canvas');
    src.width=sw;src.height=sh;
    const painter=src.getContext('2d');if(!painter)return null;
    // Horizontal section shapes are explicit rather than color rotations.
    // Narrow crown, offset wedge, flat shelf, low rounded split rock.
    // [fraction of body height, width, centre shift in source-width units]
    const forms=[
      [[0,.57,.00],[.25,.76,-.04],[.52,.78,-.08],[.74,.92,-.03],[1,1,0]],
      [[0,.43,.27],[.24,.72,.17],[.55,.93,.08],[.78,1,.02],[1,1,0]],
      [[0,.85,-.19],[.23,1,-.12],[.45,.91,-.18],[.76,.96,-.04],[1,1,0]],
      [[0,.57,.06],[.23,.86,.11],[.5,1,.05],[.75,.96,0],[1,1,0]],
    ];
    const cut=forms[index],crest=[.03,.10,.29,.40][index],bend=[1.05,1.02,.91,.82][index];
    for(let y=0;y<sh;y++){
      const v=y/(sh-1);
      if(v<crest)continue;
      const t=Math.min(1,Math.max(0,((v-crest)/(1-crest))**bend));
      let n=1;while(n<cut.length-1&&v>cut[n][0])n++;
      const a=cut[n-1],b=cut[n],w=(v-a[0])/(b[0]-a[0]);
      const size=(a[1]+(b[1]-a[1])*w)*sw,shift=(a[2]+(b[2]-a[2])*w)*sw;
      const lift=Math.min(sh-1,Math.floor(t*(sh-1)));
      // Alternate the taper direction without turning the painted stone
      // upside down. Keep the same base row and no padding outside the tile.
      painter.drawImage(image,sx,sy+lift,sw,1,(sw-size)*.5+shift,y,size,1);
    }
    this.qaRockForms.set(index,src);
    return src;
  }

'''+a)
a='    const variant=variation===undefined?null:'
assert s.count(a)==1
s=s.replace(a,'''    if(name==='rock'&&typeof document!=='undefined'
      &&new URLSearchParams(location.search).get('qarockform')==='1'&&variation!==undefined){
      const index=Math.min(3,Math.max(0,Math.floor(variation*4)));
      const tile=this.qaRockForm(image,index);
      if(tile){
        ctx.drawImage(tile,x,y,width,height);
        const g=globalThis as any, hit=g.__qaRockArt??={};
        hit[index]=(hit[index]??0)+1;
        return true;
      }
    }
'''+a)
p.write_text(s)
