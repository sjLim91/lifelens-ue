/** QA-only terrain frame ownership. No renderer, picking, or game state dependency. */
export function createFrameQueue({send, stop, softDeadline=45, maxInput=8<<20, maxOutput=8<<20}) {
 let desired,active,pending,ready;
 let epoch=0,closed=false,broken=false;
 const counters={sent:0,ready:0,stale:0,closedOutput:0,tooLarge:0,timedOut:0,dropPending:0,failed:0};
 function closeImage(frame){
  if(!frame?.bitmap)return;
  frame.bitmap.close();counters.closedOutput++;
 }
 function clearAvailable(){
  if(pending){counters.dropPending++;pending=undefined;}
  closeImage(ready);ready=undefined;
 }
 function fail(){
  if(broken||closed)return;
  broken=true;counters.failed++;
  clearAvailable();active=undefined;
  stop?.();
 }
 function pump(now){
  if(closed||broken||active||!pending)return;
  const job=pending;pending=undefined;
  active={key:job.key,epoch:job.epoch,start:now,payloadBytes:job.payloadBytes};
  try{send(job);counters.sent++;}
  catch{fail();}
 }
 return {
  request({key,width,height,materialVersion,geometryVersion,payload,payloadBytes},now){
   if(closed||broken)return;
   if(!key||!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||
       !Number.isSafeInteger(materialVersion)||!Number.isSafeInteger(geometryVersion)){
    clearAvailable();desired=undefined;epoch++;return;
   }
   const match=desired&&desired.key===key&&desired.width===width&&desired.height===height&&
      desired.materialVersion===materialVersion&&desired.geometryVersion===geometryVersion;
   if(match)return desired.epoch;
   clearAvailable();
   const meta={key,width,height,materialVersion,geometryVersion,epoch:++epoch};
   desired=meta;
   if(!Number.isSafeInteger(payloadBytes)||payloadBytes<0||payloadBytes+(active?.payloadBytes??0)>maxInput||
      width*height*4>maxOutput){counters.tooLarge++;return meta.epoch;}
   pending={...meta,payload,payloadBytes};pump(now);
   return meta.epoch;
  },
  receive(reply,now){
   const hasActive=active?.epoch===reply?.epoch;
   if(!hasActive||closed||broken){counters.stale++;closeImage(reply);return;}
   const due=now-active.start>softDeadline;
   active=undefined;
   const d=desired;
   if(!due&&d&&d.epoch===reply.epoch&&d.key===reply.key&&d.width===reply.bitmap?.width&&
     d.height===reply.bitmap?.height&&reply.materialVersion===d.materialVersion&&reply.geometryVersion===d.geometryVersion){
    closeImage(ready);ready=reply;counters.ready++;
   }else{counters.stale++;closeImage(reply);}
   pump(now);
  },
  get({key,width,height,materialVersion,geometryVersion}){
   const d=desired;
   if(closed||broken||!d||ready?.epoch!==d.epoch||d.key!==key||d.width!==width||d.height!==height||
      d.materialVersion!==materialVersion||d.geometryVersion!==geometryVersion)return null;
   return ready.bitmap;
  },
  expire(now){
   if(active&&now-active.start>softDeadline){counters.timedOut++;fail();}
  },
  invalidate(){
   clearAvailable();desired=undefined;epoch++;
  },
  fail,
  close(){
   if(closed)return;
   closed=true;clearAvailable();desired=undefined;active=undefined;
   if(!broken)stop?.();
  },
  stats(){return {...counters,active:active?.epoch??null,latest:pending?.epoch??null,readyEpoch:ready?.epoch??null,
   inputBytes:(active?.payloadBytes??0)+(pending?.payloadBytes??0),broken,closed};}
 };
}
