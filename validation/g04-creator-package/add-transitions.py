"""Merge validated official-sourced clothing/action/sleep/wake QA assets without touching product files."""
import json,hashlib,math
from pathlib import Path
from PIL import Image
p=Path('results/atlas')
s=json.loads((p/'review-adult-atlas.json').read_text())
assert len(s)==16
sha=lambda x:hashlib.sha256(x.read_bytes()).hexdigest()
for name,id in [('lay',47323851285),('wake',47323528759)]:
  for sex,rid in [('Male','1'),('Female','3')]:
    source=Path(name)/f'g04-creator-unreal-{name}-{sex}'
    meta=json.loads((source/'earth.json').read_text())
    assert str(meta['id'])==rid and meta['shaderErrors']==0
    for dress in ('basic','woven'):
      src=source/f'earth-{dress}-{name}.png'
      pix=Image.open(src)
      assert pix.mode=='RGBA' and pix.size==(960,896)
      r=[x for x in meta['rows'] if x['mode']==dress and x['kind']==name]
      assert len(r)==80 and {(x['row'],x['col']) for x in r}=={(q,c) for c in range(10) for q in range(8)}
      for q in r:
        col,row=q['col'],q['row']
        cell=pix.crop((col*96,row*112,(col+1)*96,(row+1)*112)).getchannel('A')
        l,t,b,h=cell.getbbox()
        assert min(l,t)>0 and b<96 and h<112
        assert all(math.isfinite(q[k]) for k in ('shownYaw','idleYaw','sleepYaw'))
        assert abs(q['pin'][0]-48)<1e-5 and abs(q['pin'][1]-(95.4 if sex=='Female' else 95))<1e-5
      f=f'{name}-rig-adult-{sex.lower()}'+('-wrap' if dress=='woven' else '')+'.png'
      (p/f).write_bytes(src.read_bytes())
      s.append({'filename':f,'family':name,'sex':sex,'outfit':dress,'size':[960,896],'frames':80,'sha256':sha(src),'sourceRun':id,
                'activeColumns':list(range(9)),'referenceColumn':9,'pivot':[48,95.4 if sex=='Female' else 95]})
assert len(s)==24 and len({q['filename'] for q in s})==24 and sum(q['frames'] for q in s)==2496
report={'artifactOnly':True,'fileCount':len(s),'cellCount':sum(x['frames'] for x in s),
        'bodyBaseProof':'e4ba27abd42924e013fc6fe746c86642672610c4',
        'walkProducer':47324597882,'otherProducer':47324597808,
        'creatorUAL1ConvertedSha256':'08b784ae5c7708be3bc4fd2987d3790500e0151bf83aa8470d45cdf10918206b',
        'creatorUAL2OriginalSha256':'0815dd05531cae9bc313fc9c0ba81330bc72f8e19ec45f73738e74ddc5796a43','assets':s}
(p/'creator-package.json').write_text(json.dumps(report,indent=2)+'\n')
print('G04_CREATOR_FULL_PACKAGE '+json.dumps({k:v for k,v in report.items() if k!='assets'}))
