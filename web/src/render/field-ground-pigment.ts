/** Optional G02 near-ground paint. Values use world-space positions, not camera or tile seeds. */
export function fieldRadialGroundEnabled(search:string):boolean {
  const q=new URLSearchParams(search);
  return q.get('terrain')==='adaptive-g02'&&q.get('g02pigment')==='radial';
}

export function fieldRadialGroundPigment(x:number,y:number,salt:number):number {
  const a=Math.floor(x),b=Math.floor(y);
  let color=0,weight=0;
  for(let j=b-1;j<=b+1;j++)for(let i=a-1;i<=a+1;i++){
    let hash=Math.imul(i^salt,0x9e3779b1)^Math.imul(j,0x85ebca77);
    hash=Math.imul(hash^(hash>>>16),0x7feb352d);
    hash=Math.imul(hash^(hash>>>15),0x846ca68b); hash=(hash^(hash>>>16))>>>0;
    const dx=x-(i+.19+.62*(hash&255)/255);
    const dy=y-(j+.19+.62*((hash>>>8)&255)/255);
    const r=.80+.23*((hash>>>16)&255)/255;
    const v=1-(dx*dx+dy*dy)/(r*r);
    if(v<=0)continue;
    const w=v*v*(1+v);
    color+=w*(((hash>>>24)&255)/255-.5);weight+=w;
  }
  return color/Math.max(.20,weight);
}
