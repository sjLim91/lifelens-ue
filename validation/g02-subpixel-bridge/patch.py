from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def add(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
add('  // Keep enough offscreen guard', '''  const qaReuse=(globalThis as any).__qaFractionalTerrain;
  const visible=[x0,y0,x1,y1];
  const sameInputs=!!(cached&&cached.image===image&&cached.mesh===mesh.list
    &&axes.every((a,i)=>Math.abs(a-cached.axes[i])<1e-7));
  const l=cached?cached.x+dx:0,t=cached?cached.y+dy:0;
  const r=l+(cached?.canvas.width??0),b=t+(cached?.canvas.height??0);
  // An image wholly covering the finite mesh needs no extra pixels beyond that mesh.
  // Margins remain mandatory on the artificially cropped sides, within the view.
  const covered=(l<=fullL+1||l<=visible[0]-2)&&(t<=fullT+1||t<=visible[1]-2)
    &&(r>=fullR-1||r>=visible[2]+2)&&(b>=fullB-1||b>=visible[3]+2);
  const shifted=!!(qaReuse?.enabled&&this.stablePendingFaces&&sameInputs&&covered
    &&Math.abs(dx)<96&&Math.abs(dy)<96&&(!Number.isInteger(dx)||!Number.isInteger(dy)));
  // Keep enough offscreen guard''')
add('  if(prepareFull){\n    this.forget(id);','  if(prepareFull){\n    if(!qaReuse?.enabled)this.forget(id);')
a='''    while(this.bytes+nBytes>this.byteLimit){const stale=this.cached.keys().next().value;if(!stale)break;this.forget(stale);}'''
add(a,'''    if(!qaReuse?.enabled){
'''+a+'''
    }''')
a='''     if(!this.stablePendingFaces)return false;
'''
add(a,a+'''     if(qaReuse?.enabled){
       const key=!cached?'noBitmap':!sameInputs?'meshOrTexture':!covered?'border':
          Math.abs(dx)>=96||Math.abs(dy)>=96?'shiftLimit':shifted?'accepted':'integer';
       qaReuse.reasons[key]=(qaReuse.reasons[key]??0)+1;
     }
     if(shifted&&cached){
       const t0=performance.now();
       ctx.drawImage(cached.canvas,cached.x+dx,cached.y+dy);
       this.cached.delete(id);this.cached.set(id,cached);
       this.stats.calls++;this.stats.triangles+=projected.length;
       qaReuse.calls++;qaReuse.faces+=projected.length;qaReuse.ms+=performance.now()-t0;
       present();return true;
     }
''')
p.write_text(s)
