from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts');s=p.read_text()
old='export function paintFieldWorld('
assert s.count(old)==1
s=s.replace(old,'''const qaVolumeAnchors = new WeakMap<DrawItem,
  {gx:number,gy:number,h:number,pinX:number,pinY:number}>();
'''+old)
old='''        const p=screen(c.x+u-.5,c.y+v-.5,sample(c.x,c.y,u,v));
        // Stable world-position variation only: camera movement never'''
assert s.count(old)==1
s=s.replace(old,'''        const height01=sample(c.x,c.y,u,v);
        const p=screen(c.x+u-.5,c.y+v-.5,height01);
        // Stable world-position variation only: camera movement never''')
old='''        put(name,p,fieldArtworkWidth(name,h),h,undefined,false,undefined,undefined,undefined,variation);'''
assert s.count(old)==1
s=s.replace(old,'''        const item=put(name,p,fieldArtworkWidth(name,h),h,undefined,false,undefined,undefined,undefined,variation);
        if(item)qaVolumeAnchors.set(item,{gx:gx-.5,gy:gy-.5,h:height01,pinX:p.x,pinY:p.y});
''')
old='  items.sort((a,b)=>a.depth-b.depth||a.x-b.x);'
assert s.count(old)==1
s=s.replace(old,old+"""
  if((globalThis as any).__qaVolumeProof){
    const local=chunks.filter(c=>Math.abs(options.centerX-c.x)<=5&&Math.abs(options.centerY-c.y)<=5);
    const list=items.filter(x=>x.name&&['pine','cedar','oak','rock'].includes(x.name)).flatMap(x=>{
      const z=qaVolumeAnchors.get(x);return z?[{...z,species:x.name,width:x.w,height:x.h,variant:x.variation}]:[];
    });
    (globalThis as any).__qaVolumeScene={
      seed,view:{width,height,tile,zoom:view.zoom,x:options.centerX,y:options.centerY,panX:view.panX,panZ:view.panZ},
      plants:list, ground:local.map(c=>({x:c.x,y:c.y,moisture:c.moisture01,grass:c.grassCoverage01,forest:c.forestCoverage01,rock:c.rockCoverage01,biome:c.biome,water:c.waterKind,heights:c.elevationSamples})),
    };
  }
""")
p.write_text(s)
