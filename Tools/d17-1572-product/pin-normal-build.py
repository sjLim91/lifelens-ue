"""Pin two independent standard product builds for the existing #1572 gate."""
import hashlib,json,pathlib,re,subprocess,sys
stock,candidate,head=map(str,sys.argv[1:])
expected=[
 ('4133cf67db71cc913f172357420b62619dbdbc4f','39c2c70089de1b6e2b344ae3a4b9b6ddda7628a6'),
 (head,'38766566db44b67ff3374e37b85bbbb5f7d7bb7a')
]
runtime={'runtime/lifelens_core.js':'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',
 'runtime/lifelens_core.wasm':'65a4a8682cfbbf99c6c144f81df1d8973e1920ef2e6aaff3d8989505112c9121'}
def h(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def pin(work,required):
 assert re.fullmatch('[0-9a-f]{40}',required[0]),required
 git=lambda *args:subprocess.check_output(['git','-C',work,*args],text=True).strip()
 assert git('rev-parse','HEAD','HEAD^{tree}','HEAD:Source/LifeLensCore').splitlines()==[*required,'af21c8ccd66761e03d6add5326983c1a4a4e6d25']
 assert not git('diff','HEAD','--','web/src','web/tests','Source/LifeLensCore'),'dirty source'
 dist=pathlib.Path(work)/'web'/'dist'
 entry=re.search(r'assets/index-[^"]+\.js',(dist/'index.html').read_text()).group()
 for file,sha in runtime.items():assert h(dist/file)==sha,(file,sha)
 return {'commit':required[0],'tree':required[1],'html':h(dist/'index.html'),'entry':entry,'entrySha256':h(dist/entry),'sameCore':runtime}
print(json.dumps(dict(zip(('baseline','candidate'),[pin(w,r) for w,r in zip((stock,candidate),expected)])),indent=2))
