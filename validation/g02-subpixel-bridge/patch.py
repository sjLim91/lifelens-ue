from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def add(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
add('  // Keep enough offscreen guard', '''  const qaReuse=(globalThis as any).__qaFractionalTerrain;
  const visible=[x0,y0,x1,y1];
  const shifted=!!(qaReuse?.enabled&&this.stablePendingFaces&&cached&&cached.image===image&&cached.mesh===mesh.list
    &&axes.every((a,i)=>Math.abs(a-cached.axes[i])<1e-7)&&Math.abs(dx)<96&&Math.abs(dy)<96
    &&(!Number.isInteger(dx)||!Number.isInteger(dy))
    &&cached.x+dx<=visible[0]-2&&cached.y+dy<=visible[1]-2
    &&cached.x+dx+cached.canvas.width>=visible[2]+2&&cached.y+dy+cached.canvas.height>=visible[3]+2);
  // Keep enough offscreen guard''')
add('  if(prepareFull){\n    this.forget(id);','  if(prepareFull){\n    if(!qaReuse?.enabled)this.forget(id);')
a='''    while(this.bytes+nBytes>this.byteLimit){const stale=this.cached.keys().next().value;if(!stale)break;this.forget(stale);}'''
add(a,'''    if(!qaReuse?.enabled){
'''+a+'''
    }''')
a='''     if(!this.stablePendingFaces)return false;
'''
add(a,a+'''     if(shifted&&cached){
       const t0=performance.now();
       ctx.drawImage(cached.canvas,cached.x+dx,cached.y+dy);
       this.cached.delete(id);this.cached.set(id,cached);
       this.stats.calls++;this.stats.triangles+=projected.length;
       qaReuse.calls++;qaReuse.faces+=projected.length;qaReuse.ms+=performance.now()-t0;
       present();return true;
     }
''')
p.write_text(s)
