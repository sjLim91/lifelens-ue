import { shade, type Brushes } from './field-figure-paint';
import type { FigureState, Point } from './field-figure-motion';
import type { RigTones } from './field-rig-detail';

export function wardrobe(b:Brushes,t:RigTones,s:FigureState){
  const {c,path,oval,gradient}=b;
  const cloth=t.outfit??'#86774f',edge=t.trim??'#f3cf91';
  const dark=shade(cloth,.48),deep=shade(cloth,.69),sun=shade(cloth,1.24);
  const cut=s.cut??0;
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
  // PrimitiveWrap is the existing, actually observed woven plant-fiber item.
  // Its outer contour, damage, binding and underlying neutral tunic remain
  // as painted. Alternating over/under crossings belong to its own panels,
  // not to skin, tools or unobserved clothing. The clip stays inside the edge.
  function fiberWeave(interior:string,x:number,y:number,angle:number,w:number,h:number){
    c.save();c.clip(new Path2D(interior));c.translate(x,y);c.rotate(angle);
    const pitch=2.55,nx=Math.ceil(w/pitch),ny=Math.ceil(h/pitch);
    const warp:string[]=[],weft:string[]=[],over:string[]=[];
    for(let i=-nx;i<=nx;i++){
      const u=i*pitch+.13*Math.sin(i*3.2);
      warp.push(`M${u+.12} ${-h} Q${u-.24} 0 ${u+.27} ${h}`);
      for(let j=-ny;j<=ny;j++)if((i+j)%2===0){
        const v=j*pitch+.16*Math.sin(j*2.5);
        over.push(`M${u-.06} ${v-.89} q-.15 .91 .13 1.78`);
      }
    }
    for(let j=-ny;j<=ny;j++){
      const v=j*pitch+.16*Math.sin(j*2.5);
      weft.push(`M${-w} ${v+.19} Q0 ${v-.24} ${w} ${v+.31}`);
    }
    // Warm strands with narrow shadow grooves: first warp, then crossing
    // weft, then alternate warp crossings. This paints interlace rather
    // than a flat leather-coloured panel or two uninterrupted hatch lines.
    const laid=warp.join(' '),crossed=weft.join(' '),raised=over.join(' ');
    path(laid,undefined,'#4d311d8c',1.23);
    path(laid,undefined,'#e9bf818c',.64);
    path(crossed,undefined,'#563822a3',1.47);
    path(crossed,undefined,'#f0ce969f',.85);
    path(raised,undefined,'#54351fbc',1.30);
    path(raised,undefined,'#f5d6a3b2',.77);
    c.restore();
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
    // The four cuts are permanent variations of the neutral base layer.
    // They never imply a trade, owned equipment, or an era unlock.
    if(cut===1||cut===3){
      path('M-10 -19 Q-7 -22 -4 -23 Q-1 -18 4 -23 Q8 -22 10 -19 L8 -15 Q0 -10 -8 -15Z',
        gradient(-9,-21,16,7,cloth,dark,deep),outline);
      path('M-9 -16 Q0 -10 9 -16 M-8 -14 Q0 -9 8 -14',undefined,edge,.62);
      for(let i=-3;i<=3;i++)oval(i*2.13,-14.2-i*i*.23,.56,.74,sun);
    }
    if(cut===2){
      path('M-9 -20 Q0 -24 9 -20 L7 -10 3 -6 -2 -8Z',gradient(-7,-19,12,9,deep,sun,cloth),outline);
      path('M-9 -20 Q-2 -9 5 -7 M-8 -21 Q-1 -10 6 -8',undefined,edge,.69);
    }
    if(front&&cut!==2){
      path('M-5 -22 L0 -13 5 -22Z',t.skinShadow??t.skin);
      path('M-5 -22 L0 -13 5 -22 M0 -13 L0 -9',undefined,dark,2.35);
      path('M-5 -22 L0 -13 5 -22 M0 -13 L0 -9',undefined,edge,.83);
      for(let j=0;j<3;j++)path(`M-1 ${-14+j*1.6} l2 -1`,undefined,'#e7c18a',.58);
      path('M-7 -9 Q-5 -6 -3 -7 M1 -7 Q5 -8 6 -11',undefined,'#fee0a645',.85);
    }
    if(front&&cut===2){
      path('M-5 -22 L-1 -16 5 -22Z',t.skinShadow??t.skin);
      path('M5 -22 Q0 -14 -7 -10 L-7 -8 Q0 -12 7 -21Z',deep,edge,.72);
    }
    if(s.wrap){
      path('M-12 -20 Q-9 -25 -4 -24 Q0 -15 10 -13 L8 -6 Q-3 -8 -12 -20Z',
        gradient(-9,-22,14,16,'#e9c998','#b6824d','#9f613d','#774733'),outline);
      fiberWeave('M-10.6 -20.1 Q-8 -23.7 -4.6 -22.8 Q.5 -14.5 8.6 -12.2 L7.3 -7.5 Q-3.3 -9 -10.6 -20.1Z',-1,-15,.55,13,7);
      path('M-10 -19 Q-2 -11 8 -9 M-9 -21 Q1 -12 9 -11',undefined,'#fbd798',.62);
      if(s.fine)path('M-8 -21 Q-1 -13 9 -11 M-6 -22 Q0 -14 9 -12',undefined,'#ffe7af',.7);
      if(s.worn)path('M-4 -16 L-1 -17 2 -14 0 -12Z','#73492e','#d4b581',.44);
      for(let i=-7;i<=6;i+=1.5)oval(i,-15+i*.63,.4,1.8,'#48261a50',.5);
    }
    c.restore();
  }
  function hem(hip:Point,sin:number,swing:number,lift:number){
    const wide=(s.female?13:10.7)+(cut===1?1.6:0);
    const height=(s.female?14:9)+Number(s.wrap)*3+(cut===3?3:0)-lift;
    c.save();c.translate(...hip);
    // Only the reported gestational stage can change the garment contour.
    const fullness=s.belly??0;
    c.scale(1+fullness*2.1,1);
    c.scale((wide-Math.abs(sin)*2)/12,height/12);
    const bottom=cut===2?'M-12 11 Q-7 14 -2 11 L2 14 Q7 13 12 9':cut===3?
      'M-12 10 Q-8 12 -3 13 L0 9 2 13 Q7 14 12 10':'M-12 10 Q-6 14 0 12 Q7 14 12 10';
    c.transform(1,0,swing*.14,1,0,0);
    path(bottom+' L8 -5 Q0 -7 -8 -5Z',gradient(-12,0,24,1,deep,cloth,sun,cloth,deep,dark),outline);
    for(let i=-4;i<=4;i++){
      const x=i*2.32;
      path(`M${x*.66} -4 Q${x*.68} 6 ${x-1.5} 11 L${x+.2} 11Z`,'#32171338');
      path(`M${x*.6} -3 Q${x*.83} 6 ${x+.7} 10 L${x+1.3} 10Z`,'#ffeab328');
    }
    weave(8,0,9);
    if(cut===1||cut===3){
      path('M-11 7 Q0 11 11 7 L12 10 Q0 14 -12 10Z',deep);
      path('M-11 7 Q0 11 11 7',undefined,edge,.65);
    }
    if(cut!==2)for(let j=-4;j<=4;j++){
      const y=8.35-j*j*.12;
      path(`M${j*2.39} ${y} l.9 1.2 .9 -1.2`,undefined,edge,.54);
    }
    const forward=Math.cos(s.row*Math.PI/4);
    if(s.wrap&&forward<-.01){
      path('M-8 -2 L-9 7 Q0 11 9 7 L8 -2Z',gradient(-9,0,18,1,'#69412e','#b67b45','#7d4a33'),outline);
      fiberWeave('M-7 -1 L-7.8 6.3 Q0 9.5 7.8 6.3 L7 -1Z',0,4,0,9,6);
      path('M-8 6 Q0 10 8 6',undefined,s.fine?'#ffe1a0':'#bc8956',1);
      if(s.worn)path('M-5 3 L-2 3 -2 7 -6 6Z','#65412e','#c28d60',.6);
    }else if(s.wrap){
      c.save();
      c.translate(-sin*5,0);c.scale(1-.53*Math.abs(sin),1);
      const apron=s.worn?'M-9 -3 L-6 11 -4 10 -3 13 -1 9 0 12 3 11 8 -3Z':'M-9 -3 L-5 13 3 11 8 -3Z';
      path(apron,gradient(-8,0,12,0,'#824331','#c8945f','#8d5636'),outline);
      // Keep the existing exposed, ragged lower edge of a worn wrap and
      // paint its damaged patch afterwards, above the crossing strands.
      fiberWeave(s.worn?'M-7.5 -2 L-5 8.6 Q-1 8 2 9 L6.7 -2Z':
        'M-7.5 -2 L-4.3 11.2 L2.2 9.8 L6.7 -2Z',0,4,.11,9,8);
      path('M-7 -2 L-4 10 M5 -2 L2 9',undefined,'#4b2b1c85',.72);
      if(s.fine){
        path('M-5 7 L-1 4 3 7 -1 10Z M-4 7 L2 7',undefined,'#ffe2a3',.84);
        for(let j=-2;j<=2;j++)oval(j*1.32-1,2,.42,.58,'#fff1be');
      }
      if(s.worn){
        path('M-3 0 L2 1 1 5 -4 4Z','#805039','#deb67c',.6);
        path('M-5 8 L-6 13 M2 10 L1 14 M-3 11 L-4 15',undefined,'#d3a46d',.7);
      }
      c.restore();
    }
    c.translate(0,-1.32);path(bottom,undefined,edge,.93);c.translate(0,1.32);
    band(8.22,-4);
    path('M4 -2 Q6 2 4 7 L6 5 7 8 Q8 2 5 -2Z','#8a5234',outline);
    c.restore();
  }
  function sleeve(a:Point,e:Point){
    const fraction=s.wrap?.58:cut===1?.72:cut===2?.3:.45;
    const end:Point=[a[0]+(e[0]-a[0])*fraction,a[1]+(e[1]-a[1])*fraction];
    b.segment(a,end,4.18,3.85,cloth,.7);
    c.save();c.translate(...end);c.rotate(-Math.atan2(e[0]-a[0],e[1]-a[1]));
    if(cut===1||cut===3)path('M-3.9 -3 Q0 -.9 3.9 -3',undefined,deep,1.7);
    path('M-3.8 -.9 Q0 1.2 3.8 -.9',undefined,edge,1.03);
    c.restore();
  }
  return {tunic,hem,sleeve};
}
