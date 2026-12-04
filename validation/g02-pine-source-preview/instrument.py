from pathlib import Path
def edit(name,a,b):
 p=Path('repo/web/src/render')/name;s=p.read_text();assert s.count(a)==1,(a,s.count(a));p.write_text(s.replace(a,b))
edit('field-observer-renderer.ts','  const projection=createFieldProjection(view),{tile}=projection;','''  const projection=createFieldProjection(view),{tile}=projection;
  const state=globalThis as any;
  const t=Math.min(1,Math.max(0,(view.zoom-.88)/.59));
  state.__qaPineTopAudit={treeCount:0,clipped:0,weight:state.__qaPineTop==='true-top'&&!options.residentCloseup
    ?1-t*t*(3-2*t):0};
''')
edit('field-asset-atlas.ts','  private started = false;', '''  private qaPineTop?:HTMLImageElement;
  private started = false;''')
edit('field-asset-atlas.ts','    this.started = true;','''    this.started = true;
    if((globalThis as any).__qaPineTop==='true-top'){
      const top=new Image();this.qaPineTop=top;
      top.onload=()=>{if(!this.disposed){(globalThis as any).__qaPineLoaded=true;this.onReady();}};
      top.src=new URL('qa-pine-b.png',document.baseURI).href;
    }
''')
edit('field-asset-atlas.ts','      ctx.drawImage(variant??image,sx,sy,sw,sh,x,y,width,height);','''      const audit=(globalThis as any).__qaPineTopAudit;
      const weight=name==='pine'?Number(audit?.weight??0):0;
      if(name==='pine'&&audit)audit.treeCount++;
      const top=this.qaPineTop;
      if(weight>0&&top?.complete&&top.naturalWidth===128){
        // Independent real-source view of the crown, not a clipped trunk.
        // Existing Core/field pin and horizontal spread are not changed.
        const opa=ctx.globalAlpha;
        if(weight<1){ctx.globalAlpha=opa*(1-weight);ctx.drawImage(variant??image,sx,sy,sw,sh,x,y,width,height);}
        ctx.globalAlpha=opa*weight;
        ctx.drawImage(top,38,40,49,49,x,y+height-width*.78,width,width*.78);
        ctx.globalAlpha=opa;
        audit.clipped++;
      }else ctx.drawImage(variant??image,sx,sy,sw,sh,x,y,width,height);''')
