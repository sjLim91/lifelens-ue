import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const base=process.env.SOAK_BASE||'http://127.0.0.1:8924';
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
let chromeLog='';chrome.stderr.on('data',s=>{chromeLog=(chromeLog+s).slice(-4000);});
let ws;
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},(Number(process.env.SOAK_SECONDS||605)+200)*1000);
try{
let page;
for(let i=0;i<330&&!page;i++){
  try{
    const port=+(await fs.readFile(profile+'/DevToolsActivePort','utf8')).split('\n')[0];
    page=(await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json())).find(x=>x.type==='page');
  }catch{}
  if(!page)await delay(100);
}
assert(page,'CDP page did not start: '+chromeLog);console.log('CDP');
ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
const jobs=new Map(),errors=[],failedResponses=[];let id=0;
ws.onmessage=e=>{const x=JSON.parse(e.data);if(x.id){const p=jobs.get(x.id);jobs.delete(x.id);if(p)(x.error?p[1]:p[0])(x.error??x.result);}if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails);if(x.method==='Network.responseReceived'&&x.params.response.status>=400)failedResponses.push({url:x.params.response.url,status:x.params.response.status});};
const call=(method,params={})=>new Promise((res,rej)=>{jobs.set(++id,[res,rej]);ws.send(JSON.stringify({id,method,params}));});
const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
const until=async(pred,n=200)=>{for(let i=0;i<n;i++){let got;try{got=await ev(pred);}catch(e){if(i===n-1)throw e;}if(got)return got;await delay(100);}throw Error('wait: '+pred+' '+JSON.stringify(await ev('window.__g02live?.status()??{href:location.href,page:document.body?.innerText?.slice(0,600)}'))+' '+JSON.stringify(failedResponses.slice(-5)));};
console.log('WS');await call('Runtime.enable');await call('Page.enable');await call('Network.enable');
console.log('protocol', await ev('location.href'));

const reports=[];
for (const width of [915,412]){
  await call('Page.navigate',{url:base+'/ground-native.html?w='+width});
  const out=await until('window.__volumeProof',1100);
  const r=out.report;
  assert(r.rootMax<1e-6&&r.rootDrift<1e-6&&r.maximumRawAlias===0&&r.heights===31329&&r.triangles===61952);
  assert(r.plants>0&&r.bakedUse===r.plants*2&&r.alphaEdges===0&&r.alphaEmpty===0);
  assert(r.metrics.every(x=>!x.emptyShaders));
  assert(r.depthInfo.depthRoots===r.plants&&r.depthInfo.depthRootDrift<1e-6&&r.depthInfo.depthEmpty===0,'depth atlas source and positions');
  for(const mode of ['wide','near']) assert.notEqual(out.images[mode+'-depth-canopy'],out.images[mode+'-material'],'depth canopy path did not change display');
  assert(r.metrics.every(x=>x.hybrid.geometryRoots+x.hybrid.cardRoots+x.hybrid.notInViewport===r.plants),'tree identities');
  assert(r.metrics.some(x=>x.mode==='wide'&&x.hybrid.geometryRoots===0&&x.hybrid.cardRoots>0),'wide should use atlas');
  assert(r.metrics.some(x=>x.mode==='near'&&x.hybrid.geometryRoots>0&&x.hybrid.cardRoots>0&&x.hybrid.maxVolumeFaces<=210000),'near must exercise both paths');
  assert(r.metrics.every(x=>x.clustered.geometryRoots+x.clustered.cardRoots+x.clustered.notInViewport===r.plants&&x.clustered.maxVolumeFaces<=210000),'clustered tree coverage/budget');
  assert.equal(out.images['wide-hybrid-canopy'],out.images['wide-clustered-canopy'],'wide image must stay exact');
  assert.notEqual(out.images['near-hybrid-canopy'],out.images['near-clustered-canopy'],'clustered option did not produce an actual change');
  assert.equal(out.images['near-depth-canopy'],out.images['near-depth-air'],'near unchanged');
  assert.equal(out.images['near-material-bare'],out.images['near-depth-air-bare'],'near ground unchanged');
  assert.notEqual(out.images['wide-depth-canopy'],out.images['wide-depth-air'],'no spatial contribution with forest');
  assert.notEqual(out.images['wide-material-bare'],out.images['wide-depth-air-bare'],'no spatial contribution on bare ground');
  assert(r.fieldEdgeStats?.donorsUsed>0&&r.fieldEdgeStats.axisEdges>0,'real terrain attribute receipt missing');
  assert(r.fieldEdgeStats.continuous<r.fieldEdgeStats.old,'attribute seam gradient not reduced');
  for(const m of ['near','wide'])assert.notEqual(out.images[m+'-field-continuous-bare'],out.images[m+'-material-bare'],'dry attributes not rendered');
  console.log('G02_CONTINUOUS_FIELD '+JSON.stringify({width,stats:r.fieldEdgeStats}));
  console.log('G02_CANOPY_HYBRID_BUDGET '+JSON.stringify({width,info:r.depthInfo,metrics:r.metrics}));
  assert(r.shapeFacts.crest>0&&r.shapeFacts.valley>0,'no true bilateral shape');
  console.log('G02_RELIEF_SEAMS '+JSON.stringify({width,shape:r.shapeFacts,changes:['wide','near'].map(k=>[k,out.images[k+'-material']!==out.images[k+'-shape-seams'],out.images[k+'-material-bare']!==out.images[k+'-shape-seams-bare']])}));
  assert.deepEqual(r.textureSize,[[1024,1024],[1024,1024],[1024,1024]]);
  assert.deepEqual(r.normalSize,r.textureSize);
  assert(r.actualFaces.candidates>=r.actualFaces.marked&&r.actualFaces.faces.every(x=>x>=26));
  for (const mode of ['near','wide']) {
    assert.notEqual(out.images[mode+'-base'],out.images[mode+'-material'],'no terrain material difference: '+mode);
    assert.notEqual(out.images[mode+'-detail-bare'],out.images[mode+'-material-bare'],'micronormal has no actual visible shader output');
    assert.notEqual(out.images[mode+'-base-bare'],out.images[mode+'-material-bare'],'shader changed nothing on bare soil');
  }
  for(const {mode,faceBare,faceVisible} of r.metrics) {
   assert(faceVisible<=faceBare,'canopy cannot increase visible observed rock');
   if(faceBare>0)assert.notEqual(out.images[mode+'-base-bare'],out.images[mode+'-observed-faces-bare'],'no solved pixels where independent face mask is visible');
   if(faceVisible>0)assert.notEqual(out.images[mode+'-base'],out.images[mode+'-observed-faces'],'visible face shape unchanged');
  }
  for(const [name,png] of Object.entries(out.images)) await fs.writeFile('results/native-'+width+'-'+name+'.png',Buffer.from(png.split(',')[1],'base64'));
  reports.push({width,...r});
  console.log('G02_NATIVE_GROUND '+JSON.stringify({width,...r}));
}
await fs.writeFile('results/native-scenes.json',JSON.stringify({isolated:true,reports},null,2));
assert.equal(errors.length,0,JSON.stringify(errors));
assert.deepEqual(failedResponses.filter(r=>!r.url.endsWith('/favicon.ico')),[]);
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
