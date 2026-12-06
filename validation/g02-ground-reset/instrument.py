from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
a=s.index("    const canvas=previous?.canvas??document.createElement('canvas');")
b=s.index("    return count;",a)
t=s[a:b]
legacy="""    canvas.width=view.width;
    canvas.height=view.height;
    const layer=canvas.getContext('2d');
    if(!layer)return draw(ctx);
    const count=draw(layer);"""
assert t.count(legacy)==1
t=t.replace(legacy,"""    const trace=(globalThis as unknown as {__qaResetSpans?:Array<Record<string,number>>}).__qaResetSpans;
    const t0=trace?performance.now():0;
    const matched=canvas.width===view.width&&canvas.height===view.height;
    const c=matched&&location.search.includes('qaReuseLayer=1')?canvas.getContext('2d'):null;
    const reuse=typeof c?.reset==='function';
    if(reuse)c!.reset();
    else {canvas.width=view.width;canvas.height=view.height;}
    const layer=canvas.getContext('2d');
    if(!layer)return draw(ctx);
    const t1=trace?performance.now():0;
    const count=draw(layer);
    const t2=trace?performance.now():0;""")
assert t.count('    ctx.drawImage(canvas,0,0);')==1
t=t.replace('    ctx.drawImage(canvas,0,0);','''    const t3=trace?performance.now():0;
    ctx.drawImage(canvas,0,0);
    if(trace&&trace.length<4000)trace.push({used:Number(reuse),matched:Number(matched),reset:t1-t0,terrain:t2-t1,seam:t3-t2,copy:performance.now()-t3});''')
p.write_text(s[:a]+t+s[b:])
