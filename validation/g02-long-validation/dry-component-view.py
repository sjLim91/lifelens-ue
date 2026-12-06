"""검증 전용. 실제 지형에서 높이 명암과 장식용 안료 성분을 독립해 확인한다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('core-weather-visual.py')))
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def change(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
change('  phaseOverride?:number,', '  phaseOverride?:number,matte=false,')
change('  const variance=(meadow+fiber)*amount;', '  const variance=matte?0:(meadow+fiber)*amount;')
change('  const woodland=(Math.sin(gx*7.1+phase)', '  const woodland=matte?0:(Math.sin(gx*7.1+phase)')
change('    let brushChanged=0;', '''    const qView=typeof location==='undefined'?null:new URLSearchParams(location.search).get('qaDryComponent');
    const qMode=this.hasG02Preview&&revised&&(qView==='no-relief'||qView==='matte')
      &&[...offsets,[0,0]].every(([dx,dy])=>{
       const c=lookup(chunk.x+dx,chunk.y+dy);
       return !!c&&c.waterKind==='None'&&!c.waterFootprintLinear&&!(Number(c.waterFootprintRadiusCells)>0);
      })?qView:null;
    const qStat=(globalThis as any).__qaDryComponentStats;
    if(qStat){qStat.textures++;if(qMode)qStat.dryTextures++;}
    let brushChanged=0;''')
change('      const [r,g,b]=fieldWorldGroundColor(seed,chunk.x,chunk.y,u,v,lookup,readPalette,sharedPhase);',
'''      // Hold the original color on the chunk boundary. The diagnostic must not create a false seam.
      const margin=qMode?smooth(Math.min(u,1-u,v,1-v)/.16):0;
      let [r,g,b]=fieldWorldGroundColor(seed,chunk.x,chunk.y,u,v,lookup,readPalette,sharedPhase);
      if(qMode==='matte'&&margin>0){
       const c=fieldWorldGroundColor(seed,chunk.x,chunk.y,u,v,lookup,readPalette,sharedPhase,true);
       r+=(c[0]-r)*margin;g+=(c[1]-g)*margin;b+=(c[2]-b)*margin;
      }''')
change('      const light=(relief[n]*(1-fx)+relief[n+1]*fx)*(1-fy)\n        +(relief[n+9]*(1-fx)+relief[n+10]*fx)*fy;',
'''      const light=((relief[n]*(1-fx)+relief[n+1]*fx)*(1-fy)
        +(relief[n+9]*(1-fx)+relief[n+10]*fx)*fy)*(qMode==='no-relief'?1-margin:1);''')
change('      // Recede open-water pigment inside known water and leave a softly',
'''      if(qMode==='matte'){const a=1-margin;pigment*=a;artR*=a;artG*=a;artB*=a;}
      if(qMode&&qStat&&margin>0){qStat.testedTexels++;if(margin===1)qStat.fullWeightTexels++;}
      // Recede open-water pigment inside known water and leave a softly''')
p.write_text(s)
