export async function openEngine(){
 const wasmURL=new URL('./runtime/lifelens_core.wasm', import.meta.url);
 const moduleURL=new URL('./runtime/lifelens_core.js', import.meta.url);
 const raw=await fetch(wasmURL);
 if(!raw.ok)throw Error('Core WASM 요청 실패 '+raw.status);
 const {default:factory}=await import(moduleURL.href);
 const core=await factory({wasmBinary:new Uint8Array(await raw.arrayBuffer()),locateFile:()=>wasmURL.href});
 let client=null;
 function overview(){return client.worldOverviewJson();}
 function reset(seed,snapshot){
   client?.delete();client=new core.LifeLensWebClient();
   if(!client.newGame(seed,'',4))throw Error('초기 월드 생성 실패');
   if(snapshot&&!client.restoreSnapshotBase64(snapshot))throw Error('같은 월드 저장 복원 실패');
   return overview();
 }
 return ({op,seed,snapshot,minutes})=>{
  if(op==='reset')return reset(seed,snapshot);
  if(!client)throw Error('월드가 준비되지 않음');
  if(op==='step'){
   if(!Number.isInteger(minutes)||minutes<1)throw Error('테스트 명령 범위 오류');
   client.runMinutes(minutes);
   return +JSON.parse(overview()).minute;
  }
  if(op==='snapshot')return {overview:overview(),snapshot:client.saveSnapshotBase64()};
  if(op==='close'){client.delete();client=null;return true;}
  throw Error('지원하지 않는 격리 실험 입력');
 };
}
