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
a='    const count=draw(layer);'
b=a+"""
    if(this.adaptive&&new URLSearchParams(globalThis.location?.search??'').get('g02SeamTest')==='alpha'){
      const routes=(this.adaptive as any).rendered as ReadonlySet<string>;
      const r=fixMixedAlpha(layer,this.triangles,routes);
      const rows=(window as any).__g02AlphaFix??=[];
      rows.push(r); if(rows.length>80)rows.shift();
    }
"""
assert s.count(a)==1
p.write_text("import {fixMixedAlpha} from './g02-mixed-alpha-test';\n"+s.replace(a,b,1))
