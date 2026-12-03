from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b,1)
edit('export function startObserverEngine(): () => void {','''export function startObserverEngine(): () => void {
  function g02Stall<T>(label:string, f:()=>T):T {
    const run=(window as any).__g02RidgeLive;
    if(!run)return f();
    const from=performance.now();
    try{return f();}finally{const until=performance.now();if(until-from>=1)run.phases.push({label,from,until});}
  }''')
edit('worldSession?.runMinutes(minutes);','g02Stall("core-advance",()=>worldSession?.runMinutes(minutes));')
edit('const snapshot = worldSession.refresh(requireFreshActivity);','const snapshot = g02Stall("core-refresh",()=>worldSession!.refresh(requireFreshActivity));')
edit('snapshotBase64: worldSession.saveWorld(),','snapshotBase64: g02Stall("checkpoint-serialize",()=>worldSession!.saveWorld()),')
edit('fieldRenderer.draw({','g02Stall("field-draw",()=>fieldRenderer!.draw({')
edit('          selectedSettlementId: selected.selectedSettlementId,\n        });\n      } catch (error) {\n        enterCanvasFailover(\'현장', '          selectedSettlementId: selected.selectedSettlementId,\n        }));\n      } catch (error) {\n        enterCanvasFailover(\'현장')
edit('raf:[],draw:[],long:[]','raf:[],draw:[],long:[],longWithStart:[],phases:[]')
edit('if(row.startTime>=t0)run.long.push(row.duration);','if(row.startTime>=t0){run.long.push(row.duration);run.longWithStart.push({from:row.startTime,until:row.startTime+row.duration});}')
edit('raf:run.raf,draw:run.draw,long:run.long','raf:run.raf,draw:run.draw,long:run.long,longWithStart:run.longWithStart,phases:run.phases')
p.write_text(s)
