#include <cassert>
#include <climits>
#include <cstdint>
#include <limits>
#include <optional>

#include "lifelens/ContextAction.h"
#include "lifelens/SocialCognition.h"
#include "lifelens/SocialUtility.h"
#include "lifelens/ResidentCivilizationOutcomeLearning.h"

using namespace lifelens;

static SmartObject makeFridge()
{
    SmartObject fridge;
    fridge.id = 100;
    fridge.kind = ObjectKind::Fridge;
    fridge.pos = {1, 1};
    fridge.effectPerTick.hunger = -0.08;
    fridge.useDurationTicks = 8;
    return fridge;
}

int main()
{
    // Strong positive relationship should create an Approach decision when physical needs are calm.
    World friendlyWorld(42);
    friendlyWorld.minute = 10 * 60;

    Character self;
    self.id = 1;
    self.name = "Self";
    self.personality.sociability = 0.90;
    self.personality.curiosity = 0.75;
    self.personality.introversion = 0.10;

    Character friendCharacter;
    friendCharacter.id = 2;
    friendCharacter.name = "Friend";

    friendlyWorld.characters = {self, friendCharacter};

    RelationshipBook friendlyRelationships;
    Relationship& friendRelation = friendlyRelationships.getOrCreate(1, 2);
    friendRelation.affection = 0.82;
    friendRelation.trust = 0.86;
    friendRelation.respect = 0.72;
    friendRelation.comfort = 0.84;
    friendRelation.familiarity = 0.90;

    SocialUtilityDecision friendlySocial = chooseSocialUtilityDecision(
        friendlyWorld,
        friendlyWorld.characters[0],
        friendlyRelationships);

    assert(friendlySocial.intent == SocialIntent::Approach);
    assert(friendlySocial.target == 2);
    assert(friendlySocial.utility > 0.18);

    UnifiedUtilityDecision friendlyUnified = chooseUnifiedUtilityDecision(
        friendlyWorld,
        friendlyWorld.characters[0],
        friendlyRelationships);
    assert(friendlyUnified.kind == UnifiedDecisionKind::Social);
    assert(friendlyUnified.social.intent == SocialIntent::Approach);

    const UnifiedUtilityDecision friendlyPhysicalSocial=
        choosePhysicalSocialUtilityDecision(
            friendlyWorld,
            friendlyWorld.characters[0],
            friendlyRelationships);
    assert(friendlyPhysicalSocial.kind==friendlyUnified.kind);
    assert(friendlyPhysicalSocial.social.intent==friendlyUnified.social.intent);
    assert(friendlyPhysicalSocial.social.target==friendlyUnified.social.target);
    assert(friendlyPhysicalSocial.physicalGoal==friendlyUnified.physicalGoal);
    assert(friendlyPhysicalSocial.utility==friendlyUnified.utility);

    // Urgent physical needs still override ordinary social desire.
    friendlyWorld.objects.push_back(makeFridge());
    friendlyWorld.characters[0].civilization.inventory.add({
        ItemKind::RawMaterial, MaterialKind::PlantFood, 1, 0.5, 1.0});
    friendlyWorld.characters[0].needs.hunger = 0.98;
    UnifiedUtilityDecision hungryDecision = chooseUnifiedUtilityDecision(
        friendlyWorld,
        friendlyWorld.characters[0],
        friendlyRelationships);
    assert(hungryDecision.kind == UnifiedDecisionKind::Physical);
    assert(hungryDecision.physicalGoal == Goal::Eat);
    friendlyWorld.characters[0].needs.hunger = 0.0;

    // Critical hunger is settlement-local: remote storage must not create
    // an impossible retrieve trip, and known natural food chooses the nearest
    // real node rather than global insertion order.
    World survivalWorld(991122);
    survivalWorld.resourceNodes.clear();
    survivalWorld.storageSites.clear();
    survivalWorld.generatedNaturalChunks.clear();

    Character survivalSelf;
    survivalSelf.id = 11;
    survivalSelf.civilization.character = survivalSelf.id;
    survivalSelf.needs = {1.0, 0.10, 0.10, 0.10, 0.10};
    const GridPos survivalPos{0, 0};

    StorageSite remoteFood;
    remoteFood.id = 701;
    remoteFood.pos = {SettlementServiceRadiusGrid + 20, 0};
    remoteFood.inventory.add({
        ItemKind::RawMaterial, MaterialKind::PlantFood, 2, 0.5, 1.0});
    survivalWorld.storageSites.push_back(remoteFood);

    ResourceNode fartherFood;
    fartherFood.id = 801;
    fartherFood.material = MaterialKind::PlantFood;
    fartherFood.quantity = 4;
    fartherFood.maxQuantity = 4;
    fartherFood.pos = {WorldChunkSpanGridCells * 2, 0};
    survivalWorld.resourceNodes.push_back(fartherFood);

    ResourceNode nearerFood;
    nearerFood.id = 802;
    nearerFood.material = MaterialKind::PlantFood;
    nearerFood.quantity = 4;
    nearerFood.maxQuantity = 4;
    nearerFood.pos = {2, 0};
    survivalWorld.resourceNodes.push_back(nearerFood);

    CivilizationUtilityDecision localGather =
        urgentSurvivalProvisionDecisionAtPosition(
            survivalWorld, survivalSelf, survivalPos);
    assert(localGather.intent == CivilizationIntent::Gather);
    assert(localGather.resourceNode == nearerFood.id);
    assert(localGather.storage == 0);

    // Equal coarse distance need not mean equal walking cost. A real
    // remembered harvest can only bias the existing two-step detour band.
    {
        World routes(874213954,0,4);
        routes.minute=480;
        routes.generatedNaturalChunks.clear();
        routes.facilities.clear();
        routes.storageSites.clear();
        routes.wildlifeEnabled=false;
        const auto chunk=chunkOriginGrid(routes.initialStartRegion().region.coord);
        GridPos start{};
        bool found=false;
        for(int y=2;y<22 &&!found;++y) for(int x=2;x<22 &&!found;++x){
            GridPos from{chunk.x+x,chunk.y+y};
            bool dry=true;
            for(const GridPos where:{from,GridPos{from.x+4,from.y},
                GridPos{from.x+4,from.y+2},GridPos{from.x+4,from.y+4}}){
                dry&=coreGroundTraversable(routes,where);
            }
            if(!dry) continue;
            {
                std::vector<GridPos> baseRoute, shortRoute, diagonalRoute;
                if(buildCoreGroundRoute(routes,from,{from.x+4,from.y},1,baseRoute)
                   &&buildCoreGroundRoute(routes,from,{from.x+4,from.y+2},1,shortRoute)
                   &&buildCoreGroundRoute(routes,from,{from.x+4,from.y+4},1,diagonalRoute)
                   &&shortRoute.size()<=baseRoute.size()+2
                   &&diagonalRoute.size()>baseRoute.size()+2){
                    start=from;found=true;
                }
            }
        }
        assert(found);

        for(const int offset:{2,4}){
            World trial=routes;
            trial.resourceNodes={{901,MaterialKind::PlantFood,12,12,false,0,{start.x+4,start.y}},
                {902,MaterialKind::PlantFood,12,12,false,0,{start.x+4,start.y+offset}}};
            trial.characters={survivalSelf};
            auto& resident=trial.characters.front();
            resident.needs={0.95,0.05,0.05,0.05,0.05};
            const auto baseline=urgentSurvivalProvisionDecisionAtPosition(trial,resident,start);
            assert(baseline.intent==CivilizationIntent::Gather &&baseline.resourceNode==901);

            // Make the same real food extraction whose outcome feeds native
            // memory. Carry no food into the next urgent decision boundary.
            auto learned=baseline;
            learned.resourceNode=902;
            GridPos trainedAt{};
            assert(resolveCivilizationResourceAccessGridPosition(trial,902,trainedAt));
            const auto training=executeCivilizationDecisionAtPosition(
                trial,resident,learned,trainedAt);
            assert(training.executed &&training.success &&training.event.quantity>0);
            rememberCivilizationAttemptOutcome(resident,learned,trial.minute,true,
                ResidentGatherFailureCause::Unknown,training.event.quantity);
            assert(resident.civilization.inventory.remove(
                ItemKind::RawMaterial,MaterialKind::PlantFood,training.event.quantity));
            assert(trial.resourceNodes[1].quantity>0);
            const auto memory=buildResidentResourceOutcomeIndex(resident,trial.minute);
            assert(memory.find(902,"Civilization:Gather:PlantFood").utilityAdjustment>0.0);
            const auto choice=urgentSurvivalProvisionDecisionAtPosition(trial,resident,start);
            assert(choice.intent==CivilizationIntent::Gather);
            if(offset==2) assert(choice.resourceNode==902);
            else assert(choice.resourceNode==901); // longer actual route is not admitted

            GridPos chosenAt{};
            assert(resolveCivilizationResourceAccessGridPosition(trial,choice.resourceNode,chosenAt));
            std::vector<GridPos> route;
            assert(buildCoreGroundRoute(trial,start,chosenAt,1,route));
            const auto fed=executeCivilizationDecisionAtPosition(
                trial,resident,choice,chosenAt);
            assert(fed.executed &&fed.success &&fed.event.quantity>0);
            assert(resident.civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::PlantFood)==fed.event.quantity);
        }
    }


    StorageSite localFood;
    localFood.id = 702;
    localFood.pos = {1, 0};
    localFood.inventory.add({
        ItemKind::RawMaterial, MaterialKind::PlantFood, 2, 0.5, 1.0});
    survivalWorld.storageSites.push_back(localFood);

    CivilizationUtilityDecision localRetrieve =
        urgentSurvivalProvisionDecisionAtPosition(
            survivalWorld, survivalSelf, survivalPos);
    assert(localRetrieve.intent == CivilizationIntent::Retrieve);
    assert(localRetrieve.storage == localFood.id);

    survivalWorld.characters={survivalSelf};
    RelationshipBook survivalRelationships;
    const UnifiedUtilityDecision urgentUnifiedEvenWhenRegularCivilizationDisabled=
        chooseUnifiedUtilityDecisionAtPosition(
            survivalWorld,
            survivalWorld.characters.front(),
            survivalRelationships,
            survivalPos,
            0.18,
            2.0);
    assert(
        urgentUnifiedEvenWhenRegularCivilizationDisabled.kind
        ==UnifiedDecisionKind::Civilization);
    assert(
        urgentUnifiedEvenWhenRegularCivilizationDisabled.civilization.intent
        ==CivilizationIntent::Retrieve);
    assert(
        urgentUnifiedEvenWhenRegularCivilizationDisabled.civilization.storage
        ==localFood.id);

    // Long-run depletion: the ordinary six-chunk frontier may already be
    // fully explored. Critical hunger must keep a survival frontier beyond
    // that envelope, and target resolution must agree with the decision.
    World exhaustedFrontierWorld(991123);
    exhaustedFrontierWorld.resourceNodes.clear();
    exhaustedFrontierWorld.storageSites.clear();
    exhaustedFrontierWorld.generatedNaturalChunks.clear();

    Character exhaustedSelf;
    exhaustedSelf.id=12;
    exhaustedSelf.civilization.character=exhaustedSelf.id;
    exhaustedSelf.needs={1.0,0.10,0.10,1.0,0.10};
    const GridPos exhaustedPos{0,0};
    const ChunkCoord exhaustedCenter=chunkCoordForGrid(exhaustedPos);

    for(int dx=-ResourceExplorationMaxRadiusChunks;
        dx<=ResourceExplorationMaxRadiusChunks;++dx){
        for(int dy=-ResourceExplorationMaxRadiusChunks;
            dy<=ResourceExplorationMaxRadiusChunks;++dy){
            GeneratedNaturalChunk generated;
            generated.coord={exhaustedCenter.x+dx,exhaustedCenter.y+dy};
            exhaustedFrontierWorld.generatedNaturalChunks.push_back(generated);
        }
    }
    std::sort(
        exhaustedFrontierWorld.generatedNaturalChunks.begin(),
        exhaustedFrontierWorld.generatedNaturalChunks.end(),
        [](const GeneratedNaturalChunk& a,const GeneratedNaturalChunk& b){
            return a.coord<b.coord;
        });

    const ResourceExplorationOpportunity ordinaryExhausted=
        chooseResourceExplorationOpportunity(
            exhaustedFrontierWorld,
            exhaustedSelf.id,
            MaterialKind::PlantFood,
            exhaustedPos);
    assert(!ordinaryExhausted.available);

    const CivilizationUtilityDecision criticalFrontier=
        urgentSurvivalProvisionDecisionAtPosition(
            exhaustedFrontierWorld,exhaustedSelf,exhaustedPos);
    assert(criticalFrontier.intent==CivilizationIntent::Explore);
    assert(criticalFrontier.material==MaterialKind::PlantFood);

    GridPos criticalTarget{};
    SanitationSiteId criticalSanitation=0;
    assert(resolveCivilizationContextTarget(
        exhaustedFrontierWorld,
        exhaustedSelf,
        criticalFrontier,
        exhaustedPos,
        criticalTarget,
        criticalSanitation));
    const ChunkCoord criticalChunk=chunkCoordForGrid(criticalTarget);
    assert(std::max(
        std::abs(criticalChunk.x-exhaustedCenter.x),
        std::abs(criticalChunk.y-exhaustedCenter.y))
        >ResourceExplorationMaxRadiusChunks);

    // The same escape path applies to thirst when the world has no known
    // freshwater node: explore for new water instead of falling through to a
    // lower-order physical action.
    exhaustedSelf.needs={0.10,1.0,0.10,1.0,0.10};
    const CivilizationUtilityDecision criticalWaterFrontier=
        urgentSurvivalProvisionDecisionAtPosition(
            exhaustedFrontierWorld,exhaustedSelf,exhaustedPos);
    assert(criticalWaterFrontier.intent==CivilizationIntent::Explore);
    assert(criticalWaterFrontier.material==MaterialKind::Water);

    // Frontier chunks at the signed 32-bit grid edge: chunk origin arithmetic
    // must stay in 64-bit until range-checked. A chunk whose 32-cell span
    // sticks out of the i32 grid (chunk 67108864 or -67108865) has no
    // representable entry point and must be rejected rather than wrapped into
    // the opposite side of the world; valid extreme positions may only pick
    // in-grid chunks with a target inside the chosen chunk.
    {
        World edgeWorld(7);
        edgeWorld.minute=0;
        GridPos edgeTarget{};
        assert(!chooseDryExplorationEntryPoint(
            edgeWorld,ChunkCoord{67108864,0},GridPos{INT_MAX,0},edgeTarget));
        assert(!chooseDryExplorationEntryPoint(
            edgeWorld,ChunkCoord{-67108865,0},GridPos{INT_MIN,0},edgeTarget));
        bool foundTopChunk=false;
        for(int cy=0;cy<80&&!foundTopChunk;++cy){
            if(deriveMacroSurfaceFacts(edgeWorld.genesisIdentity(),
                   ChunkCoord{67108863,cy}).surfaceClass
               ==MacroSurfaceClass::Ocean) continue;
            assert(chooseDryExplorationEntryPoint(
                edgeWorld,ChunkCoord{67108863,cy},GridPos{INT_MAX,0},edgeTarget));
            assert(chunkCoordForGrid(edgeTarget)==(ChunkCoord{67108863,cy}));
            assert(edgeTarget.x>=2147483617 &&edgeTarget.x<=2147483646);
            assert(edgeTarget.y>=1 &&edgeTarget.y<=30);
            foundTopChunk=true;
        }
        assert(foundTopChunk);
        for(const GridPos extreme:{
                GridPos{INT_MAX,INT_MAX},GridPos{INT_MIN,INT_MIN},
                GridPos{INT_MAX,INT_MIN},GridPos{INT_MIN,INT_MAX}}){
            const ResourceExplorationOpportunity opportunity=
                chooseResourceExplorationOpportunity(
                    edgeWorld,5,MaterialKind::PlantFood,extreme);
            if(!opportunity.available) continue;
            const std::int64_t originX=
                static_cast<std::int64_t>(opportunity.chunk.x)*WorldChunkSpanGridCells;
            const std::int64_t originY=
                static_cast<std::int64_t>(opportunity.chunk.y)*WorldChunkSpanGridCells;
            assert(originX>=std::numeric_limits<int>::min()
                &&originX+WorldChunkSpanGridCells-1<=std::numeric_limits<int>::max());
            assert(originY>=std::numeric_limits<int>::min()
                &&originY+WorldChunkSpanGridCells-1<=std::numeric_limits<int>::max());
            assert(chunkCoordForGrid(opportunity.target)==opportunity.chunk);
        }
    }

    // Repeated betrayal should shift the same resident toward avoiding that person.
    friendlyWorld.characters[0].personality.agreeableness = 0.10;
    friendlyWorld.characters[0].personality.empathy = 0.10;
    friendlyWorld.characters[0].personality.patience = 0.10;
    friendlyWorld.characters[0].personality.riskTolerance = 0.10;
    friendlyWorld.characters[0].personality.introversion = 0.75;

    for (int i = 0; i < 4; ++i) {
        SocialEvent betrayal;
        betrayal.actor = 2;
        betrayal.recipient = 1;
        betrayal.type = SocialEventType::Betrayal;
        betrayal.intensity = 1.0;
        betrayal.minute = 700 + i * 10;
        betrayal.where = "home";
        betrayal.source = MemorySource::DirectWitness;
        betrayal.witnessed = true;
        processSocialEvent(friendlyWorld.characters[0], friendlyRelationships, betrayal);
    }
    friendlyWorld.minute = 750;

    SocialUtilityDecision afterBetrayal = chooseSocialUtilityDecision(
        friendlyWorld,
        friendlyWorld.characters[0],
        friendlyRelationships);
    assert(afterBetrayal.target == 2);
    assert(afterBetrayal.intent == SocialIntent::Avoid);
    assert(scoreAvoidIntent(
        friendlyWorld,
        friendlyWorld.characters[0],
        2,
        friendlyRelationships) >
        scoreApproachIntent(
            friendlyWorld,
            friendlyWorld.characters[0],
            2,
            friendlyRelationships));

    UnifiedUtilityDecision avoidUnified = chooseUnifiedUtilityDecision(
        friendlyWorld,
        friendlyWorld.characters[0],
        friendlyRelationships);
    assert(avoidUnified.kind == UnifiedDecisionKind::Social);
    assert(avoidUnified.social.intent == SocialIntent::Avoid);

    // A bonded, empathetic character with conflict should prefer repair over avoidance.
    World repairWorld(11);
    Character repairer;
    repairer.id = 10;
    repairer.personality.sociability = 0.55;
    repairer.personality.introversion = 0.35;
    repairer.personality.agreeableness = 0.96;
    repairer.personality.empathy = 0.94;
    repairer.personality.patience = 0.95;
    repairer.personality.riskTolerance = 0.70;

    Character partner;
    partner.id = 11;
    repairWorld.characters = {repairer, partner};

    RelationshipBook repairRelationships;
    Relationship& repairRelation = repairRelationships.getOrCreate(10, 11);
    repairRelation.affection = 0.78;
    repairRelation.trust = 0.66;
    repairRelation.comfort = 0.70;
    repairRelation.familiarity = 0.85;
    repairRelation.conflict = 0.62;
    repairRelation.fear = 0.03;
    repairRelation.grudge = 0.04;

    SocialUtilityDecision repairDecision = chooseSocialUtilityDecision(
        repairWorld,
        repairWorld.characters[0],
        repairRelationships);
    assert(repairDecision.intent == SocialIntent::Repair);
    assert(repairDecision.target == 11);

    // Empathy + visible distress should make Comfort the best social response.
    World comfortWorld(19);
    Character comforter;
    comforter.id = 20;
    comforter.personality.empathy = 0.98;
    comforter.personality.agreeableness = 0.92;
    comforter.personality.sociability = 0.65;

    Character distressed;
    distressed.id = 21;
    distressed.emotion.sadness = 0.92;
    distressed.emotion.grief = 0.74;
    distressed.emotion.refreshSummary();

    comfortWorld.characters = {comforter, distressed};

    RelationshipBook comfortRelationships;
    Relationship& comfortRelation = comfortRelationships.getOrCreate(20, 21);
    comfortRelation.affection = 0.72;
    comfortRelation.trust = 0.70;
    comfortRelation.comfort = 0.68;
    comfortRelation.familiarity = 0.72;

    SocialUtilityDecision comfortDecision = chooseSocialUtilityDecision(
        comfortWorld,
        comfortWorld.characters[0],
        comfortRelationships);
    assert(comfortDecision.intent == SocialIntent::Comfort);
    assert(comfortDecision.target == 21);

    // Social bootstrap: an outgoing, curious resident must be able to
    // initiate first contact even before bond/trust/memory exists. New Game
    // founders begin with only trace familiarity, so Social cannot depend on
    // Teaching or another system accidentally creating the first relationship.
    World outgoingStrangerWorld(22);
    Character outgoing;
    outgoing.id = 28;
    outgoing.needs = {0.0, 0.0, 0.0, 0.0, 0.0};
    outgoing.personality.sociability = 0.90;
    outgoing.personality.curiosity = 0.90;
    outgoing.personality.introversion = 0.10;
    outgoing.personality.agreeableness = 0.75;
    outgoing.personality.empathy = 0.70;
    outgoing.personality.openness = 0.85;
    outgoing.personality.riskTolerance = 0.70;
    outgoing.personality.adaptability = 0.70;
    outgoing.personality.ambition = 0.50;
    outgoing.personality.patience = 0.50;
    outgoing.personality.emotionalStability = 0.60;
    outgoing.personality.impulsiveness = 0.50;

    Character unfamiliar;
    unfamiliar.id = 29;
    unfamiliar.needs = {0.0, 0.0, 0.0, 0.0, 0.0};
    outgoingStrangerWorld.characters = {outgoing, unfamiliar};

    RelationshipBook outgoingRelationships;
    Relationship& traceRelation =
        outgoingRelationships.getOrCreate(outgoing.id, unfamiliar.id);
    traceRelation.familiarity = 0.02;

    const SocialUtilityDecision firstContact =
        chooseSocialUtilityDecision(
            outgoingStrangerWorld,
            outgoingStrangerWorld.characters[0],
            outgoingRelationships);
    assert(firstContact.intent == SocialIntent::Approach);
    assert(firstContact.target == unfamiliar.id);
    assert(firstContact.utility >= 0.18);

    const UnifiedUtilityDecision outgoingDecision =
        chooseUnifiedUtilityDecision(
            outgoingStrangerWorld,
            outgoingStrangerWorld.characters[0],
            outgoingRelationships);
    assert(outgoingDecision.kind == UnifiedDecisionKind::Social);
    assert(outgoingDecision.social.intent == SocialIntent::Approach);

    // Once familiarity has crossed the bootstrap horizon, first-contact drive
    // disappears; ordinary relationship evidence owns the future decision.
    traceRelation.familiarity = SocialFirstContactFamiliarityHorizon + 0.01;
    const TraitProfile outgoingTraits =
        deriveTraitProfile(outgoing.personality, outgoing.genetics);
    const PreferenceProfile outgoingPreferences =
        derivePreferenceProfile(outgoing.personality, outgoing.genetics);
    assert(firstContactInitiative(
        &traceRelation, outgoingTraits, outgoingPreferences) == 0.0);

    // A neutral stranger should not automatically force social interaction.
    World strangerWorld(23);
    Character quiet;
    quiet.id = 30;
    quiet.personality.sociability = 0.20;
    quiet.personality.curiosity = 0.20;
    quiet.personality.introversion = 0.85;
    Character stranger;
    stranger.id = 31;
    strangerWorld.characters = {quiet, stranger};
    RelationshipBook strangerRelationships;

    UnifiedUtilityDecision strangerDecision = chooseUnifiedUtilityDecision(
        strangerWorld,
        strangerWorld.characters[0],
        strangerRelationships);
    assert(strangerDecision.kind == UnifiedDecisionKind::Physical);
    assert(strangerDecision.physicalGoal == Goal::Idle);
    const UnifiedUtilityDecision strangerPhysicalSocial=
        choosePhysicalSocialUtilityDecision(
            strangerWorld,
            strangerWorld.characters[0],
            strangerRelationships);
    assert(strangerPhysicalSocial.kind==strangerDecision.kind);
    assert(strangerPhysicalSocial.physicalGoal==strangerDecision.physicalGoal);
    assert(strangerPhysicalSocial.social.intent==strangerDecision.social.intent);
    assert(strangerPhysicalSocial.utility==strangerDecision.utility);

    // Dead targets must never win over a valid living acquaintance. The
    // old global chooser selected the higher-bond deceased resident and the
    // Simulation would reject that winner only after social scheduling.
    World deceasedTargetWorld(2422);
    Character livingActor=outgoing;
    livingActor.id=801;
    livingActor.alive=true;
    Character deceasedTarget=unfamiliar;
    deceasedTarget.id=802;
    deceasedTarget.alive=false;
    Character reachableLivingTarget=unfamiliar;
    reachableLivingTarget.id=803;
    reachableLivingTarget.alive=true;
    deceasedTargetWorld.characters={
        livingActor,deceasedTarget,reachableLivingTarget
    };
    RelationshipBook deceasedTargetRelationships;
    Relationship& unavailableBond=
        deceasedTargetRelationships.getOrCreate(801,802);
    unavailableBond.affection=0.99;
    unavailableBond.trust=0.99;
    unavailableBond.comfort=0.99;
    unavailableBond.familiarity=0.99;
    Relationship& validBond=
        deceasedTargetRelationships.getOrCreate(801,803);
    validBond.affection=0.65;
    validBond.trust=0.65;
    validBond.comfort=0.65;
    validBond.familiarity=0.65;

    const auto livingChoice=chooseSocialUtilityDecision(
        deceasedTargetWorld,deceasedTargetWorld.characters[0],
        deceasedTargetRelationships);
    assert(livingChoice.intent==SocialIntent::Approach);
    assert(livingChoice.target==803);
    assert(livingChoice.utility>0.18);

    deceasedTargetWorld.characters[2].alive=false;
    const auto allTargetsDead=chooseSocialUtilityDecision(
        deceasedTargetWorld,deceasedTargetWorld.characters[0],
        deceasedTargetRelationships);
    assert(allTargetsDead.intent==SocialIntent::None);
    assert(allTargetsDead.target==0);
    deceasedTargetWorld.characters[2].alive=true;
    deceasedTargetWorld.characters[0].alive=false;
    assert(chooseSocialUtilityDecision(
        deceasedTargetWorld,deceasedTargetWorld.characters[0],
        deceasedTargetRelationships).intent==SocialIntent::None);

    return 0;
}
