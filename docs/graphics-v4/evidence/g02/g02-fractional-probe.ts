import {createTextureCache,createGeometry} from './g02-moving-renderer';
import {integerShift,drawShifted,snappedPresentationPose} from './g02-moving-cache';
const ok=(s:unknown,label:string)=>{if(!s)throw Error(label);};
const p95=(a:number[])=>[...a].sort((a,b)=>a-b)[Math.ceil(a.length*.95)-1];
(globalThis as any).probe=async()=>{
 const fixture=await fetch('./fixture.json').then(r=>r.json()),rows=[];
 for(const f of fixture){
  const cache=createTextureCache(),window={...f.terrain,radiusChunks:2,chunks:f.terrain.chunks.filter(c=>Math.abs(c.x-f.x)<=2&&Math.abs(c.y-f.y)<=2)};
  const geo=createGeometry(f.seed,window,f.terrain,cache);
  for(const [width,height,zoom] of [[412,915,2.6],[1440,900,1.55]]){
   const [previous,next,full]=Array.from({length:3},()=>{const c=document.createElement('canvas');c.width=width;c.height=height;return c.getContext('2d',{willReadFrequently:true})!;});
   let pose={width,height,zoom,panX:0,panZ:0,revision:f.sha},first=geo.makeView(width,height,zoom);
   first.rasterFast(previous);
   let displayPose=snappedPresentationPose(pose,first.tile),maxDeviceShift=0;
   const latencies=[],directLatencies=[];
   let pixels=0,diff=0,max=0,changedBands=0;
   for(const [dx,dy] of [[4.1,.33],[-7.4,5.62],[14.34,-11.99],[-26.28,-19.2],[.17,12.53],[6.6,-.39]]){
    const tile=first.tile;
    const after={...pose,panX:pose.panX+(-dx/tile-2*dy/tile)*8,panZ:pose.panZ+(dx/tile-2*dy/tile)*8};
    const display=snappedPresentationPose(after,tile);
    maxDeviceShift=Math.max(maxDeviceShift,Math.hypot(display.deviceShift.x,display.deviceShift.y));
    const integer=integerShift(displayPose,display,tile);if(!integer)throw Error('snapped movement projection');
    const view=geo.makeView(width,height,zoom,display.panX,display.panZ);
    let now=performance.now();drawShifted(next,previous.canvas,view,integer.x,integer.y);next.getImageData(0,0,1,1);latencies.push(performance.now()-now);
    now=performance.now();view.rasterFast(full);full.getImageData(0,0,1,1);directLatencies.push(performance.now()-now);
    const a=next.getImageData(0,0,width,height).data,b=full.getImageData(0,0,width,height).data;
    for(let i=0;i<a.length;i+=4){let d=0;for(let k=0;k<4;k++)d=Math.max(d,Math.abs(a[i+k]-b[i+k]));if(d)diff++;max=Math.max(max,d);pixels++;}
    changedBands+=width*Math.abs(integer.y)+(height-Math.abs(integer.y))*Math.abs(integer.x);
    previous.drawImage(next.canvas,0,0);pose=after;displayPose=display;
   }
   ok(max<=1&&diff<=pixels*.00002,'composed/full difference '+JSON.stringify({seed:f.seed,width,height,max,pixels,diff}));
   ok(maxDeviceShift<=Math.SQRT1_2+1e-8,'largest allowed display shift');
   ok(integerShift(pose,{...pose,panX:pose.panX+.1},first.tile)===null,'fractional shift accepted');
   ok(integerShift(pose,{...pose,revision:'different'},first.tile)===null,'different terrain reused');
   ok(integerShift(pose,{...pose,zoom:zoom*1.1},first.tile)===null,'wrong zoom reused');
   rows.push({seed:f.seed,width,height,zoom,pixels,diff,max,maxDeviceShift,changedBands,bandP95:p95(latencies),fullP95:p95(directLatencies),moves:latencies.length});
  }
  cache.dispose();
 }
 return {rows,scope:'Six fractional logical shifts per scenario; shared paint/pick presentation pose snaps within half a device pixel per axis; new zoom/revision needs full draw'};
};
