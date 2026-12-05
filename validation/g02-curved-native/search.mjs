import fs from 'node:fs';
import assert from 'node:assert/strict';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const coreCommit=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
assert.equal(coreCommit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:factory}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const wasm=await factory({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});
const seeds=['1009','509','193','2711','2','8','12345','367','1627','11','42','6409'];
const centers=[[41,35],[-24,-14],[-40,35],[-36,-32],[30,-15],[-24,24],[26,24],[16,-35],[-37,-20],[24,-24],[-30,30],[39,-17]];
const sides=new Map(),counts={terrainWindows:0,validStrips:0,fullPaths:0,reached035:{valley:0,ridge:0}};
const chosen={valley:[],ridge:[]},paths=[];
function keep(a,item){a.push(item);a.sort((x,y)=>y.minimum-x.minimum||y.mean-x.mean);if(a.length>160)a.pop();}
function isDry(q){return q?.waterKind==='None'&&!q.waterFootprintLinear&&!(Number(q.waterFootprintRadiusCells)>0)&&q.elevationSamples?.length===289;}
const offset=[-.5,-.25,0,.25,.5],dist=[-1.15,-.8,-.40,0,.40,.8,1.15];
for(const worldSeed of seeds){
 const core=new wasm.LifeLensWebClient();assert(core.newGame(worldSeed,'',4));
 const map=new Map();
 for(const [x,y] of centers){
  const w=JSON.parse(core.terrainWindowJson(x,y,6));counts.terrainWindows++;
  for(const c of w.chunks) map.set((c.x+2048)*4096+c.y+2048,c);
 }
 const at=(x,y)=>{
  const cx=Math.floor(x+.5),cy=Math.floor(y+.5),q=map.get((cx+2048)*4096+cy+2048);
  if(!isDry(q)||q.forestCoverage01>.84)return null;
  const i=Math.max(0,Math.min(16,Math.round((x+.5-cx)*16))),j=Math.max(0,Math.min(16,Math.round((y+.5-cy)*16)));
  const h=q.elevationSamples[j*17+i];
  return Number.isFinite(h)?[cx+(i/16)-.5,cy+(j/16)-.5,h,q.forestCoverage01]:null;
 };
 for(const ch of map.values()) {
  if(!isDry(ch)||ch.forestCoverage01>.68)continue;
  for(const [u,v] of [[.25,.25],[.25,.75],[.75,.25],[.75,.75]]) {
   const x=ch.x+u-.5,y=ch.y+v-.5;
   for(const deg of [0,30,60,90,120,150]){
    const t=deg*Math.PI/180,ax=Math.cos(t),ay=Math.sin(t),nx=-ay,ny=ax;
    const strips=Array.from({length:7},(_,j)=>offset.map(o=>dist.map(d=>at(x+(j-3)*.42*ax+(o+d)*nx,y+(j-3)*.42*ay+(o+d)*ny))));
    for(const [kind,sign] of [['valley',1],['ridge',-1]]){
     let states=new Map([[2,{minimum:Infinity,sum:0,chain:[]}]]);
     for(let j=0;j<7;j++){
      const nxt=new Map();
      for(let i=0;i<5;i++){
       const s=strips[j][i];if(s.some(v=>v===null))continue;
       const h=s.map(v=>v[2]),c=(h[2]+2*h[3]+h[4])/4;
       const m=Math.min(sign*((h[0]+h[1])/2-c),sign*((h[5]+h[6])/2-c));
       if(m<.008)continue;counts.validStrips++;
       for(const [k,q] of states){
        if(Math.abs(i-k)>1)continue;
        const minimum=Math.min(q.minimum,m),sum=q.sum+m;
        const prior=nxt.get(i);
        if(!prior||minimum>prior.minimum||minimum===prior.minimum&&sum>prior.sum)
          nxt.set(i,{minimum,sum,chain:[...q.chain,{i,m,s}]});
       }
      }
      states=nxt;if(!states.size)break;
     }
     if(!states.size)continue;
     counts.fullPaths+=states.size;
     for(const st of states.values()){
      if(st.minimum>=.035)counts.reached035[kind]++;
      const all=st.chain.flatMap(p=>p.s);
      const hh=all.map(p=>p[2]),forest=all.reduce((n,p)=>n+p[3],0)/all.length;
      const out={kind,worldSeed,x:ch.x,y:ch.y,u,v,deg,minimum:st.minimum,mean:st.sum/7,range:Math.max(...hh)-Math.min(...hh),forest,chain:st.chain};
      keep(chosen[kind],out);
     }
    }
   }
  }
 }
 core.delete();
 console.log(worldSeed,JSON.stringify(counts),JSON.stringify(Object.fromEntries(Object.entries(chosen).map(([k,a])=>[k,a[0]&&[a[0].worldSeed,a[0].x,a[0].y,a[0].minimum,a[0].mean]]))));
}
const results={coreCommit,counts,chosen:Object.fromEntries(Object.entries(chosen).map(([k,a])=>[k,a.filter((p,i)=>i===a.findIndex(q=>p.worldSeed===q.worldSeed&&Math.abs(p.x-q.x)<=3&&Math.abs(p.y-q.y)<=3)).slice(0,5)]))};
fs.writeFileSync('curved.json',JSON.stringify(results,null,2));
