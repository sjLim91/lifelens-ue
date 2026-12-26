from pathlib import Path as P
import gzip,base64,concurrent.futures as F,hashlib,importlib.util,json,time,subprocess as S,statistics
D=P('data'); V=P('Tools/validation/c6-craft-1648'); seeds=[874213954,874213955,2]; arms=['stock','candidate']
spec=importlib.util.spec_from_file_location('sleep','Tools/verify_sleep_longrun.py'); mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod); b=json.loads(P('tasks/WEATHER_SLEEP_ERA_LONGRUN.json').read_text())
blob=gzip.decompress(base64.b64decode((V/'issued.gz.b64').read_bytes()));assert hashlib.sha256(blob).hexdigest()=='77074d68d66c80e56745d3dc90086456486b595e8311fdd5b374b2598653e8b0';(D/'issued.bin').write_bytes(blob)
def run(cmd,path):
 t=time.monotonic()
 with path.open('w') as f:S.run(cmd,stdout=f,stderr=S.STDOUT,check=True)
 return round(time.monotonic()-t,5)
def annual(arg):
 arm,seed=arg;p=D/f'annual-{arm}-{seed}.log';sec=run([D/('balance-'+arm),'--days','365','--seed',str(seed),'--checkpoints','100,365','--sleep-diagnostics'],p)
 result,fail=mod.compare_audit(p.read_text(),b);return {'arm':arm,'seed':seed,'result':result,'failures':fail,'wallSeconds':sec}
def observe(arg):
 arm,mode,seed,days=arg;name=f'{mode}-{arm}-{seed}.log';sec=run([D/('observe-'+arm),arm,mode,str(seed),str(days)],D/name)
 return {'arm':arm,'mode':mode,'seed':seed,'seconds':sec,'log':name}
def store(name,x): (D/name).write_text(json.dumps(x,ensure_ascii=False,indent=2));print(name,json.dumps(x,ensure_ascii=False),flush=True)
with F.ThreadPoolExecutor(2) as e:
 obs=list(e.map(observe,[(a,'saved',874213954,7) for a in arms]+[(a,'natural',s,65) for s in seeds for a in arms]));store('causal.json',obs)
 pairs=list(e.map(annual,[(a,s) for s in seeds for a in arms]));store('annual.json',pairs)
# No competing children for timing. Pair order alternates; identical input/scenario, separate process, no performance improvement claim based on a single value.
times={a:[] for a in arms}
for n in range(5):
 for a in arms[::1 if n%2==0 else -1]:
  times[a].append(run([D/('balance-'+a),'--days','7','--seed','874213954','--checkpoints','7'],D/f'timing-{n}-{a}.log'))
store('timing.json',times)
assert all(not x['failures'] for x in pairs)
