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
a="""      const pigment=revised
        ? 23*terrainPigment(gx*2.6,gy*2.6,salt)"""
b="""      const pigment=revised && this.adaptive && groundFlowTrial
        ? fieldFlowPigment(gx,gy,salt)
        : revised
        ? 23*terrainPigment(gx*2.6,gy*2.6,salt)"""
assert s.count(a)==1
s=s.replace(a,b,1)
a="    for(let j=0;j<this.size;j++)for(let i=0;i<this.size;i++){"
assert s.count(a)==1
s=s.replace(a,"    const groundFlowTrial=new URLSearchParams(globalThis.location?.search??'').get('g02GroundArt')==='flow';\n"+a,1)
a="// Quarter-chunk cells sample actual Core lattice vertices."
b="""/** World-space pigment rotates each scale differently; no per-chunk phase. */
function fieldFlowPigment(x:number,y:number,salt:number):number{
  const broad=terrainPigment(1.75*x+.39*y,1.90*y-.39*x,salt);
  const fineX=5.8*x+3.1*y+broad*1.7,fineY=8.8*y-3.1*x-broad*1.2;
  const weave=terrainPigment(fineX,fineY,salt^117);
  const tooth=terrainPigment(33*x-13*y+broad*3.3,39*y+13*x,salt^901);
  return 21*broad+20*weave+10*tooth;
}

"""
assert s.count(a)==1
p.write_text(s.replace(a,b+a,1))
