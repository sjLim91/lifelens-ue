"""Pin two independent standard product builds for the existing #1572 gate."""
import hashlib,json,pathlib,re,subprocess,sys
stock,candidate,head=map(str,sys.argv[1:])
expected=[
 ('d33daf8ae7f56c029696f8e79b7f11cd8901f099','c5c026f434d1ca908e018c944cd2513b50b4de82'),
 (head,'2feafaa52ee079d515370ca858f298fbf9d326e7')
]
runtime={'runtime/lifelens_core.js':'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',
 'runtime/lifelens_core.wasm':'2fc52dd8d4c88ecc64a3dc2b2f19d538bfcb1064ae259104b94a8a05674c259c'}
# Independently observed latest public index; exact published entry JS/CSS also matched byte-for-byte in serve.mjs. New candidate build gets distinct hash pin under exact source tree.
expected_stock_index='aff03a27caba6fd5afbd27f17284da4d5ec04f78ab938e78b1de2ad8a707899e'
expected_stock_entry='assets/index-DC99rMiy.js'
def h(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def pin(work,required):
 assert re.fullmatch('[0-9a-f]{40}',required[0]),required
 git=lambda *args:subprocess.check_output(['git','-C',work,*args],text=True).strip()
 assert git('rev-parse','HEAD','HEAD^{tree}','HEAD:Source/LifeLensCore').splitlines()==[*required,'e240fcf847566fa018e0a2cf87b129f1acb03596']
 assert not git('diff','HEAD','--','web/src','web/tests','Source/LifeLensCore'),'dirty source'
 dist=pathlib.Path(work)/'web'/'dist'
 entry=re.search(r'assets/index-[^"]+\.js',(dist/'index.html').read_text()).group()
 if required[0]=='d33daf8ae7f56c029696f8e79b7f11cd8901f099':assert [h(dist/'index.html'),entry]==[expected_stock_index,expected_stock_entry], 'published baseline entry changed'
 for file,sha in runtime.items():assert h(dist/file)==sha,(file,sha)
 return {'commit':required[0],'tree':required[1],'html':h(dist/'index.html'),'entry':entry,'entrySha256':h(dist/entry),'sameCore':runtime}
print(json.dumps(dict(zip(('baseline','candidate'),[pin(w,r) for w,r in zip((stock,candidate),expected)])),indent=2))
