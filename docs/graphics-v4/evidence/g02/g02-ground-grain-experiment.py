from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
k='function fieldDrySubstrate(chunk:TerrainChunk,lookup:FieldTerrainLookup){'
assert s.count(k)==1
s=s.replace(k,k.replace('lookup:FieldTerrainLookup','lookup:FieldTerrainLookup,stamps:boolean'))
k='  const uncertain=ring.flatMap((c,i)=>dryFieldChunk(c)?[]:[i]);'
assert s.count(k)==1
s=s.replace(k,k+"""
  const marks=new Map<number,readonly [number,number,number,number]>();
  const getMark=(x:number,y:number,salt:number)=>{
    const key=(x&65535)*65536+(y&65535);
    let m=marks.get(key);
    if(!m){
      m=[terrainPigment(x,y,salt^473),terrainPigment(x,y,salt^727),terrainPigment(x,y,salt^39515),terrainPigment(x,y,salt^67141)];
      marks.set(key,m);
    }
    return m;
  };""")
k='    const realShape=.52*shade;'
assert s.count(k)==1
s=s.replace(k,k+"""
    if(stamps){
      // Absolute-world, jittered pigment marks, not additional plant entities.
      // Every mark reaches zero opacity inside its cell, including at crop edges.
      const wx=gx*18+gy*3.4,wy=gy*20-gx*5.2;
      const ix=Math.floor(wx),iy=Math.floor(wy);
      const q=getMark(ix,iy,salt);
      const x=wx-ix-.5-q[0]*.48,y=wy-iy-.5-q[1]*.35;
      const slope=q[0]*.95-.20;
      const leafy=(q[2]+.5)<(.15+g*.50+f*.12)*(1-r*.3);
      const radius=Math.hypot((x-y*slope)/.115,y/.27);
      const stem=smooth((1.10-radius)/.56);
      const bend=smooth((1.06-Math.hypot((x+.09+y*.65)/.090,(y+.065)/.22))/.60);
      const stone=smooth((1.04-Math.hypot(x/.19,y/.105))/.55);
      const shadow=smooth((1.08-Math.hypot((x-.035)/.20,(y-.06)/.105))/.55);
      const scatter=leafy?(stem*.66+bend*.34):stone*(r*.75+.12)*(q[3]>.04?1:0);
      const cellFade=smooth(Math.min(wx-ix,1+ix-wx,wy-iy,1+iy-wy)/.11);
      const speckle=guard*cellFade*(scatter*(q[3]>.03?22:-24)-shadow*(leafy?3:6));
      return [guard*(realShape+23*warm+woven)+speckle*.96,
        guard*(realShape-7*warm+woven*.92)+speckle,
        guard*(realShape*.86-21*warm+woven*.68)+speckle*.65];
    }""")
k="""    const drySubstrate=revised&&new URLSearchParams(globalThis.location?.search??'').get('g02substrate')==='1'
      ?fieldDrySubstrate(chunk,lookup):null;"""
assert s.count(k)==1
s=s.replace(k,"""    const detailMode=new URLSearchParams(globalThis.location?.search??'').get('g02substrate');
    const drySubstrate=revised&&(detailMode==='1'||detailMode==='2')?fieldDrySubstrate(chunk,lookup,detailMode==='2'):null;""")
p.write_text(s)
