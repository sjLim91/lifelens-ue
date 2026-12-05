/** Geometry-only source fixture for next continuous distant forest prototype.
 * Input is the real product’s saved scene receipt, never a synthetic landscape. */
import fs from 'node:fs';
import assert from 'node:assert/strict';
const [source,indexText='0']=process.argv.slice(2);
const capture=JSON.parse(fs.readFileSync(source,'utf8'));
const shot=capture.viewports[Number(indexText)];
const {scene}=shot;
assert.equal(shot.testZoom,.88,'this is the distant composition only');
assert(scene.ground.length>0&&scene.plants.length>0&&scene.seed);
const species=['oak','pine','cedar'];
const positions=scene.plants.filter(p=>species.includes(p.species)).sort((a,b)=>a.gy-b.gy||a.gx-b.gx);
const minX=Math.min(...scene.ground.map(p=>p.x)),maxX=Math.max(...scene.ground.map(p=>p.x));
const minY=Math.min(...scene.ground.map(p=>p.y)),maxY=Math.max(...scene.ground.map(p=>p.y));
const cells=new Map(scene.ground.map(c=>[c.x+':'+c.y,c]));
const n=16;
function ground(gx,gy){
  const x=Math.floor(gx+.5),y=Math.floor(gy+.5);
  for(const ox of gx===x-.5?[0,-1]:[0])for(const oy of gy===y-.5?[0,-1]:[0]){
    const c=cells.get((x+ox)+':'+(y+oy));
    if(!c)continue;
    const u=Math.round((gx-x-ox+.5)*n),v=Math.round((gy-y-oy+.5)*n);
    return c.heights[v*(n+1)+u];
  }
}
const vertices=[];
const radius=p=>Math.min(.33,p.width/scene.view.tile*.35);
const dry=(gx,gy)=>cells.get(Math.floor(gx+.5)+':'+Math.floor(gy+.5))?.water==='None';
for(let j=0;j<=(maxY-minY+1)*n;j++)for(let i=0;i<=(maxX-minX+1)*n;i++){
  const x=minX-.5+i/n,y=minY-.5+j/n;
  const h=ground(x,y);
  if(!Number.isFinite(h))continue;
  const realTreeRoots=[];
  if(dry(x,y)){
    for(let t=0;t<positions.length;t++){
      const p=positions[t],r=radius(p);
      const ratio=Math.hypot(x-p.gx,y-p.gy)/r;
      if(ratio>=1)continue;
      realTreeRoots.push([t,(1-ratio*ratio)**1.5]);
    }
  }
  const lift=realTreeRoots.reduce((m,[ti,w])=>Math.max(m,w*Math.min(.052,positions[ti].height/scene.view.tile*.027)),0);
  vertices.push({x,y,h,shell:h+lift,contributors:realTreeRoots});
}
assert(vertices.every(p=>p.shell>=p.h&&(p.shell===p.h||p.contributors.length)));
const influenced=vertices.filter(v=>v.shell>v.h);
const rootsUsed=new Set(influenced.flatMap(v=>v.contributors.map(r=>r[0]))).size;
const receipt={seed:scene.seed,source:capture.source,view:scene.view,
  nodes:vertices.length,influenced:influenced.length,
  multipleRoots:influenced.filter(v=>v.contributors.length>1).length,
  dryGuard:influenced.every(v=>dry(v.x,v.y)),
  sourceTreeRoots:positions.length,rootsUsed,maxLift:Math.max(...influenced.map(v=>v.shell-v.h))};
if(process.env.SAVE_GEOMETRY)fs.writeFileSync(process.env.SAVE_GEOMETRY,JSON.stringify({receipt,vertices,sourceRoots:positions}));
console.log(JSON.stringify(receipt));
