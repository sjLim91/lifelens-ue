import type {TerrainWindow} from '../runtime/core-types';
import {FieldGroundDetailQueue,type DetailTriangle} from './field-ground-detail-queue';

export function fieldGroundDetailEnabled(search:string):boolean{
  return new URLSearchParams(search).get('g02ground')==='detail';
}

type Result={generation:number;bitmap:ImageBitmap};
type Fade=Result&{started:number};
type Metrics={submitted:number;stale:number;painted:number;failed:boolean;steps:Array<{generation:number,opacity:number}>};

export class FieldGroundDetail {
  private listening?:AbortController;
  private screen?:HTMLCanvasElement;
  private redraw?:()=>void;
  private idleTimer:number|undefined;
  private frame:number|undefined;
  private readonly pointers=new Set<number>();
  private key='';
  private zoom=0;
  private generation=0;
  private lastMove=-Infinity;
  private disposed=false;
  private failed=false;
  private painted=false;
  private base?:HTMLCanvasElement;
  private ready?:Result;
  private fade?:Fade;
  private queue?:FieldGroundDetailQueue;
  private readonly trace:Metrics={submitted:0,stale:0,painted:0,failed:false,steps:[]};

  setRedraw(callback:()=>void):void{this.redraw=callback;}
  metrics():Metrics{return {...this.trace,steps:this.trace.steps.slice()};}

  observe(canvas:HTMLCanvasElement,key:string,zoom:number):void{
    if(this.disposed||this.failed)return;
    if(this.screen!==canvas){
      this.listening?.abort();
      const ac=new AbortController(), options={capture:true,signal:ac.signal} as const;
      const view=canvas.ownerDocument.defaultView;
      this.listening=ac;this.screen=canvas;this.pointers.clear();
      const changed=()=>this.markMove();
      canvas.addEventListener('pointerdown',e=>{this.pointers.add(e.pointerId);changed();},options);
      canvas.addEventListener('pointermove',e=>{if(this.pointers.has(e.pointerId))changed();},options);
      canvas.addEventListener('wheel',changed,{...options,passive:true});
      const end=(e:PointerEvent)=>{if(this.pointers.delete(e.pointerId))changed();};
      view?.addEventListener('pointerup',end,options);
      view?.addEventListener('pointercancel',end,options);
      view?.addEventListener('blur',()=>{this.pointers.clear();changed();},options);
    }
    this.zoom=zoom;
    if(key!==this.key){
      this.key=key;
      this.markMove();
    }
  }

  resetFrame():void{
    this.generation++;this.painted=false;
    this.ready?.bitmap.close();this.ready=undefined;
    this.fade?.bitmap.close();this.fade=undefined;
    if(this.frame!==undefined)cancelAnimationFrame(this.frame);
    this.frame=undefined;
  }

  paint(canvas:HTMLCanvasElement,terrain:TerrainWindow,triangles:readonly DetailTriangle[]):void{
    if(this.disposed||this.failed||this.zoom<2.3||!triangles.length)return;
    const now=performance.now(),ctx=canvas.getContext('2d');
    if(!ctx)return;
    const abandoned=this.pointers.size>0||now-this.lastMove<400;
    const generation=this.generation;
    if(this.fade&&this.fade.generation===generation&&this.base){
      const fade=this.fade;
      const t=Math.max(0,Math.min(1,(now-fade.started)/240));
      const opacity=t*t*(3-2*t);
      ctx.save();
      ctx.globalCompositeOperation='copy';ctx.drawImage(this.base,0,0);
      if(!abandoned){
        ctx.globalCompositeOperation='source-atop';ctx.globalAlpha=opacity;
        ctx.drawImage(fade.bitmap,0,0);
      }
      ctx.restore();
      if(!abandoned){
        this.trace.steps.push({generation,opacity});
        if(this.trace.steps.length>2048)this.trace.steps.shift();
        if(t<1){this.nextFrame();return;}
        this.painted=true;this.trace.painted++;
      }
      fade.bitmap.close();this.fade=undefined;return;
    }
    if(abandoned||this.painted)return;
    const ready=this.ready;
    try{
      if(ready&&ready.generation===generation){
        const base=this.base??=canvas.ownerDocument.createElement('canvas');
        if(base.width!==canvas.width||base.height!==canvas.height){base.width=canvas.width;base.height=canvas.height;}
        const backup=base.getContext('2d');
        if(!backup){this.stopAfterError();return;}
        backup.globalCompositeOperation='copy';backup.drawImage(canvas,0,0);
        this.ready=undefined;
        this.fade={...ready,started:now};
        this.nextFrame();return;
      }
      if(ready){ready.bitmap.close();this.ready=undefined;}
      const key=this.key;
      const accepted=(this.queue??=new FieldGroundDetailQueue()).request(
        canvas.width,canvas.height,triangles,terrain.chunks,result=>{
          if(result.error||!result.bitmap){this.stopAfterError();return;}
          if(this.disposed||this.failed||this.generation!==generation||this.key!==key||
              this.pointers.size||performance.now()-this.lastMove<400){
            result.bitmap.close();this.trace.stale++;return;
          }
          this.ready={generation,bitmap:result.bitmap};
          this.redraw?.();
        });
      if(accepted)this.trace.submitted++;
    }catch{this.stopAfterError();}
  }

  dispose():void{
    if(this.disposed)return;
    this.disposed=true;this.listening?.abort();this.listening=undefined;
    this.pointers.clear();this.redraw=undefined;this.screen=undefined;
    if(this.idleTimer!==undefined)clearTimeout(this.idleTimer);
    this.idleTimer=undefined;
    this.resetFrame();this.queue?.dispose();this.queue=undefined;this.base=undefined;
  }

  private markMove():void{
    if(this.disposed||this.failed)return;
    this.lastMove=performance.now();
    if(this.idleTimer!==undefined)clearTimeout(this.idleTimer);
    this.idleTimer=undefined;
    if(this.zoom>=2.3)this.idleTimer=window.setTimeout(()=>{
      this.idleTimer=undefined;this.redraw?.();
    },450);
  }

  private nextFrame():void{
    if(this.frame===undefined)this.frame=requestAnimationFrame(()=>{
      this.frame=undefined;this.redraw?.();
    });
  }

  private stopAfterError():void{
    this.failed=true;this.trace.failed=true;
    this.resetFrame();this.queue?.dispose();this.queue=undefined;
    this.nextFrame();
  }
}
