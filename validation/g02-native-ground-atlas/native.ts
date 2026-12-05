// QA only: synchronous same-frame B2 packing. No stale camera or product default.
type GPU={gl:WebGL2RenderingContext;canvas:HTMLCanvasElement|OffscreenCanvas};
type Slot={x:number;y:number;w:number;h:number;l:number;t:number};
type State={fast:number;fallback:number;groups:number;peakBytes:number;maxOps:number;fail:Record<string,number>;sample:number[][]};
const opts=new URLSearchParams(typeof location==='undefined'?'':location.search);
const states=['fillStyle','strokeStyle','direction','filter','font','fontKerning','globalAlpha','globalCompositeOperation','imageSmoothingEnabled','imageSmoothingQuality','letterSpacing','lineCap','lineDashOffset','lineJoin','lineWidth','miterLimit','shadowBlur','shadowColor','shadowOffsetX','shadowOffsetY','textAlign','textBaseline','wordSpacing'];
const nonpaint=new Set(['arc','arcTo','beginPath','bezierCurveTo','clip','closePath','ellipse','lineTo','moveTo','quadraticCurveTo','rect','resetTransform','restore','rotate','roundRect','save','scale','setLineDash','setTransform','transform','translate']);
const draw=new Set(['clearRect','fill','fillRect','fillText','stroke','strokeRect','strokeText']);
const observers=new Set(['createLinearGradient','createRadialGradient','createConicGradient','getContextAttributes','getLineDash','getTransform','isContextLost','isPointInPath','isPointInStroke','measureText']);
let take:((gpu:GPU,l:number,t:number,w:number,h:number)=>boolean)|undefined;
export function stageNativeTerrainGroup(gpu:GPU,l:number,t:number,w:number,h:number){
 return take?.(gpu,l,t,w,h)??false;
}
type Owned={texture:WebGLTexture;fb:WebGLFramebuffer;width:number;height:number};
const owned=new WeakMap<WebGL2RenderingContext,Owned>();
function resources(gl:WebGL2RenderingContext,width:number,height:number){
 const prev=owned.get(gl);
 if(prev&&prev.width===width&&prev.height===height)return prev;
 if(prev){gl.deleteTexture(prev.texture);gl.deleteFramebuffer(prev.fb);owned.delete(gl);}
 const texture=gl.createTexture(),fb=gl.createFramebuffer();
 if(!texture||!fb){if(texture)gl.deleteTexture(texture);if(fb)gl.deleteFramebuffer(fb);return;}
 gl.bindTexture(gl.TEXTURE_2D,texture);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,width,height);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
 gl.bindTexture(gl.TEXTURE_2D,null);
 gl.bindFramebuffer(gl.READ_FRAMEBUFFER,fb);
 gl.framebufferTexture2D(gl.READ_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
 const ok=gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE&&gl.getError()===gl.NO_ERROR;
 gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
 if(!ok){gl.deleteTexture(texture);gl.deleteFramebuffer(fb);return;}
 const result={texture,fb,width,height};owned.set(gl,result);return result;
}
export function nativeTerrainAtlas<T>(layer:CanvasRenderingContext2D,paint:(ctx:CanvasRenderingContext2D)=>T):T {
 if(opts.get('qaNativeTerrainAtlas')!=='1'||take)return paint(layer);
 const global=globalThis as any;
 const stats:State=global.__qaNativeTerrainAtlas??={fast:0,fallback:0,groups:0,peakBytes:0,maxOps:0,fail:{},sample:[]};
 const started=performance.now(),w0=layer.canvas.width,h0=layer.canvas.height;
 const cap=2048;
 if(w0>cap||h0>cap)return paint(layer);
 type Event={k:string;args:any[]} | {draw:Slot};
 const ops:Event[]=[],sources=new Set<ImageBitmap>();
 let bad='',depth=0,x=0,y=0,rowH=0,maxX=0,maxY=0,totalGroups=0,groupMs=0,snapshotMs=0;
 let g:GPU|undefined,a:Owned|undefined,atlas:ImageBitmap|undefined;
 const add=(e:Event)=>{if(ops.length<80000)ops.push(e);else bad||='command cap';};
 const restore=()=>{while(depth>0){layer.restore();depth--;}layer.restore();layer.beginPath();};
 layer.save();
 take=(gpu,l,t,w,h)=>{
  // Defer every native B2 draw in this frame and keep subsequent original 2D commands ordered.
  if(bad)return true;
  if(g&&g!==gpu){bad='GPU changed';return true;}
  if(![l,t,w,h].every(Number.isSafeInteger)||w<=0||h<=0||w>cap||h>cap||!(gpu.canvas instanceof OffscreenCanvas)){bad='target layout';return true;}
  if(x+w>cap){x=0;y+=rowH;rowH=0;}
  if(y+h>cap){bad='atlas budget';return true;}
  const time=performance.now(),gl=gpu.gl;
  if(!a){g=gpu;a=resources(gl,cap,cap);}
  if(!a){bad='atlas allocation';return true;}
  const slot={x,y,w,h,l,t};
  gl.bindTexture(gl.TEXTURE_2D,a.texture);
  gl.copyTexSubImage2D(gl.TEXTURE_2D,0,x,cap-y-h,0,gpu.canvas.height-h,w,h);
  gl.bindTexture(gl.TEXTURE_2D,null);
  if(gl.getError()!==gl.NO_ERROR){bad='atlas copy';return true;}
  add({draw:slot});x+=w;rowH=Math.max(rowH,h);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y+h);
  totalGroups++;groupMs+=performance.now()-time;
  return true;
 };
 const mirror=new Proxy(layer,{
  get(ctx,p){
   const k=String(p),value=(ctx as any)[k];
   if(typeof value!=='function')return value;
   return (...args:any[])=>{
    if(nonpaint.has(k)){
     if(k==='restore'){if(depth===0){bad='unbalanced restore';return;}depth--;}
     if(k==='save')depth++;
     add({k,args});return value.apply(ctx,args);
    }
    if(draw.has(k)){add({k,args});return;}
    if(k==='drawImage'){
     const src=args[0];
     if(src instanceof HTMLCanvasElement&&!global.__qaNativeTerrainImmutable?.has(src))bad||='mutable Canvas source';
     if(src instanceof OffscreenCanvas||src===ctx.canvas)bad||='mutable offscreen source';
     if(src instanceof ImageBitmap)sources.add(src);
     add({k,args});return;
    }
    if(observers.has(k))return value.apply(ctx,args);
    bad||='unhandled '+k;
   };
  },
  set(ctx,p,value){
   const k=String(p);if(!states.includes(k)){bad||='unhandled state '+k;return true;}
   (ctx as any)[k]=value;add({k:'set',args:[k,(ctx as any)[k]]});return true;
  }
 });
 let result:T;
 try{result=paint(mirror);}finally{take=undefined;restore();}
 const fail=(why:string)=>{
  stats.fallback++;stats.fail[why]=(stats.fail[why]??0)+1;
  return paint(layer);
 };
 if(bad)return fail(bad);
 if([...sources].some(v=>v.width<=0||v.height<=0))return fail('closed Bitmap source');
 const stagedGPU=g as GPU|undefined,stagedAtlas=a as Owned|undefined;
 if(totalGroups>0&&stagedGPU&&stagedAtlas){
  const gl=stagedGPU.gl,c=stagedGPU.canvas,oldW=c.width,oldH=c.height;
  // Preserve original inherited WebGL dimensions on the next app frame.
  try{
   c.width=maxX;c.height=maxY;
   gl.bindFramebuffer(gl.READ_FRAMEBUFFER,stagedAtlas.fb);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
   gl.disable(gl.SCISSOR_TEST);
   gl.blitFramebuffer(0,cap-maxY,maxX,cap,0,0,maxX,maxY,gl.COLOR_BUFFER_BIT,gl.NEAREST);
   gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
   if(gl.getError()!==gl.NO_ERROR)bad='atlas blit';
   else if(c instanceof OffscreenCanvas){const p=performance.now();atlas=c.transferToImageBitmap();snapshotMs=performance.now()-p;}
  }finally{gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);c.width=oldW;c.height=oldH;}
  if(!atlas)return fail(bad||'atlas snapshot');
 }
 const play=performance.now();
 try{
  for(const op of ops){
   if('draw'in op){const s=op.draw;layer.drawImage(atlas!,s.x,s.y,s.w,s.h,s.l,s.t,s.w,s.h);}
   else if(op.k==='set')(layer as any)[op.args[0]]=op.args[1];
   else (layer as any)[op.k](...op.args);
  }
 }finally{atlas?.close();}
 if(totalGroups){
  stats.fast++;stats.groups+=totalGroups;stats.peakBytes=Math.max(stats.peakBytes,maxX*maxY*4);stats.maxOps=Math.max(stats.maxOps,ops.length);
  if(stats.sample.length<4200)stats.sample.push([totalGroups,groupMs,snapshotMs,performance.now()-play,performance.now()-started,maxX*maxY*4]);
 }
 return result;
}
