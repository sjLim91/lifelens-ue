import { LifeLensCoreBridge } from '../runtime/core-bridge';
export type Op =
 | { kind: 'restore'; snapshot: string }
 | { kind: 'advance'; minutes: number; x: number; y: number; terrain: boolean }
 | { kind: 'checkpoint' };
export type Payload = { minute: number; seed: string; coreMs: number; snapshot?: string; observation?: object };
export function makeSession() {
  let core: LifeLensCoreBridge | null = null;
  return async (op: Op): Promise<Payload> => {
    if (op.kind === 'restore') {
      core ??= await LifeLensCoreBridge.connect({requestTimeoutMs:6000,initializationTimeoutMs:12000});
      if (!core.restoreSnapshotBase64(op.snapshot)) throw Error('restore rejected');
    }
    if (!core) throw Error('missing restored world');
    const start = performance.now();
    if (op.kind === 'advance') core.runMinutes(op.minutes);
    const coreMs = performance.now() - start;
    const overview = core.worldOverview();
    const basis = {minute: Number(overview.minute), seed: String(overview.worldSeed), coreMs};
    if (op.kind === 'checkpoint') return {...basis,snapshot:core.saveSnapshotBase64()};
    if (op.kind === 'restore') return basis;
    const {x,y} = op;
    const earthScenario = core.earthScenario(overview);
    return {...basis,observation:{
      overview, earthScenario, earthSolar:core.earthSolar(overview,earthScenario),
      residentRuntime:core.residentRuntime(), residentDetails:core.residents(),
      environment:core.dynamicEnvironment(x,y), events:core.recentSocialEvents(),
      civilization:core.civilizationWorldWindow(32,x,y,4), objects:core.worldObjects(),
      terrain:op.terrain?core.terrainWindow(x,y,4):undefined,
      traces:core.humanTracesWindow(x,y,4),
    }};
  };
}
