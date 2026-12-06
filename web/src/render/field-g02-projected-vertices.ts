type Vertex={u:number;v:number;h:number};
type Face=readonly [Vertex,Vertex,Vertex];
const identity=(n:number)=>Object.is(n,-0)?'-0':String(n);
/** Keep the original face references and winding. Deduplicate only identical
 * input coordinates for the projection of a single new frame. */
export function fieldProjectionInputs(faces:readonly Face[]){
  const vertices:Vertex[]=[];
  const indices=new Uint32Array(faces.length*3);
  const map=new Map<string,number>();
  let at=0;
  for(const face of faces)for(const v of face){
    const key=identity(v.u)+','+identity(v.v)+','+identity(v.h);
    let ix=map.get(key);
    if(ix===undefined){ix=vertices.length;map.set(key,ix);vertices.push(v);}
    indices[at++]=ix;
  }
  return {vertices,indices};
}
