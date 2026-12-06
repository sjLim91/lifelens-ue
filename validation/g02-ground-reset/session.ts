import { LifeLensCoreBridge } from '../runtime/core-bridge';
import { WorldSession, type WorldSessionSnapshot } from '../runtime/world-session';
import { ResidentContinuity } from '../runtime/resident-continuity';
export type Op =
 | { kind: 'restore'; snapshot: string }
 | { kind: 'advance'; minutes: number; x: number; y: number; terrain: boolean }
 | { kind: 'observe'; x:number; y:number } | { kind: 'checkpoint' };
export type Payload = { minute: number; seed: string; coreMs: number; snapshot?: string; observation?: WorldSessionSnapshot };
export function makeSession() {
  let core: LifeLensCoreBridge | null = null;
  let world: WorldSession | null = null;
  let center: {x:number;y:number}|null=null;
  return async (op: Op): Promise<Payload> => {
    if (op.kind === 'restore') {
      core ??= await LifeLensCoreBridge.connect({requestTimeoutMs:6000,initializationTimeoutMs:12000});
      world ??= new WorldSession(core,new ResidentContinuity(),()=>true);
      if (!world.restoreWorld(op.snapshot)) throw Error('restore rejected');
      center=null;
    }
    if (!core||!world) throw Error('missing restored world');
    const start=performance.now();
    if (op.kind==='advance') world.runMinutes(op.minutes);
    const coreMs=performance.now()-start;
    const overview=core.worldOverview();
    const basis={minute:Number(overview.minute),seed:String(overview.worldSeed),coreMs};
    if (op.kind==='checkpoint') return {...basis,snapshot:world.saveWorld()};
    if (op.kind==='restore'||op.kind==='advance') return basis;
    if(!center){const first=world.refresh();center={x:first.centerX,y:first.centerY};}
    if(center.x!==op.x||center.y!==op.y){
      world.moveObserver(op.x-center.x,op.y-center.y);
      center={x:op.x,y:op.y};
    }
    const observation=world.refresh();
    if(observation.overview.minute!==overview.minute||observation.overview.worldSeed!==overview.worldSeed)throw Error('non-atomic world observation');
    if(!observation.terrain.available||observation.terrain.centerChunkX!==op.x||observation.terrain.centerChunkY!==op.y)throw Error('unexpected field terrain');
    return {...basis,observation};
  };
}
