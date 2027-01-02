#include <cmath>
#include <cstring>
#include <iostream>
#include <limits>
#include <sstream>
#include <string>
#include <vector>

#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return false; \
    } \
} while(false)

static bool sameMemory(const MemoryRecord& a,const MemoryRecord& b)
{
    return a.who==b.who && a.sourceCharacter==b.sourceCharacter && a.what==b.what && a.where==b.where &&
        a.minute==b.minute && a.emotionValence==b.emotionValence && a.emotionIntensity==b.emotionIntensity &&
        a.importance==b.importance && a.confidence==b.confidence && a.witnessed==b.witnessed &&
        a.source==b.source && a.decayPerDay==b.decayPerDay && a.tags==b.tags;
}

static bool sameBelief(const BeliefRecord& a,const BeliefRecord& b)
{
    return a.subject==b.subject && a.proposition==b.proposition && a.stance==b.stance &&
        a.confidence==b.confidence && a.supportWeight==b.supportWeight &&
        a.contradictionWeight==b.contradictionWeight && a.supportCount==b.supportCount &&
        a.contradictionCount==b.contradictionCount && a.lastUpdatedMinute==b.lastUpdatedMinute;
}

static bool sameCharacter(const Character& a,const Character& b)
{
    if(a.id!=b.id || a.name!=b.name || a.sex!=b.sex) return false;
    if(a.needs.hunger!=b.needs.hunger || a.needs.thirst!=b.needs.thirst || a.needs.sleep!=b.needs.sleep ||
       a.needs.bladder!=b.needs.bladder || a.needs.hygiene!=b.needs.hygiene) return false;
#define P(field) if(a.personality.field!=b.personality.field) return false
    P(introversion); P(conscientiousness); P(openness); P(agreeableness); P(emotionalStability); P(empathy);
    P(impulsiveness); P(riskTolerance); P(ambition); P(patience); P(sociability); P(curiosity); P(orderliness); P(adaptability);
#undef P
#define E(field) if(a.emotion.field!=b.emotion.field) return false
    E(joy); E(sadness); E(anger); E(fear); E(embarrassment); E(pride); E(jealousy); E(affection); E(anxiety); E(relief); E(grief); E(valence); E(arousal);
#undef E
    if(a.memory.entries.size()!=b.memory.entries.size()) return false;
    for(std::size_t i=0;i<a.memory.entries.size();++i) if(!sameMemory(a.memory.entries[i],b.memory.entries[i])) return false;
    if(a.beliefs.beliefs.size()!=b.beliefs.beliefs.size()) return false;
    for(std::size_t i=0;i<a.beliefs.beliefs.size();++i) if(!sameBelief(a.beliefs.beliefs[i],b.beliefs.beliefs[i])) return false;
#define G(field) if(a.genetics.field!=b.genetics.field) return false
    G(faceShape); G(eyePigment); G(hairPigment); G(skinTone); G(heightPotential); G(buildPotential); G(healthPotential); G(learningPotential); G(temperamentSensitivity);
#undef G
#define D(field) if(a.development.field!=b.development.field) return false
    D(attachment); D(confidence); D(stress); D(socialSkill); D(emotionalSecurity); D(disciplineInternalization); D(learningSupport); D(health);
#undef D
#define L(field) if(a.lifeCondition.field!=b.lifeCondition.field) return false
    L(physicalHealth); L(energyCapacity); L(movementCapacity); L(reproductivePotential); L(workCapacity); L(appearanceAgeFactor); L(lifeGoalFamilyFocus); L(familyRoleSalience);
#undef L
    if(a.parentIds!=b.parentIds || a.childrenIds!=b.childrenIds || a.lifeHistory.size()!=b.lifeHistory.size()) return false;
    for(std::size_t i=0;i<a.lifeHistory.size();++i){
        const auto& x=a.lifeHistory[i]; const auto& y=b.lifeHistory[i];
        if(x.type!=y.type || x.minute!=y.minute || x.relatedCharacters!=y.relatedCharacters || x.value!=y.value) return false;
    }
    return a.hasBirthMinute==b.hasBirthMinute && a.birthMinute==b.birthMinute && a.lifeStage==b.lifeStage &&
        a.alive==b.alive && a.deathMinute==b.deathMinute && a.baseMetabolism==b.baseMetabolism &&
        a.baseSleepTendency==b.baseSleepTendency && a.metabolism==b.metabolism && a.sleepTendency==b.sleepTendency;
}

