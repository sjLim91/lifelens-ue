from pathlib import Path
def edit(path,a,b):
 p=Path('repo/web/src/render')/path
 s=p.read_text()
 assert s.count(a)==1,(path,a,s.count(a))
 p.write_text(s.replace(a,b))
worker='field-g02-worker-queue.ts'
edit(worker,'type Ready={w:number;h:number;', 'type Ready={x:number;y:number;w:number;h:number;')
edit(worker,'this.ready.set(j.key,{w:j.request.w,h:j.request.h,','this.ready.set(j.key,{x:j.request.originX,y:j.request.originY,w:j.request.w,h:j.request.h,')
edit(worker,' take(key:string){',''' qaDamage(){
  if(this.failed||this.busy||this.pending.length||!this.ready.size)return [];
  return Array.from(this.ready.values(),r=>[r.x,r.y,r.x+r.w,r.y+r.h] as const);
 }
 take(key:string){''')
preview='field-g02-preview.ts'
edit(preview,' beginFrame(){this.qaSelectedWorkerGroup=false;this.rendered.clear();',' qaDamage(){return this.pipe?.qaDamage()??[];}\n beginFrame(preserve=false){this.qaSelectedWorkerGroup=false;if(!preserve)this.rendered.clear();')
comp='field-terrain-compositor.ts'
edit(comp,'private readonly triangles:ProjectedTriangle[]=[];', 'private triangles:ProjectedTriangle[]=[];')
edit(comp,'  private projectedLayer?: {','''  private qaDamageTouched?:{get:(x:number,y:number)=>boolean};
  private readonly qaPartialDamage=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaPartialDamage')==='1';
  qaKeepDamageChunk(x:number,y:number){
    if(!this.qaDamageTouched)return true;
    const keep=this.qaDamageTouched.get(x,y),q=(globalThis as any).__qaDamageStats;
    if(q)q[keep?'kept':'skipped']++;
    return keep;
  }
  private qaPartialGround(canvas:HTMLCanvasElement,view:FieldView,draw:(target:CanvasRenderingContext2D)=>number){
    const damage=this.adaptive?.qaDamage()??[];
    if(!damage.length||!this.triangles.length)return false;
    const q=(globalThis as any).__qaDamageStats;
    if(q)q.eligible++;
    let left=view.width,top=view.height,right=0,bottom=0;
    for(const [x,y,r,b] of damage){
      left=Math.min(left,x-3);top=Math.min(top,y-3);right=Math.max(right,r+3);bottom=Math.max(bottom,b+3);
    }
    left=Math.max(0,Math.floor(left));top=Math.max(0,Math.floor(top));right=Math.min(view.width,Math.ceil(right));bottom=Math.min(view.height,Math.ceil(bottom));
    const area=(right-left)*(bottom-top);
    if(right<=left||bottom<=top||area>view.width*view.height*.40)return false;
    const layer=canvas.getContext('2d');
    if(!layer||!layer.getTransform().isIdentity)return false;
    const start=performance.now(),old=this.triangles;
    const bounds=new Map<string,[number,number,number,number]>();
    for(const f of old){
      const k=f.x+':'+f.y;
      let s=bounds.get(k);if(!s){s=[Infinity,Infinity,-Infinity,-Infinity];bounds.set(k,s);}
      for(const v of f.points){
        s[0]=Math.min(s[0],v.screen.x);s[1]=Math.min(s[1],v.screen.y);
        s[2]=Math.max(s[2],v.screen.x);s[3]=Math.max(s[3],v.screen.y);
      }
    }
    this.qaDamageTouched={get:(x,y)=>{
      const r=bounds.get(x+':'+y);
      return !r||!(r[2]+4<=left||r[0]-4>=right||r[3]+4<=top||r[1]-4>=bottom);
    }};
    this.triangles=[];
    this.adaptive?.beginFrame(true);
    const ready=performance.now();
    layer.save();layer.beginPath();layer.rect(left,top,right-left,bottom-top);layer.clip();
    try{
      layer.clearRect(left,top,right-left,bottom-top);
      draw(layer);
      this.adaptive?.qaFlushDryBatch();
      if(this.blendMixedEdges&&this.adaptive)paintMixedGroundUnderlay(layer,old,id=>this.adaptive!.hasRenderedChunk(id));
    }finally{layer.restore();this.triangles=old;this.qaDamageTouched=undefined;}
    if(q){q.selected++;q.paintedArea+=area;q.fullArea+=view.width*view.height;q.prepMs+=ready-start;q.paintMs+=performance.now()-ready;}
    return true;
  }
  private projectedLayer?: {''')
edit(comp,'    const previous=this.projectedLayer;', '''    const previous=this.projectedLayer;
    if(this.qaPartialDamage&&this.previewDirty&&previous?.key===key&&previous.chunks===terrain.chunks
        &&this.qaPartialGround(previous.canvas,view,draw)){
      this.previewDirty=false;
      ctx.drawImage(previous.canvas,0,0);
      return previous.count;
    }''')
edit('field-observer-renderer.ts','      if(!visible(center.x,center.y,tile*1.7))continue;\n      count++;','      if(!visible(center.x,center.y,tile*1.7)||terrainPainter?.qaKeepDamageChunk(chunk.x,chunk.y)===false)continue;\n      count++;')
