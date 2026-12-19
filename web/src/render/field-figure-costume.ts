import { shade, type Brushes } from './field-figure-paint';
import type { FigureState, Point } from './field-figure-motion';
import type { RigTones } from './field-rig-detail';

export function wardrobe(b:Brushes,t:RigTones,s:FigureState){
  const {c,path,oval,gradient}=b;
  const cloth=t.outfit??'#86774f',edge=t.trim??'#f3cf91';
  const dark=shade(cloth,.48),deep=shade(cloth,.69),sun=shade(cloth,1.24);
  const outline='#34201396';
  const band=(half:number,y:number)=>{
    const seam=`M${-half} ${y} q${half} 4 ${half*2} 0`;
    path(seam,undefined,'#402921',3.65);
    path(seam,undefined,'#8a5133',2.38);
    path(seam,undefined,'#ddad6b',.52);
    oval(half*.45,y+1.55,1.75,1.74,'#58331e');
    oval(half*.45,y+1.3,1.18,1.06,'#d8ab63');
    oval(half*.45-.3,y+.95,.5,.31,'#ffeeaf');
  };
  // Thread runs with the cut of each panel rather than screen coordinates.
  function weave(w:number,top:number,bottom:number){
    for(let i=-w;i<=w;i++){
      const x=i+.23*Math.sin(i*4);
      path(`M${x} ${top} Q${x-.95} ${(bottom+top)/2} ${x*.93} ${bottom}`,
        undefined,i%2?'#391c183d':'#fff3d647',.32);
    }
    for(let i=top;i<bottom;i+=1.32)path(`M${-w} ${i} q${w} 2 ${w*2} 0`,undefined,'#43201132',.35);
  }
  function tunic(neck:Point,hip:Point,side:number,front:boolean){
    const width=(s.female?9.8:11.4)-Math.abs(side)*3.6;
    c.save();c.translate(...hip);
    // Only the reported gestational stage can change the garment contour.
    const fullness=s.belly??0;
    c.scale(1+fullness*2.1,1);
    c.rotate(Math.atan2(neck[0]-hip[0],hip[1]-neck[1]));
    c.scale(width/10,Math.hypot(neck[0]-hip[0],neck[1]-hip[1])/22);
    c.translate(-side*fullness*29,0);
    c.transform(1,0,-side*fullness*1.25,1,0,0);
    const linen=gradient(-10,-12,20,1,deep,cloth,sun,cloth,deep,dark);
    path('M-4 -23 Q-9 -23 -11 -18 L-7 -6 -8 1 Q0 3 8 1 L7 -6 11 -18 Q9 -23 4 -23Z',linen,outline);
    path('M-8 -18 Q-7 -12 -2 -9 L-6 -10 -5 -5 -8 -10 Z M7 -17 L1 -7 5 -10 3 -6 7 -7Z','#2b171534');
    path('M-7 -13 Q-4 -10 1 -10 Q-5 -9 -7 -13 M-2 -20 L-3 -13 -4 -16Z','#fff3c337');
    weave(7,-19,-6);
    path('M-8 -17 L-6 -10 -2 -8 -7 -9Z M8 -17 Q4 -10 0 -8 L6 -10Z','#37221c36');
    if(front){
      path('M-5 -22 L0 -13 5 -22Z',t.skinShadow??t.skin);
      path('M-5 -22 L0 -13 5 -22 M0 -13 L0 -9',undefined,dark,2.35);
      path('M-5 -22 L0 -13 5 -22 M0 -13 L0 -9',undefined,edge,.83);
      for(let j=0;j<3;j++)path(`M-1 ${-14+j*1.6} l2 -1`,undefined,'#e7c18a',.58);
      path('M-7 -9 Q-5 -6 -3 -7 M1 -7 Q5 -8 6 -11',undefined,'#fee0a645',.85);
    }
    if(s.wrap){
      path('M-12 -20 Q-9 -25 -4 -24 Q0 -15 10 -13 L8 -6 Q-3 -8 -12 -20Z',
        gradient(-9,-22,14,16,'#e9c998','#b6824d','#9f613d','#774733'),outline);
      path('M-10 -19 Q-2 -11 8 -9 M-9 -21 Q1 -12 9 -11',undefined,'#fbd798',.62);
      for(let i=-7;i<=6;i+=1.5)oval(i,-15+i*.63,.4,1.8,'#48261a50',.5);
    }
    c.restore();
  }
  function hem(hip:Point,sin:number,swing:number,lift:number){
    const wide=s.female?13:10.7;
    const height=(s.female?14:9)+Number(s.wrap)*3-lift;
    c.save();c.translate(...hip);
    // Only the reported gestational stage can change the garment contour.
    const fullness=s.belly??0;
    c.scale(1+fullness*2.1,1);
    c.scale((wide-Math.abs(sin)*2)/12,height/12);
    const bottom='M-12 10 Q-6 14 0 12 Q7 14 12 10';
    c.transform(1,0,swing*.14,1,0,0);
    path(bottom+' L8 -5 Q0 -7 -8 -5Z',gradient(-12,0,24,1,deep,cloth,sun,cloth,deep,dark),outline);
    for(let i=-4;i<=4;i++){
      const x=i*2.32;
      path(`M${x*.66} -4 Q${x*.68} 6 ${x-1.5} 11 L${x+.2} 11Z`,'#32171338');
      path(`M${x*.6} -3 Q${x*.83} 6 ${x+.7} 10 L${x+1.3} 10Z`,'#ffeab328');
    }
    weave(8,0,9);
    for(let j=-4;j<=4;j++){
      const y=8.35-j*j*.12;
      path(`M${j*2.39} ${y} l.9 1.2 .9 -1.2`,undefined,edge,.54);
    }
    if(s.wrap)path('M-9 -3 L-5 13 3 11 8 -3Z',gradient(-8,0,12,0,'#824331','#c8945f','#8d5636'),outline);
    c.translate(0,-1.32);path(bottom,undefined,edge,.93);c.translate(0,1.32);
    band(8.22,-4);
    path('M4 -2 Q6 2 4 7 L6 5 7 8 Q8 2 5 -2Z','#8a5234',outline);
    c.restore();
  }
  function sleeve(a:Point,e:Point){
    const fraction=s.wrap?.58:.42;
    const end:Point=[a[0]+(e[0]-a[0])*fraction,a[1]+(e[1]-a[1])*fraction];
    b.segment(a,end,4.18,3.85,cloth,.7);
    c.save();c.translate(...end);c.rotate(-Math.atan2(e[0]-a[0],e[1]-a[1]));
    path('M-3.8 -.9 Q0 1.2 3.8 -.9',undefined,edge,1.03);
    c.restore();
  }
  return {tunic,hem,sleeve};
}
