#include <cassert>
#include <iostream>
#include <limits>
#include "lifelens/ArtifactInvention.h"
#include "lifelens/ArtifactObservation.h"
#include "lifelens/ArtifactSnapshotCodec.h"
#include "lifelens/ToolEffectiveness.h"

using namespace lifelens;

static Character artisan(CharacterId id) {
    Character c;
    c.id=id;
    c.alive=true;
    c.lifeStage=LifeStage::Adult;
    c.civilization.character=id;
    c.civilization.craftingSkill=.9;
    c.personality.curiosity=.1; // No independent broad search.
    c.personality.openness=.9;
    c.needs={.05,.05,.05,.05,.05};
    return c;
}

static void supply(Character& actor,const ArtifactDesign& design) {
    for(const auto& part:design.parts)
        actor.civilization.inventory.add({ItemKind::RawMaterial,part.material,part.size,.6,1});
}

// Controlled physical use, through the same selection and wear as Gather.
static double dig(Character& actor,int minute) {
    GatherToolUseProfile tool;
    assert(consumeGatherToolUse(actor.civilization.inventory,MaterialKind::Clay,&tool));
    assert(tool.used && tool.artifactId);
    rememberArtifactUse(actor,tool.artifactId,minute,1,tool.broken);
    return tool.quantityMultiplier;
}

static void requireRefinementChain(WorldSeed seed) {
    World world(seed);
    world.characters={artisan(1),artisan(2),artisan(3)};
    world.minute=480;
    ArtifactDesign design{{{MaterialKind::Stone,ArtifactShape::Point,ArtifactJoint::Integral,1},
        {MaterialKind::Wood,ArtifactShape::Rod,ArtifactJoint::Bound,1},
        {MaterialKind::Fiber,ArtifactShape::Cord,ArtifactJoint::Bound,1}}};
    auto& first=world.characters.front();
    first.civilization.inventory.artifacts.push_back({100,first.id,480,design,measureArtifact(design).durability});
    double effect=dig(first,world.minute);
    for(int i=1;i<=2;++i){
        auto& teacher=world.characters[i-1];
        auto& learner=world.characters[i];
        const auto held=teacher.civilization.inventory.artifacts.back().id;
        const auto original=artifactDesignId(design);
        supply(learner,design);
        assert(demonstrateArtifact(teacher,learner,world.minute+=60,.9,held));
        assert(!proposeArtifact(learner));
        assert(demonstrateArtifact(teacher,learner,world.minute+=60,.9,held));
        const auto copy=proposeArtifact(learner);
        assert(copy && artifactDesignId(copy->design)==original);
        world.minute+=60;
        assert(executeArtifactTrial(world,learner,original).success);

        auto next=design;
        ++next.parts[1].size;
        const auto variant=artifactDesignId(next);
        auto& inventory=learner.civilization.inventory;
        auto& learning=learner.civilization.invention;
        // Possessing a copy without personal use does not teach a variant.
        auto unused=learner;
        unused.civilization.inventory.artifacts.clear();
        supply(unused,next);
        const auto unpracticed=proposeArtifact(unused);
        assert(unpracticed && artifactDesignId(unpracticed->design)==original);
        for(int n=0;n<40 && inventory.artifacts.front().durability>.02;++n)
            dig(learner,++world.minute);
        assert(inventory.artifacts.front().durability<=.02);
        assert(!proposeArtifact(learner)); // No inputs.
        supply(learner,next);
        const auto hypothesis=proposeArtifact(learner);
        assert(hypothesis && artifactDesignId(hypothesis->design)==variant);
        assert(!learning.find(variant));
        assert(measureArtifact(next).work>measureArtifact(design).work);
        world.minute+=60;
        assert(!executeArtifactTrial(world,learner,original).attempted);
        assert(executeArtifactTrial(world,learner,variant).success);
        assert(learning.ledger.back().rawUnits==artifactRawCost(next));
        assert(learning.ledger.back().work==measureArtifact(next).work);
        for(const auto& part:next.parts)assert(!inventory.count(ItemKind::RawMaterial,part.material));
        const auto gain=dig(learner,++world.minute);
        assert(gain>effect);
        assert(learning.find(original)->source==teacher.id);
        assert(learning.find(variant)->origin==learner.id);
        assert(!teacher.civilization.invention.find(variant));
        std::cout<<"learner="<<learner.id<<" parent="<<original<<" variant="<<variant
            <<" inputs="<<artifactRawCost(next)<<" multiplier="<<effect<<"->"<<gain<<'\n';
        effect=gain;
        design=next;
    }
    int offers=0;
    offerPracticedRefinements(*world.characters.back().civilization.invention.find(artifactDesignId(design)),
        [&](const ArtifactDesign&){++offers;});
    assert(!offers);
}

