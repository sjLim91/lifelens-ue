from pathlib import Path
p=Path('repo/web/src/render/field-natural-art.ts')
r=Path('repo/web/src/render/field-observer-renderer.ts')
source=p.read_text()
code=r.read_text()
cache="""export class ActiveCanopyWindowLocal {
  private seed: string | null = null;
  private chunks: readonly TerrainChunk[] | null = null;
  private eligible = new Set<string>();
  private entries = new Map<string, FieldCanopySprite[]>();
  readonly stats = { scans:0, scanEntries:0, hit:0, miss:0, pruned:0, bypass:0 };
  prepare(seed: string | null, chunks: readonly TerrainChunk[] | null) {
    if(seed===this.seed&&chunks===this.chunks)return;
    if(seed!==this.seed) {
      this.stats.pruned+=this.entries.size;
      this.entries.clear();
    }
    this.seed=seed;
    this.chunks=chunks;
    this.stats.scans++;
    this.stats.scanEntries+=chunks?.length??0;
    const next=new Set<string>();
    if(seed!==null&&chunks)for(const c of chunks) {
      if(!Number.isFinite(c.x+c.y+c.elevation01)||c.waterKind==='Ocean'||c.waterKind==='Lake')continue;
      const wood=clamp(c.forestCoverage01);
      if(wood>=.18)next.add(JSON.stringify([seed,c.x,c.y,wood,String(c.biome??'')]));
    }
    for(const key of this.entries.keys())if(!next.has(key)){this.entries.delete(key);this.stats.pruned++;}
    this.eligible=next;
  }
  read(key:string,compute:()=>FieldCanopySprite[]):FieldCanopySprite[] {
    // Keys outside the observed window are never retained.
    if(!this.eligible.has(key)){this.stats.bypass++;return compute();}
    const cached=this.entries.get(key);
    if(cached!==undefined){this.stats.hit++;return cached;}
    this.stats.miss++;
    const value=compute();
    this.entries.set(key,value);
    return value;
  }
  observed(){return {...this.stats,size:this.entries.size,eligible:this.eligible.size};}
}
"""
needle="export function fieldForestDisplayClusters("
assert source.count(needle)==1
source=source.replace(needle,cache+"\n"+needle)
needle="  coverage:number,biome:string,\n):FieldCanopySprite[] {"
assert source.count(needle)==1
source=source.replace(needle,"  coverage:number,biome:string,windowCache?:ActiveCanopyWindowLocal,\n):FieldCanopySprite[] {")
needle="  return cachedLayout(canopyLayoutCache,\n    JSON.stringify([seed,chunkX,chunkY,forest,biome]),()=>{"
assert source.count(needle)==1
source=source.replace(needle,"  const key=JSON.stringify([seed,chunkX,chunkY,forest,biome]);\n  const compute=()=>{")
begin=source.index("export function fieldForestDisplayClusters")
end=source.index("export function ",begin+10)
part=source[begin:end]
assert "  });\n}" in part
part=part.replace("  });\n}","  };\n  return windowCache?windowCache.read(key,compute):cachedLayout(canopyLayoutCache,key,compute);\n}",1)
source=source[:begin]+part+source[end:]
p.with_name('field-natural-window-local.ts').write_text(source)
code=code.replace("} from './field-natural-art';","  ,ActiveCanopyWindowLocal } from './field-natural-window-local';")
code=code.replace("  wildlifeMotion?:FieldWildlifeMotion,\n): FieldPaintResult", "  wildlifeMotion?:FieldWildlifeMotion,\n  canopyWindow?:ActiveCanopyWindowLocal,\n): FieldPaintResult")
code=code.replace("  const terrain = options.terrain;", """  const terrain = options.terrain;
  const canopyAvailable=Boolean(terrain?.available&&terrain.chunks.length);
  canopyWindow?.prepare(canopyAvailable?String(terrain?.worldSeed??'0'):null,canopyAvailable?terrain!.chunks:null);""")
code=code.replace("fieldForestDisplayClusters(seed,c.x,c.y,forest,biome);","fieldForestDisplayClusters(seed,c.x,c.y,forest,biome,canopyWindow);")
code=code.replace("  private readonly atlas:FieldSpriteAtlas;","  private readonly atlas:FieldSpriteAtlas;\n  readonly canopyWindow=new ActiveCanopyWindowLocal();")
code=code.replace("this.motionTime,this.terrainPainter,this.wildlifeMotion);","this.motionTime,this.terrainPainter,this.wildlifeMotion,this.canopyWindow);")
code=code.replace("this.atlas.dispose();this.last=null;}","this.atlas.dispose();this.canopyWindow.prepare(null,null);this.last=null;}")
assert code.count("canopyWindow.")>=1 and "canopyWindow);" in code
r.with_name('field-observer-window-local.ts').write_text(code)
