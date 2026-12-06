"""검증 전용. 지형 높이는 변경하지 않고 마른 지면의 조명 표본 사이를 매끈하게 잇는다."""
from pathlib import Path
from runpy import run_path
r=Path(__file__)
run_path(str(r.with_name('core-weather-visual.py')))
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def e(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
e('    let brushChanged=0;\n    const relief=new Float32Array(81);',"""    let brushChanged=0;
    const lightMode=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaContinuousLight')==='1';
    let lightSafe=lightMode&&revised;
    if(lightSafe){
      for(let y=-2;y<=2&&lightSafe;y++)for(let x=-2;x<=2;x++){
        const c=lookup(chunk.x+x,chunk.y+y);
        if(!c||c.waterKind!=='None'||c.waterFootprintLinear||Number(c.waterFootprintRadiusCells)>0){lightSafe=false;break;}
      }
    }
    const relief=new Float32Array(81);
    const roundRelief=lightSafe?new Float32Array(121):null;
    if(roundRelief)for(let y=-1;y<=9;y++)for(let x=-1;x<=9;x++){
      roundRelief[(y+1)*11+x+1]=fieldTerrainRelief(chunk.x+x/8-.5,chunk.y+y/8-.5,lookup,elev);
    }
    const cubic=(a:number,b:number,c:number,d:number,t:number)=>{
      const m=(c-a)*.5,n=(d-b)*.5,k=c-b;
      return limit(b+t*(m+t*(3*k-2*m-n+t*(m+n-2*k))),Math.min(b,c),Math.max(b,c));
    };""")
e('    for(let j=0;j<this.size;j++)for(let i=0;i<this.size;i++){','''    let lightTexels=0,lightEdges=0,lightDeltaSum=0;
    for(let j=0;j<this.size;j++)for(let i=0;i<this.size;i++){''')
e('''      const light=(relief[n]*(1-fx)+relief[n+1]*fx)*(1-fy)
        +(relief[n+9]*(1-fx)+relief[n+10]*fx)*fy;''','''      const baselineLight=(relief[n]*(1-fx)+relief[n+1]*fx)*(1-fy)
        +(relief[n+9]*(1-fx)+relief[n+10]*fx)*fy;
      let light=baselineLight;
      if(roundRelief){
        const b=y*11+x,j=roundRelief;
        const a0=cubic(j[b],j[b+1],j[b+2],j[b+3],fx);
        const a1=cubic(j[b+11],j[b+12],j[b+13],j[b+14],fx);
        const a2=cubic(j[b+22],j[b+23],j[b+24],j[b+25],fx);
        const a3=cubic(j[b+33],j[b+34],j[b+35],j[b+36],fx);
        const fitted=cubic(a0,a1,a2,a3,fy);
        // Same physical relief endpoints. Fade back to the original color at
        // chunks next to the protected water/streaming perimeter.
        const margin=smooth(Math.min(u,v,1-u,1-v)/.12);
        const delta=(fitted-baselineLight)*margin;
        light=baselineLight+delta;
        lightTexels+=Number(Math.abs(delta)>.125);lightDeltaSum+=Math.abs(delta);
        if(margin<.125&&Math.abs(delta)>.5)lightEdges++;
      }''')
e('    ctx.putImageData(img,0,0);\n    if(stoneTexels)', '''    ctx.putImageData(img,0,0);
    const q=(globalThis as any).__qaContinuousLightStats;
    if(q){q.textures++;q.dryTextures+=Number(lightSafe);q.changedTexels+=lightTexels;q.edgeTexels+=lightEdges;q.delta+=lightDeltaSum;}
    if(stoneTexels)''')
p.write_text(s)
