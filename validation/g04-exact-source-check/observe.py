from pathlib import Path
f=Path('repo/web/src/render/field-observer-renderer.ts');s=f.read_text()
a="  const occupiedKey=occupied.size?[...occupied].sort().join('|'):'';"
assert s.count(a)==1
s=s.replace(a,a+"\n  (globalThis as any).__qaPinnedCount=occupied.size;")
f.write_text(s)