static bool samePendingContext(
    const PendingContextAction& a,
    const PendingContextAction& b)
{
    return a.token==b.token
        && a.kind==b.kind
        && a.issuedMinute==b.issuedMinute
        && a.social.intent==b.social.intent
        && a.social.target==b.social.target
        && a.social.utility==b.social.utility
        && a.civilization.intent==b.civilization.intent
        && a.civilization.utility==b.civilization.utility
        && a.civilization.resourceNode==b.civilization.resourceNode
        && a.civilization.storage==b.civilization.storage
        && a.civilization.experiment==b.civilization.experiment
        && a.civilization.material==b.civilization.material
        && a.civilization.technique==b.civilization.technique
        && a.civilization.item==b.civilization.item
        && a.civilization.quantity==b.civilization.quantity
        && a.civilization.facilityAction==b.civilization.facilityAction
        && a.civilization.facility==b.civilization.facility
        && a.civilization.facilityKind==b.civilization.facilityKind
        && a.civilization.hasFacilityTarget==b.civilization.hasFacilityTarget
        && a.civilization.facilityTargetPos.x==b.civilization.facilityTargetPos.x
        && a.civilization.facilityTargetPos.y==b.civilization.facilityTargetPos.y
        && a.civilization.facilityWork==b.civilization.facilityWork
        && a.parentingTarget==b.parentingTarget
        && a.parentingAction==b.parentingAction
        && a.parentingContext.timeAvailable==b.parentingContext.timeAvailable
        && a.parentingContext.resources==b.parentingContext.resources
        && a.parentingContext.caregiverStress==b.parentingContext.caregiverStress
        && a.parentingContext.warmth==b.parentingContext.warmth
        && a.parentingContext.consistency==b.parentingContext.consistency
        && a.parentingContext.harshness==b.parentingContext.harshness
        && a.parentingContext.foodAvailable==b.parentingContext.foodAvailable
        && a.parentingContext.waterAvailable==b.parentingContext.waterAvailable
        && a.knowledgeTeachingTarget==b.knowledgeTeachingTarget
        && a.knowledgeTeachingTechnique==b.knowledgeTeachingTechnique
        && a.knowledgeTeachingScore==b.knowledgeTeachingScore
        && a.hasSpatialTarget==b.hasSpatialTarget
        && a.targetPos.x==b.targetPos.x
        && a.targetPos.y==b.targetPos.y
        && a.sanitationSiteId==b.sanitationSiteId;
}

static bool sameGridRoute(
    const std::vector<GridPos>& a,
    const std::vector<GridPos>& b)
{
    if(a.size()!=b.size()) return false;
    for(std::size_t i=0;i<a.size();++i){
        if(a[i].x!=b[i].x || a[i].y!=b[i].y) return false;
    }
    return true;
}

