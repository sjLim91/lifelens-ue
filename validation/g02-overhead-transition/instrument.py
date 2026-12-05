"""QA-only smooth distant illustration blend; true root and other artwork draw path remain."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).resolve().parents[1]/'g02-overhead-palette/instrument.py'))
p=Path('repo/web/src/render/field-asset-atlas.ts');s=p.read_text()
a="""    if(this.qaOverhead&&audit?.zoom<=1.05&&(name==='pine'||name==='cedar'||name==='oak')){"""
assert s.count(a)==1
s=s.replace(a,"""    let nativeFade=1;
    if(this.qaOverhead&&audit?.zoom<1.45&&(name==='pine'||name==='cedar'||name==='oak')){
      const t=Math.min(1,Math.max(0,(1.45-audit.zoom)/.51));
      const mix=t*t*(3-2*t);""")
a="""        ctx.drawImage(crown,x+width*.5-ownW*.5,y+height-ownH*(106/132),ownW,ownH);
        audit.overhead=(audit.overhead??0)+1;
        return true;"""
assert s.count(a)==1
s=s.replace(a,"""        const oldAlpha=ctx.globalAlpha;ctx.globalAlpha=oldAlpha*mix;
        ctx.drawImage(crown,x+width*.5-ownW*.5,y+height-ownH*(106/132),ownW,ownH);
        ctx.globalAlpha=oldAlpha;
        audit.overhead=(audit.overhead??0)+1;audit.mix=mix;
        if(mix>=1)return true;
        nativeFade=1-mix;
        audit.transition=(audit.transition??0)+1;""")
a='''    if(image.src.endsWith('.webp')){'''
assert s.count(a)==1
s=s.replace(a,'''    const qaAlpha=ctx.globalAlpha;
    if(nativeFade!==1)ctx.globalAlpha=qaAlpha*nativeFade;
'''+a)
a='''    return true;
  }

  private loadRigSheet'''
assert s.count(a)==1
s=s.replace(a,'''    if(nativeFade!==1)ctx.globalAlpha=qaAlpha;
    return true;
  }

  private loadRigSheet''')
a="      }\n      audit.overheadPending=(audit.overheadPending??0)+1;"
assert s.count(a)==1
s=s.replace(a,"      }else audit.overheadPending=(audit.overheadPending??0)+1;")
p.write_text(s)

# Keep the test-only starting pose and the native gesture controller in sync.
p=Path('repo/web/src/observer-engine.ts');s=p.read_text()
a='      pose:(z:number,x:number,q:number)=>{'
assert s.count(a)==1
p.write_text(s.replace(a,'''      gesturePose:()=>cameraInput.snapshot(),
      primeGestureZoom:(z:number)=>{
        if(!Number.isFinite(z)||z!==zoom)throw Error('QA starting zoom must equal rendered pose');
        (cameraInput as unknown as {zoom:number}).zoom=z;
      },
'''+a))
