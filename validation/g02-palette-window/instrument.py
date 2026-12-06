"""Restrict lookup memoization to a single real terrain material creation."""
from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
edit("  palette?:(chunk:TerrainChunk)=>[number,number,number],",
"""  palette?:(chunk:TerrainChunk)=>[number,number,number],
  phaseOverride?:number,""")
edit("const gx=chunkX+u-.5,gy=chunkY+v-.5,phase=code(seed)*17.3;",
     "const gx=chunkX+u-.5,gy=chunkY+v-.5,phase=phaseOverride??code(seed)*17.3;")
a=s.index('  private create(seed:string,chunk:TerrainChunk,')
b=s.index('    const tex=document.createElement',a)
old=s[a:b]
assert "if(typeof document==='undefined')return null;" in old
s=s[:b]+"""    const qa=(globalThis as unknown as {__qaPaletteWork?:{hits:number;misses:number;creates:number;costs:number[]}}).__qaPaletteWork;
    const fast=location.search.includes('qaPaletteWindow=1');
    const sharedPhase=fast?code(seed)*17.3:undefined;
    if(fast){
      const source=lookup,seen=new Uint8Array(81),cache:Array<TerrainChunk|undefined>=new Array(81);
      lookup=(x,y)=>{
        const dx=x-chunk.x,dy=y-chunk.y;
        if(!Number.isInteger(dx)||!Number.isInteger(dy)||Math.abs(dx)>4||Math.abs(dy)>4)return source(x,y);
        const id=(dy+4)*9+(dx+4);
        if(!seen[id]){cache[id]=source(x,y);seen[id]=1;if(qa)qa.misses++;}
        else if(qa)qa.hits++;
        return cache[id];
      };
    }
"""+s[b:]
edit("fieldWorldGroundColor(seed,chunk.x,chunk.y,u,v,lookup,readPalette)",
     "fieldWorldGroundColor(seed,chunk.x,chunk.y,u,v,lookup,readPalette,sharedPhase)")
edit("seed,chunk.x+dx,chunk.y+dy,localU,localV,lookup,readPalette,",
     "seed,chunk.x+dx,chunk.y+dy,localU,localV,lookup,readPalette,sharedPhase,")
edit("      const created=this.create(seed,chunk,lookup,elev,radial);","""      const qa=(globalThis as unknown as {__qaPaletteWork?:{creates:number;costs:number[]}}).__qaPaletteWork;
      const start=qa?performance.now():0;
      const created=this.create(seed,chunk,lookup,elev,radial);
      if(qa){qa.creates++;if(qa.costs.length<4000)qa.costs.push(performance.now()-start);}""")
p.write_text(s)
