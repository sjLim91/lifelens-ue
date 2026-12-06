"""검증 전용: 정적 지형 배열이 같으면 재질 이름 계산만 재사용한다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('mesh-bounds.py')))
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def e(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
e("  private projectedLayer?: {","""  private readonly qaMemoMaterials=new URLSearchParams(location.search).get('qaMemoMaterials')==='1';
  private qaMaterialChunks?:TerrainWindow['chunks'];
  private readonly qaMaterialKeyByChunks=new WeakMap<TerrainWindow['chunks'],WeakMap<TerrainChunk,{seed:string;standard?:string;radial?:string}>>();
  private projectedLayer?: {""")
e('    const count=draw(layer);\n    this.adaptive?.qaFlushDryBatch();','''    let count:number;
    if(this.qaMemoMaterials)this.qaMaterialChunks=terrain.chunks;
    try{count=draw(layer);this.adaptive?.qaFlushDryBatch();}
    finally{this.qaMaterialChunks=undefined;}''')
a=s.index('    const neighbors=[-1,0,1].flatMap',s.index('  paint(\n'))
r=s.index('    const radial=this.radialGround',a)
b=s.index('    if(this.qaMaterialFrame)this.qaMaterialFrame.chunks++;',r)
neighbors=s[a:r]
radial=s[r:s.index('    const key=JSON.stringify',r)]
s=s[:a]+radial+'''    const qkey=(globalThis as any).__qaMemoMaterialsStats;
    const startKey=qkey?performance.now():0;
    const group=this.qaMaterialChunks;
    let memo=group?this.qaMaterialKeyByChunks.get(group):undefined;
    if(group&&!memo){memo=new WeakMap();this.qaMaterialKeyByChunks.set(group,memo);}
    let state=memo?.get(chunk);
    if(memo&&state?.seed!==seed){state={seed};memo.set(chunk,state);}
    const kind=radial?'radial':'standard';
    let key=state?.[kind];
    if(qkey&&key!==undefined)qkey.hits++;
    if(key===undefined||qkey&&qkey.hits>0&&qkey.hits%128===0){
'''+neighbors+'''      const found=JSON.stringify([seed,chunk.x,chunk.y,...neighbors,radial]);
      if(qkey){
        if(key===undefined)qkey.built++;
        else{qkey.audits++;if(key!==found)throw Error('terrain material key mismatch for same chunks');}
      }
      key=found;
      if(state)state[kind]=key;
    }
    if(qkey)qkey.ms+=performance.now()-startKey;
'''+s[b:]
p.write_text(s)
