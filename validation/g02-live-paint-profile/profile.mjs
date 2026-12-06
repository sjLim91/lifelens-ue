import fs from 'node:fs/promises';
import path from 'node:path';
import {SourceMap} from 'node:module';
import assert from 'node:assert/strict';
const total=(m)=>Math.round([...m.values()].reduce((a,v)=>a+v,0));
const top=m=>[...m].sort((a,b)=>b[1]-a[1]).slice(0,14).map(([spot,ms])=>[spot,Math.round(ms)]);
const inc=(m,k,ms)=>m.set(k,(m.get(k)??0)+ms);
export async function explain(profile,offset,tape,event){
 const nodes=new Map(profile.nodes.map(x=>[x.id,x]));
 const maps=new Map(), labels=new Map();
 for(const {id,callFrame:c} of profile.nodes){
  let name=c.functionName||'(anonymous)',loc='';
  if(c.url?.startsWith('http')){
   const filename=path.basename(new URL(c.url).pathname);
   if(filename.endsWith('.js')){
    if(!maps.has(filename)){try{maps.set(filename,new SourceMap(JSON.parse(await fs.readFile('repo/web/dist/assets/'+filename+'.map','utf8'))));}catch{maps.set(filename,null);}}
    const v=maps.get(filename)?.findEntry(c.lineNumber,c.columnNumber);
    if(v?.originalSource)loc=v.originalSource.replace(/^.*?\/web\/src\//,'').replace(/^.*?\.\.\/src\//,'src/')+':'+(v.originalLine+1);
    else loc=filename+':'+(c.lineNumber+1);
   }else loc=filename;
  }
  labels.set(id,loc?name+' '+loc:name);
 }
 const [first]=event.drawStamps,last=event.drawStamps.at(-1);
 const slow=event.drawStamps.slice(1).map((t,i)=>[event.drawStamps[i],t]).filter(([a,b])=>b-a>=50);
 const pose=tape.stage.filter(([k])=>k==='groundPose').map(([,a,b])=>[a,b]);
 const dirty=tape.stage.filter(([k])=>k==='groundDirty').map(([,a,b])=>[a,b]);
 const transfer=tape.stage.filter(([k])=>k==='bitmapTransfer').map(([,a,b])=>[a,b]);
 const group={all:new Map(),slow:new Map(),poseWithoutTransfer:new Map(),readyWithoutTransfer:new Map(),transfer:new Map()};
 let stamp=profile.startTime,inside=0;
 const has=(a,t)=>a.some(([l,r])=>l<=t&&t<r);
 for(let i=0;i<profile.samples.length;i++){
  const chunk=profile.timeDeltas[i];
  stamp+=chunk;
  const t=(stamp-chunk/2)/1000-offset;
  if(t<first||t>=last)continue;
  const ms=chunk/1000,label=labels.get(profile.samples[i])??nodes.get(profile.samples[i])?.callFrame.functionName??'?';
  inside++;
  inc(group.all,label,ms);
  if(!has(slow,t))continue;
  inc(group.slow,label,ms);
  if(has(transfer,t))inc(group.transfer,label,ms);
  else if(has(pose,t))inc(group.poseWithoutTransfer,label,ms);
  else if(has(dirty,t))inc(group.readyWithoutTransfer,label,ms);
 }
 assert((inside>15000&&total(group.all)>85000)&&[...maps.values()].some(Boolean),'profile clock or JS source map coverage missing');
 return {inside,sourceMaps:[...maps].map(([name,has])=>[name,!!has]),groups:Object.fromEntries(Object.entries(group).map(([k,m])=>[k,{ms:total(m),top:top(m)}]))};
}
