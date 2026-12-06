type Noise = (x: number, y: number, salt: number) => number;

/** Alternate texture only: preserve broad form and world coordinates, and
 * shear the two small scale lattices in different directions so adjacent
 * samples do not keep aligning with the ground triangles. */
export function fieldAngledGroundGrain(
  x: number, y: number, salt: number, broad: number, noise: Noise,
): number {
  const warp = broad * .035;
  const s = (x * .8290375726 + y * .5591929035 + warp) * 9.4;
  const t = (y * .8290375726 - x * .5591929035 - warp) * 9.4;
  const u = (x * .9396926208 - y * .3420201433 - warp) * 38;
  const v = (y * .9396926208 + x * .3420201433 + warp) * 38;
  return 23 * broad + 10 * noise(s,t,salt^117) + 5 * noise(u,v,salt^901);
}

export function fieldGroundGrainExposure(
  u: number, v: number, unavailable: readonly (readonly [number, number])[],
): number {
  const limit=(p:number)=>Math.max(0,Math.min(1,p));
  let out=1;
  for(const [dx,dy] of unavailable) {
    const x=limit(u-dx)+dx,y=limit(v-dy)+dy;
    const t=limit((Math.hypot(u-x,v-y)-.10)/.32);
    out=Math.min(out,t*t*(3-2*t));
    if(out===0)break;
  }
  return out;
}
