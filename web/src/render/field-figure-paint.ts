import type { RigTones } from './field-rig-detail';
import type { Point } from './field-figure-motion';

export function shade(hex:string,f:number){
  const n=parseInt(hex.slice(1),16);
  const channel=(c:number)=>Math.max(0,Math.min(255,Math.round(f>1?c+(255-c)*(f-1):c*f)));
  return 'rgb('+[channel(n>>16),channel(n>>8&255),channel(n&255)].join(',')+')';
}
type Pigment=string|CanvasGradient;
export function brushes(c:CanvasRenderingContext2D){
  const gradient=(x:number,y:number,w:number,h:number,...colors:string[])=>{
    const g=c.createLinearGradient(x,y,x+w,y+h);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g;
  };
  const glow=(x:number,y:number,r:number,...colors:string[])=>{
    const g=c.createRadialGradient(x,y,0,x,y,r);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g;
  };
  const path=(d:string,fill?:Pigment,stroke?:Pigment,width=.45)=>{
    const p=new Path2D(d);
    if(fill){c.fillStyle=fill;c.fill(p);}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p);}
  };
  const oval=(x:number,y:number,w:number,h:number,fill:Pigment,rotation=0)=>{
    c.fillStyle=fill;c.beginPath();c.ellipse(x,y,w,h,rotation,0,Math.PI*2);c.fill();
  };
  // Tapered forms have independent biceps, wrist, calf and ankle widths.
  const segment=(a:Point,b:Point,r:number,end:number,color:string,round=0)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
    c.save();c.translate(...a);c.rotate(-Math.atan2(dx,dy));
    const m=(r+end)*.5+round;
    const fill=gradient(-r,0,r*2,0,shade(color,.61),color,shade(color,1.19),shade(color,.88),shade(color,.54));
    path(`M${-r} 0 Q0 ${-r*1.6} ${r} 0 Q${m} ${length*.38} ${end} ${length}
      q${-end} ${end*1.4} ${-end*2} 0 Q${-m} ${length*.38} ${-r} 0Z`,fill,'#321b193d',.46);
    c.restore();
  };
  return {c,gradient,glow,path,oval,segment};
}
export type Brushes=ReturnType<typeof brushes>;

