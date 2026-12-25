// Observer palette, not a biological eye-colour classifier. Both views use the
// same stops; the Canvas view caches 8-bit tints without importing Three.js.
export const residentEyePigments=[0x547d8c,0x627255,0x705336,0x302720] as const;
const linear=(c:number)=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
const srgb=(c:number)=>Math.round(255*(c<=.0031308?12.92*c:1.055*c**(1/2.4)-.055));
const stops=residentEyePigments.map(rgb=>[16,8,0].map(shift=>linear(((rgb>>shift)&255)/255)));
const tints:(string|undefined)[]=[];
export function observedFieldIris(v:number|undefined):string|undefined {
  if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>1)return undefined;
  const i=Math.round(255*v),cached=tints[i];if(cached)return cached;
  const p=i*(stops.length-1)/255,j=Math.min(stops.length-2,Math.floor(p)),f=p-j;
  return tints[i]='#'+stops[j].map((v,k)=>srgb(v+(stops[j+1][k]-v)*f).toString(16).padStart(2,'0')).join('');
}