static bool sameSnapshot(const SimulationStateSnapshot& a,const SimulationStateSnapshot& b)
{
    CHECK(a.version==b.version);
    CHECK(a.world.minute==b.world.minute && a.world.seed==b.world.seed);
    CHECK(a.nextContextActionToken==b.nextContextActionToken);
    std::ostringstream arng,brng; arng<<a.world.rng; brng<<b.world.rng; CHECK(arng.str()==brng.str());
    CHECK(a.world.characters.size()==b.world.characters.size());
    for(std::size_t i=0;i<a.world.characters.size();++i) CHECK(sameCharacter(a.world.characters[i],b.world.characters[i]));
    CHECK(a.world.objects.size()==b.world.objects.size());
    for(std::size_t i=0;i<a.world.objects.size();++i){
        const auto& x=a.world.objects[i]; const auto& y=b.world.objects[i];
        CHECK(x.id==y.id && x.kind==y.kind && x.pos.x==y.pos.x && x.pos.y==y.pos.y && x.reservedBy==y.reservedBy);
        CHECK(x.effectPerTick.hunger==y.effectPerTick.hunger && x.effectPerTick.thirst==y.effectPerTick.thirst &&
              x.effectPerTick.sleep==y.effectPerTick.sleep && x.effectPerTick.bladder==y.effectPerTick.bladder &&
              x.effectPerTick.hygiene==y.effectPerTick.hygiene && x.useDurationTicks==y.useDurationTicks);
    }
    CHECK(a.relationships.all().size()==b.relationships.all().size());
    for(std::size_t i=0;i<a.relationships.all().size();++i){
        const auto& x=a.relationships.all()[i]; const auto& y=b.relationships.all()[i];
        CHECK(x.from==y.from && x.to==y.to && x.affection==y.affection && x.trust==y.trust && x.respect==y.respect &&
              x.comfort==y.comfort && x.familiarity==y.familiarity && x.attraction==y.attraction &&
              x.romanticInterest==y.romanticInterest && x.sexualAttraction==y.sexualAttraction && x.commitment==y.commitment &&
              x.conflict==y.conflict && x.jealousy==y.jealousy && x.fear==y.fear && x.grudge==y.grudge);
    }
    CHECK(a.genealogy.all().size()==b.genealogy.all().size());
    for(std::size_t i=0;i<a.genealogy.all().size();++i){
        const auto& x=a.genealogy.all()[i]; const auto& y=b.genealogy.all()[i];
        CHECK(x.characterId==y.characterId && x.parents==y.parents && x.children==y.children && x.spouses==y.spouses);
    }
    CHECK(a.romances.all().size()==b.romances.all().size());
    for(std::size_t i=0;i<a.romances.all().size();++i){
        const auto& x=a.romances.all()[i]; const auto& y=b.romances.all()[i];
        CHECK(x.first==y.first && x.second==y.second && x.initiator==y.initiator && x.stage==y.stage &&
              x.startedMinute==y.startedMinute && x.engagedMinute==y.engagedMinute && x.marriedMinute==y.marriedMinute && x.endedMinute==y.endedMinute);
    }
    CHECK(a.households.all().size()==b.households.all().size());
    for(std::size_t i=0;i<a.households.all().size();++i){
        const auto& x=a.households.all()[i]; const auto& y=b.households.all()[i];
        CHECK(x.id==y.id && x.home==y.home && x.resources==y.resources && x.sharedMoney==y.sharedMoney && x.sharedObjects==y.sharedObjects);
        CHECK(x.members.size()==y.members.size());
        for(std::size_t j=0;j<x.members.size();++j){
            const auto& m=x.members[j]; const auto& n=y.members[j];
            CHECK(m.characterId==n.characterId && m.contributionWeight==n.contributionWeight);
            CHECK(m.responsibilities.cooking==n.responsibilities.cooking && m.responsibilities.cleaning==n.responsibilities.cleaning &&
                  m.responsibilities.shopping==n.responsibilities.shopping && m.responsibilities.maintenance==n.responsibilities.maintenance &&
                  m.responsibilities.caregiving==n.responsibilities.caregiving);
        }
    }
    CHECK(a.pregnancies.all().size()==b.pregnancies.all().size());
    for(std::size_t i=0;i<a.pregnancies.all().size();++i){
        const auto& x=a.pregnancies.all()[i]; const auto& y=b.pregnancies.all()[i];
        CHECK(x.gestationalParent==y.gestationalParent && x.geneticPartner==y.geneticPartner && x.conceptionMinute==y.conceptionMinute &&
              x.dueMinute==y.dueMinute && x.lastUpdateMinute==y.lastUpdateMinute && x.stage==y.stage && x.health==y.health &&
              x.fatigue==y.fatigue && x.stress==y.stress && x.nutrition==y.nutrition);
    }
    CHECK(a.births.all().size()==b.births.all().size());
    for(std::size_t i=0;i<a.births.all().size();++i){
        const auto& x=a.births.all()[i]; const auto& y=b.births.all()[i];
        CHECK(x.childId==y.childId && x.parentA==y.parentA && x.parentB==y.parentB && x.birthMinute==y.birthMinute && x.householdId==y.householdId);
    }
    CHECK(a.runtime.size()==b.runtime.size());
    for(const auto& item:a.runtime){
        const auto it=b.runtime.find(item.first); CHECK(it!=b.runtime.end());
        const auto& x=item.second; const auto& y=it->second;
        CHECK(x.goal==y.goal && x.actionIndex==y.actionIndex && x.pos.x==y.pos.x && x.pos.y==y.pos.y && x.announced==y.announced &&
              x.lastGoal==y.lastGoal && x.repeatCount==y.repeatCount && x.consecutiveFailures==y.consecutiveFailures &&
              x.penaltyUntilMinute==y.penaltyUntilMinute && x.socialCooldownUntilMinute==y.socialCooldownUntilMinute &&
              x.socialActive==y.socialActive && x.socialIntent==y.socialIntent && x.socialTarget==y.socialTarget &&
              samePendingContext(x.pendingContext,y.pendingContext) &&
              sameGridRoute(x.navigationRoute,y.navigationRoute) &&
              x.navigationRouteIndex==y.navigationRouteIndex &&
              x.navigationTarget.x==y.navigationTarget.x &&
              x.navigationTarget.y==y.navigationTarget.y &&
              x.navigationArrivalRadius==y.navigationArrivalRadius &&
              x.navigationHasTarget==y.navigationHasTarget &&
              x.navigationArrived==y.navigationArrived &&
              x.navigationRouteFailed==y.navigationRouteFailed &&
              x.plan.size()==y.plan.size());
        for(std::size_t i=0;i<x.plan.size();++i) CHECK(x.plan[i].type==y.plan[i].type && x.plan[i].objectId==y.plan[i].objectId && x.plan[i].remainingTicks==y.plan[i].remainingTicks);
    }
    CHECK(a.logs==b.logs);
    return true;
}

