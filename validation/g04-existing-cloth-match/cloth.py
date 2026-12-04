from pathlib import Path
p=Path('repo/web/src/render/resident-basic-clothing.ts')
s=p.read_text()
a="  const top = new THREE.Color(CLOTH[profile.seed % CLOTH.length]);"
assert s.count(a)==1
s=s.replace(a,"""  // Authoring proof only: wardrobe shader receives the underlying atlas color.
  const qaEarth=new URLSearchParams(location.search).get('qacloth')==='earth';
  const top = new THREE.Color(qaEarth?0x5a3b25:CLOTH[profile.seed % CLOTH.length]);""")
p.write_text(s)
