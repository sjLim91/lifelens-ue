/** QA-only whole terrain frame admission: all ordered regions or none. */
import {createFrameQueue} from '../g02-live-worker-ground-gate/frame-owner.mjs';
export function createTerrainBundleOwner({send,stop,deadlineMs=50,maxInputBytes=12<<20,maxOutputBytes=24<<20,maxRegions=12}) {
 const q=createFrameQueue({send,stop,softDeadline:deadlineMs,maxInput:maxInputBytes,maxOutput:maxOutputBytes});
 let wanted,lease,pendingLayout;
 const stat={validatedRegions:0,badLayout:0,rejectedBytes:0,closedImages:0};
 function own(items,width,height){
  let closed=false;
  return {width,height,items,close(){
   if(closed)return;
   closed=true;
   for(const b of new Set(items.map(x=>x.bitmap).filter(Boolean))){b.close();stat.closedImages++;}
  }};
 }
 const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((v,i)=>v===b[i]);
 function clear(){
  wanted=undefined;lease=undefined;pendingLayout=undefined;q.invalidate();
 }
 return {
  request(frame,now){
   const regions=frame.regions,bytes=Array.isArray(regions)?regions.reduce((s,r)=>s+r[1]*r[2]*4,0):NaN;
   if(!Array.isArray(regions)||regions.length<1||regions.length>maxRegions||
      regions.some((r,i)=>!Array.isArray(r)||r.length!==5||r.some(v=>!Number.isSafeInteger(v))||r[0]!==i||r[1]<1||r[2]<1)||
      !Number.isSafeInteger(bytes)||bytes>maxOutputBytes){
    stat.rejectedBytes++;clear();return;
   }
   const layout=regions.map(r=>r.slice());
   const key=JSON.stringify([frame.key,layout]);
   const next={key,width:frame.width,height:frame.height,geometryVersion:frame.geometryVersion,materialVersion:frame.materialVersion};
   const l=q.request({...next,payload:{...frame.payload,regions:layout},payloadBytes:frame.payloadBytes},now);
   wanted=next;lease=l;pendingLayout=layout;
   return l;
  },
  receive(reply,now){
   const items=Array.isArray(reply?.items)?reply.items:[];
   const w=wanted,layout=pendingLayout,token=own(items,w?.width??0,w?.height??0);
   const matched=reply?.epoch===lease&&reply?.key===w?.key;
   const valid=!!layout&&matched&&items.length===layout.length&&new Set(items.map(x=>x.bitmap)).size===items.length&&
     items.every((x,i)=>x.bitmap&&x.bitmap.width===layout[i][1]&&x.bitmap.height===layout[i][2]&&same(x.region,layout[i]));
   if(valid){stat.validatedRegions+=items.length;q.receive({...reply,bitmap:token},now);}
   else {
    stat.badLayout++;token.close();
    // Keep the owner advancing for a response from the active epoch, but never make an invalid bundle ready.
    q.receive({...reply,bitmap:undefined},now);
   }
  },
  get(){return wanted?q.get(wanted)?.items??null:null;},
  invalidate:clear,expire:now=>q.expire(now),
  close(){clear();q.close();},
  stats(){return {...q.stats(),...stat};}
 };
}
