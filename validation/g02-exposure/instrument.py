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
        return {triangles:t.triangles,width:c.width,height:c.height,b64:btoa(bytes),drawn:[...(t.adaptive?.rendered??[])],view:{...t.projectedLayer.view},depth:new URLSearchParams(location.search).get('g02GroundArt')==='exposed-rock' ? .92 : .77};
      },
"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))


p=Path('repo/web/src/render/field-projection.ts')
s=p.read_text()
a='  const depth = .77;'
b="""  // Validation only: preserve planar X, world height, and shared inverse.
  const depth = new URLSearchParams(globalThis.location?.search??'').get('g02GroundArt')==='exposed-rock' ? .92 : .77;"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))
