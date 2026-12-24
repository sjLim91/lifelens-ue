const id=()=>new Promise((ok,bad)=>{const o=indexedDB.open('LifeLensContinuingWorld',1);o.onupgradeneeded=()=>o.result.createObjectStore('checkpoints',{keyPath:'key'});o.onerror=()=>bad(o.error);o.onsuccess=()=>ok(o.result);});
const transact=async fn=>{const db=await id();try{return await new Promise((ok,bad)=>{const t=db.transaction('checkpoints','readwrite'),r=fn(t.objectStore('checkpoints'));t.oncomplete=()=>ok(r.result);t.onabort=t.onerror=()=>bad(t.error||Error('저장 실패'));});}finally{db.close();}};
const info=x=>document.getElementById('status').textContent=String(x);
document.getElementById('seed').onclick=async()=>{try{
const kind=new URL(location.href).searchParams.get('kind');if(!['normal','urgent'].includes(kind))throw Error('wrong fixture kind');
const map=await (await fetch('/manifest.json')).json(),pin=map[kind],r=await fetch('/input-'+kind+'.bin'),b=new Uint8Array(await r.arrayBuffer()),h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
if(h!==pin.sha||b.length!==pin.size)throw Error('wrong retained fixture bytes');
await transact(s=>s.add({key:'active-world',schemaVersion:1,worldSeed:'50505',minute:pin.minute,savedAtWallMs:Date.now(),snapshotBase64:btoa(String.fromCharCode(...b)),earthOrigin:null}));
info(h);}catch(e){info(String(e))}};
