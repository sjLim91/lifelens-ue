"""Keep the canonical pose/support calibration separate from an actor's cosmetic mesh."""
from pathlib import Path
p=Path('repo/web/src/render/resident-native-body.ts')
s=p.read_text()
def checked(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
checked("    for (const [key, gltf] of staged) templates.set(key, gltf);","""    if(new URLSearchParams(location.search).get('qahair')==='swept'){
      const key=new URLSearchParams(location.search).get('qapacksex');
      if(key!=='female'&&key!=='male')throw new Error('QA pack sex must be explicit');
      const candidate=await loader.loadAsync('/vendor/characters/resident-'+key+'-swept-qa.glb');
      if(!(candidate.scene.getObjectByName('NativeResidentBody') instanceof THREE.SkinnedMesh))
        throw new Error('QA candidate is not a native resident');
      staged.set(key+'/near/QA-swept',candidate);
    }
    for (const [key, gltf] of staged) templates.set(key, gltf);""")
checked("      const gltf = templates.get(sex + '/' + tier);","""      const original=templates.get(sex+'/'+tier);
      const qakey=sex+'/near/QA-swept';
      const isReviewActor=tier==='near'&&!model.userData.qaCanonicalSleepCalibrator&&templates.has(qakey);
      const gltf = isReviewActor?templates.get(qakey):original;""")
p.write_text(s)
p=Path('repo/web/src/render/resident-world-layer.ts')
s=p.read_text()
a='        syncResidentAnatomicalBody(nativeCalibration, calibrationAppearance);'
assert s.count(a)==1
s=s.replace(a,"        nativeCalibration.userData.qaCanonicalSleepCalibrator=true;\n"+a)
p.write_text(s)
