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
change("type ProjectedTriangle={x:number;y:number;points:readonly [ProjectedVertex,ProjectedVertex,ProjectedVertex]};",
 "type ProjectedTriangle={x:number;y:number;points:readonly [ProjectedVertex,ProjectedVertex,ProjectedVertex];edgeTexture?:HTMLCanvasElement};")
change("      this.triangles.push({x:chunk.x,y:chunk.y,points});","      this.triangles.push({x:chunk.x,y:chunk.y,points,edgeTexture:image});")
change('    const count=draw(layer);','''    const count=draw(layer);
    if(this.adaptive&&new URLSearchParams(globalThis.location?.search??'').get('g02SeamTest')==='underlay'){
      const routes=(this.adaptive as any).rendered as ReadonlySet<string>;
      const r=paintMixedUnderlay(layer,this.triangles,routes);
      const rows=(window as any).__g02AlphaFix??=[];
      rows.push(r);if(rows.length>80)rows.shift();
    }''')
p.write_text("import {paintMixedUnderlay} from './g02-mixed-underlay-test';\n"+s)
