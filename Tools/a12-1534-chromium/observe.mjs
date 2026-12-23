import {digest,pins,same,verify} from '/verify.mjs';
const output=document.getElementById('proof');
try{
 same(location.origin,'http://127.0.0.1:4202','isolated QA only');
 const file=async path=>{
  const r=await fetch(path,{credentials:'omit',cache:'no-store',redirect:'error'});
  same(r.status,200,'exact QA resource');return new Uint8Array(await r.arrayBuffer());
 };
 same(await digest(await file('/runtime.mjs')),pins.js,'actual product JS served');
 const {default:factory}=await import('/runtime.mjs');
 const build=JSON.parse(new TextDecoder().decode(await file('/verified-build.json')));
 same(build.head,'fa68b5cf9cd6f3654dab699a0ccd618ba03d111a','exact browser candidate resolved by trusted official archive');
 const [baselineBinary,candidateBinary,a1,a2]=await Promise.all(['base.wasm','candidate.wasm','a1-m719.bin','a2-m719.bin'].map(s=>file('/'+s)));
 const proof=await verify(factory,{baselineBinary,candidateBinary,a1,a2},build);
 output.dataset.status='pass';output.textContent=JSON.stringify({browser:navigator.userAgent,proof});
}catch(e){output.dataset.status='fail';output.textContent=String(e.message);}

