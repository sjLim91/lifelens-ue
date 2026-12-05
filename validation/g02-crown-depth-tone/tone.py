"""QA-only cached RGB treatment. Do not move, erase, resize or re-order trees."""
from pathlib import Path
d=Path('repo/web/src/render')
def patch(path, pairs):
 s=path.read_text()
 for a,b,n in pairs:
  assert s.count(a)==n,(a,s.count(a))
  s=s.replace(a,b)
 path.write_text(s)
patch(d/'field-asset-atlas.ts',[
 ('    variation?: number): boolean', '    variation?: number,depthTone=0): boolean',2),
 ('variation?: number,depthTone=0): boolean;', 'variation?: number,depthTone?:number): boolean;',1),
 ('  private readonly plantVariants =', '''  private readonly crownTones=new Map<string,HTMLCanvasElement>();
  private crownTone(name:FieldSpriteName,source:HTMLCanvasElement,key:string,level:number){
    const id=name+':'+key+':'+level, old=this.crownTones.get(id);
    if(old)return old;
    const [sx,sy,w,h]=artworkBounds[name];
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const g=canvas.getContext('2d');
    if(!g)return null;
    g.filter=level===2?'saturate(.64) contrast(.77) brightness(1.015)':'saturate(.82) contrast(.89) brightness(1.005)';
    g.drawImage(source,sx,sy,w,h,0,0,w,h);
    this.crownTones.set(id,canvas);
    return canvas;
  }
  private readonly plantVariants =''',1),
 ("    if(image.src.endsWith('.webp')){",'''    if(depthTone&&variant&&image.src.endsWith('.webp')){
      const toned=this.crownTone(name,variant,String(Math.min(2,Math.max(0,Math.floor((variation??0)*3)))),depthTone);
      if(toned){
        ctx.drawImage(toned,x,y,width,height);
        const q=globalThis as any;q.__qaCrownDepthCount=(q.__qaCrownDepthCount??0)+1;
        return true;
      }
    }
    if(image.src.endsWith('.webp')){''',1),
 ('    this.plantVariants.clear();','    this.plantVariants.clear();for(const c of this.crownTones.values()){c.width=0;c.height=0;}this.crownTones.clear();',1),
])
patch(d/'field-observer-renderer.ts',[
 ('  items.sort((a,b)=>a.depth-b.depth||a.x-b.x);','''  items.sort((a,b)=>a.depth-b.depth||a.x-b.x);
  const qaDepthTone=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaCrownDepth')==='1'&&view.zoom<=1.55;''',1),
 ('      drawn=art.draw(ctx,item.name,left,top,item.w,item.h,item.variation);','''      const tree=item.name==='pine'||item.name==='cedar'||item.name==='oak';
      const depthTone=qaDepthTone&&tree?(item.y<height*.36?2:item.y<height*.55?1:0):0;
      drawn=art.draw(ctx,item.name,left,top,item.w,item.h,item.variation,depthTone);''',1),
])
