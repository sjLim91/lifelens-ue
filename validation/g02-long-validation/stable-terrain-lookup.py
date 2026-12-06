"""검증 전용: 바뀌지 않은 지형 배열은 같은 조회 함수를 사용한다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('affine-anchor.py')))
def edit(file,changes):
 p=Path('repo/web/src/render')/file
 s=p.read_text()
 for a,b in changes:
  assert s.count(a)==1,(file,a,s.count(a))
  s=s.replace(a,b)
 p.write_text(s)
edit('field-observer-renderer.ts',[
 ("const fieldIndexEnabled=typeof location","""const qaStableTerrainLookup=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaStableTerrainLookup')==='1';
const qaLookupByChunks=new WeakMap<TerrainWindow['chunks'],(x:number,y:number)=>TerrainWindow['chunks'][number]|undefined>();
const fieldIndexEnabled=typeof location"""),
 ("  const terrainLookup=(x:number,y:number)=>byChunk.get(x+':'+y);","""  let terrainLookup=(x:number,y:number)=>byChunk.get(x+':'+y);
  if(qaStableTerrainLookup){
    const before=qaLookupByChunks.get(terrain.chunks),q=(globalThis as any).__qaStableLookupStats;
    if(before){
      if(q)q.hits++;
      if(q&&q.hits%128===0){
        q.audits++;
        for(const c of chunks)if(before(c.x,c.y)!==c){q.bad++;break;}
      }
      if(q?.bad)throw Error('stable terrain lookup differs from current chunks');
      terrainLookup=before;
    }else{
      if(q)q.builds++;
      qaLookupByChunks.set(terrain.chunks,terrainLookup);
    }
  }""")
])
edit('field-g02-preview.ts',[
 ("  if(prev?.lookup!==lookup){","""  const lookupStats=(globalThis as any).__qaStableLookupStats;
  if(lookupStats){if(prev?.lookup===lookup)lookupStats.eligibilityHits++;else lookupStats.eligibilityBuilds++;}
  if(prev?.lookup!==lookup){"""),
 ("   if(prior?.lookup===lookup)edgeMask=prior.mask;","""   const lookupStats=(globalThis as any).__qaStableLookupStats;
   if(lookupStats){if(prior?.lookup===lookup)lookupStats.edgeHits++;else lookupStats.edgeBuilds++;}
   if(prior?.lookup===lookup)edgeMask=prior.mask;""")
])
