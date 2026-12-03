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
b="""/** Read actual dry terrain; only a continuous slope can expose a rock face. */
function fieldExposure(x:number,y:number,lookup:FieldTerrainLookup,elev:GroundElevation):number{
  const read=(px:number,py:number)=>{
    const cx=Math.floor(px+.5),cy=Math.floor(py+.5),c=lookup(cx,cy);
    if(!c||c.waterKind!=='None'||(c.waterFootprintRadiusCells??0)>0)return null;
    return {h:elev(cx,cy,px-cx+.5,py-cy+.5),rock:c.rockCoverage01??0};
  };
  const k=.08,a=read(x-k,y),b=read(x+k,y),c=read(x,y-k),d=read(x,y+k);
  if(!a||!b||!c||!d)return 0;
  const grade=Math.hypot((a.h-b.h)/(k*2),(c.h-d.h)/(k*2));
  return smooth((grade-.17)/.36)*smooth(((a.rock+b.rock+c.rock+d.rock)*.25-.27)/.45);
}

"""
change(a,b+a)
change("    const relief=new Float32Array(81);","    const relief=new Float32Array(81);\n    const faces=this.adaptive&&revised&&new URLSearchParams(globalThis.location?.search??'').get('g02GroundArt')==='exposed-rock'?new Float32Array(81):null;")
change("        relief[y*9+x]=fieldTerrainRelief(chunk.x+u-.5,chunk.y+v-.5,lookup,elev);",
 "        relief[y*9+x]=fieldTerrainRelief(chunk.x+u-.5,chunk.y+v-.5,lookup,elev);\n        if(faces)faces[y*9+x]=fieldExposure(chunk.x+u-.5,chunk.y+v-.5,lookup,elev);")
change("      const silt=bankWeight>0?(1-depth)/bankWeight:0;", """      const exposure=faces?((faces[n]*(1-fx)+faces[n+1]*fx)*(1-fy)
        +(faces[n+9]*(1-fx)+faces[n+10]*fx)*fy)*.76:0;
      const silt=bankWeight>0?(1-depth)/bankWeight:0;""")
change("d[k]=(r+light+pigment)*waterWeight+bankR*silt;","d[k]=(r+exposure*(152-r)+light+pigment)*waterWeight+bankR*silt;")
change("d[k+1]=(g+light+pigment*.87)*waterWeight+bankG*silt;","d[k+1]=(g+exposure*(139-g)+light+pigment*.87)*waterWeight+bankG*silt;")
change("d[k+2]=(b+light*.8+pigment*.65)*waterWeight+bankB*silt;","d[k+2]=(b+exposure*(117-b)+light*.8+pigment*.65)*waterWeight+bankB*silt;")
p.write_text(s)
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a="    // Forest decoration follows Core canopy coverage but leaves actual working"
assert s.count(a)==1,a
s=s.replace(a,"    const preferTerrainFace=terrainPainter?.hasG02Preview===true&&new URLSearchParams(globalThis.location?.search??'').get('g02GroundArt')==='exposed-rock';\n"+a,1)
a="        addScenery(steep?'cliff':'rock',u,v,\n          steep?size*3.8:size);"
b="""        // A small ground stone remains. Do not imply an extra cliff where elevation already describes it.
        addScenery(steep&&!preferTerrainFace?'cliff':'rock',u,v,
          steep&&!preferTerrainFace?size*3.8:size);"""
if a not in s:
 a="      addScenery(steep?'cliff':'rock',u,v,\n        steep?size*3.8:size);"
assert s.count(a)==1,a
p.write_text(s.replace(a,b,1))
