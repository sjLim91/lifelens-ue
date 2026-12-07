import test from 'node:test';
import assert from 'node:assert/strict';
import {openOrderedExecutionPort,attachOrderedExecutionWorker,ExecutionLaneResetError} from './ordered-port.mjs';

test('새 월드 요청 이후 이전 화면과 저장 응답은 표시되지 않는다',async()=>{
 const sent=[],peer={postMessage:m=>sent.push(m),terminate(){}};
 const port=openOrderedExecutionPort(peer);
 const reset=port.call({op:'reset'});
 await assert.rejects(port.call({op:'step',minutes:1}),/초기화/);
 peer.onmessage({data:{id:sent[0].id,epoch:1,result:'old ready'}});
 assert.equal(await reset,'old ready');
 const oldView=assert.rejects(port.call({op:'observe'}),ExecutionLaneResetError);
 const oldSave=assert.rejects(port.call({op:'snapshot'}),ExecutionLaneResetError);
 const reopen=port.call({op:'reset'});
 await oldView;await oldSave;
 peer.onmessage({data:{id:sent[1].id,epoch:1,result:'stale view'}});
 peer.onmessage({data:{id:sent[2].id,epoch:1,result:'stale save'}});
 await assert.rejects(port.call({op:'step',minutes:1}),/초기화/);
 peer.onmessage({data:{id:sent[3].id,epoch:2,result:'new ready'}});
 assert.equal(await reopen,'new ready');
 const view=port.call({op:'observe'});
 peer.onmessage({data:{id:sent[4].id,epoch:2,result:'new view'}});
 assert.equal(await view,'new view');
 port.close();
});

test('진행 → 관찰 → 저장 명령은 권한이 있는 한 곳에서 입력 순서대로 실행된다',async()=>{
 const observed=[],browser={terminate(){},postMessage:d=>scope.onmessage({data:d})};
 const scope={postMessage:d=>browser.onmessage({data:d})};
 attachOrderedExecutionWorker(scope,Promise.resolve(cmd=>{observed.push(cmd.op);return cmd.op;}));
 const port=openOrderedExecutionPort(browser);
 await port.call({op:'reset'});
 const jobs=['step','observe','step','snapshot'];
 assert.deepEqual(await Promise.all(jobs.map(op=>port.call({op}))),jobs);
 assert.deepEqual(observed,['reset',...jobs]);
 port.close();
});

test('실패한 진행 명령 뒤에는 자동 재실행하거나 늦은 저장을 만들지 않는다',async()=>{
 const observed=[],browser={terminate(){},postMessage:d=>scope.onmessage({data:d})};
 const scope={postMessage:d=>browser.onmessage({data:d})};
 attachOrderedExecutionWorker(scope,Promise.resolve(cmd=>{
  observed.push(cmd.op);
  if(cmd.op==='step')throw Error('test runtime failure');
  return true;
 }));
 const port=openOrderedExecutionPort(browser);
 await port.call({op:'reset'});
 const results=await Promise.allSettled([port.call({op:'step',minutes:1}),port.call({op:'snapshot'})]);
 assert(results.every(x=>x.status==='rejected'));
 assert.deepEqual(observed,['reset','step']);
 await assert.rejects(port.call({op:'step',minutes:1}),/test runtime failure/);
});

test('응답이 순서를 건너뛰면 세션을 멈춘다',async()=>{
 const issued=[],peer={postMessage:m=>issued.push(m),terminate(){this.stopped=true;}};
 const port=openOrderedExecutionPort(peer);
 const reset=port.call({op:'reset'});
 peer.onmessage({data:{id:issued[0].id,epoch:1,result:true}});
 await reset;
 const outcomes=Promise.allSettled([port.call({op:'step'}),port.call({op:'observe'})]);
 peer.onmessage({data:{id:issued[2].id,epoch:1,result:'too early'}});
 assert((await outcomes).every(x=>x.status==='rejected'));
 assert(peer.stopped);
});
