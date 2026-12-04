from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
a='      const created=this.create(seed,chunk,lookup,elev,radial);'
b="""      const begin=performance.now();
      const created=this.create(seed,chunk,lookup,elev,radial);
      const m=(globalThis as any).__llRadialCosts??={all:0,radial:0,totalMs:0,radialMs:0,radialMax:0};
      const ms=performance.now()-begin;
      m.all++;m.totalMs+=ms;
      if(radial){m.radial++;m.radialMs+=ms;m.radialMax=Math.max(m.radialMax,ms);}"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))
