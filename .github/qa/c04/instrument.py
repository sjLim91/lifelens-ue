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
body=(body[:start]+'        c04ProbeInScope=true;\n'+body[start:stop]
      +'        c04ProbeInScope=false;\n'+body[stop:])
# An independently observed eligibility row, including actors skipped by the
# dead guard. This is before all per-actor cadence sensors and is not inferred
# from whether the counted function ran.
step=body.index('void Simulation::step(){')
gate=body.index('        maintainProductionPlan(c,r);\n',step)+len('        maintainProductionPlan(c,r);\n')
body=body[:gate]+('        c04ProbeEligibility(c.id,world_.minute,c.alive,\n'
                 '                            requiresDirectCare(c.lifeStage));\n')+body[gate:]
s.write_text(body)
h=tree/'include/lifelens/ResidentLocalPerception.h'
body=h.read_text()
decl='struct ObservedLocalResource'
call='    ResidentLocalPerception view;'
assert body.count(decl)==1 and body.count(call)==1
body=body.replace(decl,'extern bool c04ProbeInScope;\nvoid c04ProbeObservation(std::uint64_t actor,int minute);\nvoid c04ProbeEligibility(std::uint64_t actor,int minute,bool alive,bool directCare);\n'+decl)
body=body.replace(call,'    if(c04ProbeInScope) c04ProbeObservation(actor,world.minute);\n'+call)
h.write_text(body)
