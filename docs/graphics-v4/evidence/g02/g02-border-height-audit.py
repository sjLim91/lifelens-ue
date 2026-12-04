"""Audit quarter-span reconstruction against archived actual Core border samples.
Input: the independent app's volume-layout.json; no edits or external downloads.
Projected errors are CSS y-pixels at the archived lens, not raster pixel diffs.
"""
import json, math, sys
from pathlib import Path

def quantile(values, q):
    return sorted(values)[round((len(values)-1)*q)] if values else None

def qualify(chunks, x, y):
    return all((c := chunks.get((x+i,y+j))) is not None and c['water']=='None'
               for i in (-1,0,1) for j in (-1,0,1))

def series(chunk, indices):
    h=chunk['heights']
    if len(h)!=289 or not all(math.isfinite(h[i]) for i in indices):
        raise ValueError('invalid Core border samples')
    return [h[i] for i in indices]

def report(viewport):
    area=viewport['scene']
    view=area['view']
    chunks={(c['x'],c['y']):c for c in area['ground']}
    css_scale=1.30*view['tile']*viewport['viewport'][0]/view['width']
    errors,all_edges=[],[]
    maximum_alias=0
    for (x,y),c in chunks.items():
        for name,dx,dy,ia,ib in [('east',1,0,[i*17+16 for i in range(17)],[i*17 for i in range(17)]),
                                   ('south',0,1,list(range(272,289)),list(range(17)))]:
            other=chunks.get((x+dx,y+dy))
            if not other:
                continue
            a,b=series(c,ia),series(other,ib)
            maximum_alias=max(maximum_alias,max(abs(i-j) for i,j in zip(a,b)))
            if not (qualify(chunks,x,y) and qualify(chunks,x+dx,y+dy)):
                continue
            current=[]
            # Match the FieldG02Ground quarter span exactly, skipping vertices already retained.
            for i in range(1,16):
                k=math.floor(i/4)*4
                if i==k:
                    continue
                estimate=a[k]+(a[k+4]-a[k])*(i-k)/4
                current.append(abs(a[i]-estimate)*css_scale)
            errors.extend(current)
            all_edges.append({'chunk':[x,y],'side':name,'maxCssPx':max(current)})
    p={'viewport':viewport['viewport'],'checkedDryEdges':len(all_edges),'samples':len(errors),
       'maxRawAlias':maximum_alias,'medianCssPx':quantile(errors,.5),'p95CssPx':quantile(errors,.95),
       'maxCssPx':max(errors,default=None),'atLeastOneCssPx':sum(v>=1 for v in errors),
       'worstEdges':sorted(all_edges,key=lambda e:e['maxCssPx'],reverse=True)[:5]}
    assert p['samples'] and p['maxRawAlias']==0
    return p

if __name__=='__main__':
    print(json.dumps([{'source':root['source'],'scenes':[report(v) for v in root['viewports']]}
                      for f in sys.argv[1:] for root in [json.loads(Path(f).read_text())]],indent=2))
