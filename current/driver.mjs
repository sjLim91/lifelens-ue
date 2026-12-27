export async function measure(scene,entry,lane){
function createCanvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
const atlas=new FieldSpriteAtlas(()=>{},true), terrainPainter=new FieldTerrainCompositor(true),world=new FieldResidentMotion(true);atlas.warm();terrainPainter.warm(()=>{});const tex=terrainPainter.meadow;if(!tex||!tex.src.endsWith('/field/v4-dry-floor-pigment.webp'))throw Error('product did not enqueue first-party V4 material');await tex.decode();if(tex.naturalWidth!==640)throw Error('not exact V4 texture');for(const im of [terrainPainter.plants,terrainPainter.earth,terrainPainter.brook,terrainPainter.stones,terrainPainter.ponds,terrainPainter.sea])if(im)await im.decode();let wildlife=new FieldWildlifeMotion(),ct=new ResidentContinuity();let c=createCanvas(390,844),ctx=c.getContext('2d');
const view={width:390,height:844,centerChunkX:-6,centerChunkY:14,zoom:3.1,panX:0,panZ:0};
const options={...scene,environment:entry.env,worldMinute:480,centerX:-6,centerY:14,zoom:view.zoom,paused:true,pixelRatio:1};
let maskdata=null,rows=[],flag=false;const meshes=new Map();const pm=terrainPainter.paintMesh.bind(terrainPainter);terrainPainter.paintMesh=(ctx,img,chunk,...args)=>{const init=terrainPainter.channels.length;let r=pm(ctx,img,chunk,...args);if(terrainPainter.channels.length>init)meshes.set(chunk.x+':'+chunk.y,terrainPainter.channels.at(-1));return r};
const raw=atlas.drawWildlife.bind(atlas);atlas.drawWildlife=(ctx,animal,frame,x,y,w)=>{
 if(!flag||!animal.id.startsWith('-6:14:')||animal.species!=='FreshwaterFish')return raw(ctx,animal,frame,x,y,w);
 const X=Math.max(0,Math.floor(x-w)),Y=Math.max(0,Math.floor(y-w)),W=Math.min(390-X,Math.ceil(2*w+2)),H=Math.min(844-Y,Math.ceil(2*w+2));if(W<=0||H<=0)return raw(ctx,animal,frame,x,y,w);
 const b=ctx.getImageData(X,Y,W,H).data;const ok=raw(ctx,animal,frame,x,y,w);const a=ctx.getImageData(X,Y,W,H).data,m=maskdata.getContext('2d').getImageData(X,Y,W,H).data;let dry=0,wet=0,edge=0,direct=[];
 for(let k=0;k<b.length;k+=4)if([0,1,2,3].some(i=>b[k+i]!==a[k+i])){const v=m[k+3];if(v===0)dry++;else if(v===255)wet++;else edge++;const p=k/4;direct.push([X+p%W,Y+Math.floor(p/W),...a.slice(k,k+4),v]);}
 rows.push({id:animal.id,grid:[animal.gridX,animal.gridY],x,y,w,ok,dry,wet,edge,direct});return ok;
};
const draw=()=>paintFieldWorld(ctx,view,options,ct,atlas,world,1000,terrainPainter,wildlife);
for(let i=0;i<12;i++){draw();await new Promise(r=>setTimeout(r,125));}
maskdata=createCanvas(390,844);const mctx=maskdata.getContext('2d');mctx.translate(terrainPainter.offsetX,terrainPainter.offsetY);if(!meshes.has('-6:14'))throw Error('absent real stream mesh');mctx.fill(meshes.get('-6:14'));flag=true;const r=draw();

const put=async(n,obj)=>{const q=await fetch('/write/'+lane+'-'+n,{method:'POST',body:obj});if(!q.ok)throw Error('write '+n);};
for(const [n,q] of [['scene',c],['mask',maskdata]])await put(n+'.png',await new Promise(ok=>q.toBlob(ok)));// Actual stock/candidate scene
const water=Array.from(maskdata.getContext('2d').getImageData(0,0,390,844).data).filter((_,i)=>i%4===3);
const waterHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',Uint8Array.from(water))),x=>x.toString(16).padStart(2,'0')).join('');
return {rows,markers:r.markers,sprites:r.sprites,chunks:r.chunks,waterHash};}