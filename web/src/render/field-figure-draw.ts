import { brushes, portrait, shade } from './field-figure-paint';
import { wardrobe } from './field-figure-costume';
import { figureMotion, type FigureState, type Point } from './field-figure-motion';
import type { RigTones } from './field-rig-detail';

export function drawFigure(c:CanvasRenderingContext2D,t:RigTones,s:FigureState){
  const b=brushes(c),{oval,segment,glow,path}=b;
  const {hip,neck,head,near,far,cos,sin,small,elder,lean,wave}=figureMotion(s);
  const {tunic,hem,sleeve}=wardrobe(b,t,s);
  const skin=t.skin,shadow=t.skinShadow??t.skin;
  const hand=(at:Point,angle=0)=>{
    c.save();c.translate(...at);c.rotate(angle);
    oval(0,0,2.45,3.22,glow(-1,-1,4,shade(skin,1.2),skin,shadow,shade(skin,.48)));
    oval(-1.88,-.6,1.15,1.87,skin,.29);
    path('M-.9 2.6 L-.9 1 M.4 2.8 L.4 1.3',undefined,'#6137256b',.34);
    c.restore();
  };
  c.lineJoin='round';c.lineCap='round';
  if(s.stage==='Baby'&&s.pose!=='sleep'){
    // Awake infants are seated. Passive changes in grid position never
    // animate a standing or walking cycle.
    const seated:Point=[0,-12],collar:Point=[0,-32+wave*.45];
    const back=cos<-.01;
    for(const side of [-1,1]){
      const toe:Point=[side*10-sin*7,-4+side*sin*2];
      segment(seated,toe,5,3,skin);oval(...toe,3.5,3,skin);
    }
    tunic(collar,seated,sin,!back);hem(seated,sin,0,4);
    for(const side of [-1,1]){
      const arm:Point=[8*side,-29],wrist:Point=[10*side-sin*5,-12+wave*side];
      segment(arm,wrist,3.35,2.18,skin);sleeve(arm,wrist);hand(wrist);
    }
    c.save();c.translate(0,-40+wave*.45);c.scale(1.42,1.42);
    portrait(b,t,s.row,false,true,s.female,false,false,s.expression);c.restore();
    return;
  }
  if(s.pose==='sleep'){
    // Maintain the sleeping selection footprint. Infants never perform an
    // independent adult stride; a quiet, fully clothed curled pose instead.
    const infant=s.stage==='Baby';
    const rise=wave*.48;
    c.save();c.scale(s.row<4?1:-1,1);
    if(infant)c.scale(.76,1);
    oval(0,-1,33,4,'#271c1740');
    segment([7,-10],[22,-4],5,4,shadow);
    segment([22,-4],[33,-5],3.9,2.7,skin);
    oval(34,-5,4,2.4,shadow);
    segment([5,-10],[19,-12],5,3.8,skin);
    segment([19,-12],[32,-7],4,2.45,skin);
    oval(33,-7,4,2.5,skin);
    const waist:Point=[4,-10];
    tunic([-16,-10+rise],waist,.45,true);
    c.save();c.translate(...waist);c.rotate(-Math.PI/2);hem([0,0],.48,0,0);c.restore();
    c.save();c.translate(-23,-10);c.rotate(-1.15);if(infant)c.scale(1.3,1.3);
    portrait(b,t,1,elder,small,s.female,true,false);c.restore();
    segment([-13,-13+rise],[-7,-5],3.7,2.8,skin);
    sleeve([-13,-13+rise],[-7,-5]);segment([-7,-5],[-18,-3],2.85,1.9,skin);hand([-18,-3]);
    c.restore();return;
  }
  function leg(l:typeof near){
    const {foot,knee,thigh,footSin:sin,footCos:cos}=l;
    const footX=foot[0]-sin*2+l.side*.56,footY=foot[1]+cos*.74;
    segment(thigh,knee,4.8,3.38,shadow,1.17);
    segment(knee,foot,3.03,1.66,skin,1.92);
    oval(knee[0],knee[1]-.5,2.41,1.8,glow(knee[0]-.9,knee[1]-1,4,shade(skin,1.12),skin,shadow));
    c.save();c.translate(...foot);c.rotate(-sin*l.pitch);c.translate(-foot[0],-foot[1]);
    oval(footX,footY,2.75+Math.abs(sin)*2.67,2.17,
      glow(footX-.55,footY-1.4,5,skin,shadow,shade(skin,.48)),0);
    for(let i=-1;i<=1;i++)oval(footX+i*.97*cos-sin*2.9,footY+1.12*cos,.54,.65,skin);
    oval(footX,footY+1.73,2.8+Math.abs(sin)*2,.68,'#36211757');
    c.restore();
  }
  function upperArm(l:typeof near){
    const {shoulder,elbow}=l;
    segment(shoulder,elbow,3.16,2.34,skin,.8);
    sleeve(shoulder,elbow);
  }
  function forearm(l:typeof near){
    const {elbow,hand:wrist}=l;
    segment(elbow,wrist,2.45,1.54,skin,1.03);
    hand(wrist,Math.atan2(elbow[0]-wrist[0],wrist[1]-elbow[1]));
  }
  function arm(l:typeof near){upperArm(l);forearm(l);}
  const front=cos>.01,profile=Math.abs(cos)<.01;
  const behind=(!front&&!(profile&&s.gesture==='pottery'))||s.pose==='idle'||s.pose==='walk'&&!s.carry;
  const rear=cos<-.9&&s.pose!=='walk'&&s.pose!=='idle';
  if(rear)arm(near);
  if(behind)arm(far);
  const legs=[far,near].sort((a,b)=>a.foot[1]+a.lift-b.foot[1]-b.lift);
  legs.forEach(leg);
  segment(neck,head,4.1,3.8,shadow);
  tunic(neck,hip,sin,front);
  hem(hip,sin,s.pose==='walk'?Math.sin(s.phase*Math.PI*2-.34):s.gesture?wave*.23:0,Math.max(0,(36+hip[1])*.22));
  // A clay workpiece, not an equipped or already fired vessel. Anchor the
  // base to the supporting palm. Back views occlude it behind the tunic.
  if(s.gesture==='pottery' && (front||profile)){
    const support=near.side===1?near.hand:far.hand;
    const press=(1-Math.cos(s.phase*2*Math.PI))*.5;
    const x=support[0]-cos*5.5, y=support[1]-1.2-sin*1.7;
    c.save();c.translate(x,y);c.scale(.93+.09*press,1-.10*press);
    oval(0,1,6,1.6,'#3c140c55');
    path('M-8 -6 Q-7 1 0 1 Q7 1 8 -6Z',
      b.gradient(-8,0,15,0,'#6f3325','#d78652','#ba6238','#713421'),'#542a1d',.6);
    path('M-6 -3 Q0 0 6 -3',undefined,'#854025',.55);
    oval(0,-6,8.2,3.2,'#e99d65');
    oval(0,-6,6.8,2.25,glow(1,-5,7,'#713322','#55231b','#9e482e'));
    path('M-7 -7 Q-4 -9 1 -8.8',undefined,'#ffd3a0',.8);
    c.restore();
  }
  const face=()=>{
    c.save();c.translate(...head);
    const nod=s.gesture?Math.sin(s.phase*Math.PI*2-.6)*.055:s.pose==='idle'?.038*wave:0;
    c.rotate(-Math.sign(sin)*lean*.015+nod);
    if(small)c.scale(1.22,1.22);
    if(lean>9&&front)c.scale(1,.91);
    oval(0,5,8,5,'#30171040');
    portrait(b,t,s.row,elder,small,s.female,s.pose==='idle'&&s.phase===.75,
      (s.pose==='talk'||s.pose==='teach')&&wave>.22,s.expression);
    c.restore();
  };
  if(!front&&!profile){if(!rear)arm(near);face();}
  else{
    // At a low three-quarter reach the far sleeve passes behind the jaw.
    // Only the forearm may cross the face, e.g. while eating or washing.
    if(!behind)upperArm(far);
    upperArm(near);
    face();
    if(!behind)forearm(far);
    forearm(near);
  }
}
