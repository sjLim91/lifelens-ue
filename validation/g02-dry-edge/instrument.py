from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def replace_once(old,new):
 global s
 assert s.count(old)==1, old
 s=s.replace(old,new)
replace_once("  const raw=c.elevationSamples;","""  const raw=c.elevationSamples;
  const qaDry=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qadryedge')==='1';
  const rows=[[-1,0,1],[1,0,2],[0,-1,4],[0,1,8]] as const;
  let dryEdges=0;
  if(qaDry&&mask===0)for(const [dx,dy,bit] of rows){
   const neighbor=lookup(c.x+dx,c.y+dy);
   if(!neighbor||!this.valid(neighbor)||!neighbor.elevationSamples)continue;
   let validNeighbor=true;
   for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)if(!this.valid(lookup(neighbor.x+x,neighbor.y+y)))validNeighbor=false;
   if(!validNeighbor)continue;
   const heights=neighbor.elevationSamples;
   let agree=true;
   for(let i=0;i<=16;i++){
    const a=dx?i*17+(dx>0?16:0):(dy>0?272:0)+i;
    const b=dx?i*17+(dx>0?0:16):(dy>0?0:272)+i;
    if(raw[a]!==heights[b]){agree=false;break;}
   }
   if(agree)dryEdges|=bit;
  }
  const qaKey=mask|(dryEdges<<9);
  const refineDry=(x:number,y:number)=>Boolean(
   (x===0&&(dryEdges&1))||(x===12&&(dryEdges&2))||
   (y===0&&(dryEdges&4))||(y===12&&(dryEdges&8)));
""")
replace_once('pool.get(mask)','pool.get(qaKey)')
replace_once('if(x===0||x===side){const k=', 'if(x===0||x===side){if(dryEdges&(x===0?1:2))return at(x,y);const k=')
replace_once('if(y===0||y===side){const k=', 'if(y===0||y===side){if(dryEdges&(y===0?4:8))return at(x,y);const k=')
replace_once('   if(refine)for(const [a,b,c,d] of sides(x,y))','   if(refineDry(x,y))refine=true;\n   if(refine)for(const [a,b,c,d] of sides(x,y))')
replace_once('pool.set(mask,result);this.meshes.set(raw,pool);return result;','''pool.set(qaKey,result);this.meshes.set(raw,pool);
  if(dryEdges&&qaDry){
   const w=globalThis as any;
   (w.__qaDryEdgeReceipts??={})[c.x+':'+c.y]=dryEdges;
  }
  return result;''')
p.write_text(s)
