import { drawFigure } from './field-figure-draw';
import { cycleFrames, type FigureState } from './field-figure-motion';
import type { RigTones } from './field-rig-detail';

type Cell={body:HTMLCanvasElement;shadow:HTMLCanvasElement};
export function figureKey(t:RigTones,s:FigureState){
  return [s.row,s.stage,s.female,s.wrap,s.pose,s.phase,s.gesture,s.cut,s.worn,s.fine,s.gather,s.carry,s.belly,s.unwell,s.expression,t.skin,t.skinShadow,
    t.hair,t.hairLight,t.hairStyle,t.outfit,t.trim].join('/');
}
export function samplePhase(p:FigureState['pose'],phase:number){
  const count=cycleFrames(p);
  return Math.min(count-1,Math.floor(Math.max(0,phase)*count))/count;
}

// Bounded per field, independent of resident count. A cold cell is rasterized
// only for a visible pose. Body and projected shadow share the exact outline.
export class FigureCache {
  private cells=new Map<string,Cell>();
  clear(){this.cells.clear();}
  draw(ctx:CanvasRenderingContext2D,t:RigTones,s:FigureState,w:number,h:number,
    direction:number,strength:number){
    const key=figureKey(t,s);
    let cell=this.cells.get(key);
    if(cell)this.cells.delete(key);
    else{
      const body=document.createElement('canvas'),shadow=document.createElement('canvas');
      body.width=192;body.height=224;
      const brush=body.getContext('2d');
      shadow.width=96;shadow.height=112;
      const mask=shadow.getContext('2d');
      if(!brush||!mask)return false;
      brush.scale(2,2);brush.translate(48,95);
      drawFigure(brush,t,s);
      // Source identity for canvas capture, analogous to the old sheet URL.
      // Only the body carries this metadata, never its projected shadow.
      body.dataset.figureSource=s.female?'female':'male';
      mask.drawImage(body,0,0,96,112);
      mask.globalCompositeOperation='source-in';
      mask.fillStyle='#132c29';mask.fillRect(0,0,96,112);
      cell={body,shadow};
      if(this.cells.size>=112)this.cells.delete(this.cells.keys().next().value!);
    }
    this.cells.set(key,cell);
    if(strength>0){
      ctx.save();ctx.globalAlpha*=strength;
      ctx.transform(1,0,-direction,-.23,0,0);
      ctx.drawImage(cell.shadow,-w/2,-95*h/112,w,h);ctx.restore();
    }
    ctx.drawImage(cell.body,-w/2,-95*h/112,w,h);
    return true;
  }
}
