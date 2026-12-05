"""QA-only continuous landform material; no elevation, geometry, waters or projection change."""
from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def sub(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
sub('  private projectedZoom=0;','''  private readonly qaLandform=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaLandformMaterial')==='1';
  private projectedZoom=0;''')
sub('    const relief=new Float32Array(81);','''    // Work only on observed dry chunks at least one full chunk from wet areas.
    // Neighbor eligibility also fades the material consistently back to the intact border.
    const validDry=(dx:number,dy:number)=>{
      const n=lookup(chunk.x+dx,chunk.y+dy);
      return !!n&&n.waterKind==='None'&&!n.waterFootprintLinear&&!(Number(n.waterFootprintRadiusCells)>0);
    };
    const eligible=(dx:number,dy:number)=>validDry(dx,dy)&&offsets.every(([x,y])=>validDry(dx+x,dy+y));
    const landform=this.qaLandform&&this.hasG02Preview&&revised&&eligible(0,0);
    const falloff=landform?offsets.filter(([dx,dy])=>!eligible(dx,dy)):[];
    const form=new Float32Array(81);
    if(landform){
      const at=(x:number,y:number)=>{
        const cx=Math.floor(x+.5),cy=Math.floor(y+.5);
        if(!lookup(cx,cy))return Number.NaN;
        return elev(cx,cy,x-cx+.5,y-cy+.5);
      };
      for(let v=0;v<=8;v++)for(let u=0;u<=8;u++){
        const x=chunk.x+u/8-.5,y=chunk.y+v/8-.5,h=at(x,y);
        const a=[at(x-.44,y),at(x+.44,y),at(x,y-.44),at(x,y+.44)];
        const b=[at(x-.91,y-.48),at(x+.91,y+.48),at(x-.48,y+.91),at(x+.48,y-.91)];
        if(![h,...a,...b].every(Number.isFinite))continue;
        const mean=(t:number[])=>t.reduce((sum,k)=>sum+k,0)/t.length;
        // Local rank rather than directional shading: terraces on a linear slope stay neutral.
        const bend=(h-mean(a))*.40+(h-mean(b))*.60;
        form[v*9+u]=Math.sign(bend)*smooth((Math.abs(bend)-.002)/.020);
      }
    }
    let alteredTexels=0;
    const relief=new Float32Array(81);''')
sub('      // Recede open-water pigment inside known water and leave a softly','''      if(landform){
        let blend=1;
        for(const [dx,dy] of falloff){
          const xu=limit(u-dx)+dx,yv=limit(v-dy)+dy;
          blend=Math.min(blend,smooth(Math.hypot(u-xu,v-yv)/.35));
        }
        const raw=(form[n]*(1-fx)+form[n+1]*fx)*(1-fy)+(form[n+9]*(1-fx)+form[n+10]*fx)*fy;
        const formAmount=raw*blend;
        if(Math.abs(formAmount)>.02)alteredTexels++;
        if(formAmount>0){artR+=22*formAmount;artG+=7*formAmount;artB-=13*formAmount;}
        else{const depression=-formAmount;pigment*=1-.46*depression;artR-=18*depression;artG-=6*depression;artB+=7*depression;}
      }
      // Recede open-water pigment inside known water and leave a softly''')
sub('    ctx.putImageData(img,0,0);','''    ctx.putImageData(img,0,0);
    if(alteredTexels){const q=globalThis as any;q.__qaLandformMaterialTexels=(q.__qaLandformMaterialTexels??0)+alteredTexels;}''')
p.write_text(s)
