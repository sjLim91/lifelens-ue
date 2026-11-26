#!/usr/bin/env node
// Decode shipped GLBs and measure their rest-scene origin relative to geometry.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const url=process.argv[2],browser=process.argv[3]||'google-chrome',
  output=resolve(process.argv[4]||'field-visual-review.png');
if(!url||!/^https?:\/\//.test(url))throw Error('usage: probe-field URL [chrome] [screenshot.png]');
const profile=mkdtempSync(join(tmpdir(),'lifelens-field-v3-'));
const chrome=spawn(browser,[
  '--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding',
  '--no-first-run','--remote-allow-origins=*','--remote-debugging-port=0',
  `--user-data-dir=${profile}`,'about:blank',
],{stdio:'ignore'});
let socket,sequence=0;
const pending=new Map(),errors=[],sleep=ms=>new Promise(r=>setTimeout(r,ms));
const send=(method,params={})=>new Promise((res,rej)=>{
  const id=++sequence;
  const timeout=setTimeout(()=>{pending.delete(id);rej(Error(method+' timeout'));},45000);
  pending.set(id,{res:x=>{clearTimeout(timeout);res(x);},
    rej:e=>{clearTimeout(timeout);rej(e);}});
  socket.send(JSON.stringify({id,method,params}));
});
try{
  const deadline=Date.now()+80000;
  let port;
  while(Date.now()<deadline){
    try{port=Number(readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);
      if(port>0)break;}catch{}
    if(chrome.exitCode!==null)throw Error('Chrome closed before field QA');
    await sleep(200);
  }
  assert(port,'Chrome debugging port unavailable');
  const tabs=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const tab=tabs.find(t=>t.type==='page');
  assert(tab?.webSocketDebuggerUrl,'no browser target');
  socket=new WebSocket(tab.webSocketDebuggerUrl);
  socket.addEventListener('message',event=>{
    const msg=JSON.parse(event.data);
    if(msg.id!==undefined){
      const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);
      if(msg.error)p.rej(Error(msg.error.message));else p.res(msg.result);
    } else if(msg.method==='Runtime.exceptionThrown'){
      errors.push(msg.params?.exceptionDetails?.text??'runtime error');
    }
  });
  await Promise.race([
    new Promise((res,rej)=>{socket.addEventListener('open',res,{once:true});
      socket.addEventListener('error',rej,{once:true});}),
    sleep(12000).then(()=>{throw Error('WebSocket timeout');}),
  ]);
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate',{url});
  await sleep(900);
  const source=await (await fetch(new URL('/src/render/native-wildlife.ts',url))).text();
  const imports=[...source.matchAll(/from "([^"]*\/three(?:\.js|_addons_loaders_GLTFLoader__js\.js)\?[^"]+)"/g)].map(match=>match[1]);
  assert.equal(imports.length,2);
  const filename=process.argv[5]??'character.glb';
  const assets=readFileSync(new URL('./asset-metadata.jsonl',import.meta.url),'utf8').trim().split('\n').map(JSON.parse)
    .filter(item=>item.path.endsWith('/'+filename)).map(item=>item.path);
  assert.equal(assets.length,1);
  const init=await send('Runtime.evaluate',{awaitPromise:true,returnByValue:true,expression:`(async()=>{
    const [THREE,{GLTFLoader}]=await Promise.all(${JSON.stringify(imports)}.map(path=>import(path)));
    const loader=new GLTFLoader();
    window.measureGlb=async path=>{
      const gltf=await loader.loadAsync('/'+path.replace('web/public/',''));
      gltf.scene.updateMatrixWorld(true);
      let skinnedMeshes=0,meshes=0;
      const resources=new Set();
      gltf.scene.traverse(object=>{
        if(!object.isMesh) return;
        meshes++;
        resources.add(object.geometry);
        for(const material of Array.isArray(object.material)?object.material:[object.material]){
          resources.add(material);
          for(const value of Object.values(material)) if(value?.isTexture) resources.add(value);
        }
        if(object.isSkinnedMesh){skinnedMeshes++;object.skeleton.update();resources.add(object.skeleton);}
      });
      const bound=new THREE.Box3().setFromObject(gltf.scene,true);
      const result={path,meshes,skinnedMeshes,
        rootOrigin:gltf.scene.getWorldPosition(new THREE.Vector3()).toArray(),
        bounds:bound.isEmpty()?null:{min:bound.min.toArray(),max:bound.max.toArray()},
        clipCount:gltf.animations.length};
      for(const resource of resources) resource.dispose();
      return result;
    };
    return true;
  })()`});
  if(init.exceptionDetails) throw Error(init.exceptionDetails.exception?.description);
  const measurements=[];
  for(const path of assets){
    const response=await send('Runtime.evaluate',{awaitPromise:true,returnByValue:true,
      expression:`measureGlb(${JSON.stringify(path)}).catch(error=>({path,error:String(error)}))`});
    measurements.push(response.result.value);
    writeFileSync(output,JSON.stringify({measurements,errors},null,2)+'\n');
  }
  assert.equal(measurements.length,1);
  assert(measurements.every(item=>!item.error));
  assert.deepEqual(errors,[]);
}catch(error){console.error(error);process.exitCode=1;}
finally{
  socket?.close();
  chrome.kill('SIGTERM');
  await sleep(400);
  if(chrome.exitCode===null) chrome.kill('SIGKILL');
  rmSync(profile,{recursive:true,force:true});
}
