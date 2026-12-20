import type { LifeVisualStage } from './resident-life-presentation';

export const cycleDistance=(stage?:LifeVisualStage)=>
  stage==='Elderly'?30:stage==='Child'||stage==='Toddler'?34:40;

type Point={x:number;y:number};
export type Crossing={from:Point;start:number;cycles:number;duration:number};

// Only join already observed positions. A new sample can arrive slightly
// early, so resume from the pose actually displayed at the handoff.
export function travel(path:Crossing,to:Point,elapsed:number){
  const u=Math.min(1,Math.max(0,elapsed/path.duration));
  return {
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
