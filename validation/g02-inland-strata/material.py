"""QA-only diffuse rock grain aligned to physical height values and observed rock cover."""
from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def sub(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
sub('  private projectedZoom=0;','''  private readonly qaStrata=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaInlandStrata')==='1';
  private projectedZoom=0;''')
sub('    const relief=new Float32Array(81);','''    const strata=this.qaStrata&&this.hasG02Preview&&revised&&chunk.waterKind==='None'
      &&!chunk.waterFootprintLinear&&!(Number(chunk.waterFootprintRadiusCells)>0);
    // Observed channels in a wider world-space neighborhood can lie across
    // a texture frontier. Hold the entirety of the surf/river margin stock.
    const marine:Array<readonly [number,number]>=[];
    if(strata)for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
      const n=lookup(chunk.x+dx,chunk.y+dy);
      if(n&&(n.waterKind==='Ocean'||n.waterKind==='River'||n.waterFootprintLinear))marine.push([dx,dy]);
    }
    const mask=new Float32Array(81),heightG=new Float32Array(81);
    if(strata){
      const at=(x:number,y:number)=>{
        const cx=Math.floor(x+.5),cy=Math.floor(y+.5);
        const own=lookup(cx,cy);
        if(!own)return Number.NaN;
        return elev(cx,cy,x-cx+.5,y-cy+.5);
      };
      for(let iy=0;iy<=8;iy++)for(let ix=0;ix<=8;ix++){
        const gx=chunk.x+ix/8-.5,gy=chunk.y+iy/8-.5,v=at(gx,gy);
        const sides=[at(gx-.14,gy),at(gx+.14,gy),at(gx,gy-.14),at(gx,gy+.14)];
        if(![v,...sides].every(Number.isFinite))continue;
        const slope=Math.hypot(sides[1]-sides[0],sides[3]-sides[2]);
        const rock=coverAt(gx,gy)[0],i=iy*9+ix;
        heightG[i]=v;
        mask[i]=smooth((slope-.003)/.025)*smooth((rock-.10)/.31);
      }
    }
    let brushChanged=0;
    const relief=new Float32Array(81);''')
sub('      // Recede open-water pigment inside known water and leave a softly','''      if(strata){
        let shield=1;
        for(const [dx,dy] of protectedTiles){
          const nearestX=limit(u-dx)+dx,nearestY=limit(v-dy)+dy;
          shield=Math.min(shield,smooth((Math.hypot(u-nearestX,v-nearestY)-.18)/.38));
        }
        for(const [dx,dy] of marine){
          const nx=limit(u-dx)+dx,ny=limit(v-dy)+dy;
          shield=Math.min(shield,smooth((Math.hypot(u-nx,v-ny)-1.00)/.55));
        }
        const interp=(f:Float32Array)=>(f[n]*(1-fx)+f[n+1]*fx)*(1-fy)+(f[n+9]*(1-fx)+f[n+10]*fx)*fy;
        const strength=interp(mask)*shield;
        if(strength>.02){
          brushChanged++;
          const actualH=interp(heightG),along=gx*.77+gy*.64;
          // Aperiodic along actual height, not a single repeated diagonal texture.
          // Neutral warm charcoal in shadow and sandstone/chalk at exposed high grain.
          const warp=terrainPigment(gx*7.4,gy*6.2,salt^1945);
          const lamina=terrainPigment(along*8.4+2.6*warp,actualH*109+3.2*warp,salt^9981);
          const fine=terrainPigment(gx*47,gy*51,salt^325);
          const fracture=smooth((lamina+.21)/.12)-smooth((lamina-.025)/.12);
          const fragment=smooth((terrainPigment(gx*13.2,gy*15.3,salt^311)+.23)/.41);
          const grain=(23*lamina-8*fracture)*fragment+9*fine;
          pigment*=1-.60*strength;
          artR+=(21+grain)*strength;
          artG+=(10+grain)*strength;
          artB+=(3+grain*.90)*strength;
        }
      }
      // Recede open-water pigment inside known water and leave a softly''')
sub('    ctx.putImageData(img,0,0);','''    ctx.putImageData(img,0,0);
    if(brushChanged){const q=globalThis as any;q.__qaStrataTexels=(q.__qaStrataTexels??0)+brushChanged;}''')
p.write_text(s)
