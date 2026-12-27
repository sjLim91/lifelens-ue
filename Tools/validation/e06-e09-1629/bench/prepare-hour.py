from pathlib import Path
import hashlib
for arm in ['base','new']:
 p=Path(arm)/'Source/LifeLensCore/src/Simulation.cpp';s=p.read_text();a=s.index('    if(world_.minute%60==0',s.index('advanceNaturalEcology(world_);'));b=s.index('    if(world_.minute%(24*60)==0){\n        regenerateCivilizationEnvironment(world_);',a)
 orig=s[a:b];assert orig.count('livingResidentPositions()')==1 and orig.count('stepWildlifeHour(')==1 and orig.count('stepWildlifeDay(')==1
 # Link the exact public product transition to the same immutable resident samples.
 sl=orig.replace('world_','w').replace('livingResidentPositions()','humansInput');t=Path('Tools/validation/e06-e09-1629/bench/hour.tpl').read_text();assert t.count('// @@EXACT_CORE_HOUR@@')==1
 Path('results',arm+'-hour.cpp').write_text(t.replace('// @@EXACT_CORE_HOUR@@',sl));Path('results',arm+'-source-hash.txt').write_text(hashlib.sha256(orig.encode()).hexdigest()+'\n')
