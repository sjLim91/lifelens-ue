from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts');s=p.read_text()
a='''     return false;
   }
   let scratch:HTMLCanvasElement|ImageBitmap;'''
assert s.count(a)==1
s=s.replace(a,'''     // QA only: the worker delay may change texture pixels, never pick geometry.
     // Paint from the shared exact face geometry instead of the ageing coarse mesh.
     const t0=performance.now();
     for(const f of projected){
       const [A,B,C]=f.world,[a,b,c]=f.points;
       const u=B.u-A.u,v=B.v-A.v,U=C.u-A.u,V=C.v-A.v;
       const det=u*V-v*U;
       if(!Number.isFinite(det)||Math.abs(det)<1e-9)continue;
       const x=b.x-a.x,y=b.y-a.y,X=c.x-a.x,Y=c.y-a.y;
       const ax=(x*V-X*v)/det,ay=(y*V-Y*v)/det,bx=(X*u-x*U)/det,by=(Y*u-y*U)/det;
       ctx.save();ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.closePath();ctx.clip();
       ctx.transform(ax,ay,bx,by,a.x-ax*A.u-bx*A.v,a.y-ay*A.u-by*A.v);
       ctx.drawImage(image,0,0,1,1);ctx.restore();
     }
     this.stats.calls++;this.stats.triangles+=projected.length;
     present();
     const trace=(globalThis as any).__qaStableFaceFallback;
     if(trace){trace.calls++;trace.faces+=projected.length;trace.ms+=performance.now()-t0;}
     return true;
   }
   let scratch:HTMLCanvasElement|ImageBitmap;''')
p.write_text(s)
