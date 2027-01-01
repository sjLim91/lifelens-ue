#!/usr/bin/env node
/** Offline-only reproducible D14 illustration derivation; no external art.
 * Original LifeLens-created OpenAI artwork: #1546 / 5951da2eac10a1b55a3a158318fdf7f06ef9c262.
 * Exact crop pixels from reviewed #1812 715e7b0, native PNG, Chromium 158.0.8127.0.
 * Uses the existing local Chromium/CDP tool pattern, not runtime synthesis.
 * Explicit output directory required; source and all three hashes fail closed.
 */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const repo=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const browser=process.argv[2],out=process.argv[3];
if(!browser||!out)throw Error('usage: node Tools/assets/generate_field_crop_visual_stages.mjs CHROMIUM_158 OUTPUT_DIRECTORY');
const sourceSha='c9153bce5c69ad937692534fcd9f2ae74ad3c154e76379c8de0d529e6ad6a24d';
const expected={
  young:[149459,'147d4b64071a557910cc2ea760ca0d6415c0bef35bd580c7e4d987a1633cd022'],
  sprout:[151211,'db3bcee5ed302181f9fb82dc7b06c58886eb824b078f7adffecf493912cbd4de'],
  developing:[152943,'8f5418a06c632fac0f1260354e12e65957e76a56f97071a1dcd242e7acb1162c'],
};
const sha=data=>createHash('sha256').update(data).digest('hex');
const source=readFileSync(join(repo,'web/public/field/dwell-land.webp'));
assert.equal(sha(source),sourceSha,'Original authored land atlas pin changed');

async function renderCells(){
  const image=new Image();
  image.src='/dwell-land.webp';await image.decode();
  if(image.naturalWidth!==768||image.naturalHeight!==768)throw Error('Original atlas dimensions changed');
  // This is offline artist-cell composition, never a Core plant/count/height model.

  function cropStageCell(image,scale) {
      const width=337,height=253,count=width*height;
      const tile=document.createElement('canvas'),work=document.createElement('canvas');
      tile.width=work.width=width;tile.height=work.height=height;
      const target=tile.getContext('2d',{willReadFrequently:true});
      const brush=work.getContext('2d',{willReadFrequently:true});
      if(!target||!brush)return null;
      // Exact crop cell and sibling bare soil cell already in dwell-land.webp.
      target.drawImage(image,24,52,width,height,0,0,width,height);
      const original=target.getImageData(0,0,width,height),rgba=original.data;
      const interior=new Uint8Array(count);
      // The painted bed inside the original timber frame. Keep the frame and
      // the entire original alpha mask, including the two-pixel sampling gutter.
      // These three axes, extents and visual subdivisions are measured from the
      // existing atlas's painted foliage. No connected-component/PCA scan, and
      // no inferred physical crop count. A missing authored patch fails closed.
      const rows=[
        [122.8713,99.0948,-.682811,.730595,-74.242,75.986],
        [172.8606,114.8348,-.664921,.746914,-74.879,73.457],
        [227.9564,125.2806,-.607791,.794097,-68.520,69.346],
      ];
      const leaves=Array.from({length:12},()=>({points:[],left:width,top:height,right:0,bottom:0}));
      for(let y=38;y<=185;y++)for(let x=46;x<=286;x++){
        // Four oriented half planes of [(143,38),(286,78),(218,185),(46,153)].
        if(143*(y-38)-40*(x-143)<0||-68*(y-78)-107*(x-286)<0
          ||-172*(y-185)+32*(x-218)<0||97*(y-153)+115*(x-46)<0)continue;
        const p=y*width+x,i=p*4;interior[p]=1;
        const r=rgba[i],g=rgba[i+1],b=rgba[i+2];
        if(!(g>r*.99&&g-b>15&&g>50))continue;
        // Each artist-painted row has a different angle. Nearest authored axis
        // disambiguates neighbouring patches without crossing the actual bed.
        let chosen=-1,part=0,best=Infinity;
        for(let n=0;n<rows.length;n++){
          const [cx,cy,vx,vy,lo,hi]=rows[n],dx=x-cx,dy=y-cy;
          const along=dx*vx+dy*vy;if(along<lo||along>hi)continue;
          const dist=Math.abs(dx*vy-dy*vx);
          if(dist<best){best=dist;chosen=n;part=Math.min(3,Math.floor((along-lo)*4/(hi-lo)));}
        }
        if(chosen<0||best>23)continue;
        const piece=leaves[chosen*4+part];piece.points.push(p);
        piece.left=Math.min(piece.left,x-1);piece.top=Math.min(piece.top,y-1);
        piece.right=Math.max(piece.right,x+2);piece.bottom=Math.max(piece.bottom,y+2);
      }
      if(leaves.some(p=>p.points.length<100||p.right-p.left>64||p.bottom-p.top>64))return null;
      brush.imageSmoothingQuality='high';
      brush.drawImage(image,406,54,341,252,0,0,width,height);
      // The scratch leaf cell is reused for every fragment, then released. The
      // source foliage colors and original row anchors stay in the same bed.
      const fragment=document.createElement('canvas');fragment.width=fragment.height=64;
      const painter=fragment.getContext('2d');if(!painter)return null;
      for(const {points,left,top,right,bottom} of leaves.sort((a,b)=>a.bottom-b.bottom)){
        const w=right-left,h=bottom-top;
        const pixels=painter.createImageData(w,h),data=pixels.data;
        for(const p of points){
          const x=p%width,y=Math.floor(p/width);
          for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
            const src=(y+dy)*width+x+dx;if(!interior[src])continue;
            const to=((y+dy-top)*w+x+dx-left)*4,from=src*4;
            data[to]=rgba[from];data[to+1]=rgba[from+1];data[to+2]=rgba[from+2];data[to+3]=255;
          }
        }
        painter.putImageData(pixels,0,0);
        const anchorX=(left+right)/2,anchorY=bottom-5;
        brush.drawImage(fragment,0,0,w,h,Math.round(anchorX-(anchorX-left)*scale),
          Math.round(anchorY-(anchorY-top)*scale),Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
      }
      const derived=brush.getImageData(0,0,width,height).data;
      for(let p=0;p<count;p++)if(interior[p]){
        const i=p*4;rgba[i]=derived[i];rgba[i+1]=derived[i+1];rgba[i+2]=derived[i+2];
      }
      target.putImageData(original,0,0);
      return tile;
    }

  const result={};
  for(const [stage,scale] of [['young',.36],['sprout',.58],['developing',.78]]){
    const tile=cropStageCell(image,scale);
    if(!tile||tile.width!==337||tile.height!==253)throw Error('Authored crop derivation unavailable');
    const blob=await new Promise((res,rej)=>tile.toBlob(data=>data?res(data):rej(Error('PNG encoding failed')),'image/png'));
    result[stage]=await new Promise((res,rej)=>{
      const reader=new FileReader();reader.onload=()=>res(reader.result.split(',')[1]);
      reader.onerror=rej;reader.readAsDataURL(blob);
    });
  }
  return result;
}

