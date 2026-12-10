"""QA only: gate a real proximity scan counter to scheduled memory region."""
from pathlib import Path
import sys
tree, mode = Path(sys.argv[1]), sys.argv[2]
s = tree/'src/Simulation.cpp'
body=s.read_text()
anchor=('        // Every 12 in-world hours' if mode=='base'
        else '        // Preserve both observation cadences.')
assert body.count(anchor)==1
start=body.index(anchor)
stop=body.index('        syncDependentEscort(c.id,r);', start)
s.write_text(body[:start]+'        c04ProbeInScope=true;\n'+body[start:stop]
             +'        c04ProbeInScope=false;\n'+body[stop:])
h=tree/'include/lifelens/ResidentLocalPerception.h'
body=h.read_text()
decl='struct ObservedLocalResource'
call='    ResidentLocalPerception view;'
assert body.count(decl)==1 and body.count(call)==1
body=body.replace(decl,'extern bool c04ProbeInScope;\nvoid c04ProbeObservation(std::uint64_t actor,int minute);\n'+decl)
body=body.replace(call,'    if(c04ProbeInScope) c04ProbeObservation(actor,world.minute);\n'+call)
h.write_text(body)
