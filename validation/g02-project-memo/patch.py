"""QA-only memoization of identical projections in a single terrain chunk paint."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def once(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
once(' private readonly pipe?:FieldG02WorkerQueue;',''' private readonly qaProjectMemo=new URLSearchParams(globalThis.location?.search??'').get('qaProjectMemo')==='1';
 private readonly pipe?:FieldG02WorkerQueue;''')
# u and v are the exact 17-by-17 lattice, including any edge subdivision.
# Each value of h is deterministic at a given coordinate for this mesh.
# Do not reuse positions across chunks, projections, or frames.
once('  for(const world of mesh.list){\n   const [a,b,c]=world.map(v=>project(chunk.x+v.u-.5,chunk.y+v.v-.5,v.h)); const area=cross(a,b,c);','''  const qaMemo=this.qaProjectMemo?new Array<{world:Vertex;screen:Point}|undefined>(289):null;
  let qaCalls=0,qaHits=0;
  const qaProject=(v:Vertex):Point=>{
   if(qaMemo){
    const index=v.v*272+v.u*16;
    if(Number.isInteger(index)&&index>=0&&index<289){
     const hit=qaMemo[index];
     if(hit&&hit.world.u===v.u&&hit.world.v===v.v&&Object.is(hit.world.h,v.h)){
      qaHits++;return hit.screen;
     }
     const screen=project(chunk.x+v.u-.5,chunk.y+v.v-.5,v.h);
     qaMemo[index]={world:v,screen};qaCalls++;return screen;
    }
   }
   qaCalls++;return project(chunk.x+v.u-.5,chunk.y+v.v-.5,v.h);
  };
  for(const world of mesh.list){
   const [a,b,c]=qaMemo?[qaProject(world[0]),qaProject(world[1]),qaProject(world[2])]:world.map(v=>project(chunk.x+v.u-.5,chunk.y+v.v-.5,v.h)); const area=cross(a,b,c);''')
once('  this.stats.projectMs+=performance.now()-mark;', '''  if(qaMemo){const q=globalThis as any;q.__qaProjectCalls=(q.__qaProjectCalls??0)+qaCalls;q.__qaProjectHits=(q.__qaProjectHits??0)+qaHits;}
  this.stats.projectMs+=performance.now()-mark;''')
p.write_text(s)
