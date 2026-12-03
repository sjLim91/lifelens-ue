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
        // Bounded read-only evidence for triangles with inverted winding.
        const inversions=[];
        for(let index=0;index<t.triangles.length;index++){
          const f=t.triangles[index], [a,b,d]=f.points;
          const world=(b.u-a.u)*(d.v-a.v)-(b.v-a.v)*(d.u-a.u);
          const screen=(b.screen.x-a.screen.x)*(d.screen.y-a.screen.y)
            -(b.screen.y-a.screen.y)*(d.screen.x-a.screen.x);
          if(Math.abs(world)<1e-8||world*screen>0)continue;
          const x=(a.screen.x+b.screen.x+d.screen.x)/3, y=(a.screen.y+b.screen.y+d.screen.y)/3;
          if(x<0||x>=c.width||y<0||y>=c.height)continue;
          const u=(a.u+b.u+d.u)/3,v=(a.v+b.v+d.v)/3;
          const actual=t.pick(x,y);
          const owners=[];
          for(let ix=0;ix<t.triangles.length;ix++){
            const g=t.triangles[ix], [e,h,k]=g.points;
            const dx=x-e.screen.x,dy=y-e.screen.y;
            const ux=h.screen.x-e.screen.x,uy=h.screen.y-e.screen.y;
            const vx=k.screen.x-e.screen.x,vy=k.screen.y-e.screen.y;
            const det=ux*vy-uy*vx;
            if(Math.abs(det)<1e-8)continue;
            const B=(dx*vy-dy*vx)/det,C=(ux*dy-uy*dx)/det,A=1-B-C;
            if(Math.min(A,B,C)<-1e-8)continue;
            owners.push({ix,chunk:[g.x,g.y],uv:g.points.map((p:any)=>[p.u,p.v]),
              world:[g.x-.5+A*e.u+B*h.u+C*k.u,g.y-.5+A*e.v+B*h.v+C*k.v]});
          }
          inversions.push({index,chunk:[f.x,f.y],face:f.points.map((p:any)=>[p.u,p.v]),x,y,
            uv:[u,v],route:t.adaptive?.rendered?.has(f.x+':'+f.y)?'adaptive':'canvas',
            area:screen*.5, alpha:rgba[(Math.floor(y)*c.width+Math.floor(x))*4+3],
            own:[f.x-.5+u,f.y-.5+v], actual, covering:owners.length, last:owners[owners.length-1]});
          if(inversions.length===32)break;
        }
        return {triangles:t.triangles,inversions,width:c.width,height:c.height,b64:btoa(bytes),drawn:[...(t.adaptive?.rendered??[])],view:{...t.projectedLayer.view},depth:new URLSearchParams(location.search).get('g02GroundArt')==='exposed-rock' ? .92 : .77};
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

