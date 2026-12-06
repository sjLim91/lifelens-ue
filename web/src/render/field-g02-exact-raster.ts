type Point={x:number;y:number};
type Extent=readonly [left:number,top:number,right:number,bottom:number];
interface RasterIdentity {
  image:object;
  mesh:object;
  axes:readonly number[];
  pixel:Point;
  x:number;
  y:number;
  canvas:{width:number;height:number};
}
/** Existing same-height affine draw proof, without adding another accepted
 * subpixel path. A previously cropped texture must cover the current view. */
export function fieldExactRasterPlacement(
  old:RasterIdentity,image:object,mesh:object,axes:readonly number[],pixel:Point,extent:Extent,
):Point|null {
  if(old.image!==image||old.mesh!==mesh||axes.length!==4||old.axes.length!==4)return null;
  if(!axes.every((a,i)=>Math.abs(a-old.axes[i])<1e-7))return null;
  const dx=pixel.x-old.pixel.x,dy=pixel.y-old.pixel.y;
  const sx=Math.round(dx),sy=Math.round(dy);
  if(!(Math.abs(dx-sx)<1e-7&&Math.abs(dy-sy)<1e-7))return null;
  const x=old.x+sx,y=old.y+sy;
  if(!(x<=extent[0]&&y<=extent[1]&&x+old.canvas.width>=extent[2]&&y+old.canvas.height>=extent[3]))return null;
  return {x,y};
}
