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

# Offscreen tree roots can still pin a tall visible crown. Their geometry
# must not change just because its ground chunk did not submit a pixel.
p=Path('repo/web/src/render/field-g02-preview.ts');s=p.read_text()
a='sample(c:TerrainChunk|undefined,lookup:PreviewLookup,u:number,v:number):number|null{'
assert s.count(a)==1
s=s.replace(a,'sample(c:TerrainChunk|undefined,lookup:PreviewLookup,u:number,v:number,requirePaint=true):number|null{')
a="if(!c||!this.rendered.has(c.x+':'+c.y))return null;"
assert s.count(a)==1
s=s.replace(a,"if(!c||(requirePaint&&!this.rendered.has(c.x+':'+c.y)))return null;")
p.write_text(s)
p=Path('repo/web/src/render/field-terrain-compositor.ts');s=p.read_text()
a='  previewHeight(chunk:TerrainChunk|undefined,lookup:FieldTerrainLookup,u:number,v:number){\n    return this.adaptive?.sample(chunk,lookup,u,v)??null;\n  }'
assert s.count(a)==1
s=s.replace(a,a+'''
  qaUnclippedSurface(chunk:TerrainChunk|undefined,lookup:FieldTerrainLookup,u:number,v:number){
    return this.adaptive?.sample(chunk,lookup,u,v,false)??null;
  }
''')
p.write_text(s)
p=Path('repo/web/src/render/field-observer-renderer.ts');s=p.read_text()
a='        const height01=sample(c.x,c.y,u,v);\n        const p=screen(c.x+u-.5,c.y+v-.5,height01);'
assert s.count(a)==1
s=s.replace(a,'''        let height01=sample(c.x,c.y,u,v);
        let p=screen(c.x+u-.5,c.y+v-.5,height01);
        // Never override a root in the visible ground or alter a water
        // sample. Mesh geometry used by clipped scenery is the same as
        // the geometry already painted once the chunk actually shows.
        if(qaRoot&&terrainPainter?.hasG02Preview&&!visible(p.x,p.y,0)){
          const h=terrainPainter.qaUnclippedSurface(c,terrainLookup,u,v);
          if(h!==null&&h!==height01){
            const q=screen(c.x+u-.5,c.y+v-.5,h);
            if(!visible(q.x,q.y,0)){
              height01=h;p=q;
              const list=((globalThis as any).__qaRootMoves??={});
              list[JSON.stringify([name,c.x,u,c.y,v])]={prior:sample(c.x,c.y,u,v),h,x:p.x,y:p.y};
            }
          }
        }
'''.rstrip())
s=s.replace('  const floraCacheFlag=','  const qaRoot=new URLSearchParams(location.search).get(\'qarootsurface\')===\'1\';\n  if(!qaRoot)(globalThis as any).__qaRootMoves={};\n  const floraCacheFlag=')
p.write_text(s)
