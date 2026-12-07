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
 // The test keeps request order and uses one authoritative Core instance.
 // Terrain is an explicit camera request, never fetched by a light refresh.
 return ({op,seed,snapshot,minutes,camera})=>{
  if(op==='reset')return reset(seed,snapshot);
  if(!client)throw Error('월드가 준비되지 않음');
  if(op==='step'){
   if(!Number.isInteger(minutes)||minutes<1)throw Error('테스트 명령 범위 오류');
   client.runMinutes(minutes);
   return +JSON.parse(overview()).minute;
  }
  if(op==='observe'||op==='terrain'){
   const {x,y,radius}=camera??{};
   if(![x,y,radius].every(Number.isSafeInteger)||radius<1||radius>16)
     throw Error('격리 실험의 지형 조회 범위 오류');
   switch(op){
    case 'observe':return {
      overview:overview(),
      residents:client.residentsJson(),
      residentRuntime:client.residentRuntimeJson(),
      environment:client.dynamicEnvironmentJson(x,y),
      traces:client.humanTracesWindowJson(x,y,radius),
      civilization:client.civilizationWorldWindowJson(8,x,y,radius),
    };
    case 'terrain':return {minute:+JSON.parse(overview()).minute,camera,terrain:client.terrainWindowJson(x,y,radius)};
   }
  }
  if(op==='snapshot')return {overview:overview(),snapshot:client.saveSnapshotBase64()};
  if(op==='close'){client.delete();client=null;return true;}
  throw Error('지원하지 않는 격리 실험 입력');
 };
}
