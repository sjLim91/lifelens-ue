const report=document.getElementById('result');
const assert=(v,m)=>{if(!v)throw Error(m);};
const rs=(v)=>Math.round(v*10)/10;
const quant=(a,p)=>rs([...a].sort((x,y)=>x-y)[Math.ceil(a.length*p)-1]);
const color=(k,a)=>[((k*7)%17)/17*a,((k*11)%23)/23*a,((k*13)%29)/29*a,a];
const root=(w,h)=>{
 const out=new OffscreenCanvas(w,h);
 const gl=out.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:true});
 assert(gl,'WebGL2 not available');
 const shader=(kind,source)=>{const s=gl.createShader(kind);gl.shaderSource(s,source);gl.compileShader(s);assert(gl.getShaderParameter(s,gl.COMPILE_STATUS),gl.getShaderInfoLog(s));return s;};
 const api=gl.createProgram();
 gl.attachShader(api,shader(gl.VERTEX_SHADER,`#version 300 es
  layout(location=0) in vec2 position;
  void main(){gl_Position=vec4(position,0.,1.);}
 `));
 gl.attachShader(api,shader(gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float;uniform vec4 rgba;out vec4 dest;
  void main(){dest=rgba;}
 `));gl.linkProgram(api);assert(gl.getProgramParameter(api,gl.LINK_STATUS),gl.getProgramInfoLog(api));
 gl.useProgram(api);const col=gl.getUniformLocation(api,'rgba'),v=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,v);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 gl.disable(gl.DITHER);
 const fit=(x,y,k)=>{
   assert(x>=0&&y>=0&&x+k.w<=w&&y+k.h<=h,'bad rectangle');
   // 2D source crops use top left; viewport/scissor use bottom left.
   gl.enable(gl.SCISSOR_TEST);gl.scissor(x,h-y-k.h,k.w,k.h);gl.viewport(x,h-y-k.h,k.w,k.h);
   gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
   for(const {p,c} of k.pieces){gl.uniform4fv(col,c);gl.bufferData(gl.ARRAY_BUFFER,p,gl.STREAM_DRAW);gl.drawArrays(gl.TRIANGLES,0,p.length/2);}
 };
 return {out,gl,fit};
};
const slot=(i,profile,n=24)=>{
 const w=97+(i*11+profile)%43,h=65+(i*13+profile)%51;
 const fx=profile%2===1?.25:0;
 return {w,h,x:(i*79+profile*5)%431-40+fx,y:(i*103+profile*9)%301-30+fx,
  pieces:Array.from({length:n},(_,j)=>{
   const x=((i*7+j*11+profile)%31)/15.5-1,y=((i*13+j*3+profile)%29)/14.5-1;
   const p=new Float32Array([x,y,x+.42,y+.02,x+.14,y+.68,x-.18,y+.23,x+.30,y+.61,x+.4,y+.17]);
   return {p,c:color(i*19+j+profile,[.25,.625,1,.375][j%4])};
  })};
};
const wipe=(g)=>{g.fillStyle='#aca892';g.fillRect(0,0,g.canvas.width,g.canvas.height);};
const water=(g,i)=>{if(i%4===1){g.fillStyle='rgba(33,124,179,.52)';g.fillRect(4+i*16,30+i*9,197,46);}};
const hatch=(g,i)=>{if(i%4===2){g.fillStyle='rgba(20,48,35,.33)';g.fillRect(52+i*19,62+i*2,69,112);}};
const capture=(g)=>g.getImageData(0,0,g.canvas.width,g.canvas.height).data;
function diff(a,b){
 let pixels=0,max=0,first=-1;
 for(let i=0;i<a.length;i+=4){let d=0;for(let c=0;c<4;c++)d=Math.max(d,Math.abs(a[i+c]-b[i+c]));if(d){pixels++;if(first===-1)first=i/4;max=Math.max(max,d);}}
 return {pixels,max,first};
}
function measure(profile,n,rounds){
 const slots=Array.from({length:n},(_,i)=>slot(i,profile));
 const tileW=144,tileH=120,stride=3,cols=Math.min(n,6),rows=Math.ceil(n/cols);
 const single=root(tileW,tileH),atlas=root(cols*(tileW+2*stride),rows*(tileH+2*stride));
 const cn=()=>new OffscreenCanvas(512,384).getContext('2d',{willReadFrequently:true});
 const a=cn(),b=cn();
 for(const g of [a,b])g.imageSmoothingEnabled=profile<4;
 const dest=(g,bitmap,s,x,y)=>g.drawImage(bitmap,x,y,s.w,s.h,s.x,s.y,s.w,s.h);
 const o={profile,n,individual:[],sheet:[],rawDiffs:[],baselineTransfers:n,sheetTransfers:1,srcPixels:atlas.out.width*atlas.out.height};
 function paint(variant,round){
  const g=variant==='individual'?a:b;
  const start=performance.now();let transfer=0;
  wipe(g);
  if(variant==='individual'){
   for(const [i,s] of slots.entries()){
    water(g,i);single.fit(0,0,s);
    const t=performance.now(),bmp=single.out.transferToImageBitmap();transfer+=performance.now()-t;
    dest(g,bmp,s,0,0);bmp.close();hatch(g,i);
   }
  }else{
   const offsets=slots.map((s,i)=>[i%cols*(tileW+2*stride)+stride,Math.floor(i/cols)*(tileH+2*stride)+stride]);
   for(const [i,s] of slots.entries())atlas.fit(...offsets[i],s);
   const t=performance.now(),bmp=atlas.out.transferToImageBitmap();transfer+=performance.now()-t;
   for(const [i,s] of slots.entries()){water(g,i);dest(g,bmp,s,...offsets[i]);hatch(g,i);}
   bmp.close();
  }
  const output=capture(g);const captureWall=performance.now()-start;
  if(round>0)o[variant].push({transfer,captureWall});
  return output;
 }
 for(let i=0;i<=rounds;i++){
  const order=(profile+i)%2===0?['individual','sheet']:['sheet','individual'];
  const first=paint(order[0],i),second=paint(order[1],i),d=diff(first,second);
  o.rawDiffs.push(d);
 }
 assert(!single.gl.getError()&&!atlas.gl.getError(),'graphics errors');
 for(const [name,record] of [['baseline',o.individual],['candidate',o.sheet]]){
  o[name]={transferMedian:quant(record.map(x=>x.transfer),.50),transferP95:quant(record.map(x=>x.transfer),.95),withCaptureMedian:quant(record.map(x=>x.captureWall),.5)};
 }
 delete o.individual;delete o.sheet;
 return o;
}
try {
 const samples=Array.from({length:6},(_,p)=>measure(p,[8,8,16,16,24,24][p],5));
 const canonical=samples.filter(s=>s.profile%2===0);
 report.textContent=JSON.stringify({kind:'separate-regions-sheet',canonicalAllExact:canonical.every(x=>x.rawDiffs.every(y=>y.pixels===0)),samples});
}catch(error){report.textContent=JSON.stringify({error:String(error),stack:error.stack});}
