from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def e(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
e('allowArray=true,slot?:readonly [number,number]){','allowArray=true,slot?:readonly [number,number],retain=false){')
e('  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);','  if(!retain){gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);}')
e(' private qaTape: {after:number;draw:()=>void}[]=[];',
  ' private qaTape: {after:number;draw:()=>void;img:HTMLCanvasElement|ImageBitmap;x:number;y:number}[]=[];')
e('this.qaTape.push({after:this.qaOrderedHold.length,draw:()=>{','this.qaTape.push({after:this.qaOrderedHold.length,img,x,y,draw:()=>{')
e(' private qaOrderedReplay=false;', ''' private qaOrderedReplay=false;
 private readonly qaSingleOn=new URLSearchParams(location.search).get('qaSingleCompose')==='1';
 private qaComposeTarget?:QaDryTriangleTarget;
 private qaComposeWet?:{program:WebGLProgram;texture:WebGLTexture};
 private qaComposeImage(target:QaDryTriangleTarget,img:HTMLCanvasElement|ImageBitmap,x:number,y:number){
   const gl=target.gl;
   let wet=this.qaComposeWet;
   if(!wet){
     const compile=(type:number,src:string)=>{
       const sh=gl.createShader(type);if(!sh)throw Error('compose shader');
       gl.shaderSource(sh,src);gl.compileShader(sh);
       if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh)??'compose shader');
       return sh;
     };
     const v=compile(gl.VERTEX_SHADER,`#version 300 es
      out vec2 uv;
      void main(){
       vec2 p=vec2(float((gl_VertexID&1)*2-1),float((gl_VertexID>>1)*2-1));
       uv=vec2((p.x+1.)*.5,(1.-p.y)*.5);gl_Position=vec4(p,0.,1.);
      }`);
     const f=compile(gl.FRAGMENT_SHADER,`#version 300 es
       precision highp float;uniform sampler2D srcImg;in vec2 uv;out vec4 rgba;
       void main(){rgba=texture(srcImg,uv);}
     `);
     const program=gl.createProgram(),texture=gl.createTexture();
     if(!program||!texture)throw Error('compose resources');
     gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);
     gl.deleteShader(v);gl.deleteShader(f);
     if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('compose link');
     wet=this.qaComposeWet={program,texture};
   }
   gl.disable(gl.DITHER);gl.disable(gl.SCISSOR_TEST);
   gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   gl.viewport(x,target.canvas.height-y-img.height,img.width,img.height);
   gl.useProgram(wet.program);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,wet.texture);
   gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
   gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
   try{
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
   }finally{gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);}
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
 }
 private qaSingleCompose(groups:QaOrderedGroup[]){
   if(!this.qaSingleOn||groups.length<2||!this.qaTape.length)return false;
   const q=globalThis as any,stats=q.__qaOrderedStats;
   if(stats)stats.composeTrials++;
   const layer=groups[0].layer,W=layer.canvas.width,H=layer.canvas.height;
   const fits=W>0&&H>0&&W*H*4<=8*1024*1024&&W<=2048&&H<=2048;
   const can=fits&&layer.getTransform().isIdentity&&layer.globalAlpha===1&&layer.globalCompositeOperation==='source-over'&&
    layer.filter==='none'&&!layer.shadowBlur&&!layer.shadowOffsetX&&!layer.shadowOffsetY&&
    groups.every(g=>g.layer===layer&&[g.l,g.t,g.r,g.b].every(Number.isInteger)&&g.l>=0&&g.t>=0&&g.r<=W&&g.b<=H&&g.r>g.l&&g.b>g.t)&&
    this.qaTape.every(i=>Number.isInteger(i.x)&&Number.isInteger(i.y)&&i.img.width>0&&i.img.height>0&&i.img.width<=2048&&i.img.height<=2048);
   if(!can){if(stats)stats.composeRejected++;return false;}
   let bitmap:ImageBitmap,t0:number,t1:number;
   const start=performance.now();
   try{
    if(!this.qaComposeTarget)this.qaComposeTarget=new QaDryTriangleTarget(6*1024*1024,true);
    const target=this.qaComposeTarget;
    if(!(target.canvas instanceof OffscreenCanvas))return false;
    if(target.canvas.width!==W)target.canvas.width=W;
    if(target.canvas.height!==H)target.canvas.height=H;
    const gl=target.gl;
    gl.disable(gl.SCISSOR_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    for(const [j,g] of groups.entries()){
     if(!target.paint(g.pieces,g.l,g.t,g.r-g.l,g.b-g.t,layer.imageSmoothingEnabled,true,true,[g.l,g.t],true))return false;
     for(const i of this.qaTape)if(i.after===j+1)this.qaComposeImage(target,i.img,i.x,i.y);
    }
    if(gl.getError()!==gl.NO_ERROR||gl.isContextLost()){if(stats)stats.composeRejected++;return false;}
    t0=performance.now();bitmap=target.canvas.transferToImageBitmap();t1=performance.now();
   }catch{if(stats)stats.composeRejected++;return false;}
   try{layer.drawImage(bitmap,0,0);}finally{bitmap.close();}
   const end=performance.now(),record=q.__qaBitmapSurface;
   if(record)record.push([W*H,groups.reduce((s,g)=>s+g.pieces.length,0),t1-t0,end-t1,true,false,W*H,W,H,W,H,W>H?1:0]);
   if(q.__qaGapTape){q.__qaGapTape.stage.push(['bitmapTransfer',t0,t1]);q.__qaGapTape.stage.push(['bitmapBlit',t1,end]);}
   if(stats){stats.pages++;stats.groups+=groups.length;stats.area+=W*H;stats.ms.push(end-start);stats.composePages++;stats.composeDry+=groups.length;stats.composeWet+=this.qaTape.length;stats.composeBytes=Math.max(stats.composeBytes,W*H*4);stats.tapeReplayed+=this.qaTape.length;}
   return true;
 }''')
e('if(this.qaOrderedPresent(groups))return;','if(this.qaSingleCompose(groups)||this.qaOrderedPresent(groups))return;')
e('dispose(){this.qaReleaseTape();this.qaOrderedHold.length=0;','dispose(){this.qaComposeTarget?.dispose();this.qaComposeTarget=undefined;this.qaComposeWet=undefined;this.qaReleaseTape();this.qaOrderedHold.length=0;')
p.write_text(s)