static bool rejectsDuplicateBookRecords()
{
    Simulation sim(777331);
    sim.setupNewGame();
    auto& characters=sim.world().characters;
    CHECK(characters.size()>=4);
    Relationship& first=sim.relationships().getOrCreate(characters[0].id,characters[1].id);
    first.affection=0.81234567891234;
    Relationship& second=sim.relationships().getOrCreate(characters[0].id,characters[2].id);
    second.affection=0.79876543219876;
    GenealogyNode& firstNode=sim.genealogy().getOrCreate(characters[0].id);
    firstNode.parents={characters[1].id};
    firstNode.children.clear(); firstNode.spouses.clear();
    GenealogyNode& secondNode=sim.genealogy().getOrCreate(characters[2].id);
    secondNode.parents={characters[3].id};
    secondNode.children.clear(); secondNode.spouses.clear();

    std::vector<std::uint8_t> bytes;
    std::string error;
    CHECK(encodeSimulationSnapshot(sim.captureSnapshot(),bytes,&error));
    CHECK(error.empty());

    auto findUniqueDouble=[&](double value){
        std::uint8_t pattern[8]; std::memcpy(pattern,&value,sizeof(pattern));
        std::size_t found=bytes.size(),matches=0;
        for(std::size_t i=0;i+sizeof(pattern)<=bytes.size();++i){
            if(std::memcmp(bytes.data()+i,pattern,sizeof(pattern))==0){found=i;matches++;}
        }
        return matches==1 ? found : bytes.size();
    };
    const std::size_t firstAffection=findUniqueDouble(first.affection);
    const std::size_t secondAffection=findUniqueDouble(second.affection);
    CHECK(firstAffection!=bytes.size() && secondAffection!=bytes.size());
    CHECK(firstAffection>=16 && secondAffection>=16);
    const std::size_t relationshipBytes=2*8+13*8;
    std::vector<std::uint8_t> duplicateRelationships=bytes;
    std::memcpy(duplicateRelationships.data()+firstAffection-16,
                bytes.data()+secondAffection-16,relationshipBytes);
    SimulationStateSnapshot rejected;
    error.clear();
    CHECK(!decodeSimulationSnapshot(duplicateRelationships,rejected,&error));
    CHECK(error=="invalid relationship payload");

    auto genealogyPattern=[&](CharacterId id,CharacterId parent){
        std::vector<std::uint8_t> pattern;
        const auto append=[&](const void* data,std::size_t size){
            const auto* value=static_cast<const std::uint8_t*>(data);
            pattern.insert(pattern.end(),value,value+size);
        };
        const std::uint32_t one=1,zero=0;
        append(&id,8); append(&one,4); append(&parent,8); append(&zero,4); append(&zero,4);
        return pattern;
    };
    const auto firstGenealogy=genealogyPattern(characters[0].id,characters[1].id);
    const auto secondGenealogy=genealogyPattern(characters[2].id,characters[3].id);
    auto findUniquePattern=[&](const std::vector<std::uint8_t>& pattern){
        std::size_t found=bytes.size(),matches=0;
        for(std::size_t i=0;i+pattern.size()<=bytes.size();++i){
            if(std::memcmp(bytes.data()+i,pattern.data(),pattern.size())==0){found=i;matches++;}
        }
        return matches==1 ? found : bytes.size();
    };
    const std::size_t firstGenealogyAt=findUniquePattern(firstGenealogy);
    const std::size_t secondGenealogyAt=findUniquePattern(secondGenealogy);
    CHECK(firstGenealogyAt!=bytes.size() && secondGenealogyAt!=bytes.size());
    std::vector<std::uint8_t> duplicateGenealogy=bytes;
    std::memcpy(duplicateGenealogy.data()+firstGenealogyAt,
                bytes.data()+secondGenealogyAt,firstGenealogy.size());
    error.clear();
    CHECK(!decodeSimulationSnapshot(duplicateGenealogy,rejected,&error));
    CHECK(error=="invalid genealogy payload");
    return true;
}

