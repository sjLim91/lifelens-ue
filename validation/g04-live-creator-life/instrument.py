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

p=Path('repo/web/src/render/field-resident-presentation.ts');s=p.read_text()
a="    if(!painted && frame.pose!=='idle'){"
assert s.count(a)==1
s=s.replace(a,"""    if(new URLSearchParams(location.search).has('qaliveatlas')){
      const q=(globalThis as any).__qaLifePaint??={};
      q[r.id]={painted,pose:frame.pose,lifeStage,wrapped,material:r.presentation?.civilizationMaterial??null};
    }
"""+a)
p.write_text(s)
