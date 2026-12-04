from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts');s=p.read_text()
anchor='   this.eligibles.set(c,{lookup,mask,dryEdges});'
assert s.count(anchor)==1
p.write_text(s.replace(anchor,anchor+'''
   if(dryEdges){
    const w=globalThis as any;
    (w.__qaDryEdgeReceipts??={})[c.x+':'+c.y]=dryEdges;
   }
'''))
