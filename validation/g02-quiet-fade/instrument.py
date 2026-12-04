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
  private qaBase?:HTMLCanvasElement;
  private qaFade?:{bitmap:ImageBitmap,gen:number,t0:number,submitted:number,workerMs:number};
  private qaAnimation=0;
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
    if(!this.qaCandidate||this.qaDisabled||this.projectedZoom<2.3||!this.triangles.length)return;
    const context=canvas.getContext('2d');
    if(!context)return;
    const state=window as unknown as {
      __qaSurfaceCosts?:number[];__qaQuietDistances?:number[];__qaWorkerEvents?:Array<{kind:string,ms:number,workerMs?:number}>;
      __qaFadeTrace?:Array<{g:number,a:number,elapsed:number,paintMs:number,quiet:number}>;
    };
    const events=state.__qaWorkerEvents??=[];
    const say=(kind:string,ms:number,workerMs?:number)=>{events.push({kind,ms,workerMs});if(events.length>300)events.shift();};
    const schedule=()=>{
      if(!this.qaAnimation)this.qaAnimation=requestAnimationFrame(()=>{this.qaAnimation=0;this.qaRedraw?.();});
    };
    const gen=this.qaGeneration,key=this.qaKey;
    const blocked=this.qaPointers.size>0||now-this.qaLastMove<400;
    if(this.qaFade&&this.qaFade.gen===gen&&this.qaBase){
      const f=this.qaFade;
      const progress=Math.max(0,Math.min(1,(now-f.t0)/240));
      const a=progress*progress*(3-2*progress);
      context.save();
      context.globalCompositeOperation='copy';context.drawImage(this.qaBase,0,0);
      if(!blocked){
        context.globalCompositeOperation='source-atop';context.globalAlpha=a;
        context.drawImage(f.bitmap,0,0);
      }
      context.restore();
      if(blocked){
        f.bitmap.close();this.qaFade=undefined;say('interrupted',now-f.t0,f.workerMs);return;
      }
      const trace=state.__qaFadeTrace??=[];
      trace.push({g:gen,a,elapsed:now-f.t0,paintMs:performance.now()-now,quiet:now-this.qaLastMove});
      if(trace.length>3000)trace.shift();
      if(progress<1){schedule();return;}
      f.bitmap.close();this.qaFade=undefined;this.qaPainted=canvas;
      (state.__qaSurfaceCosts??=[]).push(performance.now()-now);
      (state.__qaQuietDistances??=[]).push(now-this.qaLastMove);
      say('commit',performance.now()-f.submitted,f.workerMs);
      return;
    }
    if(blocked||this.qaPainted===canvas)return;
    const ready=this.qaReady;
    try {
      if(ready&&ready.gen===gen){
        const base=this.qaBase??=document.createElement('canvas');
        if(base.width!==canvas.width||base.height!==canvas.height){base.width=canvas.width;base.height=canvas.height;}
        const backup=base.getContext('2d');
        if(!backup){ready.bitmap.close();this.qaReady=undefined;return;}
        backup.globalCompositeOperation='copy';backup.drawImage(canvas,0,0);
        this.qaReady=undefined;
        this.qaFade={...ready,t0:performance.now()};
        schedule();return;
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
    this.qaFade?.bitmap.close();this.qaFade=undefined;
    canvas.width=view.width;""")
put("    this.projectedLayer={canvas,key,chunks:terrain.chunks,count,view:{...view}};","""    this.projectedLayer={canvas,key,chunks:terrain.chunks,count,view:{...view}};
    this.qaAddDetail(canvas,terrain);""")
put("  warm(onReady:()=>void){","""  warm(onReady:()=>void){
    if(this.qaCandidate)this.qaRedraw=onReady;""")
p.write_text(s)