const server=createServer((req,res)=>{
  if(req.url==='/dwell-land.webp'){
    res.writeHead(200,{'Content-Type':'image/webp','Content-Length':source.length});res.end(source);
  }else if(req.url==='/'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end('<!doctype html><meta charset="utf-8">');
  }else{res.writeHead(404);res.end();}
});
await new Promise(res=>server.listen(0,'127.0.0.1',res));
const origin='http://127.0.0.1:'+server.address().port;
const profile=mkdtempSync(join(tmpdir(),'lifelens-crop-art-'));
const chrome=spawn(browser,[
  '--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking',
  '--no-first-run','--no-default-browser-check','--force-color-profile=srgb',
  '--remote-allow-origins=*','--remote-debugging-port=0',
  '--user-data-dir='+profile,'about:blank',
],{stdio:'ignore'});
let socket,sequence=0;
const pending=new Map(),sleep=ms=>new Promise(res=>setTimeout(res,ms));
const send=(method,params={})=>new Promise((res,rej)=>{
  const id=++sequence,timeout=setTimeout(()=>{pending.delete(id);rej(Error(method+' timeout'));},60000);
  pending.set(id,{res:x=>{clearTimeout(timeout);res(x);},rej:e=>{clearTimeout(timeout);rej(e);}});
  socket.send(JSON.stringify({id,method,params}));
});
try{
  let port;
  const deadline=Date.now()+30000;
  while(Date.now()<deadline){
    try{port=Number(readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);if(port>0)break;}catch{}
    if(chrome.exitCode!==null)throw Error('Chromium closed before derivation');
    await sleep(100);
  }
  assert(port,'Chromium debugging endpoint unavailable');
  const tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  const tab=tabs.find(t=>t.type==='page');assert(tab?.webSocketDebuggerUrl,'No Chromium page');
  socket=new WebSocket(tab.webSocketDebuggerUrl);
  socket.addEventListener('message',event=>{
    const msg=JSON.parse(event.data);
    if(msg.id===undefined)return;
    const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);
    if(msg.error)p.rej(Error(msg.error.message));else p.res(msg.result);
  });
  await Promise.race([new Promise((res,rej)=>{
    socket.addEventListener('open',res,{once:true});socket.addEventListener('error',rej,{once:true});
  }),sleep(12000).then(()=>{throw Error('CDP socket timeout');})]);
  const version=await send('Browser.getVersion');
  assert.match(version.product,/\/158\.0\.8127\.0$/,'Use the exact reviewed Chromium version; do not silently re-pin artwork');
  await send('Runtime.enable');await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:origin+'/'});
  let loaded=false;
  for(let i=0;i<100;i++){
    try{
      const r=await send('Runtime.evaluate',{expression:'location.origin==='+JSON.stringify(origin)+'&&document.readyState==="complete"',returnByValue:true});
      if(r.result.value===true){loaded=true;break;}
    }catch{}
    await sleep(50);
  }
  assert(loaded,'Local source page did not load');
  const evaluated=await send('Runtime.evaluate',{expression:'('+renderCells.toString()+')()',awaitPromise:true,returnByValue:true});
  if(evaluated.exceptionDetails)throw Error(JSON.stringify(evaluated.exceptionDetails));
  const results=evaluated.result.value,bytes={};
  for(const [stage,[size,digest]] of Object.entries(expected)){
    const data=Buffer.from(results[stage],'base64');
    assert.equal(data.length,size,'Encoded PNG size changed: '+stage);
    assert.equal(sha(data),digest,'Encoded PNG bytes changed: '+stage);
    bytes[stage]=data;
  }
  mkdirSync(resolve(out),{recursive:true});
  for(const [stage,data] of Object.entries(bytes))writeFileSync(join(resolve(out),'dwell-land-crop-'+stage+'.png'),data);
  console.log(JSON.stringify({sourceSha,chromium:version.product,assets:expected},null,2));
}finally{
  socket?.close();chrome.kill();server.close();
  // Allow the spawned browser to release its isolated profile before cleanup.
  await Promise.race([new Promise(res=>chrome.once('exit',res)),sleep(2000)]);
  rmSync(profile,{recursive:true,force:true});
}
