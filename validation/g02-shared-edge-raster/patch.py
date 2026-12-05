"""QA only: protect verified common dry chunk borders where two raster rules meet."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).resolve().parents[1]/'g02-raster-first/patch.py'))
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def change(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
change('type QaDrawPiece={image:HTMLCanvasElement;faces:readonly PixelFace[]};',
'''type QaDrawPiece={image:HTMLCanvasElement;faces:readonly PixelFace[];edgeMask:number};
const qaBoundaryRaster=(d:QaDrawPiece)=>{
 const out:number[]=[];
 const width=.17;
 for(const {world,points} of d.faces)for(let i=0;i<3;i++){
   const j=(i+1)%3,A=world[i],B=world[j],a=points[i],b=points[j];
   const bit=A.u===0&&B.u===0?1:A.u===1&&B.u===1?2:A.v===0&&B.v===0?4:A.v===1&&B.v===1?8:0;
   if(!(d.edgeMask&bit))continue;
   const dx=b.x-a.x,dy=b.y-a.y,n=Math.hypot(dx,dy);if(n<.0001)continue;
   const x=dy*width/n,y=-dx*width/n;
   const p=[a.x-x,a.y-y,A.u,A.v],q=[a.x+x,a.y+y,A.u,A.v],
      r=[b.x+x,b.y+y,B.u,B.v],t=[b.x-x,b.y-y,B.u,B.v];
   out.push(...p,...q,...r,...p,...r,...t);
 }
 return out;
};''')
change("new URLSearchParams(location.search).get('qaCoverageSumOn')==='1';",
"""['1','2'].includes(new URLSearchParams(location.search).get('qaCoverageSumOn')??'');
 private readonly qaEdgeOn=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaCoverageSumOn')==='2';
 private readonly qaGuardEdges=new WeakMap<TerrainChunk,{lookup:PreviewLookup;mask:number}>();""")
change('gpuGroups:0,gpuFallback:0,uploadBytes:0,textures:0,',
       'gpuGroups:0,gpuFallback:0,uploadBytes:0,textures:0,guardSegments:0,')
change(' uploadBytes=0;',' uploadBytes=0;\n guardSegments=0;')
change(' for(const {image,faces} of pieces){',''' const guardOn=pieces.some(p=>p.edgeMask!==0);
 for(let pass=guardOn?0:1;pass<2;pass++)for(const piece of pieces){
   const {image,faces}=piece;
   if(pass===0&&!piece.edgeMask)continue;
   const border=pass===0?qaBoundaryRaster(piece):null;
   if(border&&!border.length)continue;''')
change('   const n=faces.length*12;if(this.cpu.length<n)this.cpu=new Float32Array(Math.ceil(n/4096)*4096);',
'''   const n=border?.length??faces.length*12;
   if(this.cpu.length<n)this.cpu=new Float32Array(Math.ceil(n/4096)*4096);
   if(border){
    this.cpu.set(border);
    this.guardSegments+=border.length/24;
   }else{''')
change('   gl.bufferData(gl.ARRAY_BUFFER,this.cpu.subarray(0,n),gl.STREAM_DRAW);\n   gl.drawArrays(gl.TRIANGLES,0,faces.length*3);',
'''   }
   gl.bufferData(gl.ARRAY_BUFFER,this.cpu.subarray(0,n),gl.STREAM_DRAW);
   gl.drawArrays(gl.TRIANGLES,0,n/4);''')
change('st.uploadBytes=gpu.uploadBytes;st.textures=gpu.textures.size;',
 'st.uploadBytes=gpu.uploadBytes;st.textures=gpu.textures.size;st.guardSegments=gpu.guardSegments;')
change('pieces:{image:HTMLCanvasElement;faces:readonly PixelFace[]}[]','pieces:QaDrawPiece[]')
change('  q.pieces.push({image,faces});','''  let edgeMask=0;
  if(this.qaEdgeOn){
   const prior=this.qaGuardEdges.get(chunk);
   if(prior?.lookup===lookup)edgeMask=prior.mask;
   else{
    edgeMask=this.resolveDryEdges(chunk,lookup);
    this.qaGuardEdges.set(chunk,{lookup,mask:edgeMask});
   }
  }
  q.pieces.push({image,faces,edgeMask});''')
p.write_text(s)
