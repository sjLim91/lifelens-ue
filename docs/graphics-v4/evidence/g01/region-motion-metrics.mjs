import fs from 'node:fs';
const read=n=>JSON.parse(fs.readFileSync('results/'+n));
const a=read('g01-density.json'), b=read('g01-pan-capture.json'), c=read('g01-pan-touch.json');
const delta=(a,b)=>a&&b?Math.hypot(a.x-b.x,a.z-b.z):null;
const sceneState=x=>[x.reason,x.painted?.x??null,x.painted?.z??null,x.tile,x.extent,x.centerX,x.centerY,x.zoom];
const density=a.entries.map(r=>({seed:r.seed,sha:r.sha,screen:r.screen,point:[r.point.x,r.point.y],threshold:r.threshold,method:r.method,
  before:sceneState(r.output.before),after:sceneState(r.output.final),units:delta(r.output.before.painted,r.output.final.painted)}));
const pan=(batch,input)=>batch.entries.map(r=>{const g=r.drag;
 const lostAt=g.internal.findIndex(e=>e.type==='lostpointercapture'), upAt=g.internal.findIndex(e=>e.type==='pointerup');
 return {input,seed:r.seed,sha:r.sha,screen:r.screen,point:[r.point.x,r.point.y,r.point.dx,r.point.dy],method:r.method,
  captureDropsBeforeRelease:lostAt>=0&&(upAt<0||lostAt<upAt),
  observedPanCallbacks:g.pans.length,events:g.events.map(e=>e.type),internal:g.internal.map(e=>[e.type,e.count,e.has,e.capture]),
  before:sceneState(g.beforeDrag),after:sceneState(g.afterDrag),units:delta(g.beforeDrag.painted,g.afterDrag.painted)};
});
const drags=[...pan(b,'mouse'),...pan(c,'touch')];
const summary=[];
for(const input of ['mouse','touch'])for(const method of ['legacy','affine-pan']){
 const g=drags.filter(r=>r.input===input&&r.method===method), accepted=g.filter(r=>!r.captureDropsBeforeRelease);
 summary.push({input,method,count:g.length,dropped:g.length-accepted.length,readableRetained:accepted.filter(r=>r.units!==null).length,
 withinOneCellRetained:accepted.filter(r=>r.units!==null&&r.units<=.25).length,maxRetained:Math.max(...accepted.map(r=>r.units??0))});
}
const header={productCommit:a.productCommit,coreCommit:a.coreCommit,browser:a.browser,runErrors:[a,b,c].map(x=>({exceptions:x.errors.length,failedResponses:x.failedResponses})),
  stateFields:['visibleGround','observedX','observedZ','tileBackingPx','extentChunks','centerX','centerY','zoom'],
  dragInternalFields:['event','registeredPointers','pointerWasRegistered','canvasHasCapture'],summary};
const array=(name,rows)=>',\n  "'+name+'": [\n'+rows.map(r=>'    '+JSON.stringify(r)).join(',\n')+'\n  ]';
fs.writeFileSync('results/region-motion-metrics.json',JSON.stringify(header,null,2).slice(0,-2)+array('density',density)+array('drags',drags)+'\n}\n');
console.log(summary);
