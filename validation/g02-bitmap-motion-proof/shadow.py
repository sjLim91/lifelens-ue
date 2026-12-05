"""Same-call control output only. Never present the diagnostic image to the application."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def once(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
once(' private readonly qaBitmapSurface=', ''' private qaProofControl?:QaDryTriangleTarget;
 private qaProofPixels?:HTMLCanvasElement;
 private qaRecordBitmap(pieces:readonly QaDrawPiece[],l:number,t:number,w:number,h:number,smoothed:boolean,snapshot:ImageBitmap){
  const q=globalThis as any;
  if(!(q.__qaBitmapProofLimit>0)||w*h>1800000)return;
  q.__qaBitmapProofLimit--;
  const other=this.qaProofControl??=new QaDryTriangleTarget();
  if(!other.paint(pieces,l,t,w,h,smoothed)){q.__qaBitmapProof.push({w,h,failed:true});return;}
  const image=this.qaProofPixels??=document.createElement('canvas');
  image.width=w;image.height=h;
  const ctx=image.getContext('2d',{willReadFrequently:true});
  if(!ctx){q.__qaBitmapProof.push({w,h,failed:true});return;}
  ctx.imageSmoothingEnabled=smoothed;
  ctx.drawImage(other.canvas,0,0,w,h,0,0,w,h);
  const a=ctx.getImageData(0,0,w,h).data;
  ctx.clearRect(0,0,w,h);
  ctx.drawImage(snapshot,0,0,w,h,0,0,w,h);
  const b=ctx.getImageData(0,0,w,h).data;
  let differ=0,alpha=0,newHoles=0,max=0;
  for(let i=0;i<a.length;i+=4){
    const m=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]),Math.abs(a[i+3]-b[i+3]));
    if(m)differ++;
    if(a[i+3]!==b[i+3])alpha++;
    if(a[i+3]>0&&b[i+3]===0)newHoles++;
    max=Math.max(max,m);
  }
  q.__qaBitmapProof.push({w,h,pieces:pieces.length,differ,alpha,newHoles,max});
 }
 private readonly qaBitmapSurface=''')
once('finally{snapshot?.close();}','''finally{
    if(snapshot)try{this.qaRecordBitmap(pieces,l,t,w,h,layer.imageSmoothingEnabled,snapshot);}
    finally{snapshot.close();}
   }''')
once('this.qaGpu?.dispose();','this.qaProofControl?.dispose();this.qaProofControl=undefined;if(this.qaProofPixels){this.qaProofPixels.width=this.qaProofPixels.height=0;this.qaProofPixels=undefined;}this.qaGpu?.dispose();')
p.write_text(s)
