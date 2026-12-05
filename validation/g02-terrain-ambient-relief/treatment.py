"""QA only: compare ambient concavity relief with the existing soft exposed slabs."""
from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
edit("    const sculpt=rockMode==='2';","    const ambientRelief=rockMode==='3';\n    const sculpt=rockMode==='2'||ambientRelief;")
edit('    let stoneTexels=0;','    let stoneTexels=0,ambientTexels=0;\n    const groundRelief=new Float32Array(ambientRelief?81:0);')
edit('''        const rock=coverAt(x,y)[0];''','''        if(ambientRelief){
          const h=readH(x,y);
          let bowl=0,nR=0;
          // Opposite samples cancel the tilt of a straight slope. Real valleys
          // see more terrain in opposite directions than an open ridge does.
          for(const d of [.55,1.05])for(const [ux,uy] of [[1,0],[0,1],[.70710678,.70710678],[.70710678,-.70710678]]){
            const a=readH(x+d*ux,y+d*uy),b=readH(x-d*ux,y-d*uy);
            if(Number.isFinite(a)&&Number.isFinite(b)&&Number.isFinite(h)){
              bowl+=Math.max(0,(a+b)*.5-h)/d;nR++;
            }
          }
          if(nR===8)groundRelief[iy*9+ix]=smooth((bowl/nR-.004)/.035);
        }
        const rock=coverAt(x,y)[0];''')
edit('''      // Recede open-water pigment inside known water and leave a softly''','''      if(dryStone&&ambientRelief){
        let shade=(groundRelief[n]*(1-fx)+groundRelief[n+1]*fx)*(1-fy)+(groundRelief[n+9]*(1-fx)+groundRelief[n+10]*fx)*fy;
        for(const [dx,dy] of protect){
          const a=limit(u-dx)+dx,b=limit(v-dy)+dy;
          shade*=smooth((Math.hypot(u-a,v-b)-.18)/.55);
        }
        if(shade>.015){
          artR-=26*shade;artG-=23*shade;artB-=17*shade;
          ambientTexels++;
        }
      }
      // Recede open-water pigment inside known water and leave a softly''')
edit('    if(stoneTexels){','    if(ambientTexels){const q=globalThis as any;q.__qaAmbientReliefTexels=(q.__qaAmbientReliefTexels??0)+ambientTexels;}\n    if(stoneTexels){')
p.write_text(s)
