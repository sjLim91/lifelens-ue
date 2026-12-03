import fs from 'node:fs';
const j=JSON.parse(fs.readFileSync('results/g01-trusted-zoom.json'));
const dist=(a,b)=>a&&b?Math.hypot(a.x-b.x,a.z-b.z):null;
const rows=[];
for(let i=0;i<j.entries.length;i+=3){
 const [l,c,a]=j.entries.slice(i,i+3);
 if(l.method!=='legacy'||c.method!=='painted'||a.method!=='affine'||new Set([l,c,a].map(r=>JSON.stringify(r.before))).size!==1)throw Error('arms');
 const old=dist(l.before.painted,l.after.painted),trial=dist(c.before.painted,c.after.painted),affine=dist(a.before.painted,a.after.painted);
 rows.push({seed:l.seed,snapshotSha256:l.snapshotSha256,fixtureMinute:l.fixtureMinute,screen:l.screen,initialCenter:l.initialCenter,canvas:l.canvas,input:l.input,point:l.point,counts:l.counts,before:l.before.painted,
  afterBaseline:l.after.painted,afterTrial:c.after.painted,afterAffine:a.after.painted,baseline:old,trial,affine,
  legacySelf:dist(l.before.legacy,l.after.legacy),trialSelf:dist(c.before.legacy,c.after.legacy),
  beforeType:l.before.reason,baselineType:l.after.reason,trialType:c.after.reason,affineType:a.after.reason,affineCenter:[a.after.centerX,a.after.centerY],ratio:a.zooms[0].ratio,
  legacyZoom:l.zoom,trialZoom:c.zoom,
  legacyCenter:[l.after.centerX,l.after.centerY],trialCenter:[c.after.centerX,c.after.centerY],
  uncompensatedTrial:c.zooms[0].uncompensated.reason,
  candidateHits:c.zooms[0].queries.map(q=>q.painted),
  msLegacy:l.zooms[0].queries.map(q=>q.ms), msCandidate:c.zooms[0].queries.map(q=>q.ms),
  eventTypes:l.events.map(e=>e.type),trusted:l.events.every(e=>e.trusted)&&c.events.every(e=>e.trusted)&&a.events.every(e=>e.trusted)});
}
const sum=group=>{
 const usable=group.filter(r=>r.baseline!==null&&r.trial!==null&&r.affine!==null);
 const all=s=>group.filter(r=>r[s]!==null&&r[s]<=.25).length;
 const col=s=>{const a=usable.map(r=>r[s]).sort((a,b)=>a-b);return {n:a.length,betterThanCell:a.filter(n=>n<=.25).length,median:a[Math.floor((a.length-1)/2)],p95:a[Math.ceil(a.length*.95)-1],worst:a.at(-1)};};
 return {total:group.length,comparable:usable.length,withinCellAll:{baseline:all('baseline'),painted:all('trial'),affine:all('affine')},baseline:col('baseline'),trial:col('trial'),affine:col('affine'),improved:usable.filter(r=>r.trial<r.baseline).length,regressed:usable.filter(r=>r.trial>r.baseline).length,
 missingInitial:group.filter(r=>!r.before).length,missingAfterBaseline:group.filter(r=>!r.afterBaseline).length,missingAfterTrial:group.filter(r=>!r.afterTrial).length,missingAfterAffine:group.filter(r=>!r.afterAffine).length,candidateFallbacks:group.flatMap(r=>r.candidateHits).filter(x=>!x).length};
};
const metrics={overall:sum(rows),pinch:sum(rows.filter(r=>r.input==='pinch')),wheel:sum(rows.filter(r=>r.input==='wheel'))};
fs.writeFileSync('results/g01-zoom-metrics.json',JSON.stringify({productCommit:j.productCommit,coreCommit:j.coreCommit,browser:j.browser,exceptions:j.errors.length,failedResponses:j.failedResponses,metrics,rows},null,2)+'\n');
const rowFields=[ "seed","snapshotSha256","fixtureMinute","viewportWidthHeightDprMobile","initialCenter","canvasBackingWidthHeight","input","clientXYAndInitialSelectionDelta","eligibleGridCounts","initialPainted","legacyPaintedAfter","candidatePaintedAfter","affinePaintedAfter","legacyDifference","candidateDifference","affineDifference","initialHit","legacyHit","candidateHit","affineHit","legacyCenter","candidateCenter","affineCenter","legacyZoom","candidateZoom","affineScaleRatio","candidateUncompensatedHit","candidateUsedPaintedHits","legacyQueriesMs","candidateQueriesMs","eventTypes","trustedAll" ];
const compact=rows.map(r=>[r.seed,r.snapshotSha256,r.fixtureMinute,r.screen,r.initialCenter,r.canvas,r.input,[r.point.x,r.point.y,r.point.d],r.counts,r.before,r.afterBaseline,r.afterTrial,r.afterAffine,r.baseline,r.trial,r.affine,r.beforeType,r.baselineType,r.trialType,r.affineType,r.legacyCenter,r.trialCenter,r.affineCenter,r.legacyZoom,r.trialZoom,r.ratio,r.uncompensatedTrial,r.candidateHits,r.msLegacy,r.msCandidate,r.eventTypes,r.trusted]);
const header={productCommit:j.productCommit,coreCommit:j.coreCommit,browser:j.browser,exceptions:j.errors.length,failedResponses:j.failedResponses,metrics,rowFields};
fs.writeFileSync('results/trusted-zoom-metrics.json',JSON.stringify(header,null,2).slice(0,-2)+',\n  "rows": [\n'+compact.map(r=>'    '+JSON.stringify(r)).join(',\n')+'\n  ]\n}\n');
console.log(JSON.stringify({metrics,rows:rows.map(r=>[r.seed,r.input,[r.point.x,r.point.y],r.baseline,r.trial,r.affine,r.beforeType,r.baselineType,r.trialType,r.candidateHits]),failedResponses:j.failedResponses},null,2));
