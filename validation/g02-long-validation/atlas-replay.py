from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
a='if(metric.__qaAtlasPackRows)metric.__qaAtlasFrame='
assert s.count(a)==1
p.write_text(s.replace(a,'if(metric.__qaAtlasPackRows||metric.__qaAtlasReplayFrames)metric.__qaAtlasFrame='))
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
edit('smooth:boolean,tryResident=true,allowArray=true){',
     'smooth:boolean,tryResident=true,allowArray=true,slot?:readonly [number,number]){')
edit('  gl.viewport(0,this.canvas.height-h,w,h);', '''  const ox=slot?.[0]??0, oy=slot?.[1]??0;
  if(ox+w>this.canvas.width||oy+h>this.canvas.height)return false;
  gl.viewport(ox,this.canvas.height-h-oy,w,h);''')
edit('gl.scissor(0,this.canvas.height-h,w,h);','gl.scissor(ox,this.canvas.height-h-oy,w,h);')
a='export class FieldG02Ground'
edit(a,'''type QaAtlasPiece={pieces:readonly QaDrawPiece[];l:number;t:number;w:number;h:number;smooth:boolean};
function qaAtlasProof(frames:Map<number,{width:number;height:number;groups:QaAtlasPiece[]}>){
 const W=1920,H=768,gap=2,Wbudget=W*H*4;
 const reference=new QaDryTriangleTarget(6*1024*1024,true);
 const atlas=new QaDryTriangleTarget(6*1024*1024,true);
 if(!(reference.canvas instanceof OffscreenCanvas)||!(atlas.canvas instanceof OffscreenCanvas))throw Error('Offscreen replay unavailable');
 atlas.canvas.width=W;atlas.canvas.height=H;
 const rows=[];
 try{
   for(const [frame,o] of frames){
     if(rows.length>=12)break;
     if(o.groups.length<2)continue;
     const slots:{g:QaAtlasPiece;x:number;y:number}[]=[];
     let xx=0,yy=0,hh=0;
     for(const g of o.groups){
       const w=g.w+2*gap,h=g.h+2*gap;
       if(w>W||h>H)continue;
       if(xx+w>W){xx=0;yy+=hh;hh=0;}
       if(yy+h>H)break;
       slots.push({g,x:xx+gap,y:yy+gap});xx+=w;hh=Math.max(hh,h);
     }
     if(slots.length<2)continue;
     const da=new OffscreenCanvas(o.width,o.height).getContext('2d',{willReadFrequently:true})!;
     const db=new OffscreenCanvas(o.width,o.height).getContext('2d',{willReadFrequently:true})!;
     const behind=(ctx:OffscreenCanvasRenderingContext2D,k:number)=>{
       if(k===0){ctx.fillStyle='#7a806d';ctx.fillRect(0,0,o.width,o.height);}
       if(k%2===0){ctx.fillStyle='rgba(25,111,141,.37)';ctx.fillRect(13+k*32,40+k*11,o.width*.68,o.height*.31);}
     };
     const draw=(ctx:OffscreenCanvasRenderingContext2D,b:ImageBitmap,s:{g:QaAtlasPiece;x:number;y:number})=>{
       const {g,x,y}=s;ctx.imageSmoothingEnabled=g.smooth;ctx.drawImage(b,x,y,g.w,g.h,g.l,g.t,g.w,g.h);
     };
     let xfer=0,yfer=0;
     const t0=performance.now();
     for(const [i,s] of slots.entries()){
       const g=s.g;behind(da,i);
       if(!reference.paint(g.pieces,g.l,g.t,g.w,g.h,g.smooth,true,true))throw Error('separate render failed');
       const tick=performance.now(),bmp=reference.canvas.transferToImageBitmap();xfer+=performance.now()-tick;
       try{draw(da,bmp,{g,x:0,y:0});}finally{bmp.close();}
     }
     const aa=da.getImageData(0,0,o.width,o.height).data,tm0=performance.now()-t0,t1=performance.now();
     for(const s of slots){
       const {g,x,y}=s;
       if(!atlas.paint(g.pieces,g.l,g.t,g.w,g.h,g.smooth,true,true,[x,y]))throw Error('slotted render failed');
     }
     const tick=performance.now(),bmp=atlas.canvas.transferToImageBitmap();yfer=performance.now()-tick;
     try{for(const [i,s] of slots.entries()){behind(db,i);draw(db,bmp,s);}}finally{bmp.close();}
     const bb=db.getImageData(0,0,o.width,o.height).data,tm1=performance.now()-t1;
     let changed=0,max=0;
     for(let i=0;i<aa.length;i+=4){
       const d=Math.max(Math.abs(aa[i]-bb[i]),Math.abs(aa[i+1]-bb[i+1]),Math.abs(aa[i+2]-bb[i+2]),Math.abs(aa[i+3]-bb[i+3]));
       if(d){changed++;max=Math.max(max,d);}
     }
     rows.push({frame,screen:[o.width,o.height],slots:slots.length,pixels:o.width*o.height,changed,max,baselineTransfers:slots.length,batchedTransfers:1,xfer,yfer,withRead:[tm0,tm1]});
   }
   return {rows,frames:frames.size,bytes:Wbudget};
 } finally {reference.dispose();atlas.dispose();}
}

'''+a)
a='   const pack=(globalThis as any).__qaAtlasPackRows;'
edit(a,'''   const qReplay=globalThis as any;
   const replay=qReplay.__qaAtlasReplayFrames as Map<number,{width:number;height:number;groups:QaAtlasPiece[]}>|undefined;
   if(replay&&!hit&&snapshot&&layer.getTransform().isIdentity&&[l,t,w,h].every(Number.isInteger)){
     const frame=qReplay.__qaAtlasFrame;
     if(replay.size<64&&!replay.has(frame))replay.set(frame,{width:layer.canvas.width,height:layer.canvas.height,groups:[]});
     const row=replay.get(frame);
     if(row&&row.groups.length<8)row.groups.push({pieces:pieces.slice(),l,t,w,h,smooth:layer.imageSmoothingEnabled});
     qReplay.__qaAtlasReplayProof??=()=>{const tape=qReplay.__qaAtlasReplayFrames;qReplay.__qaAtlasReplayFrames=null;return qaAtlasProof(tape);};
   }
'''+a)
p.write_text(s)
