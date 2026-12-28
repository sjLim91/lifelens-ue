const kinds=['pine','cedar','oak','bush','cliff','rock','flowers'];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const C=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
const sha=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
function alphaBounds(canvas){const w=canvas.width,h=canvas.height,d=canvas.getContext('2d').getImageData(0,0,w,h).data;let x0=w,y0=h,x1=0,y1=0,count=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(d[(y*w+x)*4+3]>0){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x+1);y1=Math.max(y1,y+1);count++;}return [x0,y0,x1,y1,count]}
export async function measure(scene,entry,lane,mode){
 const base=document.querySelector('base');base.href=location.origin+'/'+mode+'/';
 const atlas=new FieldSpriteAtlas(()=>{},true),terrainPainter=new FieldTerrainCompositor(true),world=new FieldResidentMotion(true),ct=new ResidentContinuity(),wildlife=new FieldWildlifeMotion();atlas.warm();terrainPainter.warm(()=>{});
 for(let i=0;i<80;i++){if(kinds.every(k=>atlas.images.get(k)?.complete&&atlas.images.get(k)?.naturalWidth)&&['pine','cedar','oak','bush'].every(k=>atlas.plantVariants.has(k+':0')))break;await wait(100);}
 if(!['pine','cedar','oak','bush'].every(k=>atlas.plantVariants.has(k+':0')))throw Error('plant variants not initialized');await wait(100);const rows=[];for(const k of kinds){const im=atlas.images.get(k);if(!im?.naturalWidth||!im.src.endsWith(mode==='fallback'?'.svg':'.webp'))throw Error('actual image route '+lane+' '+mode+' '+k+' '+im?.src);const h=100,w=fieldArtworkWidth(k,h),c=C(390,240),x=195-w/2,y=60,ctx=c.getContext('2d');if(!atlas.draw(ctx,k,x,y,w,h,.3))throw Error('undrawn '+k);const box=alphaBounds(c);rows.push({id:k,asset:im.src,source:[im.naturalWidth,im.naturalHeight],box,foot:160,planned:[w,h],pixel:await sha(ctx.getImageData(0,0,c.width,c.height).data)});}
 const c=C(390,844),ctx=c.getContext('2d');const view={width:390,height:844,centerChunkX:-6,centerChunkY:14,zoom:3.1,panX:0,panZ:0};
 const options={...scene,environment:entry.env,worldMinute:480,centerX:-6,centerY:14,zoom:view.zoom,paused:true,pixelRatio:1};
 let r;for(let i=0;i<16;i++){r=paintFieldWorld(ctx,view,options,ct,atlas,world,1000,terrainPainter,wildlife);await wait(120);}
 const raw=ctx.getImageData(0,0,c.width,c.height).data;
 const q=await fetch(location.origin+'/write/'+lane+'-'+mode+'.png',{method:'POST',body:await new Promise(ok=>c.toBlob(ok))});if(!q.ok)throw Error('PNG write');
 const drawn={markers:r.markers,sprites:r.sprites,chunks:r.chunks,pixel:await sha(raw),rows};
 atlas.dispose();return drawn;
}
