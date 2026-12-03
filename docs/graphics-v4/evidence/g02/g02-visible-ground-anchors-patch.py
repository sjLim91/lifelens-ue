from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
k="  if(!c||this.pipe&&!this.rendered.has(c.x+':'+c.y))return null;"
assert s.count(k)==1
s=s.replace(k,"""  // The positions depend on what the current frame actually drew, not on
  // whether a Worker or the synchronous raster was used to prepare it.
  if(!c||!this.rendered.has(c.x+':'+c.y))return null;""")
p.write_text(s)
s=p.read_text()
k='  if(x1<=x0||y1<=y0){if(!this.pipe)present();return true;}'
assert s.count(k)==1
s=s.replace(k,"""  if(x1<=x0||y1<=y0)return true;""")
k="  present();\n  const scratch=prepareFull?"
assert s.count(k)==1
s=s.replace(k,"  const scratch=prepareFull?")
k="  layer.putImageData(out,0,0);ctx.drawImage(scratch,x0,y0);"
assert s.count(k)==1
s=s.replace(k,k+"present();")
p.write_text(s)
