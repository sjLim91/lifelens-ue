/** A response can be rendered only after its world generation is accepted. */
export class ExecutionLaneResetError extends Error {
 constructor(){super('이전 월드의 응답은 표시하지 않습니다.');this.name='ExecutionLaneResetError';}
}
export function openOrderedExecutionPort(worker,{timeoutMs=15000}={}){
 let epoch=0,last=0,ready=false,failed=null,closed=false;
 const pending=new Map();
 const release=(id,p,error,result)=>{
  pending.delete(id);clearTimeout(p.timer);
  if(error)p.reject(error);else p.resolve(result);
 };
 const stop=(error)=>{
  if(closed)return;
  failed=error instanceof Error?error:new Error(String(error));
  closed=true;ready=false;
  for(const [id,p] of pending)release(id,p,failed);
  worker.terminate();
 };
 worker.onerror=(event)=>stop(new Error(event.message||'월드 실행 연결 오류'));
 worker.onmessageerror=()=>stop(new Error('월드 실행 응답을 읽을 수 없습니다.'));
 worker.onmessage=({data})=>{
  const {id,epoch:received,error,result}=data??{};
  if(closed||received!==epoch)return;
  const p=pending.get(id);
  if(!p)return;
  // The worker sends acknowledgments in request order. Losing that property
  // invalidates the session rather than silently applying a later snapshot.
  if(pending.keys().next().value!==id){stop(new Error('월드 실행 응답 순서 불일치'));return;}
  if(error){stop(new Error(error));return;}
  if(p.operation==='reset')ready=true;
  release(id,p,null,result);
 };
 function send(command){
  const id=++last,requestedEpoch=epoch;
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{
    if(pending.has(id))stop(new Error('월드 실행 확인 시간 초과'));
   },timeoutMs);
   pending.set(id,{timer,resolve,reject,operation:command.op});
   try{worker.postMessage({id,epoch:requestedEpoch,command});}catch(error){stop(error);}
  });
 }
 return {
  call(command){
   if(closed)return Promise.reject(failed);
   if(command?.op==='reset'){
    ++epoch;ready=false;
    for(const [id,p] of pending)release(id,p,new ExecutionLaneResetError());
    return send(command);
   }
   if(!ready)return Promise.reject(new Error('월드 초기화 확인 후에 실행할 수 있습니다.'));
   return send(command);
  },
  close(){stop(new Error('월드 실행 연결을 종료했습니다.'));},
 };
}

/** Single authority: reset and steps run sequentially on this port. */
export function attachOrderedExecutionWorker(scope,engine){
 let queue=Promise.resolve(),acceptedEpoch=0,lastId=0,broken=false;
 scope.onmessage=({data})=>{
  const {id,epoch,command}=data??{};
  queue=queue.then(async()=>{
   if(!Number.isSafeInteger(id)||id<=lastId||!Number.isSafeInteger(epoch)||epoch<=0)return;
   lastId=id;
   try{
    if(command?.op==='reset'){
     if(epoch<=acceptedEpoch)throw Error('잘못된 월드 실행 세대');
     acceptedEpoch=epoch;broken=false;
    }else{
     if(epoch!==acceptedEpoch)throw Error('초기화하지 않은 월드 실행 세대');
     if(broken)throw Error('실패한 월드 실행의 후속 요청은 적용하지 않습니다.');
    }
    const invoke=await engine;
    scope.postMessage({id,epoch,result:invoke(command)});
   }catch(error){broken=true;scope.postMessage({id,epoch,error:String(error)});}
  });
 };
}
