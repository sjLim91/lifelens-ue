from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
k='  const samples=17,pixels=new Float32Array(samples*samples),mixes=new Float32Array(samples*samples);'
assert s.count(k)==1
s=s.replace(k,k+'\n  const exposure=new Float32Array(samples*samples);')
k='  for(let j=0;j<samples;j++)for(let i=0;i<samples;i++){'
assert s.count(k)==1
s=s.replace(k,"""  const observedRock=(u:number,v:number)=>{
    const x=chunk.x+u-.5,y=chunk.y+v-.5,cx=Math.floor(x),cy=Math.floor(y);
    const fx=smooth(x-cx),fy=smooth(y-cy);
    const at=(a:number,b:number)=>{
      const c=lookup(a,b);return c&&dryFieldChunk(c)?limit(c.rockCoverage01??0):limit(chunk.rockCoverage01??0);
    };
    return (at(cx,cy)*(1-fx)+at(cx+1,cy)*fx)*(1-fy)+(at(cx,cy+1)*(1-fx)+at(cx+1,cy+1)*fx)*fy;
  };
"""+k)
k='    const diffuse=(.60-.66*dx-.44*dy)/Math.hypot(1,dx,dy);'
assert s.count(k)==1
s=s.replace(k,k+"""
    const grade=Math.hypot(dx,dy)/2.5;
    // Exposed rock is only a surface treatment where the input supports both
    // actual slope and significant observed rock cover. It adds no objects.
    exposure[k]=.78*guard*smooth((observedRock(u,v)-.35)/.48)*smooth((grade-.075)/.25);
""")
k="""  return (u:number,v:number,old:number)=>{
    const guard=interpolate(mixes,u*16,v*16);
    return old+(interpolate(pixels,u*16,v*16)-old)*guard;
  };"""
assert s.count(k)==1
s=s.replace(k,"""  return {
    light:(u:number,v:number,old:number)=>{
      const guard=interpolate(mixes,u*16,v*16);
      return old+(interpolate(pixels,u*16,v*16)-old)*guard;
    },
    rock:(u:number,v:number)=>interpolate(exposure,u*16,v*16),
  };""")
k="""    const directionalLight=revised&&new URLSearchParams(globalThis.location?.search??'').get('g02landshade')==='1'
      ?directionalReliefMap(chunk,lookup,elev):null;"""
assert s.count(k)==1
s=s.replace(k,"""    const landShadeMode=new URLSearchParams(globalThis.location?.search??'').get('g02landshade');
    const directionalLight=revised&&(landShadeMode==='1'||landShadeMode==='rock')
      ?directionalReliefMap(chunk,lookup,elev):null;""")
k='      const light=directionalLight?.(u,v,oldLight)??oldLight;'
assert s.count(k)==1
s=s.replace(k,"""      const light=landShadeMode==='1'?(directionalLight?.light(u,v,oldLight)??oldLight):oldLight;
      const exposed=landShadeMode==='rock'?(directionalLight?.rock(u,v)??0):0;""")
k='      d[k+3]=255;'
assert s.count(k)==1
s=s.replace(k,"""      if(exposed>0){
        const lithic=light*.92;
        d[k]=d[k]*(1-exposed)+(151+lithic)*exposed;
        d[k+1]=d[k+1]*(1-exposed)+(139+lithic)*exposed;
        d[k+2]=d[k+2]*(1-exposed)+(122+lithic*.82)*exposed;
      }
"""+k)
p.write_text(s)
