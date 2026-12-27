from pathlib import Path
import struct,json,hashlib
p=Path('inputs');b=(p/'initial.bin').read_bytes();ec=b.index(b'LLECOL01');pos=ec+16;u32=lambda b,i:struct.unpack_from('<I',b,i)[0];length=lambda j:32+24*u32(b,j+28);a=length(pos);c=length(pos+a);id1=b[pos:pos+8];id2=b[pos+a:pos+a+8];civ=b.index(b'LLCIV001');end=b.index(b'LLK',civ) if b.find(b'LLK',civ)>=0 else ec;loc=b.find(id2,civ,end);assert loc>=0 and b.find(id2,loc+len(id2),end)<0
def alt(n,s): (p/(n+'.bin')).write_bytes(s)
alt('reorder',b[:pos]+b[pos+a:pos+a+c]+b[pos:pos+a]+b[pos+a+c:])
alt('base-dupid',b[:loc]+id1+b[loc+8:])
alt('eco-dupid',b[:pos+a]+id1+b[pos+a+8:])
alt('eco-unknown',b[:pos]+b'\xff'*8+b[pos+8:])
alt('eco-zero-id',b[:pos]+b'\0'*8+b[pos+8:])
alt('legacy-no-ecology',b[:ec])
assert (p/'v9.bin').read_bytes()[8]==9 and b[8]==8
print('FIXTURES',json.dumps({x.stem:{'bytes':len(x.read_bytes()),'version':u32(x.read_bytes(),8),'sha':hashlib.sha256(x.read_bytes()).hexdigest()} for x in sorted(p.glob('*.bin'))}))
