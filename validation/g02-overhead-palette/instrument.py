"""QA only: compare original rooted trees to original overhead artwork of the same type."""
from pathlib import Path
p=Path('repo/web/src/render/field-asset-atlas.ts')
s=p.read_text()
a='  private readonly plantVariants = new Map<string, HTMLCanvasElement>();'
assert s.count(a)==1
s=s.replace(a,a+'''
  private readonly qaOverheadImages=new Map<string,HTMLImageElement>();
  private readonly qaOverhead=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaOverhead')==='1';
  private overhead(name:string){
    let im=this.qaOverheadImages.get(name);
    if(!im){
      im=new Image();this.qaOverheadImages.set(name,im);
      im.onload=()=>{if(!this.disposed)this.onReady();};
      im.src=import.meta.env.BASE_URL+'field/qa-overhead-'+name+'.png';
    }
    return im;
  }
''')
a="""    if(name==='rock'&&typeof document!=='undefined'"""
assert s.count(a)==1
s=s.replace(a,'''    const audit=(globalThis as any).__qaCurvedAuditOutput;
    if(this.qaOverhead&&audit?.zoom<=1.05&&(name==='pine'||name==='cedar'||name==='oak')){
      const crown=this.overhead(name);
      if(crown.complete&&crown.naturalWidth===160&&crown.naturalHeight===132){
        const ownW=width*1.34,ownH=height*.87;
        ctx.drawImage(crown,x+width*.5-ownW*.5,y+height-ownH*(106/132),ownW,ownH);
        audit.overhead=(audit.overhead??0)+1;
        return true;
      }
      audit.overheadPending=(audit.overheadPending??0)+1;
    }
'''+a)
p.write_text(s)
