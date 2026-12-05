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

# QA: precompose two rooted sprites before drawing to opaque ground; don't fade the ground in.
p=Path('repo/web/src/render/field-asset-atlas.ts');s=p.read_text()
a='  private readonly qaOverheadImages=new Map<string,HTMLImageElement>();'
assert s.count(a)==1
s=s.replace(a,a+'''
  private readonly qaIsolatedMix=typeof location!=='undefined'&&['2','3'].includes(new URLSearchParams(location.search).get('qaOverhead')??'');
  private readonly qaMorphMix=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaOverhead')==='3';
  private readonly qaMixed=new Map<string,HTMLCanvasElement>();
  private qaMixTree(name:FieldSpriteName,image:HTMLImageElement,source:CanvasImageSource,
    style:number,crown:HTMLImageElement,mix:number){
    const step=Math.max(1,Math.min(63,Math.round(mix*64))),weight=step/64;
    const key=name+':'+style+':'+step;
    const prior=this.qaMixed.get(key);
    if(prior){this.qaMixed.delete(key);this.qaMixed.set(key,prior);return prior;}
    const canvas=document.createElement('canvas'),w=268,h=232;
    canvas.width=w;canvas.height=h;
    const layer=canvas.getContext('2d');if(!layer)return null;
    const envelope=this.qaMorphMix?4*weight*(1-weight):0;
    const nearHeight=1-.23*envelope,nearWidth=200*(1+.10*envelope);
    const farHeight=.87*(1+.22*envelope);
    const H=h/(1+.87*(this.qaMorphMix?1.22:1)*(26/132));
    const dx=(w-nearWidth)*.5,dy=H-H*nearHeight;

    layer.globalAlpha=1-weight;
    if(image.src.endsWith('.webp')){
      const [sx,sy,sw,sh]=artworkBounds[name];
      layer.drawImage(source,sx,sy,sw,sh,dx,dy,nearWidth,H*nearHeight);
    }else layer.drawImage(source,dx,dy,nearWidth,H*nearHeight);
    layer.globalCompositeOperation='lighter';layer.globalAlpha=weight;
    layer.drawImage(crown,0,H-H*farHeight*(106/132),w,H*farHeight);
    if(this.qaMixed.size>=24){const first=this.qaMixed.keys().next().value;if(first!==undefined)this.qaMixed.delete(first);}
    this.qaMixed.set(key,canvas);
    const audit=(globalThis as any).__qaCurvedAuditOutput;
    audit.isolatedBuilds=(audit.isolatedBuilds??0)+1;
    return canvas;
  }
''')
a="new URLSearchParams(location.search).get('qaOverhead')==='1';"
assert s.count(a)==1
s=s.replace(a,"['1','2','3'].includes(new URLSearchParams(location.search).get('qaOverhead')??'');")
a='        const ownW=width*1.34,ownH=height*.87;'
assert s.count(a)==1
s=s.replace(a,a+'''
        if(this.qaIsolatedMix&&mix>0&&mix<1){
          const idx=variation===undefined?-1:Math.min(2,Math.max(0,Math.floor(variation*3)));
          const variant=idx<0?null:this.plantVariants.get(name+':'+idx);
          const mixed=this.qaMixTree(name,image,variant??image,variant?idx:-1,crown,mix);
          if(mixed){
            ctx.drawImage(mixed,x-width*.17,y,ownW,height+ownH*(this.qaMorphMix?1.22:1)*(26/132));
            audit.overhead=(audit.overhead??0)+1;audit.mix=mix;
            audit.transition=(audit.transition??0)+1;
            audit.isolated=(audit.isolated??0)+1;
            audit.isolatedCache=this.qaMixed.size;
            if(this.qaMorphMix)audit.boundedMorph=(audit.boundedMorph??0)+1;
            return true;
          }
        }''')
p.write_text(s)
