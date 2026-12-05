// Shared QA replayer: same commands and immutable input assets on main vs worker.
export function replayCommands(ctx:CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D,ops:any[][],images:ImageBitmap[]){
 const gradients=new Map<number,CanvasGradient>(),c=ctx as any;
 for(const r of ops){
  switch(r[0]){
   case 's': c[r[1]]=Array.isArray(r[2])?gradients.get(r[2][1]):r[2];break;
   case 'c': c[r[1]](...r[2]);break;
   case 'i': c.drawImage(images[r[1]],...r[2]);break;
   case 'g': gradients.set(r[1],c[r[2]](...r[3]));break;
   case 'z': gradients.get(r[1])!.addColorStop(r[2],r[3]);break;
   default: throw Error('unknown replay command '+r[0]);
  }
 }
}
