"""QA: connected mineral faces baked on actual dry Core slopes, not new meshes."""
from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
a='  private projectedZoom=0;'
assert s.count(a)==1
s=s.replace(a,'''  private readonly qaMineral=typeof location!=='undefined'
    &&new URLSearchParams(location.search).get('qaMineral')==='1';
  private get qaMineralVisible(){return this.qaMineral&&this.hasG02Preview&&this.projectedZoom<=1.28;}

'''+a)
a='    const protectedTiles=radial||artSubstrate?offsets.filter(([dx,dy])=>{'
assert s.count(a)==1
s=s.replace(a,'''    const qaBedrock=this.qaMineralVisible&&revised&&chunk.waterKind==='None'
      &&!chunk.waterFootprintLinear&&!(Number(chunk.waterFootprintRadiusCells)>0);
    const protectedTiles=radial||artSubstrate||qaBedrock?offsets.filter(([dx,dy])=>{''')
a='    const relief=new Float32Array(81);'
assert s.count(a)==1
s=s.replace(a,'''    const rockface=new Float32Array(81),bedHeight=new Float32Array(81),faceNormal=new Float32Array(81);
    const realHeight=(x:number,y:number)=>{
      const ix=Math.floor(x+.5),iy=Math.floor(y+.5);
      return elev(ix,iy,x-ix+.5,y-iy+.5);
    };
    if(qaBedrock)for(let j=0;j<=8;j++)for(let i=0;i<=8;i++){
      const wx=chunk.x+i/8-.5,wy=chunk.y+j/8-.5,k=j*9+i;
      const [rock,forest]=coverAt(wx,wy);
      const dx=(realHeight(wx+.14,wy)-realHeight(wx-.14,wy))/.28;
      const dy=(realHeight(wx,wy+.14)-realHeight(wx,wy-.14))/.28;
      const e=realHeight(wx,wy);
      const discontinuity=!Number.isFinite(e)||!Number.isFinite(dx+dy);
      if(discontinuity)continue;
      bedHeight[k]=e;
      faceNormal[k]=limit(-dx*.8+dy*.6,-.28,.28);
      // No newly fabricated rock areas: each layer needs exposed mineral
      // and an actual local slope. A patch at the border uses the same
      // absolute coordinates and bilinear fields from either chunk.
      rockface[k]=smooth((rock-.49)/.15)*smooth((Math.hypot(dx,dy)-.038)/.081)
        *(1-.28*smooth((forest-.42)/.40));
    }
    let mineralPixels=0;
'''+a)
a='      // Recede open-water pigment inside known water and leave a softly'
assert s.count(a)==1
s=s.replace(a,'''      if(qaBedrock){
        const read=(m:Float32Array)=>(m[n]*(1-fx)+m[n+1]*fx)*(1-fy)+(m[n+9]*(1-fx)+m[n+10]*fx)*fy;
        let weight=read(rockface);
        for(const [dx,dy] of protectedTiles){
          const qx=limit(u-dx)+dx,qy=limit(v-dy)+dy;
          weight*=smooth((Math.hypot(u-qx,v-qy)-.21)/.34);
        }
        if(weight>.01){
          mineralPixels++;
          const height=read(bedHeight),lightAngle=read(faceNormal);
          const along=gx*.86-gy*.51,across=gx*.51+gy*.86;
          const drift=terrainPigment(gx*2.6,gy*2.6,salt^621);
          // Pigment bands follow true height and irregular stone facets, not
          // a screen-grid or flat repeating overlay. Existing mesh unchanged.
          const plate=height*27+across*.82+drift*.24;
          const seam=plate-Math.floor(plate);
          const rim=1-smooth(Math.min(seam,1-seam)/.085);
          const grain=terrainPigment(along*21,across*12,salt^6214);
          const comp=terrainPigment(along*5,across*7+height*29,salt^1122);
          const plateColor=lightAngle*93+grain*10+comp*20-rim*19;
          artR=(1-weight)*artR+weight*(153+plateColor-r-pigment-light);
          artG=(1-weight)*artG+weight*(149+plateColor-g-pigment*.87-light);
          artB=(1-weight)*artB+weight*(123+plateColor*.86-b-pigment*.65-light*.8);
        }
      }
'''+a)
a='    ctx.putImageData(img,0,0);'
assert s.count(a)==1
s=s.replace(a,'''    if(qaBedrock&&mineralPixels){
      const receipts=(globalThis as any).__qaMineralReceipts??={};
      receipts[chunk.x+':'+chunk.y]={x:chunk.x,y:chunk.y,pixels:mineralPixels};
    }
'''+a)
a='    const key=JSON.stringify([seed,chunk.x,chunk.y,...neighbors,radial]);'
assert s.count(a)==1
s=s.replace(a,'''    const key=JSON.stringify([seed,chunk.x,chunk.y,...neighbors,radial,this.qaMineralVisible]);''')
p.write_text(s)
