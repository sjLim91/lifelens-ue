"""QA: preserve exact math and ordering, isolate transfers from reused oversize backing stores."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).resolve().parents[1]/'g02-shared-edge-raster/patch.py'))
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
edit(' constructor(){\n  const gl=this.canvas.getContext',
     ' constructor(private readonly capacity=24*1024*1024){\n  const gl=this.canvas.getContext')
edit('while(this.bytes+bytes>24*1024*1024)','while(this.bytes+bytes>this.capacity)')
edit("['1','2'].includes(new URLSearchParams(location.search).get('qaCoverageSumOn')??'');",
     "['1','2','5'].includes(new URLSearchParams(location.search).get('qaCoverageSumOn')??'');")
edit("new URLSearchParams(location.search).get('qaCoverageSumOn')==='2';",
     """['2','5'].includes(new URLSearchParams(location.search).get('qaCoverageSumOn')??'');
 private readonly qaPoolOn=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaCoverageSumOn')==='5';
 private readonly qaTargets=new Map<number,QaDryTriangleTarget|null>();""")
edit('guardSegments:0,ms:[]', '''guardSegments:0,backingTotal:0,transferredLogical:0,logicalAreas:[0,0,0],
     classCounts:[0,0,0],ms:[]''')
edit('''  let gpu=this.qaGpu;
  if(gpu===undefined){try{gpu=this.qaGpu=new QaDryTriangleTarget();}catch{gpu=this.qaGpu=null;}}''',
'''  const band=w<=512&&h<=384?0:w<=1024&&h<=768?1:2;
  let gpu=this.qaPoolOn?this.qaTargets.get(band):this.qaGpu;
  if(gpu===undefined){
   try{gpu=new QaDryTriangleTarget(this.qaPoolOn?[4,8,12][band]*1024*1024:undefined);}catch{gpu=null;}
   if(this.qaPoolOn)this.qaTargets.set(band,gpu);else this.qaGpu=gpu;
  }''')
edit('   st.gpuGroups++;\n   st.uploadBytes=gpu.uploadBytes;st.textures=gpu.textures.size;st.guardSegments=gpu.guardSegments;',
'''   st.gpuGroups++;st.classCounts[band]++;
   st.backingTotal+=gpu.canvas.width*gpu.canvas.height;
   st.transferredLogical+=w*h; st.logicalAreas[band]+=w*h;
   const targets=this.qaPoolOn?Array.from(this.qaTargets.values()):[gpu];
   st.uploadBytes=targets.reduce((n,g)=>n+(g?.uploadBytes??0),0);
   st.textures=targets.reduce((n,g)=>n+(g?.textures.size??0),0);
   st.guardSegments=targets.reduce((n,g)=>n+(g?.guardSegments??0),0);''')
edit(' dispose(){this.qaGpu?.dispose();',' dispose(){for(const target of this.qaTargets.values())target?.dispose();this.qaTargets.clear();this.qaGpu?.dispose();')
p.write_text(s)
