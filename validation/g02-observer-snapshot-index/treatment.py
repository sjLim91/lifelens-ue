"""QA: no Core timing/state changes; reuse field presentation indexes for the same Core snapshot."""
from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
a='''  const coreSample=createTerrainElevationSampler(terrain);
  const mesh=terrainPainter?.useV4Terrain===true;
  const chunks=[...terrain.chunks].filter(c=>Number.isFinite(c.x+c.y+c.elevation01))
    .sort((a,b)=>a.y-b.y || a.x-b.x);
  const byChunk=new Map(chunks.map(c=>[c.x+':'+c.y,c] as const));
  const byId=new Set(byChunk.keys());'''
edit(a,'''  const coreIndex=fieldPresentationSnapshot(terrain);
  const {coreSample,chunks,byChunk,byId}=coreIndex;
  const mesh=terrainPainter?.useV4Terrain===true;''')
edit('  const campAnchors:FieldCampAnchor[]=visibleHumanTraces(terrain)',
     '  const campAnchors:FieldCampAnchor[]=(fieldIndexEnabled?coreIndex.traces:visibleHumanTraces(terrain))')
edit('  for(const trace of visibleHumanTraces(terrain)){',
     '  for(const trace of fieldIndexEnabled?coreIndex.traces:visibleHumanTraces(terrain)){')
edit('''    const sample=createTerrainElevationSampler(terrain);
    const cells=new Set(terrain.chunks.map(c=>c.x+':'+c.y));''','''    const lookup=fieldIndexEnabled?fieldPresentationSnapshot(terrain):undefined;
    const sample=lookup?.coreSample??createTerrainElevationSampler(terrain);
    const cells=lookup?.allIds??new Set(terrain.chunks.map(c=>c.x+':'+c.y));''')
edit('export function paintFieldWorld(', '''const fieldIndexEnabled=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaFieldSnapshots')==='1';
function buildFieldPresentationSnapshot(terrain:TerrainWindow){
  const coreSample=createTerrainElevationSampler(terrain);
  const chunks=[...terrain.chunks].filter(c=>Number.isFinite(c.x+c.y+c.elevation01))
    .sort((a,b)=>a.y-b.y || a.x-b.x);
  const byChunk=new Map(chunks.map(c=>[c.x+':'+c.y,c] as const)),byId=new Set(byChunk.keys());
  // Core snapshots are fresh JSON objects. Only build the observer trace index in the timed candidate.
  const traces=fieldIndexEnabled?visibleHumanTraces(terrain):[];
  const allIds=fieldIndexEnabled?new Set(terrain.chunks.map(c=>c.x+':'+c.y)):byId;
  return {coreSample,chunks,byChunk,byId,allIds,traces};
}
type FieldIndexCache={chunks:TerrainWindow['chunks'];entries:unknown;chunkCount:number;entryCount:number;derived:ReturnType<typeof buildFieldPresentationSnapshot>};
const fieldSnapshotMemo=new WeakMap<TerrainWindow,FieldIndexCache>();
function fieldPresentationSnapshot(terrain:TerrainWindow){
  if(!fieldIndexEnabled)return buildFieldPresentationSnapshot(terrain);
  const global=globalThis as any;
  const stats=global.__qaFieldSnapshotStats??={built:0,hits:0,changed:0};
  const entries=terrain.humanTraces?.entries,chunkCount=terrain.chunks.length,entryCount=entries?.length??0;
  const existing=fieldSnapshotMemo.get(terrain);
  if(existing&&existing.chunks===terrain.chunks&&existing.entries===entries&&existing.chunkCount===chunkCount&&existing.entryCount===entryCount){
    stats.hits++;
    return existing.derived;
  }
  const derived=buildFieldPresentationSnapshot(terrain);
  if(existing)stats.changed++;
  stats.built++;
  fieldSnapshotMemo.set(terrain,{chunks:terrain.chunks,entries,chunkCount,entryCount,derived});
  return derived;
}
export function paintFieldWorld(''')
p.write_text(s)
