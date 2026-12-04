from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
a='    const relief=new Float32Array(81);'
edit(a,'''    const materials=revised&&chunk.waterKind==='None'&&!chunk.waterFootprintLinear
      &&!(Number(chunk.waterFootprintRadiusCells)>0)&&['calibrated','calibrated-fast'].includes((globalThis as any).__qaTerrainLayers);
    const matProtection=materials?offsets.filter(([dx,dy])=>{
      const c=lookup(chunk.x+dx,chunk.y+dy);
      return !c||c.waterKind!=='None'||c.waterFootprintLinear||Number(c.waterFootprintRadiusCells)>0;
    }):[];
    type MaterialNode=[number,number,number,number,number];
    const mix=(a:number,b:number,f:number)=>a+(b-a)*f;
    const blend=(x:number,y:number,read:(c:TerrainChunk)=>number)=>{
      const L=Math.floor(x),T=Math.floor(y),u=smooth(x-L),v=smooth(y-T);
      const get=(dx:number,dy:number)=>{const c=lookup(L+dx,T+dy);return read(c?.waterKind==='None'?c:chunk);};
      return mix(mix(get(0,0),get(1,0),u),mix(get(0,1),get(1,1),u),v);
    };
    // Shared world-coordinate endpoints avoid a phase shift across a tile.
    const fastMaterials=materials&&(globalThis as any).__qaTerrainLayers==='calibrated-fast';
    const mSide=25;
    const grains=fastMaterials?new Float32Array(mSide*mSide*3):null;
    if(grains)for(let j=0;j<mSide;j++)for(let i=0;i<mSide;i++){
      const x=chunk.x+i/(mSide-1)-.5,y=chunk.y+j/(mSide-1)-.5,k=(j*mSide+i)*3;
      grains[k]=terrainPigment(x*48+y*10,y*32-x*6,salt^119);
      grains[k+1]=terrainPigment(x*14+y*2,y*19-x*4,salt^327);
      grains[k+2]=terrainPigment(x*7.5+y*2.7,y*8.4-x*2.4,salt^419);
    }
    const grainAt=(u:number,v:number,c:number)=>{
      const x=Math.floor(u*(mSide-1)),y=Math.floor(v*(mSide-1)),m=(y*mSide+x)*3+c;
      const fx=u*(mSide-1)-x,fy=v*(mSide-1)-y,dy=mSide*3,g=grains!;
      return mix(mix(g[m],g[m+3],fx),mix(g[m+dy],g[m+dy+3],fx),fy);
    };
    const matNodes:MaterialNode[]=[];
    if(materials) for(let my=0;my<=8;my++)for(let mx=0;mx<=8;mx++){
      const X=chunk.x+mx/8-.5,Y=chunk.y+my/8-.5;
      const H=(x:number,y:number)=>{
        const cx=Math.floor(x+.5),cy=Math.floor(y+.5);
        return elev(cx,cy,x-cx+.5,y-cy+.5);
      };
      const dx=(H(X+.125,Y)-H(X-.125,Y))*4,dy=(H(X,Y+.125)-H(X,Y-.125))*4;
      const slope=Math.min(1,Math.hypot(dx,dy)*3.4);
      const rock=blend(X,Y,c=>limit(c.rockCoverage01??0))*smooth((slope-.08)/.32);
      const grass=blend(X,Y,c=>limit(c.grassCoverage01??0));
      const forest=blend(X,Y,c=>limit(c.forestCoverage01??0));
      matNodes.push([rock,grass,forest,Number.isFinite(dx)?dx:0,Number.isFinite(dy)?dy:0]);
    }
'''+a)
a='      d[k]=(r+light+pigment)*waterWeight+bankR*silt;'
edit(a,'''      if(materials){
        let safe=1;
        for(const [dx,dy] of matProtection){
          const X=limit(u-dx)+dx,Y=limit(v-dy)+dy;
          safe=Math.min(safe,smooth((Math.hypot(u-X,v-Y)-.12)/.20));
        }
        if(safe>0){
          const m=(j:number)=>mix(mix(matNodes[n][j],matNodes[n+1][j],fx),mix(matNodes[n+9][j],matNodes[n+10][j],fx),fy);
          const dx=m(3),dy=m(4);
          // Distinct continuous material bands. Foliage is fine and broken,
          // litter lies at a different scale, and visible mineral faces
          // follow the real terrain gradient instead of a repeating tile.
          const leaf=grains?grainAt(u,v,0):terrainPigment(gx*48+gy*10,gy*32-gx*6,salt^119);
          const humus=grains?grainAt(u,v,1):terrainPigment(gx*14+gy*2,gy*19-gx*4,salt^327);
          const stone=terrainPigment(gx*19+gy*5+dx*4,gy*47-gx*8+dy*12,salt^649);
          const middle=grains?grainAt(u,v,2):terrainPigment(gx*7.5+gy*2.7,gy*8.4-gx*2.4,salt^419);
          const rock=smooth((m(0)*(.68+.22*stone+.14*middle)-.055)/.29);
          const canopy=smooth(m(2))*(1-rock), grass=smooth(m(1))*(1-rock)*(1-canopy);
          // Restrict mineral to a neutral slate color; the material faces
          // carry structure instead of painting a broad magenta slope.
          const split=rock*(.36+.14*smooth((middle+.45)/.9));
          const litter=canopy*.22;
          const materialR=mix(mix(r,151,split),132,litter)-2*grass;
          const materialG=mix(mix(g,153,split),122,litter)+6*grass;
          const materialB=mix(mix(b,140,split),94,litter)-3*grass;
          const grain=(leaf*15*grass+humus*17*canopy+(stone*21+middle*13)*rock);
          const exposed=safe*Math.min(1,rock+canopy*.72+grass*.78);
          d[k]=mix(r+light+pigment,materialR+light+grain,exposed);
          d[k+1]=mix(g+light+pigment*.87,materialG+light+grain*.86,exposed);
          d[k+2]=mix(b+light*.8+pigment*.65,materialB+light*.8+grain*.72,exposed);
          d[k+3]=255;
          continue;
        }
      }
'''+a)
p.write_text(s)
