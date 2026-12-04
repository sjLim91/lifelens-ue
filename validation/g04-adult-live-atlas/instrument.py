from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts');s=p.read_text()
a="""    if(vectorResident) drawFieldResident(ctx,item.resident!,item.x,item.y,
      item.w,item.h,item.frame!,art);"""
assert s.count(a)==1
b="""    if(vectorResident) {
      drawFieldResident(ctx,item.resident!,item.x,item.y,item.w,item.h,item.frame!,art);
      if(new URLSearchParams(location.search).has('qaliveatlas')){
        const q=(globalThis as any).__qaLiveAtlas??={};
        q[item.resident!.id]={id:item.resident!.id,x:item.x,y:item.y,w:item.w,h:item.h,
         pose:item.frame!.pose,facing:item.frame!.facing,phase:item.frame!.step,
         wrapped:item.resident!.civilization?.wornGarment?.item??null};
      }
    }"""
# Restricted to the isolated QA checkout; no original project files are published.
p.write_text(s.replace(a,b))
