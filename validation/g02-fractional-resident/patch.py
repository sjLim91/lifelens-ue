"""QA: permit the common fractional shift in a resident GPU group with explicit receipts."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).resolve().parents[1]/'g02-resident-raster-batches/patch.py'))
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
edit("['1','2','3'].includes","['1','2','3','4'].includes")
edit("['2','3'].includes","['2','3','4'].includes")
edit("new URLSearchParams(location.search).get('qaCoverageSumOn')==='3';",
"""['3','4'].includes(new URLSearchParams(location.search).get('qaCoverageSumOn')??'');
 private readonly qaFractionalBatch=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaCoverageSumOn')==='4';""")
edit('joinedRaster:0,waitedRelease:0,','joinedRaster:0,joinedFractional:0,waitedRelease:0,retainedReasons:{} as Record<string,number>,')
edit('const quality=!raster&&smooth?gl.LINEAR:gl.NEAREST;','const quality=smooth&&(!raster||!Number.isInteger(raster.x)||!Number.isInteger(raster.y))?gl.LINEAR:gl.NEAREST;')
a='''  if(!this.qaUnionOn||!group||group.layer!==ctx||group.pieces.length>=18
     ||!Number.isInteger(x)||!Number.isInteger(y)||image.width*image.height>1024*1024)return false;
  const l=Math.max(0,x),t=Math.max(0,y),r=Math.min(ctx.canvas.width,x+image.width),b=Math.min(ctx.canvas.height,y+image.height);'''
b='''  const rational=!Number.isInteger(x)||!Number.isInteger(y);
  const k=rational?'fractional:':'integer:';
  const skip=(why:string)=>{
    const st=this.qaCoverage.retainedReasons;
    st[k+why]=(st[k+why]??0)+1;return false;
  };
  if(!this.qaUnionOn)return false;
  if(!group||group.layer!==ctx)return skip('no-pending-batch');
  if(group.pieces.length>=18)return skip('pieces');
  if(rational&&!this.qaFractionalBatch)return skip('disabled');
  if(image.width*image.height>1024*1024)return skip('texture');
  const l=Math.max(0,Math.floor(x)),t=Math.max(0,Math.floor(y)),
   r=Math.min(ctx.canvas.width,Math.ceil(x+image.width)),b=Math.min(ctx.canvas.height,Math.ceil(y+image.height));'''
edit(a,b)
edit("if(area>1150000||area>1.25*(group.r-group.l)*(group.b-group.t)+64000)return false;",
     "if(area>1150000||area>1.25*(group.r-group.l)*(group.b-group.t)+64000)return skip('footprint');")
edit('for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)if(!this.valid(lookup(chunk.x+i,chunk.y+j)))return false;',
     "for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)if(!this.valid(lookup(chunk.x+i,chunk.y+j)))return skip('wet');")
edit('  this.qaCoverage.joinedRaster++;','  this.qaCoverage.joinedRaster++;\n  if(rational)this.qaCoverage.joinedFractional++;')
edit('''    this.qaFlushDryBatch();
       ctx.drawImage(cached.canvas,cached.x+dx,cached.y+dy);''',
'''       if(!this.qaFractionalBatch||!this.qaQueueRaster(ctx,cached.canvas,cached.x+dx,cached.y+dy,chunk,lookup)){
        this.qaFlushDryBatch();
        ctx.drawImage(cached.canvas,cached.x+dx,cached.y+dy);
       }''')
p.write_text(s)
