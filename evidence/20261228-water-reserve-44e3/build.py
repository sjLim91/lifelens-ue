from pathlib import Path
import hashlib,subprocess as sp,concurrent.futures
root=Path.cwd();base=root/'water-reserve-integration-44e3/Source/LifeLensCore';orig=root/'water-reserve-evidence/refined';draft=root/'water-reserve-refined-dec28/Source/LifeLensCore';out=Path(__file__).resolve().parent
flags=['g++','-std=c++17','-O1','-ffp-contract=off','-I'+str(base/'include')]
chk=lambda *args:sp.run(args,check=True)
names=[f.stem for f in orig.glob('*.o') if f.stem not in ('base-ctx','test_water','ContextActionRuntime')]
def object(n):
 src=base/'src'/(n+'.cpp');deps=sp.check_output(flags+['-MM',src],text=True);target=out/(n+'.o')
 if n=='Simulation' or '/WildlifeEcology.h' in deps:chk(*flags,'-c',src,'-o',target);print('compiled',n,flush=True)
 else:target.symlink_to(orig/(n+'.o'));print('same inputs reused',n,flush=True)
 return target
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:objs=list(ex.map(object,names))
chk('ar','rcs',out/'core.a',*objs)
for name,src in [('Context-base',base/'src/ContextActionRuntime.cpp'),('Context-joint',draft/'src/ContextActionRuntime.cpp'),('water',draft/'tests/test_water_transport_bootstrap.cpp'),('spatial',base/'tests/test_civilization_spatial_targets.cpp')]:chk(*flags,'-c',src,'-o',out/(name+'.o'))
for name in ('base','joint'):
 for test in ('water','spatial'):
  exe=out/(test+'-'+name);chk('g++',out/(test+'.o'),out/('Context-'+name+'.o'),out/'core.a','-o',exe)
  r=sp.run([exe],capture_output=True);(out/(test+'-'+name+'.log')).write_bytes(r.stdout+r.stderr);print(test,name,'exit',r.returncode,flush=True)
  assert r.returncode==(1 if name=='base' and test=='water' else 0)
