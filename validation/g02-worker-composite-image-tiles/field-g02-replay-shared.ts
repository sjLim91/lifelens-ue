// Shared QA replayer: same commands and immutable input assets on main vs worker.
export function replayCommands(ctx:CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D,ops:any[][],images:CanvasImageSource[],tiles?:CanvasImageSource[]){
 const gradients=new Map<number,CanvasGradient>(),c=ctx as any;
 for(const r of ops){
  switch(r[0]){
   case 's': c[r[1]]=Array.isArray(r[2])?gradients.get(r[2][1]):r[2];break;
   case 'c': c[r[1]](...r[2]);break;
   case 'i': c.drawImage(images[r[1]],...r[2]);break;
  case 'p':
   if(!tiles){c.drawImage(images[r[1]],...r[2]);break;}
   c.save();c.setTransform(1,0,0,1,0,0);c.drawImage(tiles[r[3]],r[4],r[5]);c.restore();break;
   case 'g': gradients.set(r[1],c[r[2]](...r[3]));break;
   case 'z': gradients.get(r[1])!.addColorStop(r[2],r[3]);break;
   default: throw Error('unknown replay command '+r[0]);
  }
 }
}

export type RawCanvas={width:number;height:number;pixels:ArrayBuffer};
export function restoreCanvas(r:RawCanvas,dom=false):HTMLCanvasElement|OffscreenCanvas{
 const c=dom?document.createElement('canvas'):new OffscreenCanvas(r.width,r.height);
 if(dom){c.width=r.width;c.height=r.height;}
 const g=c.getContext('2d') as CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D|null;
 if(!g)throw Error('no source canvas');
 g.putImageData(new ImageData(new Uint8ClampedArray(r.pixels),r.width,r.height),0,0);
 return c;
}
