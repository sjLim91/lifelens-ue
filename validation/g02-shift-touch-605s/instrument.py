from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
a='this.bytes+=actualBytes;'
assert s.count(a)==1
p.write_text(s.replace(a,a+'''
   const capacity=(globalThis as any).__qaRasterCapacity;
   if(capacity){capacity.peak=Math.max(capacity.peak,this.bytes);capacity.last=this.bytes;capacity.commits++;}
'''))
