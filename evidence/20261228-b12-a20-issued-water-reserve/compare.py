import json,pathlib
D=pathlib.Path(__file__).resolve().parent
a,b=[json.loads((D/('chrome-'+m+'.json')).read_text()) for m in ('base','candidate')]
rows=[]
for x,y in zip(a['rows'],b['rows']):
 assert (x['file'],x['minute'],x['step'],x['inputSHA'])==(y['file'],y['minute'],y['step'],y['inputSHA'])
 eq=x['sha']==y['sha']
 if x['file'] in ['spent-1','spent-2'] and x['step']>0: assert not eq and y['bank']==0
 else: assert eq and x['residentDTO']==y['residentDTO'] and x['stockDTO']==y['stockDTO']
 rows.append(dict(file=x['file'],step=x['step'],storedBefore=x['bank'],storedAfter=y['bank'],heldBefore=x['held'],heldAfter=y['held'],identical=eq))
assert len(rows)==40 and not a['errors'] and not b['errors'] and a['canvases']>=1 and b['canvases']>=1
print(json.dumps({'chrome':a['chrome'],'mobileViewport':a['viewport'],'sameOriginIDB_KoreanPagesReopen':[a['canvases'],b['canvases']],'perModeRestoreAndPlus1':[40,40],'sameWholeSave':sum(x['identical'] for x in rows),'expectedChanges':sum(not x['identical'] for x in rows),'normalNaturalUnchanged':sum(x['file'].startswith('natural') and x['identical'] for x in rows),'officialWasm':[a['wasm'],b['wasm']],'rows':rows},indent=1))
