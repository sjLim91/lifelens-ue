type Bounds=readonly [left:number,top:number,right:number,bottom:number];
type Box=readonly [x:number,y:number,width:number,height:number];

// Normalized alpha bounds measured in the same mobile Chromium canvas.
// Flag is deliberately omitted: fitting its wider vector art made it much
// shorter than both the old fallback and the primary settlement marker.
const facilityBounds:Readonly<Partial<Record<string,readonly [Bounds,Bounds]>>>={
  hut: [[0.01795,0.01042,0.99036,0.98958], [0.14262,0.09375,0.89063,0.95833]],
  workbench: [[0.0068,0.03125,0.9932,0.98958], [0.08333,0.20833,0.91667,0.97917]],
  store: [[0.01054,0.01042,0.98946,0.98958], [0.09794,0.17708,0.92828,0.95833]],
  sleeping: [[0.005,0.01042,0.9875,0.98958], [0.0725,0.30208,0.9425,1]],
  furnace: [[0.01087,0.01042,0.98913,0.98958], [0.13768,0.10417,0.90761,0.94792]],
  fire: [[0.01557,0.05208,0.99357,0.98958], [0.10698,0.1875,0.85646,0.95833]],
  farm: [[0.0218,0.05208,0.98645,0.97917], [0.06302,0.26042,0.92873,0.97917]],
  site: [[0.01767,0.01042,0.98233,0.98958], [0.13251,0.33333,0.87515,0.95833]],
};

export function fieldFacilityFallbackEnabled(search:string):boolean {
  const q=new URLSearchParams(search);
  return q.get('terrain')==='adaptive-g02'&&q.get('g04facility')==='fit';
}

/** Calibrate an already-selected fallback sprite without stretching it.
 * Neither the Core anchor nor the destination slot/hit test changes. */
export function fieldFacilityFallbackRect(name:string,sw:number,sh:number,
  x:number,y:number,width:number,height:number):Box|null {
  const pair=Object.prototype.hasOwnProperty.call(facilityBounds,name)?facilityBounds[name]:undefined;
  if(!pair||![sw,sh,x,y,width,height].every(Number.isFinite)||Math.min(sw,sh,width,height)<=0)return null;
  const [[nl,nt,nr,nb],[sl,st,sr,sb]]=pair;
  const scale=Math.min(width*(nr-nl)/((sr-sl)*sw),height*(nb-nt)/((sb-st)*sh));
  const rw=sw*scale,rh=sh*scale;
  return [x+width*(nl+nr)/2-rw*(sl+sr)/2,y+height*nb-rh*sb,rw,rh];
}
