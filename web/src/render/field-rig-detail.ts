// Coordinates are in the baked 96 × 112 skeleton frame. Only upright frames
// have an unobstructed crown above the shoulders. Never infer a head from
// hands, carried objects, sleeping or lowered action poses.
export type RigTones={
  skin:string;hair:string;hairLight?:string;hairStyle?:number;faceShape?:number;iris?:string;
  skinShadow?:string;outfit?:string;trim?:string;
};

export function uprightCrown(data:Uint8ClampedArray){
  for(let y=8;y<42;y++){
    let sum=0,n=0;
    for(let x=24;x<72;x++){
      const i=4*(96*y+x);
      if(data[i+3]<160||data[i]>68||data[i+1]>40)continue;
      sum+=x+.5;
      n++;
    }
    if(n<3)continue;
    // Average the next few rows around the crown, avoiding the ponytail.
    const center=sum/n;
    for(let j=y+1;j<=y+4;j++){
      for(let x=Math.floor(center)-5;x<=Math.floor(center)+5;x++){
        const i=4*(96*j+x);
        if(data[i+3]>150&&data[i]<72&&data[i+1]<42){
          sum+=x+.5;
          n++;
        }
      }
    }
    if(n>=18)return {x:sum/n,y};
  }
}

// A supersampled head follows the underlying model's bob and eight headings.
// All gradients use the same upper left key light as the body underpainting.
export function paintUprightHead(ctx:CanvasRenderingContext2D,row:number,t:RigTones){
  const angle=Math.min(row,8-row);
  const flip=row>4?-1:1;
  const style=t.hairStyle??0;
  const shadow=t.skinShadow??t.skin,shine=t.hairLight??t.hair;
  const gradient=(x:number,y:number,r:number,colors:string[])=>{
    const g=ctx.createRadialGradient(x,y,.1,x,y,r);
    colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
    return g;
  };
  const shape=(d:string,fill:string|CanvasGradient)=>{
    ctx.fillStyle=fill;
    ctx.fill(new Path2D(d));
  };
  const oval=(x:number,y:number,w:number,h:number,color:string|CanvasGradient)=>{
    ctx.fillStyle=color;
    ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,Math.PI*2);ctx.fill();
  };
  ctx.save();
  ctx.scale(flip,1);
  const hair=gradient(-2.5*flip,1.4,10,[shine,t.hair,'#21191b']);
  const face=gradient(-2.1*flip,7.8,7.8,[t.skin,t.skin,shadow,'#653e30']);
  oval(.25,9.7,5.1,4.9,'rgba(56,32,25,.27)');
  if(style===1||style===3)oval(angle===0?0:3,-.35,style===1?3.5:2.5,2.65,hair);
  oval(0,4.8,5.65,6.7,hair);
  if(angle<3){
    const side=angle===2,turn=angle===1;
    if(!angle)oval(-4.55,8,.94,1.5,shadow);
    const ear=side?-.3:turn?2.8:4.55;
    oval(ear,8,1.1,1.54,shadow);
    oval(ear+.15,7.8,.68,.92,t.skin);
    shape(side?'M-5 4 Q-6 6 -5.6 7.8 L-6.55 9.5 -5.5 10 -5 12 Q-4 13 -1 10 L-.4 5Z':
      turn?'M-5 4 Q-6 9 -4.2 11 L-2.9 13 Q-.4 13 2.5 9 L3 4Z':
      'M-4.7 4 Q-5 11 0 13.1 Q5 11 4.7 4Z',face);
    const ink='#382121';
    const eye=(x:number,w:number)=>{
      oval(x,8,w*1.22,1.12,'rgba(109,51,35,.22)');
      oval(x,7.25,w*1.12,.33,t.hair);
      oval(x,8.33,w,.48,ink);
      oval(x-.14,8.25,.46,.73,'#211a19');
      oval(x-.25,8.04,.18,.18,'#ffefd1');
      oval(x,9.56,w,.38,'rgba(202,91,61,.22)');
    };
    if(!side)eye(turn?-4:-2,turn ? .65:1.02);
    eye(side?-4.28:turn?-.48:2,side ? .68:1.02);
    const nose=side?-5.9:turn?-2.95:0;
    oval(nose,9.85,.64,.36,'rgba(111,53,35,.58)');
    oval(nose-.1,9.35,.37,.42,'rgba(255,238,183,.62)');
    oval(side?-4.93:nose+.12,11.28,side ? .55:1.03,.27,'#804337');
    shape(side?'M-5.55 6 Q-4.9 -2 1 0 L4 7 -1 9 -1 6 -2 7 -3.5 4Z':
      turn?'M-5.6 6 Q-4 -2 2 0 L4 5 2 9 1 6 -1 6 -3 4Z':
      style%2?'M-5.3 7 Q-6 -2 1 0 L5 3 4.5 8 3 6 0 4 -2 6 -3.5 6Z':
      'M-5.4 7 Q-5.5 -1 0 0 L5 3 4.6 8 3 5 1 6 1.3 4.5 -2 6.3 -2 5 -4 6Z',hair);
  }else{
    oval(.2,6,5.25,5.9,hair);
    if(angle===3)oval(-4.2,8.5,.8,1.42,shadow);
  }
  // Curved highlights converge at the parting, away from the eyes.
  ctx.globalAlpha=.52;
  for(let i=-2;i<=2;i++){
    const x=i*2.35;
    shape(`M${i*.61} -.64 Q${x} 1 ${x} ${angle>=3?8:4.6} Q${x-.97} 1.4 ${i*.61} -.64`,shine);
  }
  ctx.restore();
}

