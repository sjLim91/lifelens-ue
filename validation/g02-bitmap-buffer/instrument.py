"""Temporary experiment: release an already published offscreen image."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
a='     premultipliedAlpha:true,preserveDrawingBuffer:true});'
assert s.count(a)==1
s=s.replace(a,'''     premultipliedAlpha:true,preserveDrawingBuffer:!(background&&typeof OffscreenCanvas==='function'
       &&this.canvas instanceof OffscreenCanvas&&new URLSearchParams(location.search).get('qaDiscardNative')==='1')});''')
a='  if(!gl)throw Error(\'QA: WebGL2 unavailable\');'
assert s.count(a)==1
s=s.replace(a,a+'''
  const q=(globalThis as unknown as {__qaNativeAttrs?:boolean[]});
  (q.__qaNativeAttrs??=[]).push(gl.getContextAttributes()?.preserveDrawingBuffer??true);''')
p.write_text(s)
