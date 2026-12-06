from pathlib import Path
root=Path('repo/web/src/render')
def edit(path,a,b):
 p=root/path
 s=p.read_text()
 assert s.count(a)==1,(path,a,s.count(a))
 p.write_text(s.replace(a,b))
p='field-g02-preview.ts'
edit(p,'smooth:boolean,tryResident=true,allowArray=true){','smooth:boolean,tryResident=true,allowArray=true,resolution=1){')
edit(p,'''  if(this.canvas.width<w)this.canvas.width=Math.ceil(w/128)*128;
  if(this.canvas.height<h)this.canvas.height=Math.ceil(h/128)*128;
  gl.viewport(0,this.canvas.height-h,w,h);
  gl.enable(gl.SCISSOR_TEST);gl.scissor(0,this.canvas.height-h,w,h);''','''  const cw=Math.ceil(w*resolution),ch=Math.ceil(h*resolution);
  if(this.canvas.width<cw)this.canvas.width=Math.ceil(cw/128)*128;
  if(this.canvas.height<ch)this.canvas.height=Math.ceil(ch/128)*128;
  gl.viewport(0,this.canvas.height-ch,cw,ch);
  gl.enable(gl.SCISSOR_TEST);gl.scissor(0,this.canvas.height-ch,cw,ch);''')
edit(p,' private readonly qaDryProtect=',''' private readonly qaMovingScale=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaMovingScale')==='1';
 private readonly qaMovingTargets=new Map<boolean,QaDryTriangleTarget>();
 private readonly qaDryProtect=''')
edit(p,'let ready=!!hit||(gpu?.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled)??false);','''let scaled=false;
  const low=.75,lw=Math.ceil(w*low),lh=Math.ceil(h*low);
  if(this.qaMovingScale&&!hit&&w*h>=138000&&lw*lh*4<=6*1024*1024&&performance.now()<(qaGlobal.__qaMovingUntil??0)){
    const wide=layer.canvas.width>layer.canvas.height;
    let target=this.qaMovingTargets.get(wide);
    if(!target){
      try{target=new QaDryTriangleTarget(4*1024*1024,true);this.qaMovingTargets.set(wide,target);}catch{}
    }
    if(target?.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled,true,true,low)){
      gpu=target;scaled=true;
      const probe=qaGlobal.__qaMovingStats;
      if(probe){probe.groups++;probe.logicalPixels+=w*h;probe.scaledPixels+=lw*lh;probe.physicalPixels+=gpu.canvas.width*gpu.canvas.height;}
    }
  }
  let ready=scaled||!!hit||(gpu?.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled)??false);''')
edit(p,'    layer.drawImage(snapshot??gpu.canvas,0,0,w,h,l,t,w,h);','    layer.drawImage(snapshot??gpu.canvas,0,0,scaled?lw:w,scaled?lh:h,l,t,w,h);')
edit(p,'    if(!hit&&key&&snapshot){','    if(!hit&&key&&snapshot&&!scaled){')
edit(p,'dispose(){this.qaProbation.clear();','dispose(){for(const t of this.qaMovingTargets.values())t.dispose();this.qaMovingTargets.clear();this.qaProbation.clear();')
p='field-terrain-compositor.ts'
edit(p,"  private projectedLayer?: {","""  private readonly qaMoveLayer=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaMovingScale')==='1';
  private projectedLayer?: {moving?:boolean;""")
edit(p,'    const previous=this.projectedLayer;','''    const previous=this.projectedLayer;
    const qMove=globalThis as any,moving=!!(this.qaMoveLayer&&performance.now()<(qMove.__qaMovingUntil??0));
    if(previous?.moving&&!moving&&qMove.__qaMovingStats)qMove.__qaMovingStats.originalRestores++;''')
edit(p,'if(!this.previewDirty&&previous?.key===key&&previous.chunks===terrain.chunks){','if(!this.previewDirty&&previous?.key===key&&previous.chunks===terrain.chunks&&!!previous.moving===moving){')
edit(p,'this.projectedLayer={canvas,key,chunks:terrain.chunks,count,view:{...view}};','this.projectedLayer={canvas,key,chunks:terrain.chunks,count,view:{...view},moving};')
