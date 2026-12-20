import assert from 'node:assert/strict';

export const WINDOW=600000, MINUTE=60000;
const nth=(seq,p)=>seq[Math.floor((seq.length-1)*p/100)];
const quantiles=numbers=>{
  if(!numbers.length)return null;
  const n=[...numbers].sort((a,b)=>a-b);
  return {p50:nth(n,50),p95:nth(n,95),p99:nth(n,99),max:n.at(-1)};
};
const bucket=t=>Math.min(9,Math.floor(t/MINUTE));
const within=t=>Number.isFinite(t)&&t>=0&&t<WINDOW;
const getBuckets=fn=>Array.from({length:10},(_,minute)=>({minute:minute+1,...fn(minute)}));
const sane=(list,strict)=>Array.isArray(list)&&list.every((v,i)=>within(v)&&(!i||(strict?v>list[i-1]:v>=list[i-1])));

export function cadence(ts){
  if(ts===null)return {counts:null,buckets:getBuckets(()=>({count:null,pms:null,span:null})),fullWindow:false,pms:null,observedPms:null};
  assert(sane(ts,false),'timestamps must be bounded monotonic samples, not padded/extrapolated');
  const allCount=ts.length;
  ts=ts.filter((t,i)=>i===0||ts[i-1]!==t);
  const times=Array.from({length:10},()=>[]);
  const deltas=Array.from({length:10},()=>[]);
  for(let i=0;i<ts.length;i++){
    const j=bucket(ts[i]);times[j].push(ts[i]);
    if(i)deltas[j].push(ts[i]-ts[i-1]); // a long inter-minute gap is not discarded
  }
  const buckets=getBuckets(i=>{
    const t=times[i],span=t.length?t.at(-1)-t[0]:null;
    const adequate=t.length>=2&&t[0]-i*MINUTE<=2000&&(i+1)*MINUTE-t.at(-1)<=2000;
    return {count:t.length,firstMs:t[0]??null,lastMs:t.at(-1)??null,span,
      acceptedCompleteMinute:adequate,pms:adequate?quantiles(deltas[i]):null,observedPms:quantiles(deltas[i])};
  });
  const fullWindow=buckets.every(b=>b.acceptedCompleteMinute)&&ts.length>2&&ts[0]<=2000&&WINDOW-ts.at(-1)<=2000;
  const observedPms=quantiles(deltas.flat());
  return {counts:allCount,distinctTimestamps:ts.length,sameClockStampCount:allCount-ts.length,buckets,fullWindow,pms:fullWindow?observedPms:null,observedPms};
}
const d2=(a,b)=>(a[2]-b[2])**2+(a[3]-b[3])**2;
// raw body: [paint sequence,draw milliseconds,anchor CSS x,y,sex,fingerprint,opacity,sourceGeneration].
function proposePairs(a,b,radius=22,clearance=3){
  const forOne=(p,other)=>{
    const c=other.map((q,i)=>[q,i]).filter(([q])=>q[4]===p[4])
      .map(([q,i])=>({i,d:Math.sqrt(d2(p,q))})).filter(x=>x.d<=radius).sort((u,v)=>u.d-v.d);
    return c.length&&(!c[1]||c[1].d-c[0].d>=clearance)?c[0]:null;
  };
  const result=[];
  for(const [j,p] of a.entries()){
    const q=forOne(p,b);
    if(!q||forOne(b[q.i],a)?.i!==j)continue;
    result.push({left:p,right:b[q.i],distance:q.d});
  }
  return result;
}
const sameGround=(a,b)=>typeof a==='string'&&a===b;

