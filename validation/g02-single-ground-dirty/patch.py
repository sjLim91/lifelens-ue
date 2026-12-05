"""QA only: conservative bounds for original source-over Canvas packets."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).resolve().parents[1]/'g02-single-ground-mirror/patch.py'))
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def change(a,b,n=1):
 global s
 assert s.count(a)==n,(a,s.count(a))
 s=s.replace(a,b)
change(' private transfer?:WebGLTexture;', ''' private transfer?:WebGLTexture;
 private stockCrop?:CanvasRenderingContext2D;''')
change(' stock(layer:HTMLCanvasElement){',' stock(layer:HTMLCanvasElement,box?:[number,number,number,number]){')
change('  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,layer);', '''  const [x,y,r,b]=box??[0,0,w,h];
  let input=layer;
  if(box){
    let crop=this.stockCrop;
    if(!crop){
      crop=document.createElement('canvas').getContext('2d')??undefined;
      if(!crop)throw Error('QA stock crop unavailable');
      this.stockCrop=crop;
    }
    const cw=r-x,ch=b-y;
    if(crop.canvas.width!==cw)crop.canvas.width=cw;
    if(crop.canvas.height!==ch)crop.canvas.height=ch;
    crop.imageSmoothingEnabled=false;crop.globalCompositeOperation='copy';
    crop.drawImage(layer,x,y,cw,ch,0,0,cw,ch);
    input=crop.canvas;
  }
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,input);''')
change('  const v=new Float32Array([0,0,0,0,w,0,1,0,w,h,1,1,0,0,0,0,w,h,1,1,0,h,0,1]);',
'''  const v=new Float32Array([x,y,0,0,r,y,1,0,r,b,1,1,x,y,0,0,r,b,1,1,x,b,0,1]);''')
change("['1','2','6'].includes","['1','2','6','7'].includes")
change("['2','6'].includes","['2','6','7'].includes")
change("new URLSearchParams(location.search).get('qaCoverageSumOn')==='6';","""['6','7'].includes(new URLSearchParams(location.search).get('qaCoverageSumOn')??'');
 private readonly qaDirty=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaCoverageSumOn')==='7';
 private qaBoundsDirty(ctx:CanvasRenderingContext2D,k:string,a:any[]):[number,number,number,number]|null{
    if(k!=='drawImage'||ctx.globalCompositeOperation!=='source-over'||ctx.filter!=='none'||
       ctx.shadowBlur!==0||ctx.shadowOffsetX!==0||ctx.shadowOffsetY!==0)return null;
    const im=a[0];
    const dims=a.length===9?a.slice(5,9):a.length===5?a.slice(1,5):a.length===3?
       [a[1],a[2],im?.videoWidth||im?.naturalWidth||im?.width,im?.videoHeight||im?.naturalHeight||im?.height]:[];
    if(dims.length!==4||!dims.every(Number.isFinite))return null;
    const [x,y,w,h]=dims,tr=ctx.getTransform();
    if(tr.b!==0||tr.c!==0||!([tr.a,tr.d,tr.e,tr.f].every(Number.isFinite)))return null;
    const X=[tr.a*x+tr.e,tr.a*(x+w)+tr.e],Y=[tr.d*y+tr.f,tr.d*(y+h)+tr.f];
    const W=ctx.canvas.width,H=ctx.canvas.height;
    const r: [number,number,number,number]=[
      Math.max(0,Math.floor(Math.min(...X))-2),Math.max(0,Math.floor(Math.min(...Y))-2),
      Math.min(W,Math.ceil(Math.max(...X))+2),Math.min(H,Math.ceil(Math.max(...Y))+2)];
    return r[2]>r[0]&&r[3]>r[1]?r:null;
 }""")
change('dirty:boolean;gpu:QaDryTriangleTarget|null;', 'dirty:boolean;gpu:QaDryTriangleTarget|null;box?:[number,number,number,number]|null;',2)
change("state.dirty=true;",'''state.dirty=true;
    if(this.qaDirty&&state.box!==null){
      const b=this.qaBoundsDirty(ctx,k,args),a=state.box;
      if(!b)state.box=null;
      else state.box=a?[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]:b;
    }''')
change('   gpu.stock(layer.canvas);', '''   const rect=f.box,whole=layer.canvas.width*layer.canvas.height;
   const area=rect?(rect[2]-rect[0])*(rect[3]-rect[1]):whole;
   const cropped=this.qaDirty&&rect&&area<whole*.9?rect:undefined;
   gpu.stock(layer.canvas,cropped);
   this.qaCoverage.dirtyFullPixels+=whole;
   this.qaCoverage.dirtyActualPixels+=cropped?area:whole;
   if(cropped)this.qaCoverage.dirtyCrops++;''')
change('   f.dirty=false;', '   f.dirty=false;f.box=undefined;')
change('stockUploads:0,stockPixels:0,','stockUploads:0,stockPixels:0,dirtyCrops:0,dirtyFullPixels:0,dirtyActualPixels:0,')
p.write_text(s)
