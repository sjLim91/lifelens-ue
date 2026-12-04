/** Presentation-only sequence. The caller still chooses and renders the real Core pose. */
export type FieldWakeFacing='S'|'SW'|'W'|'NW'|'N'|'NE'|'E'|'SE';
export type FieldWakeObservation={
 id:string;x:number;y:number;nowMs:number;pose:'sleep'|'idle'|'other';adult:boolean;
 facing:FieldWakeFacing;atlasReady:boolean;
};
export type FieldWakePicture={column:number;row:number;phase:number;scale:number};
const sequenceMs=430, heading=['S','SW','W','NW','N','NE','E','SE'] as const;
const sleepSides=[1,1,2,2,5,5,6,6] as const;
const epsilon=.025;
type Held={
 seen:FieldWakeObservation;
 playing?:{start:number;x:number;y:number;row:number};
};
export class FieldWakeSequence {
 private readonly observations=new Map<string,Held>();
 get size():number{return this.observations.size;}
 reset():void{this.observations.clear();}
 retain(ids:ReadonlySet<string>):void{
  for(const key of this.observations.keys())if(!ids.has(key))this.observations.delete(key);
 }
 frame(sample:FieldWakeObservation):FieldWakePicture|null{
  const prev=this.observations.get(sample.id);
  if(!sample.id||!sample.adult||![sample.x,sample.y,sample.nowMs].every(Number.isFinite)||!heading.includes(sample.facing)){
    this.observations.delete(sample.id);return null;
  }
  const prior=prev?.seen;
  const elapsed=prior?sample.nowMs-prior.nowMs:Number.POSITIVE_INFINITY;
  const stable=!!prior&&elapsed>=0&&elapsed<=550&&Math.hypot(sample.x-prior.x,sample.y-prior.y)<=epsilon;
  let playing=stable?prev?.playing:undefined;
  if(sample.pose!=='sleep'||!sample.atlasReady||playing&&Math.hypot(sample.x-playing.x,sample.y-playing.y)>epsilon)playing=undefined;
  if(sample.pose==='sleep'&&sample.atlasReady&&stable&&prior?.pose==='idle'){
    playing={start:sample.nowMs,row:sleepSides[heading.indexOf(sample.facing)],x:sample.x,y:sample.y};
  }
  if(playing&&sample.nowMs-playing.start>=sequenceMs)playing=undefined;
  this.observations.set(sample.id,{seen:{...sample},playing});
  if(!playing)return null;
  const phase=Math.max(0,(sample.nowMs-playing.start)/sequenceMs);
  // Frames 0..7 are the actual discrete native stand-to-sleep sequence.
  // Frame 8 is the settled actual sleeping endpoint; 9 is a later reference only.
  const column=Math.min(8,Math.floor(phase*9));
  const v=Math.max(0,Math.min(1,(1-phase-.18)/.77));
  // The normalized lying atlas uses half=1.6 while standing uses 1.13.
  // Blend camera scale about the existing feet pin, never translate world data.
  return {column,row:playing.row,phase,scale:1+(1.60/1.13-1)*v*v*(3-2*v)};
 }
}
