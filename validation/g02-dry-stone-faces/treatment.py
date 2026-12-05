"""QA only: replace diffuse for exposed dry rock, using continuous cellular facets instead of tint or height banding."""
from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
a='    for(let j=0;j<this.size;j++)for(let i=0;i<this.size;i++){'
edit(a,'''    const dryStone=revised&&typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaDryStone')==='1'&&
      [[0,0],...offsets].every(([dx,dy])=>{
        const c=lookup(chunk.x+dx,chunk.y+dy);
        return !!c&&c.waterKind==='None'&&!c.waterFootprintLinear&&!(Number(c.waterFootprintRadiusCells)>0);
      });
    let stoneTexels=0;
    const rockMask=new Float32Array(dryStone?81:0), protect:Array<readonly [number,number]>=[];
    if(dryStone){
      for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
        const c=lookup(chunk.x+dx,chunk.y+dy);
        if(!c||c.waterKind!=='None'||c.waterFootprintLinear||Number(c.waterFootprintRadiusCells)>0)protect.push([dx,dy]);
      }
      const readH=(x:number,y:number)=>{
        const cx=Math.floor(x+.5),cy=Math.floor(y+.5);
        if(!lookup(cx,cy))return Number.NaN;
        return elev(cx,cy,x-cx+.5,y-cy+.5);
      };
      for(let iy=0;iy<=8;iy++)for(let ix=0;ix<=8;ix++){
        const x=chunk.x+ix/8-.5,y=chunk.y+iy/8-.5;
        const dz=Math.hypot(readH(x+.16,y)-readH(x-.16,y),readH(x,y+.16)-readH(x,y-.16));
        const rock=coverAt(x,y)[0];
        if(Number.isFinite(dz))rockMask[iy*9+ix]=smooth((dz-.006)/.022)*smooth((rock-.22)/.32);
      }
    }
    const cellHash=(x:number,y:number,k:number)=>{
      let h=Math.imul(x,0x1f123bb5)^Math.imul(y,0x05f35649)^salt^Math.imul(k,0x72bc2119);
      h=Math.imul(h^(h>>>15),0x2c1b3c6d);h=Math.imul(h^(h>>>12),0x297a2d39);
      return ((h^(h>>>15))>>>0)/4294967296;
    };
    const fracture=(x:number,y:number)=>{
      const ix=Math.floor(x),iy=Math.floor(y);
      let a=Infinity,b=Infinity,ink=0,north=0,west=0;
      for(let l=-1;l<=1;l++)for(let k=-1;k<=1;k++){
        const cx=ix+k,cy=iy+l;
        const dx=x-cx-(.16+.68*cellHash(cx,cy,4)),dy=y-cy-(.16+.68*cellHash(cx,cy,9));
        const d=dx*dx+dy*dy;
        if(d<a){b=a;a=d;ink=cellHash(cx,cy,11);west=dx;north=dy;}else if(d<b)b=d;
      }
      const edge=1-smooth((b-a)/.11);
      const reveal=smooth((north*.7+west*.3+.12)/.32);
      return (ink-.5)*21+14*reveal-28*edge;
    };
'''+a)
a='      // Recede open-water pigment inside known water and leave a softly'
edit(a,'''      if(dryStone){
        let weight=(rockMask[n]*(1-fx)+rockMask[n+1]*fx)*(1-fy)+(rockMask[n+9]*(1-fx)+rockMask[n+10]*fx)*fy;
        for(const [dx,dy] of protect){
          const a=limit(u-dx)+dx,b=limit(v-dy)+dy;
          weight*=smooth((Math.hypot(u-a,v-b)-.16)/.48);
        }
        if(weight>.015){
          const warp=terrainPigment(gx*3.1,gy*3.1,salt^661);
          const mottled=terrainPigment(gx*16.7,gy*17.1,salt^977);
          // Like broken and weathered flat faces rather than a repeated stratum stripe.
          // World space is shared, including on negative chunk coordinates.
          const grain=fracture(gx*10.4+warp*1.4,gy*13.2-warp*.92)+10*mottled;
          const faceR=143+grain+warp*12,faceG=131+grain+warp*10,faceB=110+grain*.91+warp*7;
          artR+=(faceR-r-pigment)*weight;
          artG+=(faceG-g-pigment*.87)*weight;
          artB+=(faceB-b-pigment*.65)*weight;
          stoneTexels++;
        }
      }
'''+a)
a='    ctx.putImageData(img,0,0);'
edit(a,a+'''
    if(stoneTexels){const q=globalThis as any;q.__qaDryStoneTexels=(q.__qaDryStoneTexels??0)+stoneTexels;}
''')
p.write_text(s)
