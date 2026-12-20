"""Read-only compare exact staged Web builds, no Chromium invocation."""
import hashlib, json, pathlib, re, subprocess, sys
baseline, candidate = map(pathlib.Path,sys.argv[1:])
expected=[
 ('cc5b3a0d6725eb95e682e8c06fdd16294e380c82','526b73239f370b1ddfe9ad12c1f9349e64797022',
  'e771abee00a4b73e7dbf28dfd212677aa6fe288c34db1d0292fc0979bec46e4d',
  'assets/index-BApYeMU4.js','e0735790de00bb2007d000eeb8d33937a32b81ddd4efd12cba352586e51c9a0c'),
 ('33f0c07d8a96d01b431ca00f63d4bb803d707773','541c973e4069eaf9fe4f9afdfc0a8280232d5c2d',
  '5923c9c0d3f34c144783d339c9a189ca4f686b57bce58e4faf4382dd9a0f27db',
  'assets/index-BmiqRTGx.js','86e2397391c65bc3a7a8e74e6e31596b4efd75b268f7d3c2fe00be8e472c4c48'),
]
h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
rsha={'runtime/lifelens_core.js':'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',
      'runtime/lifelens_core.wasm':'5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7'}
def build(work,required):
    commit,tree,html,entry,digest=required
    values=subprocess.check_output(['git','-C',str(work),'rev-parse','HEAD','HEAD^{tree}','HEAD:Source/LifeLensCore'],text=True).splitlines()
    assert values==[commit,tree,'06678d441a61b2e6ba218c637aa9b72f3c7da141'],values
    dist=work/'web'/'dist'
    assert h(dist/'index.html')==html
    assert h(dist/entry)==digest
    assert re.search(r'assets/index-[^"]+\.js',(dist/'index.html').read_text()).group(0)==entry
    for p,want in rsha.items():assert h(dist/p)==want,p
    assert (dist/'runtime'/'RUNTIME_COMMIT.txt').read_text().strip()=='e79ea98dc8fe2aeced74cd89995a214d728b18d9'
    return {'commit':commit,'tree':tree,'html':html,'entry':entry,'entrySha256':digest,'sameCore':rsha}
rows=[build(work,required) for work,required in zip((baseline,candidate),expected)]
print(json.dumps(dict(zip(('baseline','candidate'),rows)),indent=2))
