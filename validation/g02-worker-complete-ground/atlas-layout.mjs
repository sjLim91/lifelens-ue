/** Coordinates for a single color-preserving WebGL handoff; rectangle entries never overlap. */
export function planGroundAtlas(groups,{maxSide=4096,maxBytes=32*1024*1024,stride=4}={}){
 if(!Number.isSafeInteger(maxSide)||maxSide<1||!Number.isSafeInteger(maxBytes)||maxBytes<4||
    stride!==4||!Array.isArray(groups)||groups.length<1||groups.length>48)return null;
 const seen=new Set(),rows=[];
 for(const {id,w,h} of groups){
  if(!Number.isSafeInteger(id)||seen.has(id)||!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||
    w<1||h<1||w>maxSide||h>maxSide)return null;
  seen.add(id);rows.push({id,w,h});
 }
 rows.sort((a,b)=>b.h-a.h||b.w-a.w||a.id-b.id);
 const widest=rows.reduce((a,b)=>Math.max(a,b.w),0);
 const widths=new Set([widest,maxSide,...[256,512,768,1024,1280,1536,1792,2048,2304,2560,3072,3584,4096].filter(w=>w>=widest&&w<=maxSide)]);
 let best;
 for(const cap of widths){
  const placed=[],shelves=[];
  let height=0,width=0,failed=false;
  for(const r of rows){
   let shelf=shelves.find(s=>s.x+r.w<=cap&&r.h<=s.h);
   if(!shelf){
    if(height+r.h>maxSide){failed=true;break;}
    shelf={x:0,y:height,h:r.h};height+=r.h;shelves.push(shelf);
   }
   placed.push({...r,x:shelf.x,y:shelf.y});shelf.x+=r.w;width=Math.max(width,shelf.x);
  }
  if(failed)continue;
  const bytes=width*height*stride;
  if(!Number.isSafeInteger(bytes)||bytes>maxBytes)continue;
  if(!best||bytes<best.bytes)best={width,height,bytes,slots:placed.sort((a,b)=>a.id-b.id)};
 }
 return best??null;
}
