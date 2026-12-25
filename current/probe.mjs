const pause=t=>new Promise(y=>setTimeout(y,t));const hash=async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),v=>v.toString(16).padStart(2,'0')).join('');
export async function measure(fr,lane){
 const art=new FieldSpriteAtlas(()=>{},true);art.warm();await pause(500);let real=0;
 const actual=art.figures.draw.bind(art.figures);art.figures.draw=(...args)=>{const ret=actual(...args);if(ret)real++;return ret};
 const out={};for(const offset of [0,490,920,1430]){
 const mot=new FieldResidentMotion(true),c=document.createElement('canvas');c.width=240;c.height=220;const ctx=c.getContext('2d',{willReadFrequently:true});
 const sheet=document.createElement('canvas');sheet.width=6*85;sheet.height=120;const poster=sheet.getContext('2d');
 const rows=[];for(const m of [539,540,541,542,543]){const a=fr[m],t=offset+(m-539)*83.3333333;
 for(const dt of m===541?[0,16.6667,33.3333,50,66.6667,80]:[0]){
 const f=mot.frame(a,a.gridX,a.gridY,t+dt,undefined,undefined,undefined,undefined,m);
 const paints={};for(const w of [32,96]){ctx.clearRect(0,0,240,220);ctx.fillStyle='#e8e2bc';ctx.fillRect(0,0,240,220);const n=real;drawFieldResident(ctx,a,120,154,w,w*1.27,f,art);if(real!==n+1)throw Error('not active procedural field character');const data=ctx.getImageData(0,0,240,220).data;paints[w]=await hash(data);if(m===541&&w===96){let col=[0,16.6667,33.3333,50,66.6667,80].indexOf(dt);poster.drawImage(c,77,45,85,120,85*col,0,85,120);}}
 rows.push({m,dt,token:a.presentation.contextActionToken,phase:a.presentation.phase,remaining:a.presentation.durationTicks,grid:[a.gridX,a.gridY],pose:f.pose,animationPhase:f.step,paints});}}
 out[offset]=rows;const r=await fetch('/write/'+lane+'-'+offset+'.png',{method:'POST',body:await new Promise(done=>sheet.toBlob(done))});if(!r.ok)throw Error('save sheet');}art.dispose();return out;}