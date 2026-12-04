from pathlib import Path
import os
mode=os.environ['QA_SKY_EXPOSURE']
assert mode in ['stock','sky-view']
if mode=='stock':
    raise SystemExit(0)
p=Path('repo/web/src/render/field-terrain-compositor.ts');s=p.read_text()
anchor='    const relief=new Float32Array(81);'
# Cached real terrain texture only. No dynamic renderer/query change.
assert s.count(anchor)==1
s=s.replace(anchor,'''    const protectedTerrain=(c:TerrainChunk|undefined)=>!c||c.waterKind!=='None'||c.waterFootprintLinear||Number(c.waterFootprintRadiusCells)>0;
    const skyMode=revised&&!protectedTerrain(chunk);
    const sky=skyMode?new Float32Array(81):null;
    if(sky){
      const safeOffsets=[-1,0,1].flatMap(dy=>[-1,0,1].map(dx=>[dx,dy])).filter(([dx,dy])=>protectedTerrain(lookup(chunk.x+dx,chunk.y+dy)));
      const dirs=[[1,0],[0,1],[-1,0],[0,-1],[.7071,.7071],[-.7071,.7071],[-.7071,-.7071],[.7071,-.7071]];
      const sampleH=(X:number,Y:number)=>{
        const cx=Math.floor(X+.5),cy=Math.floor(Y+.5);
        const c=lookup(cx,cy);
        return protectedTerrain(c)?null:elev(cx,cy,X-cx+.5,Y-cy+.5);
      };
      for(let j=0;j<=8;j++)for(let i=0;i<=8;i++){
        const u=i/8,v=j/8,X=chunk.x+u-.5,Y=chunk.y+v-.5;
        let safety=1;
        for(const [dx,dy] of safeOffsets){
          const ex=u-limit(u-dx)-dx,ey=v-limit(v-dy)-dy;
          safety=Math.min(safety,smooth((Math.hypot(ex,ey)-.42)/.32));
        }
        if(safety<=0)continue;
        const origin=sampleH(X,Y);
        if(origin===null||!Number.isFinite(origin))continue;
        let lostSky=0,openness=0,fullySampled=true;
        for(const [dx,dy] of dirs){
          let horizon=-Infinity;
          for(const dist of [.25,.50,.90,1.35]){
            const h=sampleH(X+dx*dist,Y+dy*dist);
            if(h===null||!Number.isFinite(h)){fullySampled=false;break;}
            horizon=Math.max(horizon,2.25*(h-origin)/dist);
          }
          if(!fullySampled)break;
          lostSky+=Math.max(0,horizon)*Math.max(0,horizon)/(1+horizon*horizon);
          openness+=Math.max(0,-horizon)/(1+Math.abs(horizon));
        }
        if(fullySampled)sky[j*9+i]=safety*limit(34*(openness/8)-72*(lostSky/8),-22,12);
      }
      if(sky.some(x=>Math.abs(x)>.5)){
        const state=globalThis as any;state.__qaSkyBuilds=(state.__qaSkyBuilds??0)+1;
      }
    }
'''+anchor)
anchor='      const light=(relief[n]*(1-fx)+relief[n+1]*fx)*(1-fy)'
assert s.count(anchor)==1
s=s.replace(anchor,'''      const ambient=sky?(sky[n]*(1-fx)+sky[n+1]*fx)*(1-fy)
        +(sky[n+9]*(1-fx)+sky[n+10]*fx)*fy:0;
      const light=ambient+(relief[n]*(1-fx)+relief[n+1]*fx)*(1-fy)''')
p.write_text(s)
