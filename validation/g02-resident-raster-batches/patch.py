"""QA: append clean integer-aligned cached output to an already open GPU patch in order."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).resolve().parents[1]/'g02-shared-edge-raster/patch.py'))
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
edit('type QaDrawPiece={image:HTMLCanvasElement;faces:readonly PixelFace[];edgeMask:number};',
'''type QaDrawPiece={image:HTMLCanvasElement;faces:readonly PixelFace[];edgeMask:number;raster?:never}
 |{image:HTMLCanvasElement|ImageBitmap;faces:readonly PixelFace[];edgeMask:0;raster:{x:number;y:number}};''')
edit('private readonly bounds:WebGLUniformLocation;', 'private readonly bounds:WebGLUniformLocation;\n private readonly rasterMode:WebGLUniformLocation;')
edit('new Map<HTMLCanvasElement,{texture:WebGLTexture;bytes:number}>()', 'new Map<HTMLCanvasElement|ImageBitmap,{texture:WebGLTexture;bytes:number}>()')
edit('   uniform sampler2D tex;', '   uniform sampler2D tex;\n   uniform bool rasterMode;')
edit('   void main(){color=vec4(texture(tex,u).rgb,1.);}', '   void main(){vec4 s=texture(tex,u);color=rasterMode?s:vec4(s.rgb,1.);}')
edit("  this.bounds=b;this.program=program;this.buffer=buffer;",
"""  const r=gl.getUniformLocation(program,'rasterMode');if(!r)throw Error('QA raster mode');
  this.bounds=b;this.rasterMode=r;this.program=program;this.buffer=buffer;""")
edit('   const {image,faces}=piece;','''   const {image,faces,raster}=piece;
   gl.uniform1i(this.rasterMode,raster?1:0);
   if(raster){gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);}
   else gl.disable(gl.BLEND);''')
edit('    try{gl.texImage2D','    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,raster?1:0);\n    try{gl.texImage2D')
edit('   const quality=smooth?gl.LINEAR:gl.NEAREST;', '   const quality=!raster&&smooth?gl.LINEAR:gl.NEAREST;')
edit('   const n=border?.length??faces.length*12;', '   const n=raster?24:border?.length??faces.length*12;')
edit('   if(border){\n    this.cpu.set(border);','''   if(raster){
    const {x,y}=raster,R=x+image.width,B=y+image.height;
    this.cpu.set([x,y,0,0,R,y,1,0,R,B,1,1,x,y,0,0,R,B,1,1,x,B,0,1]);
   }else if(border){
    this.cpu.set(border);''')
edit("['1','2'].includes(new URLSearchParams(location.search).get('qaCoverageSumOn')??'');",
     "['1','2','3'].includes(new URLSearchParams(location.search).get('qaCoverageSumOn')??'');")
edit("new URLSearchParams(location.search).get('qaCoverageSumOn')==='2';",
     """['2','3'].includes(new URLSearchParams(location.search).get('qaCoverageSumOn')??'');
 private readonly qaUnionOn=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaCoverageSumOn')==='3';""")
edit('textures:0,guardSegments:0,','textures:0,guardSegments:0,joinedRaster:0,waitedRelease:0,')
edit('   for(const piece of pieces)this.paintPendingFaces(layer,piece.image,piece.faces);',
'''   for(const piece of pieces){
    if(piece.raster)layer.drawImage(piece.image,piece.raster.x,piece.raster.y);
    else this.paintPendingFaces(layer,piece.image,piece.faces);
   }''')
edit('  const a=this.cached.get(k);if(!a)return;','''  const a=this.cached.get(k);if(!a)return;
  if(this.qaBatch?.pieces.some(p=>p.image===a.canvas)){
   this.qaCoverage.waitedRelease++;
   this.qaFlushDryBatch();
  }''')
edit(' clearChunkCache(){\n', ' clearChunkCache(){\n  this.qaFlushDryBatch();\n')
edit('  if(old&&(old.layer!==ctx||old.pieces.length>=12||','  if(old&&(old.layer!==ctx||old.pieces.length>=(this.qaUnionOn?18:12)||')
edit(' private qaPaintCoverage(',''' private qaQueueRaster(ctx:CanvasRenderingContext2D,image:HTMLCanvasElement|ImageBitmap,
     x:number,y:number,chunk:TerrainChunk,lookup:PreviewLookup){
  const group=this.qaBatch;
  if(!this.qaUnionOn||!group||group.layer!==ctx||group.pieces.length>=18
     ||!Number.isInteger(x)||!Number.isInteger(y)||image.width*image.height>1024*1024)return false;
  const l=Math.max(0,x),t=Math.max(0,y),r=Math.min(ctx.canvas.width,x+image.width),b=Math.min(ctx.canvas.height,y+image.height);
  if(r<=l||b<=t)return false;
  const L=Math.min(group.l,l),T=Math.min(group.t,t),R=Math.max(group.r,r),B=Math.max(group.b,b);
  const area=(R-L)*(B-T);
  if(area>1150000||area>1.25*(group.r-group.l)*(group.b-group.t)+64000)return false;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)if(!this.valid(lookup(chunk.x+i,chunk.y+j)))return false;
  group.l=L;group.t=T;group.r=R;group.b=B;
  group.pieces.push({image,faces:[],edgeMask:0,raster:{x,y}});
  this.qaCoverage.joinedRaster++;
  return true;
 }
 private qaPaintCoverage(''')
for a,b in [
 ('''    this.qaFlushDryBatch();
    ctx.drawImage(cached.canvas,cached.x+Math.round(dx),cached.y+Math.round(dy));''',
  '''    if(!this.qaQueueRaster(ctx,cached.canvas,hitLeft,hitTop,chunk,lookup)){
     this.qaFlushDryBatch();
     ctx.drawImage(cached.canvas,hitLeft,hitTop);
    }'''),
 ('''    this.qaFlushDryBatch();
   ctx.drawImage(scratch,x0,y0);''',
  '''   if(!this.qaQueueRaster(ctx,scratch,x0,y0,chunk,lookup)){
    this.qaFlushDryBatch();
    ctx.drawImage(scratch,x0,y0);
   }''')]:edit(a,b)
# No group should be live during disposal; if it is, finish prior to destroying the target.
edit(' dispose(){this.qaGpu?.dispose();',' dispose(){this.qaFlushDryBatch();this.qaGpu?.dispose();')
p.write_text(s)
