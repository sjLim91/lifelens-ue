from pathlib import Path
import struct,hashlib,json
base=Path('native-outputs/legacy-far.bin.1.bin').read_bytes()
web=Path('legacy-far-public-first.bin').read_bytes()
assert base[:8]==web[:8]==b'LLSNAP01' and base[:28]==web[:28]
n,m=(struct.unpack_from('<I',x,28)[0] for x in (base,web))
v,w=base[32:32+n].split(),web[32:32+m].split()
assert len(v)==313 and len(w)==312 and v[:-1]==w and v[-1]==b'312'
assert base[32+n:]==web[32+m:] and base[32:32+n]==web[32:32+m]+b' 312'
h=lambda b:hashlib.sha256(b).hexdigest()
out={'schema':8,'native_sha':h(base),'web_sha':h(web),'identical_prefix_bytes':28,'native_rng_length':n,'web_rng_length':m,'identical_rng_words':len(w),'native_cursor':312,'identical_post_rng_bytes':len(web[32+m:]),'post_rng_sha':h(web[32+m:])}
Path('first-raw-check.json').write_text(json.dumps(out,indent=1));print(out)
