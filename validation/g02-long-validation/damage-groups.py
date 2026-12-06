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
edit(preview,' stats={calls:',' qaDamage(){return this.pipe?.qaDamage()??[];}\n qaPreserveBeginFrame(){const prior=[...this.rendered];this.beginFrame();for(const id of prior)this.rendered.add(id);}\n stats={calls:')
comp='field-terrain-compositor.ts'
edit(comp,'private readonly triangles:ProjectedTriangle[]=[];', 'private triangles:ProjectedTriangle[]=[];')
edit(comp,'  private projectedLayer?: {','''  private readonly qaPartialDamage=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaPartialDamage')==='1';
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
    this.triangles=[];
    this.adaptive?.qaPreserveBeginFrame();
    const ready=performance.now();
    const shared=globalThis as any;\n    shared.__qaClipGround={layer,left,top,right,bottom};\n    layer.save();layer.beginPath();layer.rect(left,top,right-left,bottom-top);layer.clip();
    try{
      layer.clearRect(left,top,right-left,bottom-top);
      draw(layer);
      this.adaptive?.qaFlushDryBatch();
      if(this.blendMixedEdges&&this.adaptive)paintMixedGroundUnderlay(layer,old,id=>this.adaptive!.hasRenderedChunk(id));
    }finally{layer.restore();this.triangles=old;shared.__qaClipGround=undefined;}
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

edit(preview,'  const {layer,l,t,r,b,pieces}=group,w=r-l,h=b-t,st=this.qaCoverage;', '''  const {layer,l,t,r,b,pieces}=group,w=r-l,h=b-t,st=this.qaCoverage;
  const shared=globalThis as any, clip=shared.__qaClipGround;
  if(clip?.layer===layer){
    const q=shared.__qaDamageStats;
    if(r<=clip.left||l>=clip.right||b<=clip.top||t>=clip.bottom){if(q)q.groupSkipped++;return;}
    if(q)q.groupPainted++;
  }''')
