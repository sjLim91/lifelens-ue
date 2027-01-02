"""P18: replay the natural #5 caregiver window without modifying the checkout.
Usage: python3 Tools/p18_budget.py Source/LifeLensCore INPUT_DIR OUTPUT_DIR
INPUT_DIR holds start.bin, native-d{1,7,30}.bin and times.csv from the ledger.
"""
import csv
import hashlib
import json
import subprocess
import sys
from collections import Counter
from pathlib import Path

PREFIX = r'''
#include <fstream>
#include <stdexcept>
#include <string>
namespace p18 {
struct Minute {
    std::string lane, detail;
    bool urgent=false;
};
static Minute sample[4];
inline const char* idle[4]={"InheritedIdle","InheritedIdle","InheritedIdle","InheritedIdle"};
inline bool parent(unsigned long long id){return id==1 || id==3;}
}
'''
DRIVER = r'''
#include "lifelens/SimulationSnapshotCodec.h"
#include <iterator>
using namespace lifelens;
static std::vector<uint8_t> bytes(const std::string& path){
    std::ifstream f(path, std::ios::binary);
    if(!f) throw std::runtime_error(path);
    return {std::istreambuf_iterator<char>(f),{}};
}
int main(int argc,char** argv){
    const std::string dir=std::string(argv[1])+"/";
    SimulationStateSnapshot initial;
    Simulation sim(1);
    std::string err;
    if(!decodeSimulationSnapshot(bytes(dir+"start.bin"),initial,&err)
       || !sim.restoreSnapshot(initial,&err) || sim.world().minute!=806220)
        throw std::runtime_error("wrong fixture "+err);
    sim.enableSleepDiagnostics(true);
    std::ofstream out(argv[2]);
    out<<"minute,actor,lane,detail,urgent\n";
    for(int i=1;i<=43200;++i){
        for(int id:{1,3}) p18::sample[id]={};
        sim.step();
        for(int id:{1,3}){
            const auto& a=p18::sample[id];
            if(a.lane.empty()) throw std::runtime_error("missing execution branch");
            out<<sim.world().minute<<','<<id<<','<<a.lane<<','<<a.detail<<','<<a.urgent<<'\n';
        }
        if(i==1440 || i==10080 || i==43200){
            std::vector<uint8_t> saved;
            if(!encodeSimulationSnapshot(sim.captureSnapshot(),saved,&err)
               || saved!=bytes(dir+"native-d"+std::to_string(i/1440)+".bin"))
                throw std::runtime_error("checkpoint mismatch "+std::to_string(i));
        }
    }
    if(!out) throw std::runtime_error("trace write failed");
}
'''


