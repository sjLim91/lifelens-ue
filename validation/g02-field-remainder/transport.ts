import type { Payload } from './session';
import type { TerrainChunk } from '../runtime/core-types';
type Observation=NonNullable<Payload['observation']>;
type Terrain=Observation['terrain'];
type WireObservation=Omit<Observation,'terrain'>&{terrain:Omit<Terrain,'chunks'>&{chunks:TerrainChunk[]|null}};
export type WirePayload=Omit<Payload,'observation'>&{
  observation?:WireObservation;
  chunkRevision?:number;
};
export function encoder() {
  let previous:TerrainChunk[]|null=null,revision=0;
  return (payload:Payload,reuse:boolean):WirePayload=>{
    if(!payload.observation)return payload;
    const {observation}=payload,terrain=observation.terrain;
    if(!reuse)return {...payload,observation,chunkRevision:++revision};
    // Only the exact SAME immutable WorldSession array can be omitted. A
    // camera/window/radius change supplies a new array even at the same minute.
    const same=previous===terrain.chunks;
    if(!same){previous=terrain.chunks;revision++;}
    return {...payload,chunkRevision:revision,observation:{...observation,terrain:{...terrain,chunks:same?null:terrain.chunks}}};
  };
}
export function decoder() {
  let previous:TerrainChunk[]|null=null,revision=0;
  return (wire:WirePayload):Payload=>{
    const {observation,chunkRevision,...base}=wire;
    if(!observation)return base;
    const {terrain}=observation;
    if(terrain.chunks===null){
      if(!previous||chunkRevision!==revision)throw Error('unknown static terrain revision');
    } else {
      if(chunkRevision!==revision+1)throw Error('unordered static terrain revision');
      previous=terrain.chunks;revision=chunkRevision;
    }
    if(!previous)throw Error('missing static terrain chunks');
    return {...base,observation:{...observation,terrain:{...terrain,chunks:previous}}};
  };
}
