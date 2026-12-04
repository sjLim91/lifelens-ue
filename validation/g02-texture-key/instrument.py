from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
a='  private readonly textures=new Map<string,HTMLCanvasElement>();'
b="""  private qaKeyChunks?:TerrainWindow['chunks'];
  private qaKeys=new WeakMap<TerrainChunk,{seed:string;key:string}>();
  private readonly qaKeyStats={hits:0,builds:0,buildMs:0,generations:0};
  private readonly qaReuseKey=typeof location!=='undefined'
    && new URLSearchParams(location.search).get('g02textureKey')==='window';

  private terrainTextureKey(seed:string,chunk:TerrainChunk,lookup:FieldTerrainLookup):string {
    const m=this.qaKeyStats;
    const old=this.qaReuseKey&&this.qaKeyChunks?this.qaKeys.get(chunk):undefined;
    if(old?.seed===seed){m.hits++;return old.key;}
    const started=performance.now();
    const key=this.buildTerrainTextureKey(seed,chunk,lookup);
    m.builds++;m.buildMs+=performance.now()-started;
    if(this.qaReuseKey&&this.qaKeyChunks)this.qaKeys.set(chunk,{seed,key});
    return key;
  }

"""+a
assert s.count(a)==1
s=s.replace(a,b)
a='    this.adaptive?.setFrame(key,terrain.chunks);'
b="""    if(this.qaReuseKey&&this.qaKeyChunks!==terrain.chunks){
      this.qaKeyChunks=terrain.chunks;this.qaKeys=new WeakMap();this.qaKeyStats.generations++;
    }
    (globalThis as any).__llTextureKey=this.qaKeyStats;
"""+a
assert s.count(a)==1
s=s.replace(a,b)
a='  paint(\n    ctx:CanvasRenderingContext2D,seed:string,chunk:TerrainChunk,'
idx=s.index(a)
begin=s.index('    const neighbors=[',idx)
end=s.index('    let image=this.textures.get(key);',begin)
old=s[begin:end]
assert old.endswith('    const key=JSON.stringify([seed,chunk.x,chunk.y,...neighbors]);\n')
func="""  private buildTerrainTextureKey(seed:string,chunk:TerrainChunk,lookup:FieldTerrainLookup):string{
"""+old+"    return key;\n  }\n"
s=s[:idx]+func+s[idx:begin]+"    const key=this.terrainTextureKey(seed,chunk,lookup);\n"+s[end:]
a='clear(){this.invalidateProjectedLayer();this.adaptive?.dispose();'
assert s.count(a)==1
p.write_text(s.replace(a,'clear(){this.qaKeyChunks=undefined;this.qaKeys=new WeakMap();this.invalidateProjectedLayer();this.adaptive?.dispose();'))
