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
a="  private elevationKey(samples:number[]|undefined):string {"
b="""  // Diagnostic only: shade the exact triangles used for display and picking.
  // A face is not a new prop, geometry, elevation, or collider.
  private paintFaceRelief(ctx:CanvasRenderingContext2D, chunk:TerrainChunk,
    faces:readonly ProjectedTriangle[],first:number,elev:GroundElevation){
    const heights=new Map<string,number>();
    const read=(u:number,v:number)=>{
      const key=u+':'+v;
      const h=heights.get(key);
      if(h!==undefined)return h;
      const value=elev(chunk.x,chunk.y,u,v);
      heights.set(key,value);
      return value;
    };
    ctx.save();
    ctx.globalCompositeOperation='source-atop';
    for(let i=first;i<faces.length;i++){
      const [a,b,c]=faces[i].points;
      const ux=b.u-a.u,uy=b.v-a.v,vx=c.u-a.u,vy=c.v-a.v;
      const det=ux*vy-uy*vx;
      if(Math.abs(det)<1e-7)continue;
      const ah=read(a.u,a.v),bh=read(b.u,b.v)-ah,ch=read(c.u,c.v)-ah;
      const dx=(bh*vy-ch*uy)/det,dy=(ux*ch-vx*bh)/det;
      const grade=Math.hypot(dx,dy);
      const strength=smooth((grade-.065)/.28);
      if(strength<.03)continue;
      const ndl=(.84-.43*dx-.33*dy)/Math.hypot(1,dx,dy);
      const contrast=limit((ndl-.84)*strength,-.32,.18);
      if(Math.abs(contrast)<.012)continue;
      ctx.globalAlpha=Math.abs(contrast);
      ctx.fillStyle=contrast<0?'#202824':'#eadbc0';
      ctx.beginPath();
      ctx.moveTo(a.screen.x,a.screen.y);
      ctx.lineTo(b.screen.x,b.screen.y);
      ctx.lineTo(c.screen.x,c.screen.y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
"""+a
change(a,b)
change("      if(this.adaptive?.paint(ctx,image,chunk,project,lookup,face=>{",
"""      const first=this.triangles.length;
      const showFaces=Boolean(this.adaptive&&!isWater(chunk)&&chunk.waterKind==='None'
        && !(chunk.waterFootprintRadiusCells??0)
        && new URLSearchParams(globalThis.location?.search??'').get('g02GroundArt')==='exposed-rock');
      if(this.adaptive?.paint(ctx,image,chunk,project,lookup,face=>{""")
change("""      }))return true;
      this.paintMesh(ctx,image,chunk,project,elev);
      return true;""","""      })){
        if(showFaces)this.paintFaceRelief(ctx,chunk,this.triangles,first,elev);
        return true;
      }
      this.paintMesh(ctx,image,chunk,project,elev);
      if(showFaces)this.paintFaceRelief(ctx,chunk,this.triangles,first,elev);
      return true;""")
p.write_text(s)