// Painted at the same resolution as the body. The head lives on the neck
// joint even when bending; no silhouette search through hands or clothing.
export function portrait(b:Brushes,t:RigTones,row:number,elder:boolean,young:boolean,
  female:boolean,blink:boolean,speaking:boolean,expression?:'smile'|'frown'){
  const {c,glow,path,oval}=b;
  const angle=Math.min(row,8-row),profile=angle===2,turn=angle===1,back=angle>2;
  const flip=row>4?-1:1;
  const style=t.hairStyle??0,topknot=style===1||style===3;
  const dark='#302120',hair=elder?'#8b8174':t.hair,shine=elder?'#d9d0bc':t.hairLight??hair;
  const skin=t.skin,shadeSkin=t.skinShadow??skin;
  const light=glow(-3*flip,-3,13,shade(skin,1.32),skin,shadeSkin,shade(skin,.52));
  const locks=glow(-3*flip,-6,15,shine,hair,shade(hair,.56),'#281c1a');
  // The inherited axis is the same wider/shorter ↔ narrower/longer
  // interpretation as the 3D observer. Do not infer shape when not recorded.
  const delta=(t.faceShape??.5)-.5,jaw=1+delta*.22;
  c.save();c.scale(flip*(1+delta*.12),1-delta*.17);
  const outline=shade(hair,.5);
  const knotX=angle===0||angle===4?0:3.7;
  if(topknot){
    oval(knotX,-8,style===1?4.8:3.4,3.8,glow(knotX-1,-10,6,shine,hair,outline));
    path(`M${knotX-3} -8 q3 -5 6 -1 M${knotX-2} -6 q3 -5 4 -5`,undefined,'#ffdeac55',.46);
  }
  if(style===1&&female&&angle>0){
    const x=angle===4?0:6;
    for(let i=0;i<6;i++)oval(x+i*.54,2+i*2.2,3.3-i*.34,3.08,
      glow(x+i*.54-1,1+i*2.2,4,shine,hair,outline),-.35);
  }
  oval(0,-.9,8.05,8.65,locks);
  if(!back){
    const ear=profile?1.1:turn?5.1:7;
    if(!turn&&!profile)oval(-7,1,1.32,2.26,shadeSkin);
    oval(ear,1,1.65,2.38,light);
    oval(ear+.2,1,.81,1.26,'#64291b66');
    path(profile?`M-7 -4 Q-8 -1 -7.5 1 L-9 3 -7.6 3.6 ${-7*jaw} 6 Q${-6*jaw} 8.6 -1 5 L.5 -3Z`:
      turn?`M-7 -4 Q-8 4 ${-5*jaw} 6 L${-3.6*jaw} 7.8 Q-.2 9 ${4.6*jaw} 3.6 L5 -4Z`:
      `M-6.9 -4 Q-6.8 4 ${-4.5*jaw} 5.6 Q0 10.2 ${4.5*jaw} 5.6 Q6.8 4 6.9 -4Z`,light,'#4c25194d');
    const eye=(x:number,w:number)=>{
      oval(x,1.1,w*1.3,1.42,'#75351d2b');
      path(`M${x-w*1.32} -.6 q${w} -1.25 ${w*2.35} -.4`,undefined,shade(hair,.64),.72);
      if(!blink){
        oval(x,1.38,w,.84,'#f4ddbf');
        oval(x-.17,1.29,w*.64,1.16,t.iris??dark);
        if(t.iris)oval(x-.17,1.29,w*.27,.68,dark);
        oval(x-.39,.89,.32,.29,'#fff5d8');
      }
      path(`M${x-w} 1.4 q${w} ${blink?1:-1.6} ${2*w} 0`,undefined,dark,.58);
      oval(x,3.13,w*1.22,.76,'#b4412b33');
      if(elder)oval(x,2.65,w,.22,'#67342666');
    };
    if(!profile)eye(turn?-5.8:-3,turn?1:1.46);
    eye(profile?-5.93:turn?-.66:3,profile?.92:1.45);
    const nose=profile?-8.1:turn?-4.2:0;
    oval(nose,3.6,.84,.43,'#6d322987');oval(nose-.1,3,.62,.43,'#fff1c88c');
    const mouth=profile?-7:turn?-3.7:0;
    if(expression&&!profile&&!speaking){
      const f=expression==='smile'?1:-1;
      path(`M${mouth-1.67} ${5.3-f*.44} q1.67 ${1.78*f} 3.34 0`,undefined,'#682f27',.71);
    }else oval(mouth,5.32,profile?.71:1.45,speaking?.77:.38,'#6d332b');
    if(!young&&!female&&style===2){
      path(profile?'M-7 5 Q-4 7 -1 2 Q-1 7 -6 8Z':turn?'M-6 5 Q-2 9 4 2 Q2 8 -3 9Z':
        'M-6 2 Q0 10 6 2 Q5 8 0 9 Q-5 8 -6 2Z',shade(hair,.82));
    }
    path(profile?'M-7.7 -2 Q-7 -10 2 -9 L7 -4 6 5 3 6 2 -1 -.7 2 -2 -2 -5 -4Z':
      turn?'M-7.8 -2 Q-8 -10 2 -9 L7 -5 7 0 5 -1 4 3 2 -1 -1 -2 -4 -5Z':
      style%2?'M-7 1 Q-10 -10 1 -9 Q9 -8 7 1 L4 -2 1 -5 -4 -2 -5 -4Z':
      'M-7 1 Q-10 -10 0 -9 Q9 -8 7 1 L5 -3 4 -2 2 -4 -2 -1 -1 -3 -5 -2 -5 -4Z',locks);
  }else{
    if(angle===3)oval(-6,2,1.13,2.3,light);
    oval(.5,0,7.4,7.68,locks);
  }
  // Broken locks, temples and directional glints keep the hairline irregular.
  if(style===2){
    path('M-8 -2 Q-10 -10 -2 -9 L1 -11 2 -9 Q9 -10 8 1 L6 -2 4 -4 3 -2 1 -4 -2 -3 -1 -5 -5 -3 -5 -5Z',locks);
    path('M-5 -5 Q-2 -8 3 -8 M-6 -6 Q-3 -9 0 -9',undefined,'#ffebbc55',.48);
  }
  if(style===0){
    for(let i=-3;i<=3;i++){
      const x=i*2.04,y=-8.82+i*i*.31+(i%2)*.47;
      oval(x,y+.5,2.21,1.58,glow(x-.36,y-1.4,3.7,shine,hair,shade(hair,.88)));
    }
  }
  for(let i=-4;i<=4;i++){
    const x=i*1.72+Math.sin(i*2.7)*.49;
    path(`M${i*.56} -8.7 Q${x} -6 ${x} ${back?5-Math.abs(i):i===0?-4:-3} Q${x-1.4} -6 ${i*.56} -8.7`,'#ffebbc24');
  }
  if(!back&&style!==2)path('M6 -5 Q9 -2 6 4 Q7 0 5 -2Z',hair);
  if(!back&&style===3)path('M-4 -7 Q-5 -1 -2 0 Q-3 -2 1 -6Z',hair);
  if(!back&&style===0)path('M-6 -6 Q-4 -1 -1 -1 L-2 -4 2 -3 -1 -7Z',hair);
  if(back){
    for(let i=-2;i<=2;i++){
      const x=i*2.55;
      path(`M${x-1} 1 Q${x-2} 6 ${x+1} ${8-Math.abs(i)} L${x+1} 4Z`,hair);
    }
  }
  if(back&&topknot)oval(knotX*.68,2,3.45,3.6,glow(-1,0,6,shine,hair,outline));
  c.restore();
}