def instrument(src):
    def replace(old, new):
        nonlocal src
        if src.count(old) != 1:
            raise ValueError("review changed Core branch: " + old)
        src = src.replace(old, new)

    # Capture why the planner chose idle, before it is flattened into five ticks.
    anchor = "if(chosen==r.lastGoal)"
    replace(anchor, '''if(p18::parent(c.id))
        p18::idle[c.id]=world_.minute<r.penaltyUntilMinute ? "Backoff" :
            hasUrgentPhysicalNeed ? "UrgentIdle" : "ChosenIdle";
    ''' + anchor)
    anchor = "if(r.repeatCount>=5 && !urgentChosen){"
    replace(anchor, anchor + '''
        if(p18::parent(c.id)) p18::idle[c.id]="RepeatBreak";''')
    anchor = "void Simulation::step(){"
    head, src = src.split(anchor)
    mark = "const auto predator=observeResidentPredatorThreat(world_,r.pos);"
    replace(mark, '''p18::Minute scratch;
        auto& audit=p18::parent(c.id)?p18::sample[c.id]:scratch;
        audit.urgent=std::max({c.needs.hunger,c.needs.thirst,c.needs.sleep,
            c.needs.bladder,c.needs.hygiene})>=ruleset_.utilityAI.urgentThreshold;
        ''' + mark)
    mark = 'endGatherProspect(c,r,"prospect-predator");'
    replace(mark, 'audit.lane="Escape"; '+mark)
    replace("if(r.gatherProspect.active()&&advanceGatherProspect(c,r))continue;",
            'if(r.gatherProspect.active()&&advanceGatherProspect(c,r)){audit.lane="Prospect";continue;}')
    context = '''
            switch(r.pendingContext.kind){
                case ContextActionKind::Parenting: audit.lane="Care";break;
                case ContextActionKind::Social: audit.lane="Social";break;
                case ContextActionKind::KnowledgeTeaching: audit.lane="Teaching";break;
                case ContextActionKind::Civilization: audit.lane="Work";
                    audit.detail=std::string(civilizationIntentName(r.pendingContext.civilization.intent))+":"+materialName(r.pendingContext.civilization.material);break;
                case ContextActionKind::Trade: audit.lane="Trade";break;
                default: throw std::runtime_error("unexpected context");
            }'''
    mark = 'if(r.pendingContext.active()){\n            if(!world_.externalPhysicalExecution)'
    replace(mark, 'if(r.pendingContext.active()){'+context+'\n            if(!world_.externalPhysicalExecution)')
    mark = 'advanceAction(c,r,appliedSleepRecovery);'
    replace(mark, '''if(r.actionIndex>=r.plan.size()) audit.lane="PlanEnd";
            else if(r.goal==Goal::Idle){
                audit.lane=p18::parent(c.id)?p18::idle[c.id]:"Other";
                if(audit.lane=="ChosenIdle" && (audit.urgent || r.dependentEscort.active()
                    || r.tradeJourney.active || r.suspendedGather.active()
                    || world_.minute<r.penaltyUntilMinute)) audit.lane="ConstrainedIdle";
            }else{
                audit.lane=goalName(r.goal);
                audit.detail=std::to_string(int(r.plan[r.actionIndex].type));
            }
            '''+mark)
    mark = "&& sameGridPos(deferredVision.position,r.pos);"
    replace(mark, mark+'''
        }else if(r.pendingContext.active()){'''+context+'''
            audit.detail="Issued:"+audit.detail;
        }else{
            audit.lane=world_.minute<r.penaltyUntilMinute ? "BackoffWait" :
                r.tradeJourney.active ? "JourneyWait" :
                world_.minute%5 ? "CadenceWait" : "PlanAttempt";
        ''')
    return head+anchor+src+DRIVER

