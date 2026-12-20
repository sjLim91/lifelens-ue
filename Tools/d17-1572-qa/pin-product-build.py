"""Read-only compare exact staged Web builds, no Chromium invocation."""
import hashlib, json, pathlib, re, subprocess, sys
baseline, candidate = map(pathlib.Path,sys.argv[1:])
expected=[
 ('3930e399ba382917799cf55b2709518bb4694708','28251029e74abfd68740d2de55135525a85cdff8',
  '4c507f4992b241badd71e44fef854ac656585fd8078601a0f971b46e2890f2b7',
  'assets/index-CLIP2NQJ.js','82cfa61f6c548510d4d5b15051f78d2d65fe76a8711b3aaa9b87c652809d6d18'),
 ('c164c666e6807cd9ba0ac17d5a449d1400989af2','c09250ce88c95bb15716b588ef50211a63b4a53c',
  '6bcc2148c8b0cbb715b955e815784481ebf5fb620e6f059ef69c2c2242003f54',
  'assets/index-CXWWVB9p.js','32062187f3d81986238f0439a449304a5640ed460c6d9ad86d1433a8cbede189'),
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
