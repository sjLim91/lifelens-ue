// Passive probe only: calls original app methods; no fixture/core/camera/DOM mutations.
export async function installD05Probe(observedModules) {
  if (window.__d05) throw Error("probe already installed");
  const exactPaths=[
    "/src/render/field-observer-renderer.ts",
    "/src/render/field-asset-atlas.ts",
    "/src/state/observer-store.ts",
  ];
  if (!Array.isArray(observedModules) || observedModules.length!==exactPaths.length) {
    throw Error("No complete actual browser source response proof");
  }
  const modules=observedModules.map((row,i)=>{
    const u=new URL(row.url);
    if (u.origin!==location.origin || u.pathname!==exactPaths[i] || u.hash
        || row.path!==exactPaths[i] || row.status!==200 || row.resourceType!=="script"
        || !/^[0-9a-f]{64}$/.test(row.sha256) || !(row.bytes>0)) {
      throw Error("Refusing nonidentical Vite module observation: "+exactPaths[i]);
    }
    // Preserve the exact served URL, including its existing query. Stripping
    // a Vite cache key would create a different module object/prototype.
    return u.href;
  });
  const [{FieldObserverRenderer},{FieldSpriteAtlas},{observerStore}]=await Promise.all(modules.map(x=>import(x)));
  if(typeof FieldObserverRenderer?.prototype.draw!=="function" ||
     typeof FieldSpriteAtlas?.prototype.drawRigResident!=="function" ||
     typeof observerStore?.getSnapshot!=="function") throw Error("Unexpected observed product exports");
  let armed=null,snapshot=null,batch=null,atlasFrame=null,seq=0,pickSeq=0,picks=[],touches=[];
  const originalDraw=FieldObserverRenderer.prototype.draw;
  const originalPick=FieldObserverRenderer.prototype.pickResident;
  const rawDraw=CanvasRenderingContext2D.prototype.drawImage;
  const round=x=>Math.round(x*1e5)/1e5;
  const box=canvas=>{
    const b=canvas.getBoundingClientRect();
    return [b.left,b.top,b.width,b.height,canvas.width,canvas.height];
  };
  function bits(image,x,y,w,h){
    const probe=document.createElement("canvas");probe.width=w;probe.height=h;
    const ctx=probe.getContext("2d",{willReadFrequently:true});
    rawDraw.call(ctx,image,x,y,w,h,0,0,w,h);
    const pixels=ctx.getImageData(0,0,w,h).data;
    const out=new Uint8Array(Math.ceil(w*h/8));let count=0;
    for(let i=0;i<w*h;i++)if(pixels[i*4+3]>=96){out[i>>3]|=1<<(i&7);count++;}
    if(!count)throw Error("The actual actor draw had no opaque body pixel");
    return {w,h,count,mask:btoa(String.fromCharCode(...out))};
  }
  for(const method of ["drawRigResident","drawResidentFrame"]){
    const original=FieldSpriteAtlas.prototype[method];
    FieldSpriteAtlas.prototype[method]=function(...args){
      if(!batch)return original.apply(this,args);
      const ctx=args[0], m=ctx.getTransform();
      const e={method,sex:args[1]?"Female":"Male",pose:method==="drawRigResident"?args[4]:null,
        legacyFrame:method==="drawResidentFrame"?args[3]:null,origin:[round(m.e),round(m.f)],masks:[]};
      const parent=atlasFrame;atlasFrame=e;
      try{
        e.success=original.apply(this,args);
        if(e.success||e.masks.length)batch.push(e);
        return e.success;
      } finally {atlasFrame=parent;}
    };
  }
  CanvasRenderingContext2D.prototype.drawImage=function(...a) {
    const result=rawDraw.apply(this,a);
    if(!atlasFrame||!batch||this.canvas.id!=="worldCanvas")return result;
    const src=a[0], figure=src instanceof HTMLCanvasElement&&src.dataset.figureSource&&src.width===192&&src.height===224;
    // Ignore the procedural projected shadow (96×112, untagged).
    const sheet=src instanceof HTMLImageElement&&a.length===9;
    if(!figure&&!sheet)return result;
    const rect=figure?a.slice(1):a.slice(5);
    const clip=figure?[0,0,192,224]:a.slice(1,5);
    if(rect.length!==4||!clip.every(Number.isInteger))throw Error("Unrecognized drawing geometry");
    const m=this.getTransform();
    atlasFrame.masks.push({source:figure?"procedural-body":"asset-sheet",asset:sheet?new URL(src.currentSrc||src.src).pathname:null,
      dst:rect.map(round),transform:[m.a,m.b,m.c,m.d,m.e,m.f].map(round),
      ...bits(src,...clip)});
    return result;
  };
  FieldObserverRenderer.prototype.draw=function(options){
    if(armed===null||String(options.selectedResidentId)!==armed||!options.residentCloseup)return originalDraw.call(this,options);
    armed=null;batch=[];
    try {
      const result=originalDraw.call(this,options);
      snapshot={seq:++seq,minute:options.worldMinute,paused:options.paused,
        viewport:box(this.canvas),zoom:this.last?.view?.zoom,selected:options.selectedResidentId,
        markers:this.last?.markers?.map(({kind,id,x,y,radius,bodyHeight})=>({kind,id:String(id),x,y,radius,bodyHeight})),
        residents:options.residents.map(r=>({id:String(r.id),name:r.name,sex:r.sex,alive:r.alive,
          grid:[r.gridX,r.gridY],pose:r.presentation?.physicalGoal,phase:r.presentation?.phase})),
        bodies:batch};
      return result;
    }finally{batch=null;}
  };
  FieldObserverRenderer.prototype.pickResident=function(x,y){
    const result=originalPick.call(this,x,y);
    picks.push({serial:++pickSeq,x,y,result:result??null});
    if(picks.length>20)picks.shift();
    return result;
  };
  for(const type of ["pointerdown","pointerup"]) document.addEventListener(type,e=>{
    if(e.target?.id==="worldCanvas")touches.push({type,pointer:e.pointerType,trusted:e.isTrusted,x:e.clientX,y:e.clientY});
    if(touches.length>48)touches.shift();
  },{capture:true,passive:true});
  Object.defineProperty(window,"__d05",{value:{
    arm(id){armed=String(id);return seq;}, frame(){return snapshot;},
    read(){const state=observerStore.getSnapshot();return {resident:state.selectedResidentId??null,
      minute:state.world.minute,pickSeq,picks:picks.slice(-4),touches:touches.slice(-4)};}
  },configurable:false});
  return true;
}
