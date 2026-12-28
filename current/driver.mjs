const C=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const sha=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
const write=async(name,canvas)=>{const q=await fetch('/write/'+name+'.png',{method:'POST',body:await new Promise(ok=>canvas.toBlob(ok))});if(!q.ok)throw Error('PNG write '+name);};
export async function measure(inputs,lane){
 const atlas=new FieldSpriteAtlas(()=>{},true);atlas.warm();await wait(300);
 const rows=[],selected=['arrived-away','arrived-sink','arrived-stock','paid-stock'];
 const montage=C(480,inputs.length*160),montageCtx=montage.getContext('2d');
 let actualPaints=[];const draw=atlas.drawRigResident.bind(atlas);
 atlas.drawRigResident=(...args)=>{const ret=draw(...args);actualPaints.push({pose:args[4],painted:ret});return ret;};
 for(let n=0;n<inputs.length;n++){
  const q=inputs[n],r=q.resident,world=q.scene.civilization,objects=q.objects,frames=[];
  for(const [ii,time] of [0,362,725,1087].entries()){
   const c=C(120,160),ctx=c.getContext('2d'),tracker=new FieldResidentMotion(true);
   const frame=tracker.frame(r,r.gridX,r.gridY,time,undefined,q.scene.terrain.wildlife?.animals,objects,world,q.minute);
   const direct=fieldResidentAction(r,r.gridX,r.gridY,undefined,q.scene.terrain.wildlife?.animals,objects);
   if(direct.pose!==frame.pose)throw Error(q.name+' direct/frame action mismatch');
   actualPaints=[];const size=86/1.35*fieldLifeStageScale(r);drawFieldResident(ctx,r,60,140,size,size*1.27,frame,atlas);
   if(!actualPaints.some(v=>v.painted&&v.pose===frame.pose))throw Error('active rig failed '+q.name+' '+frame.pose);
   const pix=ctx.getImageData(0,0,120,160).data;if(!pix.some((p,i)=>i%4===3&&p>0))throw Error('empty actor');
   frames.push({pose:frame.pose,pixel:await sha(pix),paint:actualPaints});montageCtx.drawImage(c,ii*120,n*160);
  }
  if(selected.includes(q.name)){
   const c=C(390,844),ctx=c.getContext('2d'),motion=new FieldResidentMotion(true),terrainPainter=new FieldTerrainCompositor(true),wildlife=new FieldWildlifeMotion(),ct=new ResidentContinuity();terrainPainter.warm(()=>{});
   const [cx,cy]=q.center,view={width:390,height:844,centerChunkX:cx,centerChunkY:cy,zoom:3.1,panX:0,panZ:0};let result;
   const opts={...q.scene,worldObjects:objects,environment:q.env,worldMinute:q.minute,centerX:cx,centerY:cy,zoom:view.zoom,paused:true,pixelRatio:1,selectedResidentId:'3'};
   for(let k=0;k<12;k++){result=paintFieldWorld(ctx,view,opts,ct,atlas,motion,362,terrainPainter,wildlife);await wait(100);}
   await write(lane+'-'+q.name,c);rows.push({name:q.name,frames,scene:{markers:result.markers,sprites:result.sprites,pixel:await sha(ctx.getImageData(0,0,c.width,c.height).data)}});
  }else rows.push({name:q.name,frames});
 }
 await write(lane+'-contact',montage);atlas.dispose();return rows;
}
