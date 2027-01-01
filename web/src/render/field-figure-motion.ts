import {cycleDistance,footfall,plant,walkFrames,type FootTrack} from './field-walk';
import {sampleGesture,startingDrop,type Gesture} from './field-figure-gesture';
import type { FieldActionPose } from './field-resident-presentation';
import type { LifeVisualStage } from './resident-life-presentation';

export type Point=[number,number];
export type FigureCondition={
  track?:FootTrack; gesture?:Gesture; cut?:number; worn?:boolean; fine?:boolean;
  belly?:number; unwell?:boolean; expression?:'smile'|'frown';
};
export type FigureState=FigureCondition & {
  pose:FieldActionPose; row:number; stage:LifeVisualStage; female:boolean;
  wrap:boolean; phase:number; gather?:number; carry?:boolean;
};
export const cycleFrames=(pose:FieldActionPose)=>
  pose==='restLow'?1:pose==='idle'||pose==='sleep'?16:pose==='walk'?walkFrames:28;

// Local lateral, forward and height axes. World translation belongs to Core.
// Ground travel is sampled separately from the articulated pose.
export function figureMotion(s:FigureState){
  const {pose:p,stage,phase}=s;
  const angle=s.row*Math.PI/4,cos=Math.cos(angle),sin=Math.sin(angle);
  const project=(u:number,v:number,h:number):Point=>[cos*u-sin*v,(sin*u+cos*v)*.32-h];
  const t=phase*Math.PI*2,wave=Math.sin(t),pulse=(1-Math.cos(t))/2;
  const walking=p==='walk',elder=stage==='Elderly',small=stage==='Child'||stage==='Toddler'||stage==='Baby';
  const distance=cycleDistance(stage);
  const track=walking?s.track:undefined;
  const footSin=track?Math.sin(track.angle):sin,footCos=track?Math.cos(track.angle):cos;
  const stride=walking?Math.sin(t-.16)*distance*(s.carry?.09:.26):0;
  const beat=walking?Math.cos(t)**2:0;
  const idle=p==='idle',reading=p==='readRecord',standing=idle||reading,low=p==='restLow',watch=p==='huntWatch';
  const picking=p==='gather',high=picking&&s.gather===0;
  const mining=picking&&s.gather===1;
  const key=s.gesture?sampleGesture(s.gesture,phase):undefined;
  const crouch=key?key[0]:low?19:p==='tend'?14+3*pulse:picking&&!high?11+4*pulse:p==='care'?7+3*pulse:watch?6:0;
  const lean=key?key[1]:picking&&!high?9+7*pulse:p==='tend'?12+5*pulse:p==='wash'?4+6*(1-pulse):
    p==='work'?6+6*pulse:p==='build'?3+7*pulse:p==='care'?8:p==='craft'?4:reading?6.5+.8*pulse:watch?6:
    p==='drink'?-2*pulse:walking?3:s.unwell?5:elder?3:0;
  const seat=36-crouch+(walking?beat*1.68-1.05:0)-(stage==='Toddler'?6:small?4:stage==='Teen'?1.5:0);
  const sway=key?(key[5]-key[2])*.095:walking?-1.48*Math.cos(t-.1):idle?1.17+.6*wave:0;
  const chest=seat+22-lean*lean*.021+(idle?.85*wave:0);
  const twist=key?(key[3]-key[6])*.18:walking?-2.1*Math.sin(t-.12):p==='build'?2*wave:0;
  const breadth=small?7.5:stage==='Teen'?8:s.female?8.4:10;
  const hip=project(sway,0,seat);
  const neck=project(sway,lean,chest);
  const nod=s.unwell&&idle?-1.6:p==='talk'||p==='teach'?1.3*Math.sin(t*2):reading?-3-.65*pulse:idle?.42*wave:0;
  const head=project(sway,lean*1.26,chest+9+nod);
  const baseDrop=s.gesture?startingDrop(s.gesture):crouch;
  function limb(side:number){
    const gait=walking?footfall(phase,side,distance):undefined;
    const lift=gait?.lift??0;
    const stance=side*((walking?3.35:4.6)+baseDrop*.14+(standing?1.45:0));
    const reach=(gait?.reach??0)*((track?.distance??distance)/distance)+(standing?side*2.7:0)-(baseDrop?baseDrop*.32:0);
    const foot=project(stance,reach,2+lift);
    const knee=project(stance+sway*.5,2+(standing&&side<0?2.6:0)+reach*.48+lift*1.1+crouch*.89,seat*.53+lift*.8);
    const rotation=walking?side*wave*1.55:0;
    const thigh=project(sway+side*4.4,rotation,seat);
    if(walking){
      // Two equal leg links. Bend the knee forward as the heel rises.
      const span=reach-rotation,rise=seat-2-lift;
      const length=Math.hypot(span,rise);
      const bend=Math.sqrt(Math.max(0,((seat-beat*1.68+.08)**2-length**2)/4));
      const forward=(reach+rotation)*.5+rise*bend/length;
      const height=(seat+2+lift)*.5+span*bend/length;
      // Feet follow the measured direction between the eight torso views.
      foot[0]=footCos*stance-footSin*reach;
      foot[1]=footSin*stance*.32+footCos*reach*.57-2-lift;
      if(track?.pivot){
        foot[1]+=lift;
        plant(track,side,foot);
        foot[1]-=lift;
      }
      const bendForward=forward-(reach+rotation)*.5;
      knee[0]=(thigh[0]+foot[0])*.5-footSin*bendForward;
      knee[1]=(sin*(sway+side*4.4)*.32+foot[1]+2+lift-footCos*reach*.57)*.5+footCos*forward*.57-height;
    }
    const shoulder=project(sway+side*breadth,lean+side*twist,chest-3);
    // Pose targets are local to the shoulder girdle, without inventory guesses.
    const main=side===-1;
    let u=breadth+1.9,v=-stride*side*.94+(idle?wave:0),h=-26+(walking?stride*stride*.038:0);
    switch(p){
      case 'idle': v=side<0?4+wave:-1;h+=side<0?2.6:0;break;
      case 'walk': if(s.carry){u=7;v=11;h=-14;}break;
      case 'gather':
        if(high){u=5;v=13+7*pulse;h=main?-10+14*pulse:-13;}
        else{u=main?4:9;v=main?7+pulse*3:-4;h=main?(mining?-9-15*pulse:-21-3*pulse):-17;}
        break;
      case 'tend':u=6+side*3*wave;v=7+side*6*wave;h=-22+side*2*wave;break;
      case 'build':u=4;v=main?11+8*pulse:15;h=main?6-23*pulse:-13;break;
      case 'craft':u=3;v=12+side*2*wave;h=main?-7-7*pulse:-14;break;
      case 'work':u=6;v=8+10*pulse;h=-9-9*pulse+side*wave*2;break;
      case 'drink':u=2.4;v=12-4*pulse;h=-12+17*pulse;break;
      case 'eat':u=main?2:5;v=main?12-5*pulse:10;h=main?-13+17*pulse:-13;break;
      case 'wash':u=4;v=9-2*pulse;h=-15+22*pulse+side*1.5*wave;break;
      case 'talk':u=main?13:9;v=main?6+9*pulse:5;h=main?-19+15*pulse:-22+3*wave;break;
      case 'teach':u=main?12:6;v=main?17:10;h=main?-7+18*pulse:-12;break;
      case 'care':u=5;v=14+3*pulse;h=-14+side*3*wave;break;
      case 'readRecord':u=main?6.5:7.5;v=main?9+.8*pulse:6;h=main?-13-.8*pulse:-17;break;
      case 'huntWatch':case 'restLow':u=7;v=9;h=-21;break;
    }
    if(key){
      const i=main?2:5;
      u=key[i];v=key[i+1];h=key[i+2];
    }
    const hand=project(sway+side*u,lean+v,chest+h);
    if(picking&&!high&&main){
      // Complete a ground reach at the projected contact point, including the
      // foreshortened front/back views. Do not extend the feet towards it.
      hand[1]+=pulse*(project(sway+side*u,lean+v,2)[1]-hand[1]);
    }
    const fold=Math.max(0,1-(v*v+(h+3)**2+(u-breadth)**2)/570);
    const elbow=project(sway+side*((u+breadth)*.5+1.25+fold*4),lean+(v+side*twist)*.5-3-fold*3,
      chest+(h-3)*.5-1-fold*8);
    return {side,foot,footSin,footCos,knee,thigh,shoulder,elbow,hand,lift,pitch:gait?.pitch??0};
  }
  const near=limb(sin<0?-1:1),far=limb(-near.side);
  return {head,neck,hip,near,far,sin,cos,small,elder,lean,beat,breadth,wave};
}
