import { LifeLensCoreBridge } from './src/runtime/core-bridge';
import { ResidentContinuity } from './src/runtime/resident-continuity';
import { WorldSession } from './src/runtime/world-session';

export type Command=
 | {op:'reset';seed:string;snapshot?:string}
 | {op:'step';minutes:number}
 | {op:'move';dx:number;dy:number}
 | {op:'observe'}
 | {op:'snapshot'};

/** Use existing production session methods; only the execution lane differs. */
export async function openSession(){
 const core=await LifeLensCoreBridge.connect();
 const continuity=new ResidentContinuity();
 const session=new WorldSession(core,continuity);
 let ready=false;
 return (cmd:Command):unknown=>{
  if(cmd.op==='reset'){
   ready=false;session.createWorld(cmd.seed);
   if(cmd.snapshot!==undefined&&!session.restoreWorld(cmd.snapshot))
    throw Error('기존 저장을 복원하지 못했습니다.');
   ready=true;
   return core.worldOverview();
  }
  if(!ready)throw Error('월드가 준비되지 않았습니다.');
  switch(cmd.op){
   case 'step':
    if(!Number.isSafeInteger(cmd.minutes)||cmd.minutes<1)throw Error('진행 요청 범위 오류');
    session.runMinutes(cmd.minutes);
    return core.worldOverview().minute;
   case 'move':
    if(!Number.isSafeInteger(cmd.dx)||!Number.isSafeInteger(cmd.dy))throw Error('관찰 이동 요청 오류');
    session.moveObserver(cmd.dx,cmd.dy);
    return true;
   case 'snapshot':return {minute:core.worldOverview().minute,snapshot:session.saveWorld()};
   case 'observe':{
    const view=session.refresh();
    const {chunks,...surface}=view.terrain;
    return {
     ...view,
     terrain:{...surface,...(view.terrainStaticChanged?{chunks}:{})},
    };
   }
  }
 };
}
