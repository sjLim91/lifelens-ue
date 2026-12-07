import type { ObserverPacket } from '../field-observer-lane/observer-surface';

const fields=['residentDetails','civilization','worldObjects'] as const;
type Field=(typeof fields)[number];
type StableSet=Pick<ObserverPacket,Field>;
export type ObserverWirePacket={
  dynamic:Omit<ObserverPacket,Field>;
  changed:Partial<StableSet>;
};

function omitStatic(packet:ObserverPacket){
  const {residentDetails,civilization,worldObjects,...dynamic}=packet;
  return {dynamic,stable:{residentDetails,civilization,worldObjects}};
}

/** Only use with immutable WorldSession observations in an ordered epoch. */
export class ObserverWireSender {
  private last?: StableSet;
  reset(){this.last=undefined;}
  encode(packet:ObserverPacket):ObserverWirePacket {
    const {dynamic,stable}=omitStatic(packet);
    const changed:Partial<StableSet>={};
    if(!this.last||this.last.residentDetails!==stable.residentDetails)changed.residentDetails=stable.residentDetails;
    if(!this.last||this.last.civilization!==stable.civilization)changed.civilization=stable.civilization;
    if(!this.last||this.last.worldObjects!==stable.worldObjects)changed.worldObjects=stable.worldObjects;
    this.last=stable;
    return {dynamic,changed};
  }
}
export class ObserverWireReceiver {
  private last?: StableSet;
  private epoch=0;
  begin(epoch:number){
    if(!Number.isSafeInteger(epoch)||epoch<=this.epoch)throw Error('월드 응답 세대 순서가 잘못됐습니다.');
    this.epoch=epoch;
    this.last=undefined;
  }
  decode(epoch:number,packet:ObserverWirePacket):ObserverPacket {
    if(!this.epoch||epoch!==this.epoch)throw Error('다른 월드의 관찰 응답입니다.');
    const {changed,dynamic}=packet;
    const residentDetails=changed.residentDetails??this.last?.residentDetails;
    const civilization=changed.civilization??this.last?.civilization;
    const worldObjects=changed.worldObjects??this.last?.worldObjects;
    if(!residentDetails||!civilization||!worldObjects)throw Error('현재 월드의 초기 관찰 준비가 누락됐습니다.');
    this.last={residentDetails,civilization,worldObjects};
    return {...dynamic,...this.last};
  }
}
