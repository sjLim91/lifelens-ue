from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def put(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
s="import {QAScreenGround} from './field-g02-qa-screen-ground';\n"+s
put("  private previewDirty=false;","""  private previewDirty=false;
  private readonly qaCandidate=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaquietground')==='1';
  private qaCanvas?:HTMLCanvasElement;
  private qaRedraw?:()=>void;
  private qaWake=0;
  private qaKey='';
  private qaLastMove=-Infinity;
  private readonly qaPointers=new Set<number>();
  private qaPainted?:HTMLCanvasElement;
  private qaScreen?:QAScreenGround;
  private qaDisabled=false;
  private qaWatch(canvas:HTMLCanvasElement){
    if(this.qaCanvas)return;
    this.qaCanvas=canvas;
    const mark=()=>{this.qaLastMove=performance.now();this.qa Schedule();};
    canvas.addEventListener('pointerdown',e=>{this.qaPointers.add(e.pointerId);mark();},{capture:true});
    canvas.addEventListener('pointermove',e=>{if(this.qaPointers.has(e.pointerId))mark();},{capture:true});
    canvas.addEventListener('wheel',mark,{capture:true,passive:true});
    const end=(e:PointerEvent)=>{if(this.qaPointers.delete(e.pointerId))mark();};
    window.addEventListener('pointerup',end,{capture:true});
    window.addEventListener('pointercancel',end,{capture:true});
    window.addEventListener('blur',()=>{this.qaPointers.clear();mark();});
  }
  private qa Schedule(){
    if(this.qaWake)window.clearTimeout(this.qaWake);
    this.qaWake=window.setTimeout(()=>{this.qaWake=0;this.qaRedraw?.();},450);
  }
  private qaAddDetail(canvas:HTMLCanvasElement,terrain:TerrainWindow){
    const now=performance.now();
    if(!this.qaCandidate||this.qaDisabled||this.projectedZoom<2.3||this.qaPointers.size||
       now-this.qaLastMove<400||this.qaPainted===canvas||!this.triangles.length)return;
    const context=canvas.getContext('2d');
    if(!context)return;
    try{
      (this.qaScreen??=new QAScreenGround()).paint(context,canvas.width,canvas.height,this.triangles,terrain.chunks);
      this.qaPainted=canvas;
      const state=window as unknown as {__qaSurfaceCosts?:number[];__qaQuietDistances?:number[]};
      (state.__qaSurfaceCosts??=[]).push(performance.now()-now);
      (state.__qaQuietDistances??=[]).push(now-this.qaLastMove);
    }catch(e){this.qaDisabled=true;console.error('G02 정지 시점 재질 시험 실패',e);}
  }""".replace("qa Schedule","qaSchedule"))
put("    this.projectedZoom=view.zoom;","""    this.projectedZoom=view.zoom;
    if(this.qaCandidate){
      this.qaWatch(ctx.canvas);
      if(key!==this.qaKey){
        this.qaKey=key;
        this.qaLastMove=performance.now();
        if(view.zoom>=2.3)this.qaSchedule();
      }
    }""")
put("      ctx.drawImage(previous.canvas,0,0);","""      this.qaAddDetail(previous.canvas,terrain);
      ctx.drawImage(previous.canvas,0,0);""")
put("    canvas.width=view.width;","""    this.qaPainted=undefined;
    canvas.width=view.width;""")
put("    this.projectedLayer={canvas,key,chunks:terrain.chunks,count,view:{...view}};","""    this.projectedLayer={canvas,key,chunks:terrain.chunks,count,view:{...view}};
    this.qaAddDetail(canvas,terrain);""")
put("  warm(onReady:()=>void){","""  warm(onReady:()=>void){
    if(this.qaCandidate)this.qaRedraw=onReady;""")
p.write_text(s)