static bool rejectsNonFiniteSnapshotDoubles()
{
    Simulation sim(515151);
    sim.setupNewGame();
    sim.runMinutes(12);
    Character& first=sim.world().characters[0];
    first.needs={0.911234567891,0.82,0.73,0.64,0.55};
    first.personality.curiosity=0.987123456789;
    first.emotion.joy=0.441234567891;
    MemoryRecord memory; memory.who=first.id; memory.sourceCharacter=first.id;
    memory.what="base-nonfinite-probe"; memory.where="home"; memory.minute=sim.world().minute;
    memory.emotionValence=0.421234567891; memory.emotionIntensity=0.771234567891;
    memory.importance=0.911234567899; memory.confidence=0.831234567891;
    memory.witnessed=false; memory.source=MemorySource::ToldByOther;
    memory.decayPerDay=0.015123456789; memory.tags={"probe"};
    first.memory.add(memory);
    BeliefRecord& belief=first.beliefs.getOrCreate(sim.world().characters[1].id,"reliable");
    belief.applyEvidence(true,0.771234567891,sim.world().minute);
    first.genetics.eyePigment=0.123456789123;
    first.development.attachment=0.876123456789;
    first.lifeCondition.lifeGoalFamilyFocus=0.934123456789;
    first.metabolism=0.812345678912;
    Relationship& rel=sim.relationships().getOrCreate(first.id,sim.world().characters[1].id);
    rel.affection=0.811234567891; rel.trust=0.721234567891;

    const double nan=std::numeric_limits<double>::quiet_NaN();
    const double inf=std::numeric_limits<double>::infinity();
    const SimulationStateSnapshot valid=sim.captureSnapshot();
    std::string error;
    std::vector<std::uint8_t> validBytes;
    if(!encodeSimulationSnapshot(valid,validBytes,&error) || validBytes.empty()) return false;
    {
        SimulationStateSnapshot decoded;
        if(!decodeSimulationSnapshot(validBytes,decoded,&error) || !error.empty()) return false;
        Simulation restored(7);
        if(!restored.restoreSnapshot(decoded,&error)) return false;
    }

    // Non-finite doubles in the base snapshot body must be rejected on decode.
    for(int variant=0;variant<12;++variant){
        SimulationStateSnapshot bad=valid;
        const char* name="";
        switch(variant){
            case 0: bad.world.characters[0].needs.hunger=nan; name="needs.hunger NaN"; break;
            case 1: bad.world.characters[0].needs.thirst=inf; name="needs.thirst +Inf"; break;
            case 2: bad.world.characters[0].personality.curiosity=nan; name="personality.curiosity NaN"; break;
            case 3: bad.world.characters[0].emotion.joy=inf; name="emotion.joy +Inf"; break;
            case 4:
                for(auto& m:bad.world.characters[0].memory.entries)
                    if(m.what=="base-nonfinite-probe"){ m.confidence=nan; break; }
                name="memory.confidence NaN"; break;
            case 5:
                for(auto& m:bad.world.characters[0].memory.entries)
                    if(m.what=="base-nonfinite-probe"){ m.decayPerDay=inf; break; }
                name="memory.decayPerDay +Inf"; break;
            case 6:
                for(auto& b:bad.world.characters[0].beliefs.beliefs)
                    if(b.proposition=="reliable"){ b.stance=nan; break; }
                name="belief.stance NaN"; break;
            case 7: bad.world.characters[0].genetics.eyePigment=inf; name="genetics.eyePigment +Inf"; break;
            case 8: bad.world.characters[0].development.attachment=nan; name="development.attachment NaN"; break;
            case 9: bad.world.characters[0].lifeCondition.lifeGoalFamilyFocus=inf; name="lifeCondition.lifeGoalFamilyFocus +Inf"; break;
            case 10: bad.world.characters[0].metabolism=nan; name="character.metabolism NaN"; break;
            case 11: bad.relationships.getOrCreate(first.id,sim.world().characters[1].id).affection=inf; name="relationship.affection +Inf"; break;
        }
        std::vector<std::uint8_t> bytes;
        error.clear();
        if(!encodeSimulationSnapshot(bad,bytes,&error)) continue;
        SimulationStateSnapshot decoded;
        error.clear();
        if(decodeSimulationSnapshot(bytes,decoded,&error) || error.empty()){
            std::cerr<<"non-finite snapshot double accepted: "<<name<<'\n';
            return false;
        }
    }

    // A single double patched in an otherwise valid encoded snapshot is rejected.
    const double hunger=valid.world.characters[0].needs.hunger;
    std::uint8_t pattern[8]; std::memcpy(pattern,&hunger,8);
    std::size_t matches=0,position=0;
    for(std::size_t i=0;i+8<=validBytes.size();++i){
        if(std::memcmp(validBytes.data()+i,pattern,8)==0){ ++matches; position=i; }
    }
    if(matches!=1) return false;
    for(int kind=0;kind<2;++kind){
        const double replacement=kind==0?nan:inf;
        std::uint8_t replacementBits[8]; std::memcpy(replacementBits,&replacement,8);
        std::vector<std::uint8_t> patched=validBytes;
        std::memcpy(patched.data()+position,replacementBits,8);
        SimulationStateSnapshot decoded;
        error.clear();
        if(decodeSimulationSnapshot(patched,decoded,&error) || error.empty()){
            std::cerr<<"patched "<<(kind==0?"NaN":"+Inf")<<" snapshot double accepted\n";
            return false;
        }
    }

    std::cout<<"non-finite legacy snapshot rejection passed\n";
    return true;
}

