from pathlib import Path
import os
mode=os.environ['QA_SOURCE_PROJECTION']
assert mode in ['planar','slope']
q=Path('repo/web/src/render/field-terrain-compositor.ts');s=q.read_text()
a='    const relief=new Float32Array(81);'
assert s.count(a)==1
s=s.replace(a,'''    const source=(globalThis as any).__qaSourcedMaterials as {means:number[];pixels:number[]}[]|null|undefined;
    const waterOrMissing=(c:TerrainChunk|undefined)=>!c||c.waterKind!=='None'||c.waterFootprintLinear||Number(c.waterFootprintRadiusCells)>0;
    const hasSource=revised&&source?.length===6&&!waterOrMissing(chunk);
    const loaded=hasSource?source!:null;
    const shoreExclusion=loaded?offsets.filter(([x,y])=>waterOrMissing(lookup(chunk.x+x,chunk.y+y))):[];
    const grid=loaded?new Float32Array(81*7):null;
    const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
    if(grid){
      for(let j=0;j<=8;j++)for(let i=0;i<=8;i++){
        const u=i/8,v=j/8,gx=chunk.x+u-.5,gy=chunk.y+v-.5;
        const ix=Math.floor(gx),iy=Math.floor(gy),fx=smooth(gx-ix),fy=smooth(gy-iy),k=(j*9+i)*7;
        const mix=(x:(c:TerrainChunk)=>number)=>{
          const cc=(dx:number,dy:number)=>{const n=lookup(ix+dx,iy+dy);return x(n&&!waterOrMissing(n)?n:chunk);};
          return lerp(lerp(cc(0,0),cc(1,0),fx),lerp(cc(0,1),cc(1,1),fx),fy);
        };
        const h=(x:number,y:number)=>{const cx=Math.floor(x+.5),cy=Math.floor(y+.5);return elev(cx,cy,x-cx+.5,y-cy+.5);};
        const dx=(h(gx+.125,gy)-h(gx-.125,gy))*4,dy=(h(gx,gy+.125)-h(gx,gy-.125))*4;
        const slope=Math.hypot(dx,dy);
        grid[k+4]=dx;grid[k+5]=dy;grid[k+6]=h(gx,gy);
        const rock=smooth((mix(c=>c.rockCoverage01??0)*(1+Math.min(1,slope*1.7))-.14)/.60);
        const forest=smooth((mix(c=>c.forestCoverage01??0)-.11)/.64)*(1-rock);
        grid[k+1]=forest;grid[k+2]=rock;
        grid[k]=Math.max(0,(1-rock-forest)*smooth((mix(c=>c.grassCoverage01??0)+.25)/.8));
        let wet=1;
        for(const [dx,dy] of shoreExclusion){
          const dist=Math.hypot(u-dx-limit(u-dx),v-dy-limit(v-dy));
          wet=Math.min(wet,smooth((dist-.38)/.34));
        }
        grid[k+3]=wet;
      }
      const state=globalThis as any;state.__qaSourcedBuilds=(state.__qaSourcedBuilds??0)+1;
    }
    // Two continuous world-coordinate scales. All texture frequencies share both
    // sides of a chunk edge. The high-frequency field is softened at distance.
    const sampleSrc=(asset:number,channel:number,x:number,y:number)=>{
      const t=loaded![asset];
      const wrap=(v:number)=>((v%96)+96)%96;
      const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
      const at=(a:number,b:number)=>t.pixels[(wrap(b)*96+wrap(a))*3+channel];
      return lerp(lerp(at(i,j),at(i+1,j),u),lerp(at(i,j+1),at(i+1,j+1),u),v);
    };
'''+a)
a='      d[k]=(r+light+pigment)*waterWeight+bankR*silt;'
assert s.count(a)==1
s=s.replace(a,'''      if(grid){
        const m=(ch:number)=>lerp(lerp(grid[n*7+ch],grid[(n+1)*7+ch],fx),lerp(grid[(n+9)*7+ch],grid[(n+10)*7+ch],fx),fy);
        const protect=m(3);
        if(protect>1e-5){
          const fade=1-.76*protect;
          const basis=[r+light+pigment*fade,g+light+pigment*.87*fade,b+light*.8+pigment*.65*fade];
          for(let layer=0;layer<3;layer++){
            const w=m(layer)*protect;
            if(w<.02)continue;
            const x=93*(.87*gx+.24*gy)+17*layer,y=93*(-.24*gx+.87*gy)+23*layer;
            const X=27*(-.41*gx+.91*gy)+17*layer,Y=27*(.91*gx+.41*gy)+23*layer;
            const map=layer*2;
            const dx=m(4),dy=m(5),h=m(6);
            const s=Math.hypot(dx,dy);
            const useSlope=__QA_SLOPE__&&layer===2?smooth((s-.13)/.39):0;
            const sx=0.32+Math.abs(dx),sy=0.32+Math.abs(dy);
            const sideWeight=sx/(sx+sy);
            const xFace=51*gy+12,yFace=101*h+23;
            const zFace=56*gx+39,tFace=101*h+23;
            if(useSlope>.01){const q=globalThis as any;q.__qaRockSlopeSamples=(q.__qaRockSlopeSamples??0)+1;}
            const side=(asset:number,c:number)=>lerp(sampleSrc(asset,c,xFace,yFace),sampleSrc(asset,c,zFace,tFace),sideWeight);
            const fine=.58;
            const ny=lerp(sampleSrc(map+1,1,x,y),useSlope>0?side(map+1,1):0,useSlope)-loaded![map+1].means[1];
            const nx=lerp(sampleSrc(map+1,0,x,y),useSlope>0?side(map+1,0):0,useSlope)-loaded![map+1].means[0];
            const cue=(nx*.16-ny*.22)*fine;
            for(let c=0;c<3;c++){
              const mean=loaded![map].means[c];
              const rgb=(lerp(sampleSrc(map,c,x,y),useSlope>0?side(map,c):0,useSlope)-mean)*fine+(sampleSrc(map,c,X,Y)-mean)*.30;
              const ecology=layer===1?[-2,-9,-11][c]:layer===2?[5,4,2][c]:[2,5,1][c];
              basis[c]+=(rgb*.48+cue+ecology)*w;
            }
          }
          d[k]=basis[0];d[k+1]=basis[1];d[k+2]=basis[2];d[k+3]=255;
          continue;
        }
      }
'''+a)
q.write_text(s.replace('__QA_SLOPE__','true' if mode=='slope' else 'false'))
