// Shared visual state for actual adult sleep edges. No simulated state is produced here.
export const directions=['S','SW','W','NW','N','NE','E','SE'] as const;
export type Direction=typeof directions[number];
export type RestPose='sleep'|'idle'|'other';
export type RestMotion='lay'|'wake';
export type RestInput={id:string;generation:number;now:number;x:number;y:number;pose:RestPose;adult:boolean;
 facing:Direction;layReady:boolean;wakeReady:boolean};
export type RestPicture={kind:RestMotion;row:number;column:number;phase:number;scale:number};
type Active={kind:RestMotion;start:number;x:number;y:number;row:number;generation:number};
type Memory={seen:RestInput;active?:Active};
export const sleepRows=[1,1,2,2,5,5,6,6] as const;
const span=430,delta=.025;
export class FieldRestSequence {
 private readonly bakedYaw:boolean;
 constructor(bakedYaw=false){this.bakedYaw=bakedYaw;}
 private readonly history=new Map<string,Memory>();
 get size(){return this.history.size;}
 reset(){this.history.clear();}
 retain(ids:ReadonlySet<string>){for(const id of this.history.keys())if(!ids.has(id))this.history.delete(id);}
 frame(input:RestInput):RestPicture|null{
   const i=directions.indexOf(input.facing);
   if(!input.id||!input.adult||i<0||![input.generation,input.now,input.x,input.y].every(Number.isFinite)){
     this.history.delete(input.id);return null;
   }
   const record=this.history.get(input.id), prior=record?.seen, dt=prior?input.now-prior.now:Infinity;
   const steady=!!prior&&prior.generation===input.generation&&dt>=0&&dt<=550&&
      Math.hypot(input.x-prior.x,input.y-prior.y)<=delta;
   const ready=(motion:RestMotion)=>motion==='lay'?input.layReady:input.wakeReady;
   const end=(motion:RestMotion)=>motion==='lay'?'sleep':'idle';
   let active=steady?record?.active:undefined;
   const hadActive=!!active;
   if(active&&(!ready(active.kind)||active.generation!==input.generation||input.pose!==end(active.kind)||
      input.now-active.start>=span||Math.hypot(input.x-active.x,input.y-active.y)>delta))active=undefined;
   if(!hadActive&&steady){
     const kind:RestMotion|undefined=prior.pose==='idle'&&input.pose==='sleep'?'lay':
       prior.pose==='sleep'&&input.pose==='idle'?'wake':undefined;
     // A dedicated heading row already blends to its matching nearest sleep side.
     // If the real pose changes heading at the edge, the basic atlas remains authoritative.
     if(kind&&ready(kind)&&(!this.bakedYaw||prior.facing===input.facing))active={kind,start:input.now,
       row:this.bakedYaw?i:sleepRows[kind==='lay'?i:directions.indexOf(prior.facing)],x:input.x,y:input.y,generation:input.generation};
   }
   this.history.set(input.id,{seen:{...input},active});
   if(!active)return null;
   const phase=(input.now-active.start)/span,column=Math.min(8,Math.floor(phase*9));
   const t=active.kind==='lay'?1-phase:phase,v=Math.max(0,Math.min(1,(t-.18)/.77));
   return {kind:active.kind,phase,column,row:active.row,scale:1+(1.60/1.13-1)*v*v*(3-2*v)};
 }
}

