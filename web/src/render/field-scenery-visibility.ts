type Elevations = readonly number[];
type Bounds = {min:number;max:number};
type Project = (x:number,y:number,elevation:number)=>{x:number;y:number};
const cachedBounds = new WeakMap<Elevations,Bounds|null>();

function detailedElevationBounds(samples:Elevations):Bounds|null {
  const known=cachedBounds.get(samples);
  if(known!==undefined)return known;
  let min=Infinity,max=-Infinity;
  for(const h of samples){
    if(!Number.isFinite(h)){cachedBounds.set(samples,null);return null;}
    if(h<min)min=h;
    if(h>max)max=h;
  }
  const result={min,max};
  cachedBounds.set(samples,result);
  return result;
}

/** Conservative early rejection of decorative scenery only. All anchors lie
 * within their chunk. Native and field mesh elevations are triangle blends
 * of the finite Core samples, so neither can escape their enclosing bounds.
 * Incomplete sample arrays may use heights from adjacent chunks: keep them. */
export function fieldSceneryMayReach(x:number,y:number,samples:Elevations|undefined,
  width:number,height:number,radius:number,project:Project):boolean {
  if(samples?.length!==289)return true;
  const h=detailedElevationBounds(samples);
  if(!h)return true;
  // Field projection is monotone in x and y and subtracts height from y.
  const upper=project(x-.5,y-.5,h.max),lower=project(x+.5,y+.5,h.min);
  if(!Number.isFinite(upper.x+upper.y+lower.x+lower.y+radius)||radius<0)return true;
  return !(lower.x+radius<0||upper.x-radius>width||lower.y+radius<0||upper.y-radius>height);
}