// Reuse the garment's baked light and folds. Redder arm/leg pixels and
// transparent gaps are excluded so the weave stays behind swinging hands.
export function weaveRigCloth(data:Uint8ClampedArray,output:Uint8ClampedArray,crown:{x:number;y:number}|undefined,tones:RigTones){
  if(!tones.outfit||!tones.trim)return;
  const dye=parseInt(tones.outfit.slice(1),16),thread=parseInt(tones.trim.slice(1),16);
  const cloth=new Uint8Array(96*112);
  const start=crown?crown.y+11:1,end=crown?Math.min(110,crown.y+51):111;
  const left=crown?20:1,right=96-left;
  for(let y=start;y<end;y++)for(let x=left;x<right;x++){
    const k=y*96+x,i=k*4;
    const r=data[i],g=data[i+1],b=data[i+2];
    if(data[i+3]<145||r<44||g<24||r>g*1.81||b>g*.89)continue;
    cloth[k]=1;
  }
  for(let y=start;y<end;y++)for(let x=left;x<right;x++){
    const k=y*96+x,i=k*4;
    if(!cloth[k]||!(cloth[k-1]||cloth[k+1]))continue;
    const u=x-(crown?.x??48),v=crown?y-crown.y:0;
    const seam=v+Math.min(2,u*u*.025);
    const belt=seam>=28&&seam<31;
    const piping=crown&&((!cloth[k-96]&&v<24)||(!cloth[k+96]&&v>36)||seam>=28&&seam<29);
    const light=(data[i]+data[i+1]) / 183;
    const pleat=u*1.48/(1+Math.max(0,v-31)*.04);
    const fold=crown?1+.16*Math.sin(pleat)+.06*Math.sin(pleat*2.1+v*.4)+.04*((x+y)%2):1;
    const hem=cloth[k+96]&&!cloth[k+192]&&v>36;
    const shade=(!cloth[k-1]||!cloth[k+1]) ? .73:hem ? .67:1;
    for(let c=0;c<3;c++){
      const base=data[i+c]*1.38;
      const pigment=((piping?thread:dye)>>(16-c*8))&255;
      const dyed=base*.31+pigment*light*.82;
      output[i+c]=dyed*fold*shade*(piping?1.13:belt ? .49 : 1);
    }
  }
}
