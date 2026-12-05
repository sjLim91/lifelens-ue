"""QA: put naturally rooted trees in the same large-scale light as their landform."""
from pathlib import Path
def edit(path, a,b):
 p=Path('repo/web/src/render')/path
 s=p.read_text()
 assert s.count(a)==1,(path,a,s.count(a))
 p.write_text(s.replace(a,b))
n='field-observer-renderer.ts'
edit(n,'type DrawItem={depth:number;name:FieldSpriteName|null;x:number;y:number;w:number;h:number;',
 'type DrawItem={depth:number;name:FieldSpriteName|null;x:number;y:number;w:number;h:number;qaLandTone?:number;')
edit(n,'  const canopyScale=fieldG02CanopyScale(options.fitDistantCanopies===true,view.zoom);','''  const canopyScale=fieldG02CanopyScale(options.fitDistantCanopies===true,view.zoom);
  const qaTone=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaLandTone')==='1';
  const qaFade=qaTone?Math.max(0,Math.min(1,(1.45-view.zoom)/.57)):0;
  const reliefTone=(wx:number,wy:number)=>{
    if(qaFade<=0)return undefined;
    const query=(x:number,y:number)=>{
      const X=Math.floor(x+.5),Y=Math.floor(y+.5),c=terrainLookup(X,Y);
      if(!c||c.waterKind!=='None'||c.waterFootprintLinear||Number(c.waterFootprintRadiusCells)>0)return null;
      return sample(X,Y,x-X+.5,y-Y+.5);
    };
    const f=query(wx,wy), east=query(wx+.92,wy),west=query(wx-.92,wy);
    const north=query(wx,wy-.92),south=query(wx,wy+.92);
    if(f===null||east===null||west===null||north===null||south===null)return undefined;
    const d=(east-west)*.65+(south-north)*.76;
    const position=f-(east+west+south+north)*.25;
    const tone=(.68*Math.tanh(position/.038)+.32*Math.tanh(d/.066));
    const q=Math.max(-3,Math.min(3,Math.round(tone*3.5*qaFade)));
    return q===0?undefined:q;
  };
  const qaBefore=(globalThis as any).__qaCurvedAuditOutput;
  if(qaBefore){qaBefore.toned=0;qaBefore.toneHistogram=[0,0,0,0,0,0,0];}
''')
edit(n,'    canopyScale,clearance.map(c=>[c.x,c.y,c.radius])]', '    canopyScale,qaFade,clearance.map(c=>[c.x,c.y,c.radius])]')
edit(n,'        put(name,p,fieldArtworkWidth(name,h),h,undefined,false,undefined,undefined,undefined,variation);',
'''        const tree=put(name,p,fieldArtworkWidth(name,h),h,undefined,false,undefined,undefined,undefined,variation);
        if(tree&&(name==='pine'||name==='cedar'||name==='oak'))tree.qaLandTone=reliefTone(worldX,worldY);''')
edit(n,'      drawn=art.draw(ctx,item.name,left,top,item.w,item.h,item.variation);','''      if(qaBefore&&item.qaLandTone!==undefined){
        qaBefore.toned++;qaBefore.toneHistogram[item.qaLandTone+3]++;
      }
      drawn=art.draw(ctx,item.name,left,top,item.w,item.h,item.variation,item.qaLandTone);''')
n='field-asset-atlas.ts'
edit(n,'    variation?: number): boolean;','    variation?: number, qaLandTone?:number): boolean;')
edit(n,'    variation?: number): boolean {','    variation?: number, qaLandTone?:number): boolean {')
edit(n,'  private readonly plantVariants = new Map<string, HTMLCanvasElement>();','''  private readonly plantVariants = new Map<string, HTMLCanvasElement>();
  private readonly lightVariants=new Map<string,HTMLCanvasElement>();
  private withLandTone(source:HTMLImageElement|HTMLCanvasElement,key:string,tone:number){
    const cache=this.lightVariants;
    const hit=cache.get(key);if(hit){cache.delete(key);cache.set(key,hit);return hit;}
    const size=source instanceof HTMLImageElement?[source.naturalWidth,source.naturalHeight]:[source.width,source.height];
    if(!size[0]||!size[1]||size[0]*size[1]>1024*1024)return source;
    const c=document.createElement('canvas');[c.width,c.height]=size;
    const cx=c.getContext('2d');if(!cx)return source;
    cx.drawImage(source,0,0);
    const pix=cx.getImageData(0,0,c.width,c.height);
    const gain=1+(tone>0?.049:.062)*tone;
    for(let i=0;i<pix.data.length;i+=4)if(pix.data[i+3]!==0){
      pix.data[i]=Math.round(pix.data[i]*gain);pix.data[i+1]=Math.round(pix.data[i+1]*gain);
      pix.data[i+2]=Math.round(pix.data[i+2]*gain);
    }
    cx.putImageData(pix,0,0);
    if(cache.size>=21){const k=cache.keys().next().value;if(k)cache.delete(k);}
    cache.set(key,c);return c;
  }''')
edit(n,"    if(image.src.endsWith('.webp')){","""    let palette:HTMLCanvasElement|HTMLImageElement=variant??image;
    if(qaLandTone&&typeof document!=='undefined'){
      const visualVariant=variation===undefined?-1:Math.min(2,Math.max(0,Math.floor(variation*3)));
      const nameTag=name+':'+visualVariant+':'+qaLandTone;
      palette=this.withLandTone(palette,nameTag,qaLandTone);
    }
    if(image.src.endsWith('.webp')){""")
edit(n,'ctx.drawImage(variant??image,sx,sy,sw,sh,x,y,width,height);','ctx.drawImage(palette,sx,sy,sw,sh,x,y,width,height);')
edit(n,'if(fit)ctx.drawImage(variant??image,...fit);','if(fit)ctx.drawImage(palette,...fit);')
edit(n,'else ctx.drawImage(variant??image,x,y,width,height);','else ctx.drawImage(palette,x,y,width,height);')
