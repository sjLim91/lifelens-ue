const arms=['base','candidate'];let qs=new URLSearchParams(location.search),arm=qs.get('arm'),full=qs.get('full')==='1';if(!arms.includes(arm))throw Error('invalid arm');
const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
const dec=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));const enc=x=>{let parts=[];for(let i=0;i<x.length;i+=16384)parts.push(String.fromCharCode(...x.subarray(i,i+16384)));return btoa(parts.join(''));};
const pack=t=>new TextEncoder().encode(t);
const execute=async()=>{
 const factory=(await import('./'+arm+'/lifelens_core.js')).default;const wasm=await (await fetch('./'+arm+'/lifelens_core.wasm')).arrayBuffer();const mod=await factory({wasmBinary:wasm,locateFile:p=>new URL('./'+arm+'/'+p,location.href).href});
 const w=new mod.LifeLensWebClient(),rows=[];
 const testNames=['founders','natural','control-128','control-512','control-1536','control-3072',...(full?['legacy-solo','legacy-far','legacy-pair','v9-pending','v9-settled','v9-combined-pending','v9-combined-care-settled','v9-combined-family-settled','v9-pending-artifact']:[])];
 for(const name of testNames){
  const raw=new Uint8Array(await (await fetch('/inputs/'+name+'.bin')).arrayBuffer()),d=enc(raw);let ok=w.restoreSnapshotBase64(d);if(!ok)throw Error(name+' parse');
  let times=[],reps=name==='control-3072'?3:name.startsWith('v9')||name.startsWith('legacy')?1:5;
  for(let i=0;i<reps;i++){const begin=performance.now();ok=w.restoreSnapshotBase64(d);times.push(performance.now()-begin);if(!ok)throw Error(name+' restore');}
  const saved=w.saveSnapshotBase64();let overview=w.worldOverviewJson();const row={name,sha:await sha(raw),bytes:raw.length,format:new DataView(raw.buffer).getUint32(8,true),savedSha:await sha(dec(saved)),overviewSha:await sha(pack(overview)),timesMs:times};
  if(full&&!['control-512','control-1536','control-3072'].includes(name)){
    row.residentsSha=await sha(pack(w.residentsJson()));row.runtimeSha=await sha(pack(w.residentRuntimeJson()));row.negative=w.restoreSnapshotBase64('AAAA');if(row.negative||w.saveSnapshotBase64()!==saved)throw Error('failed restore changed world');w.runMinutes(1);row.plusOneSha=await sha(dec(w.saveSnapshotBase64()));}
  rows.push(row);
 }
 w.delete();return{arm,wasmSha:await sha(wasm),rows};
};
execute().then(x=>window.result=x).catch(e=>window.failure=String(e.stack??e));
