import hashlib,json,gzip,pathlib,itertools,subprocess as S
D=pathlib.Path('raw'); arms=['stock','candidate'];sha=lambda b:hashlib.sha256(b).hexdigest()
field=['id','alive','x','y','kind','goal','intent','technique','facilityAction','facility','quantity','resourceNode','token','sleep','hunger','thirst','bladder','hygiene']; resident=lambda x:dict(zip(field,x.split(',')))
first={};prior={}
with (D/'stock-first.tsv').open() as a,(D/'candidate-first.tsv').open() as b:
 for aa,bb in zip(a,b,strict=True):
  x,y=aa.rstrip('\n').split('\t'),bb.rstrip('\n').split('\t');assert x[0]==y[0]
  if x!=y:
   if x[1]!=y[1] and 'crop' not in first:first['crop']={'minute':x[0],'before':prior.get('crops'),'after':[x[1],y[1]]}
   for rx,ry in zip(x[2:],y[2:]):
    if rx==ry:continue
    i,j=resident(rx),resident(ry);changed={k:[i[k],j[k]] for k in i if i[k]!=j[k]}
    for label,keys in [('action',['kind','goal','intent','technique','facilityAction','facility','quantity','resourceNode','token']),('location',['x','y']),('physiology',['sleep','hunger','thirst','bladder','hygiene']),('living',['alive'])]:
     if label not in first and any(k in keys for k in changed):first[label]={'minute':x[0],'resident':i['id'],'changed':changed,'before':prior.get(i['id']),'after':[i,j]}
  prior={'crops':[x[1],y[1]],**{resident(rx)['id']:[resident(rx),resident(ry)] for rx,ry in zip(x[2:],y[2:])}}
result={'first':first,'hotIntervals':{},'annual':{},'cross':{},'inputSHA':sha((D/'initial.bin').read_bytes())}
for arm in arms:
 rows=[(int(x),resident(y)) for x,y in [s.rstrip('\n').split('\t') for s in (D/(arm+'-sleep.tsv')).open()]];intervals=[];seg=[]
 for row in rows:
  if seg and row[0]!=seg[-1][0]+1:intervals.append(seg);seg=[]
  seg.append(row)
 if seg:intervals.append(seg)
 seg=max(intervals,key=len);phases=[];prev=None
 for m,x in seg:
  label=(x['kind'],x['goal'],x['intent'],x['token'])
  if label!=prev or m==seg[-1][0]:phases.append([m,x]);prev=label
 result['hotIntervals'][arm]={'from':seg[0][0],'to':seg[-1][0],'length':len(seg),'phases':phases,'total':len(rows)}
 result['annual'][arm]=(D/(arm+'-annual.txt')).read_text().strip()
 for input in arms:S.run([D/('driver-'+arm),arm,'cross',input],check=True)
for inp in arms:
 for k in [0,1,60,1440,4320,10080]:
  a,b=[(D/f'{arm}-from-{inp}-{k}.bin').read_bytes() for arm in arms]
  result['cross'][f'{inp}-{k}']=[len(a),len(b),sha(a),sha(b),a==b]
p=S.run([D/'driver-stock','stock','swap'],capture_output=True,text=True,check=True);result['swap']=p.stdout.strip();result['preIdentical']=((D/'stock-pre.bin').read_bytes()==(D/'candidate-pre.bin').read_bytes())
(D/'report.json').write_text(json.dumps(result,indent=2));print('FIRST',[(k,v['minute'],v.get('resident')) for k,v in first.items()],flush=True);print('annual',result['annual'],'swap',result['swap'],'preIdentical',result['preIdentical'],'CROSS',[(k,v[-1]) for k,v in result['cross'].items()],flush=True)
for f in list(D.glob('*-first.tsv'))+list(D.glob('*-sleep.tsv'))+list(D.glob('*-post.bin'))+list(D.glob('*-pre.bin'))+[D/'initial.bin']:
 with gzip.open(str(f)+'.gz','wb',compresslevel=6) as g:g.write(f.read_bytes())
assert result['hotIntervals']['stock']['length']==144 and result['hotIntervals']['candidate']['length']==733,'native official gate not reproduced: preserve raw, do not accept'
