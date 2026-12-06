/** Submission order only. Never changes pixels, simulation or worker limits. */
export function fieldDenseRasterMayStart(
  faces:number,w:number,h:number,width:number,height:number,x0:number,y0:number,x1:number,y1:number,
):boolean {
  if(![faces,w,h,width,height,x0,y0,x1,y1].every(Number.isFinite))return false;
  if(faces<384||w<1||h<1||w*h>384*1024||width<=height||height<=0)return false;
  return x1>width*.25&&x0<width*.75&&y1>height*.25&&y0<height*.75;
}
export function fieldRasterMayBypassQuiet(
  flagged:boolean,wait:number,generation:number,usedGeneration:number,busy:boolean,pending:number,
):boolean {
  return flagged&&wait>0&&generation!==usedGeneration&&!busy&&pending===0;
}
