from pathlib import Path
p=Path('repo/web/src/render/resident-native-body.ts')
s=p.read_text()
a="        const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}vendor/characters/resident-${sex}${suffix}.glb`);"
assert s.count(a)==1
s=s.replace(a,"""        const reviewVariant=sex==='female'&&tier==='near'&&new URLSearchParams(location.search).get('qahair')==='swept';
        const gltf = await loader.loadAsync(reviewVariant?'/vendor/characters/resident-female-swept-qa.glb':`${import.meta.env.BASE_URL}vendor/characters/resident-${sex}${suffix}.glb`);""")
p.write_text(s)