static void requirePaidVesselVariation() {
    // A demonstrated clay bowl carries one whole unit. A larger one can
    // carry two. A larger hide bowl still carries just one.
    const ArtifactDesign clay{{{MaterialKind::Clay,ArtifactShape::Bowl,ArtifactJoint::Integral,2}}};
    auto larger=clay;
    larger.parts.front().size=3;
    auto resident=artisan(1);
    auto* known=rememberArtifactDesign(resident,clay,480,2,2,ArtifactKnowledgeSource::Demonstration);
    known->demonstrations=2;
    auto bowl=PhysicalArtifact{10,2,480,clay,measureArtifact(clay).durability};
    resident.civilization.inventory.artifacts.push_back(bowl);
    GatherToolUseProfile use;
    assert(consumeGatherToolUse(resident.civilization.inventory,MaterialKind::Water,&use));
    rememberArtifactUse(resident,use.artifactId,550,1,false);
    auto hide=*known;
    hide.design.parts.front().material=MaterialKind::Hide;
    offerPracticedRefinements(hide,[](const ArtifactDesign&){assert(false);});
    supply(resident,clay);
    assert(!proposeArtifact(resident));
    resident.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Clay,1,.6,1});
    const auto proposal=proposeArtifact(resident);
    const auto id=artifactDesignId(larger);
    assert(proposal && artifactDesignId(proposal->design)==id);
    auto urgent=resident;
    urgent.needs.thirst=.9;
    assert(!proposeArtifact(urgent));
    int failures=0,successes=0;
    for(int seed=1;seed<=20;++seed){
        World w(seed);
        w.characters={resident,artisan(2)};
        w.minute=600;
        auto& actor=w.characters.front();
        const auto attempt=executeArtifactTrial(w,actor,id);
        assert(attempt.attempted);
        const auto& stock=actor.civilization.inventory;
        assert(stock.count(ItemKind::RawMaterial,MaterialKind::Clay)==0);
        assert(stock.artifacts.size()==(attempt.success?2:1));
        assert(simpleContainerCount(stock)==(attempt.success?3:1));
        assert(actor.civilization.invention.find(id)->reproducible()==attempt.success);
        assert(!executeArtifactTrial(w,actor,id).attempted);
        if(attempt.success)++successes;else ++failures;
    }
    assert(failures && successes);
    std::cout<<"vessel trials="<<successes+failures<<" successes="<<successes<<" failures="<<failures<<'\n';
}

static void requirePrototypeBudget() {
    auto c=artisan(1);
    c.personality.curiosity=.9;
    c.personality.riskTolerance=.1;
    auto& stock=c.civilization.inventory;
    stock.add({ItemKind::RawMaterial,MaterialKind::Clay,3,.6,1});
    // Reducing three inputs to two would leave just one, not a retry.
    const auto single=proposeArtifact(c);
    assert(single && artifactRawCost(single->design)==3);
    stock.add({ItemKind::RawMaterial,MaterialKind::Clay,1,.6,1});
    const auto small=proposeArtifact(c);
    assert(small && artifactRawCost(small->design)==2);
    assert(stock.count(ItemKind::RawMaterial,MaterialKind::Clay)==4);
    int retried=0;
    for(int seed=1;seed<=20;++seed){
        World w(seed);
        w.characters={c};
        auto& actor=w.characters.front();
        w.minute=480;
        const auto prototype=artifactDesignId(small->design);
        const auto first=executeArtifactTrial(w,actor,prototype);
        assert(first.attempted);
        assert(actor.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Clay)==2);
        if(first.success)continue;
        assert(!executeArtifactTrial(w,actor,prototype).attempted);
        w.minute+=60;
        assert(executeArtifactTrial(w,actor,prototype).attempted);
        assert(!actor.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Clay));
        ++retried;
    }
    assert(retried>0);
    std::cout<<"paid retries after first prototype failure="<<retried<<'\n';
    auto bold=c;
    bold.personality.riskTolerance=.95;
    const auto full=proposeArtifact(bold);
    assert(full && artifactRawCost(full->design)==3);
    stock.add({ItemKind::RawMaterial,MaterialKind::Clay,2,.6,1});
    const auto large=proposeArtifact(c);
    assert(large && artifactRawCost(large->design)==3);
    assert(stock.remove(ItemKind::RawMaterial,MaterialKind::Clay,2));
    auto* taught=rememberArtifactDesign(c,large->design,480,2,2,ArtifactKnowledgeSource::Demonstration);
    taught->demonstrations=2;
    const auto informed=proposeArtifact(c);
    assert(informed && artifactDesignId(informed->design)==artifactDesignId(large->design));
}

static void requireArtifactCultureUseSaturation() {
    const ArtifactDesign design{{{MaterialKind::Stone,ArtifactShape::Point,ArtifactJoint::Integral,1},
        {MaterialKind::Wood,ArtifactShape::Rod,ArtifactJoint::Bound,1},
        {MaterialKind::Fiber,ArtifactShape::Cord,ArtifactJoint::Bound,1}}};
    World world(7);
    world.minute=700;
    auto c=artisan(1);
    for(std::uint64_t i=0;i<22;++i){
        PhysicalArtifact a;
        a.id=100+i;a.creator=1;a.createdMinute=480;a.design=design;
        a.durability=measureArtifact(design).durability;
        a.uses=100000000; // Valid stored artifact boundary in ArtifactSnapshotCodec.
        c.civilization.inventory.artifacts.push_back(a);
    }
    world.characters={c};
    assert(validArtifactWorld(world));
    const auto cultures=observeArtifactCultures(world);
    assert(cultures.size()==1);
    assert(cultures.front().uses==std::numeric_limits<int>::max());
    assert(cultures.front().workingArtifacts==22);
    std::cout<<"artifact culture uses saturate="<<cultures.front().uses<<'\n';
}

int main() {
    requirePrototypeBudget();
    requirePaidVesselVariation();
    requireRefinementChain(2);
    requireArtifactCultureUseSaturation();
}
