// Isolated dry terrain transfer experiment; not an in-game visual preset.
const scene=await fetch('retained-terrain.json').then(r=>{if(!r.ok)throw Error('실제 자료 누락');return r.json();});
const canvas=document.querySelector('#ground'), overlay=document.querySelector('#mark');
const state={scene:scene.scene,core:scene.core,digest:scene.digest,uploads:0,draws:0,bytes:0,dry:0,omitted:0,seams:0,unequal:0,readbacks:0,samples:[],errors:[]};
window.__g02Retained=state;
const gl=canvas.getContext('webgl2',{alpha:false,depth:false,antialias:true,preserveDrawingBuffer:false});
if(!gl)throw Error('WebGL2 지면을 열 수 없음');
const nativeRead=gl.readPixels.bind(gl);
gl.readPixels=(...args)=>{state.readbacks++;return nativeRead(...args);};
const noCopy=CanvasRenderingContext2D.prototype.drawImage;
CanvasRenderingContext2D.prototype.drawImage=function(source,...args){
  if(source===canvas)state.readbacks++;
  return noCopy.call(this,source,...args);
};
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();state.errors.push('지면 WebGL 컨텍스트 손실');});
const vs=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 tint;
uniform vec2 viewport;
uniform vec2 pan;
uniform float tile;
out vec3 raised;
out vec3 soil;
void main(){
  vec2 p=vec2(viewport.x*.5+(position.x-pan.x)*tile,viewport.y*.51+(position.y-pan.y)*tile*.77-(position.z-.5)*tile*1.30);
  gl_Position=vec4(2.*p.x/viewport.x-1.,1.-2.*p.y/viewport.y,0.,1.);
  raised=position;soil=tint;
}`;
const fs=`#version 300 es
precision highp float;
in vec3 raised;
in vec3 soil;
out vec4 pixel;
void main(){
 vec3 n=normalize(cross(dFdx(raised),dFdy(raised)));
 if(n.z<0.)n=-n;
 float light=.62+.43*max(0.,dot(n,normalize(vec3(-.62,-.35,1.))));
 pixel=vec4(soil*light,1.);
}`;
const shader=(kind,src)=>{
 const sh=gl.createShader(kind);gl.shaderSource(sh,src);gl.compileShader(sh);
 if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
 return sh;
};
const program=gl.createProgram(),vert=shader(gl.VERTEX_SHADER,vs),frag=shader(gl.FRAGMENT_SHADER,fs);
gl.attachShader(program,vert);gl.attachShader(program,frag);gl.linkProgram(program);
if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
gl.useProgram(program);gl.deleteShader(vert);gl.deleteShader(frag);
const loc={viewport:gl.getUniformLocation(program,'viewport'),pan:gl.getUniformLocation(program,'pan'),tile:gl.getUniformLocation(program,'tile')};
const verts=[],neighbors=new Map(scene.chunks.map(c=>[c.x+':'+c.y,c]));
const clamp=x=>Math.max(0,Math.min(1,Number(x)||0));
for(const c of scene.chunks){
 for(const [dx,dy] of [[1,0],[0,1]]){
  const k=neighbors.get((c.x+dx)+':'+(c.y+dy));if(!k||k.kind!=='None'||c.kind!=='None')continue;
  for(let i=0;i<=16;i++){
    const [a,b]=dx?[c.h[i*17+16],k.h[i*17]]:[c.h[272+i],k.h[i]];
    state.seams++;if(a!==b)state.unequal++;
  }
 }
 if(c.kind!=='None'){state.omitted++;continue;}
 state.dry++;
 const stone=clamp(c.rock),grass=clamp(c.grass);
 const color=[.38+.11*stone-.08*grass,.36+.14*grass+.03*stone,.25+.09*stone];
 const vertex=(i,j)=>{verts.push(c.x-scene.cx+i/16-.5,c.y-scene.cy+j/16-.5,c.h[17*j+i],...color);};
 for(let j=0;j<16;j++)for(let i=0;i<16;i++){
  vertex(i,j);vertex(i+1,j);vertex(i+1,j+1);
  vertex(i,j);vertex(i+1,j+1);vertex(i,j+1);
 }
}
if(!verts.length)throw Error('마른 지형이 없음');
const data=new Float32Array(verts),buffer=gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
state.uploads++;state.bytes=data.byteLength;state.vertices=data.length/6;
gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);
gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
const center=neighbors.get(scene.cx+':'+scene.cy);
const known=[0,0,center.h[144]];
if(center.kind!=='None'){
 const found=scene.chunks.find(c=>c.kind==='None');
 known.splice(0,3,found.x-scene.cx,found.y-scene.cy,found.h[144]);
}
const ink=overlay.getContext('2d');
function layout(){
 const d=Math.min(2,devicePixelRatio||1),w=Math.round(innerWidth*d),h=Math.round(innerHeight*d);
 for(const c of [canvas,overlay])if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
}
function frame(zoom,x,y){
 layout();
 const w=canvas.width,h=canvas.height,t=Math.max(16,Math.min(w*.49,h*.35)*zoom);
 gl.viewport(0,0,w,h);
 gl.clearColor(.12,.19,.16,1);gl.clear(gl.COLOR_BUFFER_BIT);
 gl.uniform2f(loc.viewport,w,h);gl.uniform2f(loc.pan,x,y);gl.uniform1f(loc.tile,t);
 gl.drawArrays(gl.TRIANGLES,0,state.vertices);state.draws++;
 const a=w*.5+(known[0]-x)*t,b=h*.51+(known[1]-y)*t*.77-(known[2]-.5)*t*1.30;
 ink.clearRect(0,0,w,h);
 ink.strokeStyle='#ffe8a6';ink.lineWidth=1.5;ink.beginPath();ink.arc(a,b,5,0,Math.PI*2);ink.stroke();
 state.samples.push({width:w,height:h,zoom,pan:[x,y],terrainPoint:known,screen:[a,b],css:[innerWidth,innerHeight],glError:gl.getError()});
 document.querySelector('#debug').value='실제 마른 지형만 표시 · 두 캔버스 · 지형 업로드 '+state.uploads+'회';
}
window.__drawG02Retained=frame;
state.info={version:gl.getParameter(gl.VERSION)};
frame(1.25,0,0);
