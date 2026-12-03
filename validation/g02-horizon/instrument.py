from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
a="      workerInfo:()=> (fieldRenderer as any)?.terrainPainter.previewStats?.().worker??null,"
b=a+"""
      seamMesh:()=>{
        const t=(fieldRenderer as any).terrainPainter, c=t.projectedLayer.canvas as HTMLCanvasElement;
        const rgba=c.getContext('2d')!.getImageData(0,0,c.width,c.height).data;
        let bytes='';
        for(let i=0;i<rgba.length;i+=8192)bytes+=String.fromCharCode(...rgba.subarray(i,i+8192));
        return {triangles:t.triangles,width:c.width,height:c.height,b64:btoa(bytes),drawn:[...(t.adaptive?.rendered??[])]};
      },
"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))

p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def change(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b,1)
a="// Quarter-chunk cells sample actual Core lattice vertices."
b="""/** Static illustrative light: darkens only where measured dry ground occludes it. */
function fieldDryHorizon(x:number,y:number,lookup:FieldTerrainLookup,elev:GroundElevation):number{
  const at=(gx:number,gy:number):number|null=>{
    const a=Math.floor(gx+.5),b=Math.floor(gy+.5),c=lookup(a,b);
    if(!c||c.waterKind!=='None'||(c.waterFootprintRadiusCells??0)>0)return null;
    return elev(a,b,gx-a+.5,gy-b+.5);
  };
  const center=at(x,y);if(center===null)return 0;
  let sum=0;
  for(const [dx,dy] of [[-.78,-.625],[-.64,-.77],[-.89,-.456]]){
    let block=0;
    for(const r of [.094,.188,.31,.48]){
      const v=at(x+r*dx,y+r*dy);
      if(v!==null)block=Math.max(block,(v-center)/r);
    }
    sum+=smooth((block-.095)/.24);
  }
  return sum/3;
}

"""
change(a,b+a)
change("    const relief=new Float32Array(81);","    const relief=new Float32Array(81);\n    const horizon=this.adaptive&&revised&&new URLSearchParams(globalThis.location?.search??'').get('g02GroundArt')==='height-shadow'?new Float32Array(81):null;")
change("        relief[y*9+x]=fieldTerrainRelief(chunk.x+u-.5,chunk.y+v-.5,lookup,elev);",
 "        relief[y*9+x]=fieldTerrainRelief(chunk.x+u-.5,chunk.y+v-.5,lookup,elev);\n        if(horizon)horizon[y*9+x]=fieldDryHorizon(chunk.x+u-.5,chunk.y+v-.5,lookup,elev);")
change("      const gx=chunk.x+u-.5,gy=chunk.y+v-.5;\n      const pigment=revised",
 """      const gx=chunk.x+u-.5,gy=chunk.y+v-.5;
      const shade=horizon? -(horizon[n]*(1-fx)+horizon[n+1]*fx)*(1-fy)*24
        -(horizon[n+9]*(1-fx)+horizon[n+10]*fx)*fy*24:0;
      const pigment=revised""")
change("d[k]=(r+light+pigment)","d[k]=(r+light+pigment+shade)")
change("d[k+1]=(g+light+pigment*.87)","d[k+1]=(g+light+pigment*.87+shade*.94)")
change("d[k+2]=(b+light*.8+pigment*.65)","d[k+2]=(b+light*.8+pigment*.65+shade*.78)")
p.write_text(s)
