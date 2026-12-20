import type { LifeVisualStage } from './resident-life-presentation';

export const walkFrames=32;
export const cycleDistance=(stage?:LifeVisualStage)=>
  stage==='Elderly'?30:stage==='Child'||stage==='Toddler'?34:40;

type Point={x:number;y:number};
type Heading={angle:number;distance:number};
export type FootTrack=Heading & {pivot?:{previous:Heading;phase:number;advance:number;weight:number}};
export type Crossing={from:Point;start:number;cycles:number;duration:number;
  track:FootTrack;previous?:Heading};

// Distance is in the local axes of the projected rig. Speed up the rhythm
// and lengthen the reach together, bounded even at maximum magnification.
export function stridePlan(dx:number,dy:number,duration:number,stage:LifeVisualStage){
  const length=Math.hypot(dx,dy),base=cycleDistance(stage);
  const distance=Math.min(base*1.45,Math.max(base,length*470/duration));
  return {duration,cycles:Math.min(length/distance,duration/380),
    track:{angle:Math.atan2(-dx,dy),distance}};
}

function pivot(path:Crossing,elapsed:number,advance:number):FootTrack{
  const {previous,track}=path;
  if(!previous||elapsed>=path.duration||advance>=.76
    ||(previous.angle===track.angle&&previous.distance===track.distance))return track;
  const u=Math.min(1,Math.max(0,(elapsed/path.duration-.55)/.45));
  return {...track,pivot:{previous:{angle:previous.angle,distance:previous.distance},
    phase:Math.floor(path.start*walkFrames)/walkFrames,advance,weight:1-u*u*(3-2*u)}};
}

// During a turn keep a loaded sole at its former world point. Release it
// with the swing, limiting extension if the new path doubles back.
export function plant(track:FootTrack,side:number,foot:[number,number]){
  const turn=track.pivot;
  if(!turn)return;
  const {previous,advance}=turn;
  const t=footfall(turn.phase,side,previous.distance);
  const sn=Math.sin(previous.angle),cs=Math.cos(previous.angle);
  const sin=Math.sin(track.angle),cos=Math.cos(track.angle);
  const x=cs*side*3.35-sn*(t.reach+2)+sin*(advance*track.distance+2);
  const y=sn*side*3.35*.32+cs*(t.reach*.57+.74)-cos*(advance*track.distance*.57+.74)-2;
  const extent=Math.max(1,Math.hypot(x/17,(y+2)/10));
  const local=(turn.phase+(side===1?0:.5))%1;
  const release=t.lift>0?Math.min(.22,(1.22-local)%1):.78-local+.20;
  const mix=turn.weight*Math.min(1,Math.max(0,(release-advance)/Math.min(.20,release)));
  foot[0]+=(x/extent-foot[0])*mix;
  foot[1]+=((y+2)/extent-2-foot[1])*mix;
}

// Only join already observed positions. A new sample can arrive slightly
// early, so resume from the pose actually displayed at the handoff.
export function travel(path:Crossing,to:Point,elapsed:number){
  const u=Math.min(1,Math.max(0,elapsed/path.duration));
  return {
    track:pivot(path,elapsed,path.cycles*u),
    ground:{x:path.from.x+(to.x-path.from.x)*u,y:path.from.y+(to.y-path.from.y)*u},
    step:(path.start+path.cycles*u)%1,
  };
}

// Mid-swing is zero. Both soles support weight briefly around each
// handoff. In stance the ankle retreats at exactly the ground speed.
// The cubic swing matches stance velocity at toe-off and heel strike.
export function footfall(phase:number,side:number,distance:number){
  const t=(phase+(side===1?.5:1))%1-.5;
  const u=Math.min(1,Math.max(0,(t+.22)/.44));
  const arc=16*u*u*(1-u)*(1-u);
  const reach=distance*(u*u*(3-2*u)-.5-t);
  const lift=arc*(1.14-.38*u)*distance*.16;
  const pitch=arc*(.91-1.48*u);
  return {reach,lift,pitch};
}
