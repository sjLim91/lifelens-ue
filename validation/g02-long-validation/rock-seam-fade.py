from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
a='    let stoneTexels=0;'
edit(a,'''    const seamGuard:Array<readonly [number,number]>=[];
    if(dryStone&&typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaSeamFade')==='1'){
      const stoneAllowed=(x:number,y:number)=>[[0,0],...offsets].every(([dx,dy])=>{
        const c=lookup(x+dx,y+dy);
        return !!c&&c.waterKind==='None'&&!c.waterFootprintLinear&&!(Number(c.waterFootprintRadiusCells)>0);
      });
      for(const [dx,dy] of offsets)
        if(!stoneAllowed(chunk.x+dx,chunk.y+dy))seamGuard.push([dx,dy]);
      if(seamGuard.length){const q=globalThis as any;q.__qaFadeTextures=(q.__qaFadeTextures??0)+1;}
    }
'''+a)
a='        if(weight>.015){'
edit(a,'''        if(seamGuard.length&&weight>.015){
          let fade=1;
          for(const [dx,dy] of seamGuard){
            const ax=limit(u-dx)+dx,ay=limit(v-dy)+dy;
            fade=Math.min(fade,smooth(Math.hypot(u-ax,v-ay)/.32));
          }
          weight*=fade;
        }
'''+a)
p.write_text(s)
