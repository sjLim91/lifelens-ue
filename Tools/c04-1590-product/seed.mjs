const id=() => new Promise((ok,bad)=>{const open=indexedDB.open('LifeLensContinuingWorld',1);open.onupgradeneeded=()=>open.result.createObjectStore('checkpoints',{keyPath:'key'});open.onerror=()=>bad(open.error);open.onsuccess=()=>ok(open.result);});
const run=async(mode,fn)=>{const db=await id();try{return await new Promise((ok,bad)=>{const t=db.transaction('checkpoints',mode),req=fn(t.objectStore('checkpoints'));t.oncomplete=()=>ok(req.result);t.onabort=t.onerror=()=>bad(t.error||Error('트랜잭션 실패'));});}finally{db.close();}};
const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const info=x=>document.getElementById('status').textContent=typeof x==='string'?x:JSON.stringify(x,null,2);
document.getElementById('seed').onclick=async()=>{try{const res=await fetch('/initial.bin');const b=new Uint8Array(await res.arrayBuffer());const h=await sha(b);
if(h!=='b4565cb8906c8ce038924164c97bca31aa5f10fa4613f69eacbeee4c8c7ec544'||b.length!==17112)throw Error('wrong seed');
await run('readwrite',s=>s.add({key:'active-world',schemaVersion:1,worldSeed:'77',minute:480,savedAtWallMs:Date.now(),snapshotBase64:btoa(String.fromCharCode(...b)),earthOrigin:null}));
info(h);}catch(e){info(String(e));}};