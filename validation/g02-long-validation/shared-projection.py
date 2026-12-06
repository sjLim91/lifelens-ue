"""검증 전용: 청크 한 번 투영하는 동안 공통 꼭짓점 좌표를 공유한다."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def e(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
e(' private qaGpu:QaDryTriangleTarget|null|undefined;', """ private readonly qaSharedProjection=new URLSearchParams(location.search).get('qaSharedProjection')==='1';
 private qaGpu:QaDryTriangleTarget|null|undefined;""")
e('  for(const world of mesh.list){\n   const [a,b,c]=world.map(v=>project(chunk.x+v.u-.5,chunk.y+v.v-.5,v.h)); const area=cross(a,b,c);',"""  const projStats=(globalThis as any).__qaSharedProjectionStats;
  const memo=this.qaSharedProjection?new Array<{h:number;p:Point}|undefined>(289):undefined;
  const calculate=(v:Vertex)=>{
    if(projStats)projStats.calls++;
    return project(chunk.x+v.u-.5,chunk.y+v.v-.5,v.h);
  };
  const point=(v:Vertex):Point=>{
    const x=v.u*16,y=v.v*16;
    if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x>16||y<0||y>16){
      if(projStats)projStats.outOfGrid++;
      return calculate(v);
    }
    const i=y*17+x,q=memo![i];
    if(q&&Object.is(q.h,v.h)){if(projStats)projStats.hits++;return q.p;}
    if(q){if(projStats)projStats.conflicts++;return calculate(v);}
    const p=calculate(v);memo![i]={h:v.h,p};return p;
  };
  for(const world of mesh.list){
   const [a,b,c]=world.map(memo?point:calculate);
   if(projStats)projStats.refs+=3;
   const area=cross(a,b,c);""")
e('  this.stats.projectMs+=performance.now()-mark;',"""  const projectionMs=performance.now()-mark;
  this.stats.projectMs+=projectionMs;
  if(projStats){projStats.meshes++;projStats.totalMs+=projectionMs;}""")
p.write_text(s)