export function reduceWindow(raw){
  assert(Number.isFinite(raw.elapsedMs)&&raw.elapsedMs>=WINDOW,'actual 600-second wall window was not observed');
  const raf=cadence(raw.raf);
  const writes=raw.paints?.map(r=>r[0])??null;
  const canvas=cadence(writes);
  const grouped=new Map();
  let lastSeq=-1;
  for(const b of raw.bodies??[]){
    assert(Array.isArray(b)&&b.length===8&&Number.isInteger(b[0])&&b[0]>=0&&b[0]>=lastSeq
      &&b[0]<(raw.paints?.length??0)&&within(b[1])&&b[1]>=raw.paints[b[0]][0]
      &&Number.isFinite(b[2])&&Number.isFinite(b[3])&&b[2]>=0&&b[2]<390&&b[3]>=0&&b[3]<844
      &&['male','female'].includes(b[4])&&(b[5]===null||/^[0-9a-f]{16}$/.test(b[5]))
      &&Number.isFinite(b[6])&&b[6]>0&&b[6]<=1&&Number.isInteger(b[7])&&b[7]>=0,'invalid/unbound body observation');
    lastSeq=b[0];
    if(!grouped.has(b[0]))grouped.set(b[0],[]);
    grouped.get(b[0]).push(b);
  }
  const firstTimes=[];const certifiedTimes=[];
  for(const [,b] of grouped){
    firstTimes.push(b[0][1]);
    const a=b.find(x=>x[5]!==null);if(a)certifiedTimes.push(a[1]);
  }
  const bodies=cadence(raw.bodyHookAvailable?firstTimes:null);
  const confirmedAlpha=cadence(raw.bodyHookAvailable?certifiedTimes:null);
  const perMinute=getBuckets(()=>({linked:0,movingLinks:0,uncertainOrUnlinked:0,rasterPairCount:0,
    rasterChanged:0,rasterChangedAtFixedAnchor:0,sourceProjectionDistance:0,missingGroundStamp:0,examples:[]}));
  const clears=raw.paints??[];
  // Anchor displacement only within adjacent observed draws with equal cached
  // world-layer offset and unambiguous symmetric nearest-neighbor matching.
  for(let i=1;i<clears.length;i++){
    const [t,g]=clears[i], m=perMinute[bucket(t)];
    const prev=grouped.get(i-1)??[],cur=grouped.get(i)??[];
    if(!prev.length||!cur.length){m.uncertainOrUnlinked+=cur.length;continue;}
    if(t-clears[i-1][0]>500||!sameGround(g,clears[i-1][1])){
      m.uncertainOrUnlinked+=cur.length;
      if(!sameGround(g,clears[i-1][1]))m.missingGroundStamp+=cur.length;
      continue;
    }
    const found=proposePairs(prev,cur);
    m.uncertainOrUnlinked+=cur.length-found.length;
    for(const {left,right,distance} of found){
      m.linked++;m.sourceProjectionDistance+=distance;
      if(distance>=.25)m.movingLinks++;
      const hasRaster=left[5]!==null&&right[5]!==null,changed=hasRaster&&left[5]!==right[5];
      if(hasRaster){
        m.rasterPairCount++;
        if(changed)m.rasterChanged++;
        if(changed&&distance<.25)m.rasterChangedAtFixedAnchor++;
      }
      if(m.examples.length<8&&(distance>=.25||changed))
        m.examples.push({fromMs:left[1],toMs:right[1],displayAnchorFrom:left.slice(2,4),displayAnchorTo:right.slice(2,4),
          displayDeltaCssPx:distance,normalizedSampleRasterChanged:hasRaster?changed:null});
    }
  }
  return {scope:'instrumented archived Pages product at normal 1× on mobile-sized Chromium; no e06 comparison, no identity or speed claim',
    windowMs:WINDOW,elapsedMs:raw.elapsedMs,raf,canvas,bodyDraws:bodies,alphaCertifiedBodyDraws:confirmedAlpha,
    bodyByMinute:perMinute,
    eligibleForRafTimingTarget:raf.fullWindow,
    rafP95AtMost50Ms:raf.fullWindow?raf.pms.p95<=50:null,
    eligibleForCanvasTimingTarget:canvas.fullWindow,
    canvasP95AtMost50Ms:canvas.fullWindow?canvas.pms.p95<=50:null,
    eligibleForBodyCadenceClaim:bodies.fullWindow&&confirmedAlpha.fullWindow,
    certifiedBodyP95AtMost50Ms:bodies.fullWindow&&confirmedAlpha.fullWindow?confirmedAlpha.pms.p95<=50:null};
}