def generate(root, out):
    src = root / 'src'
    ctx = (src / 'ContextActionRuntime.cpp').read_text()
    mark = 'runtime.plan={{ActionType::Idle,0,5}};'
    if ctx.count(mark) != 1:
        raise ValueError('review context idle')
    (out / 'Observer.h').write_text(PREFIX)
    (out / 'ContextActionRuntime.cpp').write_text(ctx.replace(mark, mark + """
    if(p18::parent(actor.id)) p18::idle[actor.id]="ContextPause";"""))
    (out / 'Simulation.cpp').write_text(instrument((src / 'Simulation.cpp').read_text()))


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def summarize(trace, baseline):
    # Reproduce the earlier unclassified set from the observed outcomes.
    signals = ('sleepRecovery deltaCells feedPaid careOther gatherQty teachingAdvanced '
               'teachingFailure tradeSettled socialActorEvents socialReceiverEvents '
               'foodNeedReliefWithDebit waterNeedReliefWithDebit waterNeedReliefNoCarryDebit').split()
    physical = {'Drink', 'Eat', 'Sleep', 'Wash', 'UseToilet', 'Escape'}
    pauses = {'ContextPause', 'CadenceWait', 'BackoffWait', 'JourneyWait', 'PlanAttempt',
              'PlanEnd', 'RepeatBreak', 'Backoff', 'UrgentIdle', 'ConstrainedIdle'}
    counts = {i: {k: Counter() for k in ('budget','branch','formerlyUnknown','overlays','work')}
              for i in (1, 3)}
    report = {}
    with trace.open() as f, baseline.open() as ref:
        pairs = zip(csv.DictReader(f), csv.DictReader(ref), strict=True)
        size = 0
        for size, (r, b) in enumerate(pairs, 1):
            minute = (size + 1) // 2
            actor = 1 if size % 2 else 3
            for row in (r, b):
                require((int(row['minute']), int(row['actor'])) == (806220 + minute, actor),
                        'missing, swapped or duplicate minute')
            c = counts[actor]
            lane = r['lane']
            bucket = lane
            if lane in physical:
                bucket = 'SelfMaintenance'
            elif lane in pauses:
                bucket = 'Wait'
            elif lane == 'Work':
                purpose = r['detail'].removeprefix('Issued:')
                c['work'][purpose] += 1
                if purpose in ('Gather:Water','Gather:PlantFood'):
                    bucket = 'Provision'
            else:
                require(lane in {'Social','Teaching','Trade','ChosenIdle','Care','Prospect'},
                        'unsupported execution branch: ' + lane)
            c['budget'][bucket] += 1
            c['branch'][lane] += 1
            if not any(int(b[key]) for key in signals):
                c['formerlyUnknown'][lane] += 1
            o = c['overlays']
            moving = int(b['deltaCells']) > 0
            o['moved'] += moving
            o['sleepRecovered'] += int(b['sleepRecovery']) > 0
            o['careMovement'] += lane == 'Care' and moving
            o['careOutcomes'] += int(b['feedPaid']) + int(b['careOther'])
            o['teachingAdvanced'] += int(b['teachingAdvanced'])
            o['teachingFailure'] += int(b['teachingFailure'])
            o['socialEvents'] += int(b['socialActorEvents']) + int(b['socialReceiverEvents'])
            o['urgentWait'] += bucket == 'Wait' and r['urgent'] == '1'
            o['urgentCare'] += lane == 'Care' and r['urgent'] == '1'
            o['urgentSelf'] += bucket == 'SelfMaintenance' and r['urgent'] == '1'
            o['riskFreeIdle'] += lane == 'ChosenIdle' and not any(
                int(b[k]) for k in ('beforeCritical','childH97','childT97'))
            if minute in (1440, 10080, 43200):
                require(sum(c['budget'].values()) == minute, 'time imbalance')
                report[f'{minute//1440}d-{actor}'] = {k: dict(v) for k,v in c.items()}
        require(size == 86400, 'incomplete trace')
    for actor, total in [(1,21591),(3,20915)]:
        require(sum(counts[actor]['formerlyUnknown'].values()) == total, 'baseline drift')
    return report


def main(root, inputs, out):
    out.mkdir(parents=True, exist_ok=True)
    require(not any(out.iterdir()), 'use an empty output directory')
    generate(root, out)
    sources = ['ResidentMind','CognitiveCausalJournal','ResidentProductionPlan',
               'CivilizationKnowledgeTransmission','SocietyEconomy','SimulationSnapshot',
               'SimulationSnapshotCodec']
    files = [out/'Simulation.cpp', out/'ContextActionRuntime.cpp']
    files.extend(root/'src'/(name+'.cpp') for name in sources)
    subprocess.run(['g++','-O0','-std=c++17','-UNDEBUG','-ffp-contract=off',
                    '-I',root/'include','-I',root/'src','-include',out/'Observer.h',
                    *files,'-o',out/'probe'], check=True)
    trace = out/'trace.csv'
    subprocess.run([out/'probe', inputs, trace], check=True)
    result = summarize(trace, inputs/'times.csv')
    result['sha256'] = {f.name: digest(f) for f in [trace, inputs/'start.bin', inputs/'times.csv',
                         *(inputs/f'native-d{d}.bin' for d in (1,7,30))]}
    (out/'result.json').write_text(json.dumps(result, indent=2, sort_keys=True)+'\n')


if __name__ == '__main__':
    main(*(Path(p).resolve() for p in sys.argv[1:]))

