const kinds=['hut','fire','workbench','store','sleeping','furnace','farm','site','flag','furnace-off'];
const wait=ms=>new Promise(r=>setTimeout(r,ms));const C=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
const sha=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
function alphaBounds(c){const w=c.width,h=c.height,d=c.getContext('2d').getImageData(0,0,w,h).data;let x0=w,y0=h,x1=0,y1=0,count=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(d[(y*w+x)*4+3]>0){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x+1);y1=Math.max(y1,y+1);count++;}return [x0,y0,x1,y1,count]}
async function write(name,c){const q=await fetch(location.origin+'/write/'+name+'.png',{method:'POST',body:await new Promise(ok=>c.toBlob(ok))});if(!q.ok)throw Error('PNG '+name);}
export async function measure(cases,lane,mode){
 const base=document.querySelector('base');base.href=location.origin+'/'+mode+'/';
 const atlas=new FieldSpriteAtlas(()=>{},true);atlas.warm();
 for(let i=0;i<100;i++){if(kinds.every(k=>{let im=atlas.images.get(k);return im?.complete&&im.naturalWidth&&im.src.endsWith(mode==='fallback'?'.svg':'.webp');})&&['pine','cedar','oak','bush'].every(k=>atlas.plantVariants.has(k+':0')))break;await wait(100);}
 const rows=[],montage=C(780,5*240),m=montage.getContext('2d');for(let i=0;i<kinds.length;i++){const k=kinds[i],im=atlas.images.get(k);if(!im?.naturalWidth||!im.src.endsWith(mode==='fallback'?'.svg':'.webp'))throw Error('asset '+lane+' '+mode+' '+k);const h=100,w=fieldArtworkWidth(k,h),c=C(390,240),x=195-w/2,y=60,ctx=c.getContext('2d');if(!atlas.draw(ctx,k,x,y,w,h))throw Error('undrawn '+k);const box=alphaBounds(c);if(!box[4])throw Error('empty '+k);rows.push({id:k,asset:im.src,source:[im.naturalWidth,im.naturalHeight],box,foot:160,planned:[w,h],pixel:await sha(ctx.getImageData(0,0,c.width,c.height).data)});m.drawImage(c,(i%2)*390,Math.floor(i/2)*240);}
 await write(lane+'-'+mode+'-art',montage);
 const scenes=[];let ops=[];const draw=atlas.draw.bind(atlas);atlas.draw=(...args)=>{let ok=draw(...args);if(ok&&kinds.includes(args[1]))ops.push({name:args[1],src:atlas.images.get(args[1])?.src,rect:args.slice(2,6)});return ok;};
 for(const q of cases){const c=C(390,844),ctx=c.getContext('2d'),terrainPainter=new FieldTerrainCompositor(true),world=new FieldResidentMotion(true),ct=new ResidentContinuity(),wildlife=new FieldWildlifeMotion();terrainPainter.warm(()=>{});
 const [cx,cy]=q.center,view={width:390,height:844,centerChunkX:cx,centerChunkY:cy,zoom:2.5,panX:0,panZ:0};
 const opts={...q.scene,worldObjects:q.objects,environment:q.env,worldMinute:q.minute,centerX:cx,centerY:cy,zoom:view.zoom,paused:true,pixelRatio:1};let r;
 for(let i=0;i<20;i++){ops=[];r=paintFieldWorld(ctx,view,opts,ct,atlas,world,1000,terrainPainter,wildlife);await wait(100);}
 if(mode==='fallback'&&!ops.some(x=>x.src?.endsWith('.svg')))throw Error('actual core facility fallback missing '+q.name);
 await write(lane+'-'+mode+'-'+q.name,c);scenes.push({name:q.name,markers:r.markers,sprites:r.sprites,chunks:r.chunks,pixel:await sha(ctx.getImageData(0,0,c.width,c.height).data),ops});
 }
 atlas.dispose();return {rows,scenes};
}