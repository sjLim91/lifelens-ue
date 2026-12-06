import assert from 'node:assert/strict';
const q=(list,p=.95)=>{const values=[...list].sort((a,b)=>a-b);return values.length?+(values[Math.ceil(values.length*p)-1]).toFixed(1):null;};
const labels=['core','refresh','query','ground','draw','longtask','groundDirty','groundPose','groundRevision','groundReuse','bitmapTransfer','bitmapBlit'];
function overlap(spans,left,right) {
  const clips=spans.filter(([a,b])=>a<right&&b>left).map(([a,b])=>[Math.max(left,a),Math.min(right,b)]).sort((a,b)=>a[0]-b[0]);
  let end=left,n=0;
  for(const [a,b] of clips){n+=Math.max(0,b-Math.max(a,end));end=Math.max(b,end);}
  return n;
}
export function gapReport(tape,event) {
  assert(event.drawStamps.length>400&&event.drawStamps.length===event.draw.length);
  assert(tape.stage.some(row=>row[0]==='groundDirty') && tape.stage.some(row=>row[0]==='groundPose') && tape.stage.some(row=>row[0]==='bitmapTransfer'),'rebuild markers missing');
  const [start]=event.drawStamps,end=event.drawStamps.at(-1);
  const spans=Object.fromEntries(labels.map(k=>[k,[]]));
  for(const [name,a,b] of tape.stage)spans[name].push([a,b]);
  assert(spans.ground.length>100&&spans.core.length>0&&spans.refresh.length>0&&spans.query.length>0&&tape.resize.length>=2&&tape.input.length>100&&tape.long.length>0,'missing measured stages');
  assert(spans.ground.some(([a,b])=>a>start&&b<end),'draw stage must share browser clock');
  spans.draw=event.drawStamps.map((t,i)=>[t-event.draw[i],t]);
  spans.longtask=tape.long;
  const gaps=event.drawStamps.slice(1).map((end,i)=>{
    const start=event.drawStamps[i],ms=end-start;
    const window=Object.fromEntries(labels.map(k=>[k,+overlap(spans[k],start,end).toFixed(1)]));
    const tagged=[...spans.core,...spans.refresh,...spans.draw];
    const unassigned=+(ms-overlap(tagged,start,end)).toFixed(1);
    return {start:+start.toFixed(1),ms:+ms.toFixed(1),window,unassigned,rotating:tape.resize.some(t=>t>=start-250&&t<=end),touch:tape.input.some(([,t,arrived])=>t<=end&&arrived>=start)};
  });
  const summarize=g=>{
    const overlaps=Object.fromEntries(labels.map(k=>[k,{over5:g.filter(x=>x.window[k]>5).length,over20:g.filter(x=>x.window[k]>20).length,sumMs:+g.reduce((s,i)=>s+i.window[k],0).toFixed(1),p95:q(g.map(x=>x.window[k]))}]));
    return {n:g.length,gapP95:q(g.map(x=>x.ms)),rotating:g.filter(x=>x.rotating).length,touch:g.filter(x=>x.touch).length,unassignedP95:q(g.map(x=>x.unassigned)),overlaps};
  };
  const parent=['groundDirty','groundPose','groundRevision','groundReuse'];
  const elapsed=Object.fromEntries(parent.map(k=>[k,{n:spans[k].length,p95:q(spans[k].map(([a,b])=>b-a)),
    transferP95:q(spans[k].map(([a,b])=>overlap(spans.bitmapTransfer,a,b))),
    blitP95:q(spans[k].map(([a,b])=>overlap(spans.bitmapBlit,a,b)))}]));
  return {elapsed,calls:Object.fromEntries(labels.map(x=>[x,spans[x].length])),inputEvents:tape.input.length,resizeEvents:tape.resize.length,all:summarize(gaps),slow:summarize(gaps.filter(g=>g.ms>=50)),severe:summarize(gaps.filter(g=>g.ms>=100)),worst:gaps.sort((a,b)=>b.ms-a.ms).slice(0,3)};
}
