from pathlib import Path
import re
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def e(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
e(' private qaOrderedHold:QaOrderedGroup[]=[];', ''' private readonly qaOrderedBarrier=new URLSearchParams(location.search).get('qaOrderedBarrier')==='1';
 private qaOrderedHold:QaOrderedGroup[]=[];
 private qaBeforeIndependent(ctx:CanvasRenderingContext2D,l:number,t:number,r:number,b:number){
   if(!this.qaOrderedAtlas||!this.qaOrderedBarrier||(!this.qaBatch&&!this.qaOrderedHold.length)){
     this.qaFlushDryBatch();
     return;
   }
   const q=(globalThis as any).__qaOrderedStats;
   if(q)q.barriers++;
   const a=Math.floor(l)-2,c=Math.ceil(r)+2,d=Math.floor(t)-2,e=Math.ceil(b)+2;
   const pending=this.qaBatch?[...this.qaOrderedHold,this.qaBatch]:this.qaOrderedHold;
   const can=Number.isFinite(a+c+d+e)&&ctx.getTransform().isIdentity&&ctx.globalAlpha===1&&
     ctx.filter==='none'&&ctx.globalCompositeOperation==='source-over'&&!ctx.shadowBlur&&!ctx.shadowOffsetX&&!ctx.shadowOffsetY&&
     pending.every(g=>g.layer===ctx&&(g.r<=a||g.l>=c||g.b<=d||g.t>=e));
   if(can){if(q)q.crossed++;this.qaFlushDryBatch(true);}
   else{if(q)q.blocked++;this.qaFlushDryBatch();}
 }''')
e('    this.qaFlushDryBatch();\n    const scratch=document.createElement', '    this.qaBeforeIndependent(ctx,x0,y0,x1,y1);\n    const scratch=document.createElement')
e('this.qaFlushDryBatch();this.paintPendingFaces(ctx,image,projected);','this.qaBeforeIndependent(ctx,x0,y0,x1,y1);this.paintPendingFaces(ctx,image,projected);')
def before(repr,rect):
 global s
 pattern=r'this\.qaFlushDryBatch\(\);(\s+)'+re.escape(repr)
 s,n=re.subn(pattern,lambda m:'this.qaBeforeIndependent(ctx,'+rect+');'+m.group(1)+repr,s)
 assert n==1,(repr,n)
before('ctx.drawImage(cached.canvas,cached.x+Math.round(dx),cached.y+Math.round(dy));','cached.x+Math.round(dx),cached.y+Math.round(dy),cached.x+Math.round(dx)+cached.canvas.width,cached.y+Math.round(dy)+cached.canvas.height')
before('ctx.drawImage(cached.canvas,cached.x+dx,cached.y+dy);','cached.x+dx,cached.y+dy,cached.x+dx+cached.canvas.width,cached.y+dy+cached.canvas.height')
before('ctx.drawImage(scratch,x0,y0);','x0,y0,x0+scratch.width,y0+scratch.height')
p.write_text(s)
