from pathlib import Path
p=Path('repo/web/src/render/field-asset-atlas.ts')
s=p.read_text()
needle='        this.plantVariants.set(name+\':\'+index,tile);'
assert s.count(needle)==1
s=s.replace(needle,'''        if((globalThis as any).__qaForestFoot==='ground'&&(name==='pine'||name==='cedar'||name==='oak')&&image.src.endsWith('.webp')){
          // Keep the crown and upper trunk exact. The current bitmap already
          // contains an illustrated disk of soil. Fade only its outside part
          // so existing world ground is visible, keeping the real image pin.
          painter.filter='none';
          const [sx,sy,sw,sh]=artworkBounds[name];
          const pixels=painter.getImageData(sx,sy,sw,sh);
          const smooth=(u:number)=>{const x=Math.max(0,Math.min(1,u));return x*x*(3-2*x);};
          let removed=0,preservedTop=0;
          for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){
            const i=(y*sw+x)*4+3,alpha=pixels.data[i],v=(y+.5)/sh,u=(x+.5)/sw;
            if(v<=.77){if(alpha>0)preservedTop++;continue;}
            const rootCenter=name==='oak'?.53:name==='pine'?.49:.51;
            const band=.24-.14*smooth((v-.77)/.22);
            const outside=smooth((Math.abs(u-rootCenter)-band)/.14);
            const foot=smooth((v-.77)/.20);
            const a=Math.round(alpha*(1-foot*outside));
            if(a!==alpha){removed++;pixels.data[i]=a;}
          }
          painter.putImageData(pixels,sx,sy);
          const audits=((globalThis as any).__qaForestFootAudit??={});
          audits[name]={removed,preservedTop,sw,sh};
        }
'''+needle)
p.write_text(s)
