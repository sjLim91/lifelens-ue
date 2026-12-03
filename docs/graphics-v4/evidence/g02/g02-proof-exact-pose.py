from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
k='      sampleCore:()=>JSON.stringify(terrain?.chunks),'
assert s.count(k)==1
s=s.replace(k,'      testPose:(z:number,x:number,q:number)=>{zoom=z;localPanX=x;localPanZ=q;drawWorld();},\n'+k)
p.write_text(s)
