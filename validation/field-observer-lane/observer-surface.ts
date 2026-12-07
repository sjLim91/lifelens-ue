import type { WorldSessionSnapshot } from '../../web/src/runtime/world-session';
import type { TerrainWindow } from '../../web/src/runtime/core-types';

type TerrainPacket=Omit<TerrainWindow,'chunks'>&{chunks?:TerrainWindow['chunks']};
export type ObserverPacket=Omit<WorldSessionSnapshot,'terrain'>&{terrain:TerrainPacket};

/** Validation transport only: the existing WorldSession owns all data.
 * A smaller ordered packet avoids needlessly copying terrain on a steady camera.
 */
export function packObserverPacket(view:WorldSessionSnapshot):ObserverPacket{
  const {chunks,...dynamic}=view.terrain;
  return {...view,terrain:view.terrainStaticChanged||!view.terrain.available?{...dynamic,chunks}:dynamic};
}

export class ObserverSurfaceReceiver {
  private epoch=0;
  private cached:{world:string;key:string;chunks:TerrainWindow['chunks']}|null=null;

  begin(epoch:number):void{
    if(!Number.isSafeInteger(epoch)||epoch<=this.epoch)throw Error('이전 월드 화면을 다시 연결할 수 없습니다.');
    this.epoch=epoch;
    this.cached=null;
  }

  accept(epoch:number,packet:ObserverPacket):WorldSessionSnapshot{
    if(!this.epoch||epoch!==this.epoch)throw Error('현재 월드가 아닌 화면 응답을 받았습니다.');
    const terrain=packet.terrain;
    const world=String(packet.overview.worldSeed??'');
    const key=JSON.stringify([String(terrain.worldSeed??world),terrain.centerChunkX,terrain.centerChunkY,terrain.radiusChunks??null]);
    if(!terrain.available){
      // An unavailable camera window is not allowed to replace the last valid terrain.
      return {...packet,terrain:{...terrain,chunks:terrain.chunks??[]}};
    }
    if(packet.terrainStaticChanged){
      if(!terrain.chunks?.length)throw Error('새 카메라 창의 지형이 누락됐습니다.');
      this.cached={world,key,chunks:terrain.chunks};
    }else if(terrain.chunks!==undefined){
      throw Error('같은 지형을 실행 경계에서 중복 전달했습니다.');
    }
    const current=this.cached;
    if(!current||current.world!==world||current.key!==key)throw Error('현재 카메라와 일치하는 지형을 아직 받지 못했습니다.');
    return {...packet,terrain:{...terrain,chunks:current.chunks}};
  }
}
