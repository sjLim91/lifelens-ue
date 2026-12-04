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
  private qaGeneration=0;
  private qaReady?:{bitmap:ImageBitmap,gen:number,submitted:number,workerMs:number};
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
    const state=window as unknown as {__qaSurfaceCosts?:number[];__qaQuietDistances?:number[];__qaWorkerEvents?:Array<{kind:string,ms:number,workerMs?:number}>};
    const events=state.__qaWorkerEvents??=[];
    const say=(kind:string,ms:number,workerMs?:number)=>{events.push({kind,ms,workerMs});if(events.length>300)events.shift();};
    const gen=this.qaGeneration,key=this.qaKey,ready=this.qaReady;
    try{
      if(ready&&ready.gen===gen){
        context.save();context.globalCompositeOperation='source-atop';
        context.drawImage(ready.bitmap,0,0);context.restore();ready.bitmap.close();this.qaReady=undefined;
        this.qaPainted=canvas;
        (state.__qaSurfaceCosts??=[]).push(performance.now()-now);
        (state.__qaQuietDistances??=[]).push(now-this.qaLastMove);
        say('commit',performance.now()-ready.submitted,ready.workerMs);
        return;
      }
      if(ready){ready.bitmap.close();this.qaReady=undefined;}
      const ok=(this.qaScreen??=new QAScreenGround()).request(canvas.width,canvas.height,this.triangles,terrain.chunks,result=>{
        if(result.error||!result.bitmap){this.qaDisabled=true;console.error('G02 정지 시점 worker 오류',result.error);return;}
        if(this.qaGeneration!==gen||this.qaKey!==key||this.qaPointers.size||performance.now()-this.qaLastMove<400){
          result.bitmap.close();say('drop',performance.now()-now,result.workerMs);return;
        }
        this.qaReady={bitmap:result.bitmap,gen,submitted:now,workerMs:result.workerMs??0};
        this.qaRedraw?.();
      });
      if(ok)say('submit',performance.now()-now);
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
put("    canvas.width=view.width;","""    this.qaPainted=undefined;this.qaGeneration++;
    this.qaReady?.bitmap.close();this.qaReady=undefined;
    canvas.width=view.width;""")
put("    this.projectedLayer={canvas,key,chunks:terrain.chunks,count,view:{...view}};","""    this.projectedLayer={canvas,key,chunks:terrain.chunks,count,view:{...view}};
    this.qaAddDetail(canvas,terrain);""")
put("  warm(onReady:()=>void){","""  warm(onReady:()=>void){
    if(this.qaCandidate)this.qaRedraw=onReady;""")
p.write_text(s)
