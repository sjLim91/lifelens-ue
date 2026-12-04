import type { FieldSpriteName } from './field-asset-atlas';

// Normalized centroid of the bottom opaque rows of the current artwork crop.
// These preview measurements change the shadow, never the sprite anchor.
const contact:Partial<Record<FieldSpriteName,{pivot:number;radius:number;depth:number;mirrors?:true}>>={
  pine:{pivot:.5420,radius:.23,depth:.058,mirrors:true},
  cedar:{pivot:.5116,radius:.23,depth:.058,mirrors:true},
  oak:{pivot:.5145,radius:.23,depth:.058,mirrors:true},
  bush:{pivot:.4743,radius:.23,depth:.058,mirrors:true},
  rock:{pivot:.4315,radius:.27,depth:.058},
  cliff:{pivot:.4728,radius:.31,depth:.065},
};

export function fieldSceneryContactEnabled(adaptive:boolean,search:string):boolean {
  return adaptive&&new URLSearchParams(search).get('g04contact')==='soft';
}

export class FieldSceneryContact {
  private stamp?:HTMLCanvasElement;

  private mask(document:Document|undefined){
    if(this.stamp||!document)return this.stamp;
    const tex=document.createElement('canvas');
    tex.width=72;tex.height=36;
    const ctx=tex.getContext('2d');
    if(!ctx)return undefined;
    ctx.setTransform(1,0,0,.5,0,0);
    const pigment=ctx.createRadialGradient(36,36,0,36,36,35.5);
    pigment.addColorStop(0,'rgba(14,29,23,.24)');
    pigment.addColorStop(.30,'rgba(14,29,23,.20)');
    pigment.addColorStop(.66,'rgba(14,29,23,.063)');
    pigment.addColorStop(1,'rgba(14,29,23,0)');
    ctx.fillStyle=pigment;
    ctx.fillRect(0,0,72,72);
    return this.stamp=tex;
  }

  draw(ctx:CanvasRenderingContext2D,name:FieldSpriteName,x:number,y:number,w:number,variation=0):boolean {
    const style=contact[name];
    if(!style)return false;
    const mask=this.mask(ctx.canvas?.ownerDocument);
    if(!mask)return false;
    const foot=style.mirrors&&variation>.51?1-style.pivot:style.pivot;
    const rx=w*style.radius,ry=Math.max(2,w*style.depth);
    ctx.drawImage(mask,x+w*(foot-.5)-rx,y-w*.014-ry,rx*2,ry*2);
    return true;
  }
}