int main()
{
    Simulation source(424242);
    source.setupNewGame();
    source.runMinutes(37);

    Character& first=source.world().characters[0];
    Character& second=source.world().characters[1];
    Character& third=source.world().characters[2];
    first.needs={0.91,0.82,0.73,0.64,0.55};
    first.personality.curiosity=0.987;
    first.emotion.joy=0.44; first.emotion.grief=0.13; first.emotion.refreshSummary();
    MemoryRecord memory; memory.who=third.id; memory.sourceCharacter=second.id; memory.what="save-load-memory"; memory.where="home";
    memory.minute=source.world().minute-10; memory.emotionValence=0.42; memory.emotionIntensity=0.77; memory.importance=0.91;
    memory.confidence=0.83; memory.witnessed=false; memory.source=MemorySource::ToldByOther; memory.decayPerDay=0.015; memory.tags={"family","test"};
    first.memory.add(memory);
    BeliefRecord& belief=first.beliefs.getOrCreate(third.id,"reliable"); belief.applyEvidence(true,0.77,source.world().minute);
    first.genetics.eyePigment=0.123; first.development.attachment=0.876; first.lifeCondition.lifeGoalFamilyFocus=0.934;
    recordLifeEvent(first.lifeHistory,LifeEventType::HouseholdChanged,source.world().minute,{third.id},77);

    Relationship& rel=source.relationships().getOrCreate(first.id,third.id);
    rel.affection=0.81; rel.trust=0.72; rel.respect=0.63; rel.comfort=0.54; rel.familiarity=0.45; rel.attraction=0.76;
    rel.romanticInterest=0.67; rel.sexualAttraction=0.58; rel.commitment=0.49; rel.conflict=0.14; rel.jealousy=0.23; rel.fear=0.05; rel.grudge=0.09;

    CHECK(source.genealogy().linkSpouses(first.id,third.id));
    CHECK(source.romances().startDating(first.id,third.id,first.id,source.world().minute-200));
    CHECK(source.romances().engage(first.id,third.id,source.world().minute-100));
    CHECK(source.households().create(77,{first.id,third.id},9,1234.5));
    Household* home=source.households().find(77); CHECK(home!=nullptr); home->resources=88.5; home->sharedObjects={9,10}; home->members[0].responsibilities.cooking=0.8;
    PregnancyState* pregnancy=source.pregnancies().start(third.id,first.id,source.world().minute-50); CHECK(pregnancy!=nullptr);
    pregnancy->health=0.93; pregnancy->fatigue=0.31; pregnancy->stress=0.22; pregnancy->nutrition=0.79;
    CHECK(source.births().add(BirthRecord{second.id,first.id,third.id,source.world().minute-500,77}));

    const SimulationStateSnapshot saved=source.captureSnapshot();
    CHECK(saved.version==SimulationSnapshotVersion);
    CHECK(saved.runtime.size()==saved.world.characters.size());

    Simulation restored(999999);
    std::string error;
    CHECK(restored.restoreSnapshot(saved,&error));
    CHECK(error.empty());
    CHECK(sameSnapshot(saved,restored.captureSnapshot()));

    // Bad versions are rejected before mutating the destination.
    Simulation untouched(7); untouched.setupNewGame();
    const SimulationStateSnapshot beforeBad=untouched.captureSnapshot();
    SimulationStateSnapshot bad=saved; bad.version=SimulationSnapshotVersion+1;
    CHECK(!untouched.restoreSnapshot(bad,&error));
    CHECK(!error.empty());
    CHECK(sameSnapshot(beforeBad,untouched.captureSnapshot()));

    if(!rejectsDuplicateBookRecords()) return 1;
    if(!rejectsNonFiniteSnapshotDoubles()) return 1;

    // Exact RNG + runtime restoration must produce the same future, not merely
    // the same immediate observer projection.
    source.runMinutes(10000);
    restored.runMinutes(10000);
    CHECK(sameSnapshot(source.captureSnapshot(),restored.captureSnapshot()));

    std::cout << "core save/load snapshot roundtrip + deterministic continuation passed\n";
    return 0;
}
