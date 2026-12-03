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
b="""/** Signed fold across the most curved terrain axis at two world scales.
 * Tilted planes must produce zero, unlike a slope-based tint. */
function fieldLandform(x:number,y:number,lookup:FieldTerrainLookup,elev:GroundElevation):number{
  const height=(px:number,py:number):number|undefined=>{
    const cx=Math.floor(px+.5),cy=Math.floor(py+.5),chunk=lookup(cx,cy);
    const h=!chunk||chunk.waterKind!=='None'||(chunk.waterFootprintRadiusCells??0)>0
      ?undefined:elev(cx,cy,px-cx+.5,py-cy+.5);
    return h;
  };
  const mid=height(x,y);
  if(mid===undefined)return 0;
  const fold=(r:number):number=>{
    const samples=[height(x-r,y),height(x+r,y),height(x,y-r),height(x,y+r),
      height(x-r,y-r),height(x+r,y-r),height(x-r,y+r),height(x+r,y+r)];
    if(samples.some(v=>v===undefined))return 0;
    const [w,e,n,s,nw,ne,sw,se]=samples as number[];
    const xx=(w+e-2*mid)/(r*r), yy=(n+s-2*mid)/(r*r);
    const xy=(nw+se-ne-sw)/(4*r*r);
    const trace=(xx+yy)*.5, anisotropy=Math.hypot((xx-yy)*.5,xy);
    const dominant=trace+Math.sign(trace)*anisotropy;
    return Math.sign(dominant)*smooth((Math.abs(dominant)-.14)/.84)
      *smooth((anisotropy-.10)/.40);
  };
  const fine=fold(1/8), coarse=fold(1/4);
  if(fine*coarse<=0)return 0;
  return -Math.sign(fine)*Math.sqrt(Math.abs(fine*coarse));
}

"""
change(a,b+a)
change("    const relief=new Float32Array(81);","    const relief=new Float32Array(81);\n    const faces=this.adaptive&&revised&&new URLSearchParams(globalThis.location?.search??'').get('g02GroundArt')==='exposed-rock'?new Float32Array(81):null;")
change("        relief[y*9+x]=fieldTerrainRelief(chunk.x+u-.5,chunk.y+v-.5,lookup,elev);",
 "        relief[y*9+x]=fieldTerrainRelief(chunk.x+u-.5,chunk.y+v-.5,lookup,elev);\n        if(faces)faces[y*9+x]=fieldLandform(chunk.x+u-.5,chunk.y+v-.5,lookup,elev);")
change("      const silt=bankWeight>0?(1-depth)/bankWeight:0;", """      const exposure=faces?((faces[n]*(1-fx)+faces[n+1]*fx)*(1-fy)
        +(faces[n+9]*(1-fx)+faces[n+10]*fx)*fy)*38:0;
      const silt=bankWeight>0?(1-depth)/bankWeight:0;""")
change("d[k]=(r+light+pigment)*waterWeight+bankR*silt;","d[k]=(r+exposure+light+pigment)*waterWeight+bankR*silt;")
change("d[k+1]=(g+light+pigment*.87)*waterWeight+bankG*silt;","d[k+1]=(g+exposure*.82+light+pigment*.87)*waterWeight+bankG*silt;")
change("d[k+2]=(b+light*.8+pigment*.65)*waterWeight+bankB*silt;","d[k+2]=(b+exposure*.55+light*.8+pigment*.65)*waterWeight+bankB*silt;")
p.write_text(s)
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a="    // Forest decoration follows Core canopy coverage but leaves actual working"
assert s.count(a)==1,a
s=s.replace(a,"    const preferTerrainFace=terrainPainter?.hasG02Preview===true&&new URLSearchParams(globalThis.location?.search??'').get('g02GroundArt')==='exposed-rock';\n"+a,1)
a="          addScenery(steep?'cliff':'rock',u,v,\n            steep?size*3.8:size);"
b="""          // The same small stone remains on the measured surface.
          addScenery(steep&&!preferTerrainFace?'cliff':'rock',u,v,
            steep&&!preferTerrainFace?size*3.8:size);"""
assert s.count(a)==1,a
p.write_text(s.replace(a,b,1))
