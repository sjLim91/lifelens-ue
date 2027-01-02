#include "lifelens/CivilizationSnapshotCodec.h"
#include "lifelens/CivilizationDecision.h"
#include "lifelens/SocialKnowledgeSnapshotCodec.h"
#include "lifelens/NaturalEcologyValidation.h"
#include "lifelens/NaturalEcologyLifecycle.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <algorithm>
#include <cassert>
#include <cmath>
#include <cstdlib>
#include <iostream>
#include <limits>
#include <numeric>
using namespace lifelens;

static void verifyFreshMaterializedWoodFellingMinute()
{
    // Controlled same-minute materialization and real Gather settlement,
    // not a claim about how often residents naturally fell a fresh tree.
    for(const WorldSeed seed:{42ULL,77ULL,874213954ULL}){
        for(const int minute:{480,43210}){
            Simulation setup{seed,0,4};
            setup.setupNewGame();
            auto state=setup.captureSnapshot();
            auto& world=state.world;
            world.minute=minute;
            world.resourceNodes.clear();
            world.clearGeneratedNaturalWorld();
            const auto center=world.establishInitialStartRegion().region.coord;
            world.materializeNaturalChunk(center);
            const auto source=std::find_if(world.resourceNodes.begin(),world.resourceNodes.end(),
                [](const ResourceNode& node){
                    return node.material==MaterialKind::Wood
                        && node.quantity>0 && node.maxQuantity>=8;
                });
            assert(source!=world.resourceNodes.end() && source->ecologyMinute==0);
            const ResourceNodeId sourceId=source->id;
            const int initialStock=source->quantity;
            const int cut=std::min(initialStock,source->maxQuantity/8
                +(source->maxQuantity%8 ? 1 : 0));
            assert(cut>0 && source->trees.empty());
            GridPos contact{};
            assert(resolveCivilizationResourceAccessGridPosition(world,sourceId,contact));
            auto& resident=world.characters.front();
            resident.civilization.inventory=Inventory{};
            resident.civilization.gatheringSkill=0.5;
            state.runtime.at(resident.id).pos=contact;

            CivilizationUtilityDecision decision;
            decision.intent=CivilizationIntent::Gather;
            decision.resourceNode=sourceId;
            decision.quantity=cut;
            decision.material=MaterialKind::Wood;
            const auto findSource=[&](World& current)->ResourceNode& {
                auto it=std::find_if(current.resourceNodes.begin(),current.resourceNodes.end(),
                    [&](const ResourceNode& node){return node.id==sourceId;});
                assert(it!=current.resourceNodes.end());
                return *it;
            };
            const auto encode=[](const Simulation& sim){
                std::vector<std::uint8_t> bytes;
                std::string error;
                assert(encodeSimulationSnapshot(sim.captureSnapshot(),bytes,&error));
                assert(error.empty());
                return bytes;
            };
            Simulation fresh{seed,0,4},sampled{seed,0,4},depleted{seed,0,4},restored{seed,0,4};
            std::string error;
            assert(fresh.restoreSnapshot(state,&error));
            const auto original=encode(fresh);
            const auto remote=executeCivilizationDecisionAtPosition(
                fresh.world(),fresh.world().characters.front(),decision,
                {contact.x+100,contact.y});
            assert(!remote.executed && !remote.success && encode(fresh)==original);

            // Existing no-stock settlement must remain a true no-op,
            // including the previously unobserved ecology timestamp.
            auto empty=state;
            findSource(empty.world).quantity=0;
            assert(depleted.restoreSnapshot(empty,&error));
            const auto emptyBefore=encode(depleted);
            const auto none=executeCivilizationDecisionAtPosition(
                depleted.world(),depleted.world().characters.front(),decision,contact);
            assert(!none.executed && !none.success && encode(depleted)==emptyBefore);

            auto observed=state;
            findSource(observed.world).ecologyMinute=minute;
            assert(sampled.restoreSnapshot(observed,&error));
            for(auto* sim:{&fresh,&sampled}){
                auto& actor=sim->world().characters.front();
                const auto result=executeCivilizationDecisionAtPosition(
                    sim->world(),actor,decision,contact);
                const auto& after=findSource(sim->world());
                assert(result.executed && result.success && result.event.quantity==cut);
                assert(after.id==sourceId && after.quantity==initialStock-cut);
                assert(actor.civilization.inventory.count(
                    ItemKind::RawMaterial,MaterialKind::Wood)==cut);
                assert(!after.trees.empty() && after.trees.front().remainingWood==0);
                std::cout << "committed wood felling seed=" << seed << " minute=" << minute
                    << " felled=" << after.trees.front().felledMinute
                    << " stock=" << initialStock << "->" << after.quantity
                    << " paid=" << cut << std::endl;
                assert(after.ecologyMinute==minute && after.trees.front().felledMinute==minute);
                assert(after.trees.front().bornMinute<minute && after.trees.front().generation==0);
            }
            const auto settled=encode(fresh);
            assert(encode(sampled)==settled);
            SimulationStateSnapshot decoded;
            assert(decodeSimulationSnapshot(settled,decoded,&error));
            assert(restored.restoreSnapshot(decoded,&error));
            assert(encode(restored)==settled);
            fresh.step(); restored.step();
            assert(encode(fresh)==encode(restored));
        }
    }
}

static void verifyNaturalGatherCreditAtomicity()
{
    enum class Arm { Normal, SplitNormal, Full, SplitFull, Remote, Depleted, FullWithTrees };
    const int maximum=std::numeric_limits<int>::max();
    const auto encode=[](const Simulation& sim){
        std::vector<std::uint8_t> bytes;
        std::string error;
        assert(encodeSimulationSnapshot(sim.captureSnapshot(),bytes,&error));
        assert(error.empty());
        return bytes;
    };
    // Real generated resources and actual contact settlement. These are
    // controlled representability boundaries, not natural abundance claims.
    for(const bool v9:{false,true})
        for(const MaterialKind material:{MaterialKind::Wood,MaterialKind::PlantFood})
            for(const Arm arm:{Arm::Normal,Arm::SplitNormal,Arm::Full,Arm::SplitFull,
                               Arm::Remote,Arm::Depleted,Arm::FullWithTrees}){
                if(material!=MaterialKind::Wood && arm==Arm::FullWithTrees) continue;
                Simulation setup{77,0,4};
                setup.setupNewGame();
                auto state=setup.captureSnapshot();
                World& world=state.world;
                assert(world.minute==480);
                world.materializeNaturalChunk({26,27});
                const ResourceNodeId sourceId=material==MaterialKind::Wood
                    ?7648060209743595329ULL:6640777284105544213ULL;
                auto* source=findCivilizationResource(world,sourceId);
                assert(source && source->material==material && source->quantity>0);
                source->ecologyMinute=0;
                assert(source->trees.empty());
                if(arm==Arm::FullWithTrees) source->ensureTrees();
                if(arm==Arm::Depleted) source->quantity=0;
                if(material==MaterialKind::PlantFood && arm!=Arm::Depleted){
                    source->flower01=0.25;
                    source->fruit01=0.125;
                }
                const int stock=source->quantity;
                const auto actorId=world.characters.front().id;
                auto& individual=world.characters.front().civilization;
                individual.inventory=Inventory{};
                individual.gatheringSkill=0.5;
                const bool credit=arm==Arm::Normal || arm==Arm::SplitNormal;
                const bool split=arm==Arm::SplitNormal || arm==Arm::SplitFull;
                const int initial=maximum-(credit?1:0);
                individual.inventory.add({ItemKind::RawMaterial,material,
                    split?initial-2:initial,0.5,1.0});
                if(split) individual.inventory.add({ItemKind::RawMaterial,material,2,0.7,1.0});
                GridPos contact{};
                assert(resolveCivilizationResourceAccessGridPosition(world,sourceId,contact));
                state.runtime.at(actorId).pos=contact;
                if(v9){
                    // The existing guarded v9 reader preserves a separate
                    // pending family-planning token. It is not part of Gather.
                    const auto proposer=world.characters[2].id;
                    const auto target=world.characters[1].id;
                    auto& pending=state.runtime.at(proposer).pendingContext;
                    pending.clear();
                    pending.token=state.nextContextActionToken++;
                    pending.kind=ContextActionKind::Social;
                    pending.issuedMinute=world.minute;
                    pending.social.intent=SocialIntent::FamilyPlanning;
                    pending.social.target=target;
                    pending.social.utility=0.73;
                    pending.hasSpatialTarget=true;
                    pending.targetPos=state.runtime.at(target).pos;
                }
                assert(validNaturalEcology(world));
                Simulation run{77,0,4}, replay{77,0,4};
                std::string error;
                assert(run.restoreSnapshot(state,&error));
                const auto before=encode(run);
                assert(before[8]==(v9?SimulationSnapshotFamilyPlanningFormatVersion
                                     :SimulationSnapshotBinaryFormatVersion));
                SimulationStateSnapshot decoded;
                assert(decodeSimulationSnapshot(before,decoded,&error));
                assert(replay.restoreSnapshot(decoded,&error));
                assert(encode(replay)==before);
                CivilizationUtilityDecision decision{};
                decision.intent=CivilizationIntent::Gather;
                decision.resourceNode=sourceId;
                decision.material=material;
                decision.quantity=1;
                if(arm==Arm::Remote) contact.x+=100;
                auto& actor=run.world().characters.front();
                const auto result=executeCivilizationDecisionAtPosition(
                    run.world(),actor,decision,contact);
                assert(result.executed==credit && result.success==credit);
                assert(result.event.quantity==(credit?1:0));
                const auto* afterSource=findCivilizationResource(run.world(),sourceId);
                assert(afterSource && afterSource->quantity==stock-(credit?1:0));
                assert(actor.civilization.inventory.count(
                    ItemKind::RawMaterial,material)==initial+(credit?1:0));
                assert(actor.civilization.gatheringSkill==(credit?0.5015:0.5));
                const auto after=encode(run);
                if(!credit){
                    // Includes a fresh unmaterialized tree, a materialized
                    // tree, source phenology, the old timestamp and all stock.
                    assert(after==before);
                }else if(material==MaterialKind::Wood){
                    assert(afterSource->ecologyMinute==world.minute);
                    assert(!afterSource->trees.empty());
                }else{
                    assert(afterSource->flower01==0.25*
                        (static_cast<double>(stock-1)/stock));
                    assert(afterSource->fruit01==0.125*
                        (static_cast<double>(stock-1)/stock));
                }
                assert(after[8]==before[8]);
                assert(decodeSimulationSnapshot(after,decoded,&error));
                assert(replay.restoreSnapshot(decoded,&error));
                assert(encode(replay)==after);
                // Test both saved and uninterrupted states in the existing
                // next-minute path, not by adjusting the source's time.
                run.step();
                replay.step();
                assert(encode(run)==encode(replay));
            }
}

static void verifyMacroOceanResourceAccessAuthority()
{
    const auto encoded=[](const Simulation& sim){
        std::vector<std::uint8_t> bytes; std::string error;
        assert(encodeSimulationSnapshot(sim.captureSnapshot(),bytes,&error));
        assert(error.empty());
        return bytes;
    };
    // The compatibility World constructor historically provided these real
    // resource IDs. Supported old saves can retain them in a macro ocean even
    // though a new natural world does not generate terrestrial resources there.
    for(const bool v9:{false,true})
        for(const WorldSeed seed:{125ULL,1ULL})
            for(const WorldGenerationVersion generation:{3u,4u,1u})
                for(const ResourceNodeId id:{7ULL,6ULL}){
                    Simulation setup(seed,0,generation);
                    if(v9) setup.setupSocialDemo();
                    else setup.setupDemo();
                    auto state=setup.captureSnapshot();
                    assert(state.world.resourceNodes.size()==7
                        &&state.world.generatedNaturalChunks.empty());
                    const auto* source=findCivilizationResourceNodeSpatial(state.world,id);
                    assert(source &&source->quantity>0);
                    const auto material=source->material;
                    const int stock=source->quantity;
                    const bool ocean=seed==125 &&generation==3;
                    const GroundWaterAdmission land(state.world.genesisIdentity(),
                        chunkCoordForGrid(source->pos));
                    assert(land.ocean==ocean);
                    // Keep the real older issued access coordinates even when
                    // today's resolver correctly refuses that old ocean bank.
                    const GridPos position=ocean &&id==6 ?GridPos{8,16}:source->pos;
                    assert(coreGroundTraversable(state.world,position)==!ocean);
                    GridPos resolved{};
                    if(!ocean){
                        assert(resolveCivilizationResourceAccessGridPosition(
                            state.world,id,resolved));
                        assert(sameGridPos(resolved,position));
                    }
                    auto& actor=state.world.characters.front();
                    const auto actorId=actor.id;
                    if(material==MaterialKind::Water)
                        actor.civilization.inventory.add(
                            {ItemKind::SimpleContainer,MaterialKind::Clay,1,0.5,1.0});
                    const int held=actor.civilization.inventory.count(
                        ItemKind::RawMaterial,material);
                    auto& runtime=state.runtime.at(actorId);
                    runtime.pos=position;
                    runtime.navigationHasTarget=true;
                    runtime.navigationTarget=position;
                    runtime.navigationArrivalRadius=1;
                    runtime.navigationArrived=true;
                    auto& action=runtime.pendingContext;
                    action.token=state.nextContextActionToken++;
                    action.kind=ContextActionKind::Civilization;
                    action.issuedMinute=state.world.minute;
                    action.civilization.intent=CivilizationIntent::Gather;
                    action.civilization.resourceNode=id;
                    action.civilization.material=material;
                    action.civilization.item=ItemKind::RawMaterial;
                    action.civilization.quantity=1;
                    action.hasSpatialTarget=true;
                    action.targetPos=position;
                    const auto token=action.token;
                    if(v9){
                        // Same existing v9 discriminator: a different
                        // resident's pending Social token, not a new birth,
                        // modified Gather policy or synthetic wire header.
                        const auto proposer=state.world.characters[1].id;
                        auto& pending=state.runtime.at(proposer).pendingContext;
                        pending.clear();
                        state.runtime.at(proposer).pos={position.x+10,position.y+10};
                        pending.token=state.nextContextActionToken++;
                        pending.kind=ContextActionKind::Social;
                        pending.issuedMinute=state.world.minute;
                        pending.social.intent=SocialIntent::FamilyPlanning;
                        pending.social.target=actorId;
                        pending.social.utility=0.73;
                        pending.hasSpatialTarget=true;
                        pending.targetPos=position;
                    }
                    const auto successCount=[&](const Character& c){
                        return std::count_if(c.memory.entries.begin(),c.memory.entries.end(),
                            [&](const auto& memory){
                                return memory.who==actorId
                                    &&memory.where=="resource-node:"+std::to_string(id)
                                    &&std::find(memory.tags.begin(),memory.tags.end(),"success")!=memory.tags.end()
                                    &&std::find(memory.tags.begin(),memory.tags.end(),
                                        "Civilization:Gather:"+std::string(materialName(material)))!=memory.tags.end();
                            });
                    };
                    const auto beforeSuccess=successCount(actor);
                    Simulation initial(seed,0,generation);
                    std::string error;
                    assert(initial.restoreSnapshot(state,&error));
                    const auto before=encoded(initial);
                    assert(before[8]==(v9?SimulationSnapshotFamilyPlanningFormatVersion
                                         :SimulationSnapshotBinaryFormatVersion));
                    for(const bool external:{false,true}){
                        Simulation live(seed,0,generation),replay(seed,0,generation);
                        SimulationStateSnapshot decoded;
                        assert(decodeSimulationSnapshot(before,decoded,&error));
                        assert(live.restoreSnapshot(decoded,&error) &&encoded(live)==before);
                        assert(replay.restoreSnapshot(decoded,&error) &&encoded(replay)==before);
                        live.setExternalPhysicalExecution(external);
                        replay.setExternalPhysicalExecution(external);
                        if(external){
                            assert(live.completeExternalContextAction(actorId,token,position)==!ocean);
                            assert(replay.completeExternalContextAction(actorId,token,position)==!ocean);
                        }else{
                            live.runMinutes(1);
                            replay.runMinutes(1);
                        }
                        const auto after=encoded(live);
                        assert(encoded(replay)==after);
                        const auto* remaining=findCivilizationResourceNodeSpatial(live.world(),id);
                        const auto& actual=live.world().characters.front();
                        assert(remaining &&remaining->quantity==stock-(ocean?0:1));
                        assert(actual.civilization.inventory.count(
                            ItemKind::RawMaterial,material)==held+(ocean?0:1));
                        assert(successCount(actual)==beforeSuccess+(ocean?0:1));
                        assert(decodeSimulationSnapshot(after,decoded,&error));
                        assert(replay.restoreSnapshot(decoded,&error) &&encoded(replay)==after);
                        replay.setExternalPhysicalExecution(external);
                        if(external){
                            assert(!live.completeExternalContextAction(actorId,token,position));
                            assert(encoded(live)==after);
                        }
                        live.runMinutes(1);replay.runMinutes(1);
                        assert(encoded(live)==encoded(replay));
                    }
                    // The shared #1709 helper must reject the same false bank
                    // and retain ordinary real water/legacy direct source.
                    if(material==MaterialKind::Water){
                        auto world=state.world;
                        auto* selected=naturalWaterNodeAtAccess(world,position);
                        assert((selected!=nullptr)==!ocean);
                        if(selected) assert(selected->id==id);
                    }
                }
}

static void verifySameTickPlantTemperatureReuse()
{
    // The vegetation/snow sampler must neither invent weather nor change
    // the full observer. Exercise date/climate boundaries and old generators.
    for(const WorldGenerationVersion version:{1u,2u,3u,4u}){
        const WorldGenesisIdentity identity{77,0,version};
        for(const ChunkCoord coord:{ChunkCoord{-1,0},ChunkCoord{26,27}})
            for(const int minute:{-1,0,359,360,361,1439,1440,103680,236160,311040}){
                const auto full=deriveDynamicEnvironment(identity,coord,minute);
                const auto sample=deriveEcologyWeatherSample(identity,coord,minute);
                assert(sample.simulationMinute==full.simulationMinute);
                assert(sample.airTemperatureC==full.airTemperatureC);
                assert(sample.precipitationIntensity01==full.precipitationIntensity01);
                assert(sample.precipitationType==full.precipitationType);
            }
    }
    World observed{77,0,4};
    observed.minute=480;
    observed.resourceNodes.clear();
    observed.materializeNaturalChunk({26,27});
    observed.materializeNaturalChunk({26,28});
    // Positionless generated patch and the origin of a truly non-generated
    // patch use distinct sources, including with the game time changing.
    constexpr ResourceNodeId legacyId=8830580813408763938ULL;
    constexpr ResourceNodeId originId=617;
    const auto legacy=std::find_if(observed.resourceNodes.begin(),observed.resourceNodes.end(),
        [](const ResourceNode& n){return n.id==legacyId;});
    assert(legacy!=observed.resourceNodes.end() && naturalPlantPhenologyTracked(*legacy));
    legacy->pos={0,0};
    observed.resourceNodes.push_back({originId,MaterialKind::PlantFood,7,20,true,1,{0,0}});
    std::sort(observed.resourceNodes.begin(),observed.resourceNodes.end(),
        [](const ResourceNode& a,const ResourceNode& b){return a.id<b.id;});
    bool signal=false;
    for(int minute:{46080,46085,147455,147460,311040,311045,460800}){
        observed.minute=minute;
        World reference=observed;
        advanceNaturalEcology(observed);
        const auto phase=deriveSimulationCalendar(minute).annualPhase;
        NaturalPlantCompatibilityPositions compatibility;
        for(std::size_t i=0;i<reference.resourceNodes.size();++i){
            auto& direct=reference.resourceNodes[i];
            if(!naturalPlantPhenologyTracked(direct))continue;
            refreshNaturalPlantPhenology(reference,direct,phase,compatibility);
            const auto& reused=observed.resourceNodes[i];
            assert(reused.id==direct.id && reused.quantity==direct.quantity);
            assert(reused.flower01==direct.flower01 && reused.fruit01==direct.fruit01);
            signal=signal||reused.flower01>0.0||reused.fruit01>0.0;
        }
        assert(observed.snowpacks.size()==observed.generatedNaturalChunks.size());
        for(const auto& reused:observed.snowpacks){
            auto previous=std::find_if(reference.snowpacks.begin(),reference.snowpacks.end(),
                [&](const SnowpackState& a){return a.coord==reused.coord;});
            SnowpackState expected=previous!=reference.snowpacks.end()
                ?*previous:SnowpackState{reused.coord,0.0,observed.minute-5};
            advanceSnowpack(expected,deriveDynamicEnvironment(
                observed.genesisIdentity(),reused.coord,minute));
            assert(expected.minute==reused.minute && expected.depthMeters==reused.depthMeters);
        }
    }
    assert(signal);
}

static void verifyLegacyPlantClimateAfterHarvest()
{
    constexpr WorldSeed seed=77;
    constexpr ChunkCoord region{26,27};
    constexpr ResourceNodeId sourceId=8830580813408763938ULL;
    constexpr ResourceNodeId originControlId=617;
    constexpr GridPos canonical{846,870};
    constexpr int capacity=91;
    const auto find=[](World& world,ResourceNodeId id)->ResourceNode& {
        auto node=std::find_if(world.resourceNodes.begin(),world.resourceNodes.end(),
            [&](const ResourceNode& candidate){return candidate.id==id;});
        assert(node!=world.resourceNodes.end());
        return *node;
    };
    const auto encode=[](const Simulation& sim){
        std::vector<std::uint8_t> bytes;std::string error;
        assert(encodeSimulationSnapshot(sim.captureSnapshot(),bytes,&error));
        return bytes;
    };
    const auto legacy=[](const std::vector<std::uint8_t>& intact,const World& world){
        const auto civil=std::search(intact.begin()+12,intact.end(),
            std::begin(CivilizationSnapshotExtensionMagic),std::end(CivilizationSnapshotExtensionMagic));
        assert(civil!=intact.end());
        const auto end=std::search(civil+8,intact.end(),
            std::begin(SocialKnowledgeSnapshotExtensionMagic),std::end(SocialKnowledgeSnapshotExtensionMagic));
        assert(end!=intact.end());
        // Exact v1 civilization-extension field layout. Only this extension
        // predates positions; keep the generated chunk and ecology records.
        std::vector<std::uint8_t> bytes(intact.begin(),civil+8);
        const auto word=[&](std::uint64_t value,int size){
            for(int i=0;i<size;++i)bytes.push_back(static_cast<std::uint8_t>(value>>(8*i)));
        };
        word(CivilizationSnapshotExtensionLegacyVersion,4);
        word(0,4); // No individual civilization entries.
        word(world.resourceNodes.size(),4);
        for(const auto& n:world.resourceNodes){
            word(n.id,8);word(static_cast<unsigned>(n.material),4);
            word(n.quantity,4);word(n.maxQuantity,4);word(n.renewable,1);word(n.regenerationPerDay,4);
        }
        word(0,4); // No storage, and v1 has no facility count.
        bytes.insert(bytes.end(),end,intact.end());
        return bytes;
    };
    const auto restore=[](Simulation& sim,const std::vector<std::uint8_t>& bytes){
        SimulationStateSnapshot decoded;std::string error;
        assert(decodeSimulationSnapshot(bytes,decoded,&error));
        assert(sim.restoreSnapshot(decoded,&error));
    };
    // Control animal placement, not the actual generated patch or either
    // decoder. Exercise the authoritative hour and midnight entry points.
    for(const bool browse:{false,true}){
        Simulation setup{seed,0,4};
        World& original=setup.world();
        original.minute=(browse?1440:60)-1;
        original.resourceNodes.clear();
        original.wildlifeEnabled=true;
        original.materializeNaturalChunk(region);
        assert(original.wildlifePopulations.size()==1);
        auto& population=original.wildlifePopulations.front();
        population.animals.clear();
        auto deer=wildlifeCreateAnimal(population,WildlifeSpecies::Deer,true);
        deer.position=canonical;
        deer.hunger01=0.5;
        const auto keep=find(original,sourceId);
        assert(keep.quantity==capacity && sameGridPos(keep.pos,canonical));
        // Keep every generated patch's immutable metadata and live node:
        // the world-generation codec rejects deletion of any of those nodes.
        // Control competing food by stock only, before creating any tree ledger.
        for(auto& node:original.resourceNodes){
            if(node.id!=sourceId && (node.material==MaterialKind::PlantFood
                || node.material==MaterialKind::Fiber || node.material==MaterialKind::Wood)){
                assert(node.trees.empty());
                node.quantity=0;
            }
        }
        original.resourceNodes.push_back(
            {originControlId,MaterialKind::PlantFood,3,20,false,0,{0,0}});
        // Leave headroom so the midnight renewable credit cannot hide a bite.
        find(original,sourceId).quantity=70;
        const auto land=wildlifeLandAdmission(population);
        assert(land.allows(canonical));
        if(!browse){
            bool found=false;
            for(const auto d:WildlifeCardinalSteps){
                const GridPos from{canonical.x+3*d.x,canonical.y+3*d.y};
                const GridPos step{canonical.x+2*d.x,canonical.y+2*d.y};
                if(wildlifeLandStepAllowed(land,from,step)){
                    deer.position=from;
                    found=true;
                    break;
                }
            }
            assert(found);
        }
        population.animals.push_back(deer);
        const auto intact=encode(setup);
        Simulation modern{seed,0,4},old{seed,0,4},replayed{seed,0,4};
        restore(modern,intact);
        const auto legacySave=legacy(intact,original);
        restore(old,legacySave);
        restore(replayed,encode(old));
        assert(sameGridPos(find(old.world(),sourceId).pos,{0,0}));
        modern.step();old.step();replayed.step();
        const auto& nextModern=modern.world().wildlifePopulations.front().animals.front();
        const auto& nextOld=old.world().wildlifePopulations.front().animals.front();
        assert(sameGridPos(nextModern.position,nextOld.position));
        assert(sameGridPos(find(old.world(),sourceId).pos,{0,0}));
        assert(find(old.world(),originControlId).quantity==3);
        if(browse){
            assert(nextOld.hunger01==nextModern.hunger01 && nextOld.hunger01<deer.hunger01);
            assert(find(old.world(),sourceId).quantity==find(modern.world(),sourceId).quantity);
            // Midnight first updates the generated patch's regeneration
            // rate for local weather. The stored nominal rate is not the credit.
            Simulation ungrazed{seed,0,4};
            restore(ungrazed,legacySave);
            assert(find(ungrazed.world(),sourceId).quantity==70);
            ungrazed.world().wildlifePopulations.front().animals.clear();
            ungrazed.step();
            const int credit=environmentalRegenerationUnits(keep.material,
                keep.regenerationPerDay,environmentalConsequencesAt(ungrazed.world(),canonical));
            assert(credit>0 && 70+credit<capacity);
            const auto& control=find(ungrazed.world(),sourceId);
            assert(control.quantity==70+credit && control.regenerationPerDay==credit);
            assert(find(old.world(),sourceId).regenerationPerDay==credit);
            assert(control.quantity-find(old.world(),sourceId).quantity==3);
        }else{
            const auto distance=[&](GridPos p){return std::abs(p.x-canonical.x)+std::abs(p.y-canonical.y);};
            assert(distance(nextModern.position)==2 && distance(nextOld.position)==2);
            assert(find(old.world(),sourceId).quantity==70);
        }
        assert(encode(old)==encode(replayed));
    }
    bool allClimateChecksPassed=true;
    for(const bool flowering:{true,false}){
        Simulation setup{seed,0,4};
        auto& initial=setup.world();
        initial.resourceNodes.clear();initial.storageSites.clear();initial.facilities.clear();
        assert(initial.characters.empty() && !initial.wildlifeEnabled);
        const auto factor=[&](ChunkCoord coord,int minute){
            const auto weather=deriveDynamicEnvironment(initial.genesisIdentity(),coord,minute);
            const double phase=deriveSimulationCalendar(minute).annualPhase;
            return climateClamp01((weather.airTemperatureC-3.0)/12.0)
                *climateClamp01(1.0-std::abs(phase-(flowering?0.30:0.60))*(flowering?9.0:7.0));
        };
        const auto signal=[&](const ResourceNode& n){return flowering?n.flower01:n.fruit01;};
        int midnight=0;
        for(int day=1;day<=SimulationDaysPerYear;++day){
            const int minute=day*SimulationMinutesPerDay;
            if(factor(region,minute)>0.15
               && std::abs(factor(region,minute)-factor({0,0},minute))>0.1){
                midnight=minute;
                break;
            }
        }
        assert(midnight>0);

        initial.minute=midnight-1;
        initial.materializeNaturalChunk(region);
        auto& plant=find(initial,sourceId);
        assert(plant.material==MaterialKind::PlantFood && plant.renewable
            && plant.maxQuantity==capacity && sameGridPos(plant.pos,canonical));
        assert(plant.quantity>0);
        const auto before=plant.quantity;
        assert(initial.storageSites.empty() && initial.facilities.empty());
        // A genuine local (0,0) non-generated fixture is not relocated and
        // should have its own weather but no unearned daily stock credit.
        initial.resourceNodes.push_back(
            {originControlId,MaterialKind::PlantFood,3,20,false,0,{0,0}});
        const auto intact=encode(setup);
        Simulation modern{seed,0,4},compatible{seed,0,4},replayed{seed,0,4};
        restore(modern,intact);
        restore(compatible,legacy(intact,initial));
        assert(sameGridPos(find(modern.world(),sourceId).pos,canonical));
        assert(sameGridPos(find(compatible.world(),sourceId).pos,{0,0}));
        GridPos access{};
        assert(resolveCivilizationResourceAccessGridPosition(modern.world(),sourceId,access));
        const auto deplete=[&](Simulation& sim){
            auto& world=sim.world();
            GridPos target{};
            assert(resolveCivilizationResourceAccessGridPosition(world,sourceId,target));
            assert(sameGridPos(target,access));
            Character actor;
            actor.id=1;
            actor.civilization.character=actor.id;
            CivilizationUtilityDecision decision;
            decision.intent=CivilizationIntent::Gather;
            decision.material=MaterialKind::PlantFood;
            decision.resourceNode=sourceId;
            decision.quantity=capacity;
            const auto far=executeCivilizationDecisionAtPosition(
                world,actor,decision,{target.x+3,target.y});
            assert(!far.executed && find(world,sourceId).quantity==before);
            const auto outcome=executeCivilizationDecisionAtPosition(world,actor,decision,target);
            assert(outcome.success && outcome.event.quantity==before);
            assert(actor.civilization.inventory.count(ItemKind::RawMaterial, MaterialKind::PlantFood)==before);
            const auto& patch=find(world,sourceId);
            assert(patch.quantity==0 && patch.flower01==0.0 && patch.fruit01==0.0);
            assert(!executeCivilizationDecisionAtPosition(world,actor,decision,target).executed);
            assert(world.minute==midnight-1);
        };
        deplete(modern);
        deplete(compatible);
        const auto empty=encode(compatible);
        restore(replayed,empty);
        assert(encode(replayed)==empty);
        modern.step();compatible.step();replayed.step();
        const auto& current=find(modern.world(),sourceId);
        const auto& restored=find(compatible.world(),sourceId);
        assert(current.quantity>0 && current.quantity==restored.quantity);
        assert(current.quantity==current.regenerationPerDay && current.maxQuantity==capacity);
        const double expected=factor(region,midnight)*current.quantity/capacity;
        const double atOrigin=factor({0,0},midnight)*current.quantity/capacity;
        std::cout << "legacy-plant " << (flowering?"flower":"fruit")
            << " seed=" << seed << " node=" << sourceId << " minute=" << midnight
            << " harvest=" << before << " growth=" << current.quantity
            << " modern=" << signal(current) << " legacy=" << signal(restored)
            << " wrong-origin=" << atOrigin << " local=" << expected << std::endl;
        assert(std::abs(signal(current)-expected)<1e-12);
        assert(std::abs(atOrigin-expected)>0.001);
        allClimateChecksPassed &= std::abs(signal(restored)-expected)<1e-12;
        for(auto* sim:{&modern,&compatible,&replayed}){
            const auto& control=find(sim->world(),originControlId);
            assert(control.quantity==3);
            assert(std::abs(signal(control)-factor({0,0},midnight)*3.0/20.0)<1e-12);
        }
        assert(encode(compatible)==encode(replayed));
        // Check normal five-minute ecology recomputation too, not just the
        // post-credit midnight refresh.
        const int growth=current.quantity;
        modern.runMinutes(5);compatible.runMinutes(5);replayed.runMinutes(5);
        const auto after=signal(find(compatible.world(),sourceId));
        allClimateChecksPassed &= std::abs(after-factor(region,midnight+5)*growth/capacity)<1e-12;
        allClimateChecksPassed &= std::abs(after-signal(find(modern.world(),sourceId)))<1e-12;
        assert(encode(compatible)==encode(replayed));
    }
    assert(allClimateChecksPassed && "restored vegetation must use the generated patch climate");
}

static void verifyBrowseIndexDemand()
{
    World world{77,0,4}; world.wildlifeEnabled=true; world.materializeNaturalChunk({26,27});
    auto& pop=world.wildlifePopulations.front();
    pop.animals.clear();
    constexpr GridPos pasture{846,870};
    auto deer=wildlifeCreateAnimal(pop,WildlifeSpecies::Deer,true);deer.position=pasture;
    const auto land=wildlifeLandAdmission(pop);assert(land.allows(pasture));
    std::vector<ResourceNode> stock{{109,MaterialKind::PlantFood,5,5,true,1,pasture}};
    const WildlifePlantSlice entries{{0,pasture}};unsigned lookups=0;
    const WildlifePlantSliceLookup read=[&](ChunkCoord coord)->const WildlifePlantSlice&{
        assert(coord==pop.habitat.coord);++lookups;return entries;
    };
    WildlifePlantView view{read};
    // A complete idle hour for an empty habitat and an animal without a
    // feeding motive do not ask for any index, not even an empty one.
    stepWildlifeHour(pop,1,{},&stock,nullptr,&view);
    deer.hunger01=0;
    assert(!wildlifeApproachPlants(pop,deer,stock,60,{},land,nullptr,&view));
    assert(lookups==0 && stock.front().quantity==5);
    // A live debit must be observed through the cached view. Empty food
    // cannot be consumed twice and the boundary needs only one lookup.
    assert(wildlifeConsumePlants(pop,deer,stock,1440,land,nullptr,&view)==3);
    assert(wildlifeConsumePlants(pop,deer,stock,1440,land,nullptr,&view)==2);
    assert(wildlifeConsumePlants(pop,deer,stock,1440,land,nullptr,&view)==0);
    assert(lookups==1 && stock.front().quantity==0);
}
static void verifyWildlifePlantIndexInvalidation()
{
    // The transient per-world plant-position cache is never serialized. Every
    // structural mutation must drop it, snapshot restore must reset it, and a
    // direct fixture edit needs the explicit invalidation hook.
    const auto plantNodes=[](const World& world){
        return static_cast<std::size_t>(std::count_if(
            world.resourceNodes.begin(),world.resourceNodes.end(),
            [](const ResourceNode& node){return wildlifePlantMaterial(node);}));
    };
    const auto verifyIndex=[&](const World& world){
        const auto& index=world.wildlifePlantIndex;
        assert(index.built);
        assert(index.revision==world.naturalResourceStructureRevision);
        assert(index.resourceCount==world.resourceNodes.size());
        assert(index.chunkCount==world.generatedNaturalChunks.size());
        std::size_t cached=0;
        for(const auto& entry:index.byHabitat){
            for(const auto& ref:entry.second){
                assert(ref.index<world.resourceNodes.size());
                const auto& node=world.resourceNodes[ref.index];
                assert(wildlifePlantMaterial(node));
                const auto* patch=findGeneratedNaturalResourcePatch(world,node);
                const GridPos authoritative=patch?patch->pos:node.pos;
                assert(sameGridPos(ref.position,authoritative));
                assert(entry.first==chunkCoordForGrid(authoritative));
                ++cached;
            }
        }
        assert(cached==plantNodes(world));
    };
    const auto encode=[](const Simulation& sim){
        std::vector<std::uint8_t> bytes;std::string error;
        if(!encodeSimulationSnapshot(sim.captureSnapshot(),bytes,&error)){
            std::cerr<<"wildlife-plant-index encode: "<<error<<std::endl;
            std::abort();
        }
        return bytes;
    };
    constexpr ChunkCoord first{25,32};
    constexpr ChunkCoord added{26,32};
    Simulation sim{77,0,4};
    auto& world=sim.world();
    world.minute=59;
    world.resourceNodes.clear();
    world.wildlifeEnabled=true;
    const auto revisionBeforeMaterialize=world.naturalResourceStructureRevision;
    world.materializeNaturalChunk(first);
    assert(world.generatedNaturalChunks.size()==1);
    assert(!world.wildlifePlantIndex.built);
    assert(world.naturalResourceStructureRevision==revisionBeforeMaterialize+1);
    const auto firstResources=world.resourceNodes.size();
    sim.step(); // minute 60: the first hourly boundary builds the cache once.
    assert(world.minute==60 && world.wildlifePlantIndex.built);
    assert(world.wildlifePlantIndex.byHabitat.size()==1);
    assert(world.wildlifePlantIndex.byHabitat.count(first)==1);
    verifyIndex(world);
    // A newly materialized chunk adds nodes and a habitat. Materialization
    // must drop the cache immediately; the next hour rebuilds a strict superset.
    const auto revisionBeforeChunk=world.naturalResourceStructureRevision;
    world.minute=119;
    world.materializeNaturalChunk(added);
    assert(world.generatedNaturalChunks.size()==2);
    assert(world.resourceNodes.size()>firstResources);
    assert(!world.wildlifePlantIndex.built);
    assert(world.naturalResourceStructureRevision==revisionBeforeChunk+1);
    sim.step(); // minute 120
    assert(world.minute==120 && world.wildlifePlantIndex.built);
    const auto addedResources=world.resourceNodes.size();
    assert(world.wildlifePlantIndex.revision==revisionBeforeChunk+1);
    assert(world.wildlifePlantIndex.byHabitat.size()==2);
    assert(world.wildlifePlantIndex.byHabitat.count(first)==1);
    assert(world.wildlifePlantIndex.byHabitat.count(added)==1);
    assert(!world.wildlifePlantIndex.byHabitat.at(added).empty());
    const auto hasPopulation=[&](ChunkCoord coord){
        return std::any_of(world.wildlifePopulations.begin(),world.wildlifePopulations.end(),
            [&](const WildlifePopulation& population){return population.habitat.coord==coord;});
    };
    assert(hasPopulation(first)&&hasPopulation(added));
    verifyIndex(world);
    // Restoring a save captured with a built cache must reset the transient
    // cache without changing a single snapshot byte or the following steps.
    const auto builtBytes=encode(sim);
    SimulationStateSnapshot decoded;
    std::string error;
    assert(decodeSimulationSnapshot(builtBytes,decoded,&error));
    Simulation restored{77,0,4};
    assert(restored.restoreSnapshot(decoded,&error));
    assert(!restored.world().wildlifePlantIndex.built);
    assert(encode(restored)==builtBytes);
    world.minute=179;
    restored.world().minute=179;
    sim.step();restored.step(); // minute 180
    assert(sim.world().wildlifePlantIndex.built);
    assert(restored.world().wildlifePlantIndex.built);
    verifyIndex(sim.world());
    verifyIndex(restored.world());
    assert(encode(sim)==encode(restored));
    // Clearing the generated natural world removes those habitats. The cache
    // must be dropped and stays unbuilt while no population can query it.
    const auto revisionBeforeClear=world.naturalResourceStructureRevision;
    world.clearGeneratedNaturalWorld();
    assert(world.generatedNaturalChunks.empty()&&world.wildlifePopulations.empty());
    assert(!world.wildlifePlantIndex.built);
    assert(world.naturalResourceStructureRevision==revisionBeforeClear+1);
    world.minute=239;
    sim.step(); // minute 240: no population -> no index build.
    assert(world.minute==240 && !world.wildlifePlantIndex.built);
    // resetCivilizationEnvironment replaces resourceNodes with the fixed
    // compatibility nodes; it must invalidate the old chunk-derived cache.
    const auto revisionBeforeReset=world.naturalResourceStructureRevision;
    world.resetCivilizationEnvironment();
    assert(world.resourceNodes.size()==7);
    assert(!world.wildlifeEnabled&&world.wildlifePopulations.empty());
    assert(!world.wildlifePlantIndex.built);
    assert(world.naturalResourceStructureRevision==revisionBeforeReset+1);
    // Rebuild over the reset fixture: Wood (4,-3) sits in chunk (0,-1) and
    // Fiber (5,1) and PlantFood (3,5) sit in the origin chunk (0,0).
    world.wildlifeEnabled=true;
    world.wildlifePopulations.push_back(startWildlifePopulation(
        world.genesisIdentity(),deriveWildlifeHabitat(world.genesisIdentity(),{0,0}),0));
    world.minute=299;
    sim.step(); // minute 300
    assert(world.wildlifePlantIndex.built);
    assert(world.wildlifePlantIndex.resourceCount==7);
    assert(world.wildlifePlantIndex.byHabitat.size()==2);
    assert(world.wildlifePlantIndex.byHabitat.count({0,0})==1);
    assert(world.wildlifePlantIndex.byHabitat.at({0,0}).size()==2);
    assert(world.wildlifePlantIndex.byHabitat.count({0,-1})==1);
    assert(world.wildlifePlantIndex.byHabitat.at({0,-1}).size()==1);
    verifyIndex(world);
    // A fixture that edits resourceNodes directly bypasses the world API.
    // Until it calls the hook the coordinate stays stale, and after the hook
    // the next boundary rebuilds from the edited node.
    Simulation direct{77};
    auto& fixture=direct.world();
    fixture.minute=59;
    assert(fixture.resourceNodes.size()==7&&fixture.generatedNaturalChunks.empty());
    fixture.wildlifeEnabled=true;
    fixture.wildlifePopulations.push_back(startWildlifePopulation(
        fixture.genesisIdentity(),deriveWildlifeHabitat(fixture.genesisIdentity(),{0,0}),0));
    direct.step(); // minute 60
    assert(fixture.minute==60&&fixture.wildlifePlantIndex.built);
    verifyIndex(fixture);
    constexpr ResourceNodeId fixturePlant=7;
    const auto fixtureIndex=[&](){
        const auto it=std::find_if(fixture.resourceNodes.begin(),fixture.resourceNodes.end(),
            [&](const ResourceNode& node){return node.id==fixturePlant;});
        assert(it!=fixture.resourceNodes.end());
        return static_cast<std::size_t>(it-fixture.resourceNodes.begin());
    }();
    assert(fixture.resourceNodes[fixtureIndex].material==MaterialKind::PlantFood);
    const GridPos original=fixture.resourceNodes[fixtureIndex].pos;
    const GridPos edited{original.x,original.y+1};
    assert(chunkCoordForGrid(edited)==chunkCoordForGrid(original));
    const auto cachedPosition=[&](const World& world){
        auto slice=world.wildlifePlantIndex.byHabitat.find(chunkCoordForGrid(original));
        assert(slice!=world.wildlifePlantIndex.byHabitat.end());
        for(const auto& ref:slice->second) if(ref.index==fixtureIndex) return ref.position;
        assert(false);
        return GridPos{};
    };
    assert(sameGridPos(cachedPosition(fixture),original));
    fixture.resourceNodes[fixtureIndex].pos=edited;
    fixture.minute=119;
    direct.step(); // minute 120: no invalidation -> the cached coordinate holds.
    assert(fixture.wildlifePlantIndex.built);
    assert(sameGridPos(cachedPosition(fixture),original));
    fixture.invalidateWildlifePlantIndex();
    assert(!fixture.wildlifePlantIndex.built);
    fixture.minute=179;
    direct.step(); // minute 180 rebuilds from the edited node.
    assert(fixture.wildlifePlantIndex.built);
    assert(sameGridPos(cachedPosition(fixture),edited));
    verifyIndex(fixture);
    std::cout<<"wildlife-plant-index invalidation firstResources="<<firstResources
        <<" addedResources="<<addedResources<<" resetResources=7"
        <<" restoredRebuilt="<<restored.world().wildlifePlantIndex.built<<std::endl;
}
static void verifyNonOriginWildlifePlantOwner()
{
    constexpr WorldSeed seed=77;
    constexpr ChunkCoord region{26,27};
    constexpr ResourceNodeId sourceId=8830580813408763938ULL;
    constexpr GridPos canonical{846,870};
    constexpr GridPos stale{80,80};
    const auto node=[](World& world)->ResourceNode&{
        const auto it=std::find_if(world.resourceNodes.begin(),world.resourceNodes.end(),
            [](const ResourceNode& n){return n.id==sourceId;});
        assert(it!=world.resourceNodes.end());
        return *it;
    };
    const auto save=[](const Simulation& sim){
        std::vector<std::uint8_t> bytes;std::string error;
        assert(encodeSimulationSnapshot(sim.captureSnapshot(),bytes,&error));return bytes;
    };
    const auto restore=[](Simulation& sim,const std::vector<std::uint8_t>& bytes){
        SimulationStateSnapshot decoded;std::string error;
        assert(decodeSimulationSnapshot(bytes,decoded,&error));
        assert(sim.restoreSnapshot(decoded,&error));
    };
    bool all=true;
    for(const bool daily:{false,true}){
        Simulation setup{seed,0,4};
        auto& w=setup.world();
        w.minute=(daily?1440:60)-1;
        w.resourceNodes.clear();
        w.wildlifeEnabled=true;
        w.materializeNaturalChunk(region);
        auto& pop=w.wildlifePopulations.front();
        pop.animals.clear();
        auto deer=wildlifeCreateAnimal(pop,WildlifeSpecies::Deer,true);
        deer.hunger01=0.5;
        deer.position=canonical;
        const auto land=wildlifeLandAdmission(pop);
        assert(land.allows(canonical));
        if(!daily){
            bool found=false;
            for(const auto d:WildlifeCardinalSteps){
                const GridPos from{canonical.x+3*d.x,canonical.y+3*d.y};
                const GridPos next{canonical.x+2*d.x,canonical.y+2*d.y};
                if(wildlifeLandStepAllowed(land,from,next)){deer.position=from;found=true;break;}
            }
            assert(found);
        }
        for(auto& r:w.resourceNodes){
            if(r.id!=sourceId&&(r.material==MaterialKind::PlantFood
              ||r.material==MaterialKind::Fiber||r.material==MaterialKind::Wood)){
                assert(r.trees.empty());r.quantity=0;
            }
        }
        node(w).quantity=70;
        pop.animals.push_back(deer);
        const auto correct=save(setup);
        node(w).pos=stale;
        const auto displaced=save(setup);
        Simulation normal{seed,0,4},divergent{seed,0,4},resumed{seed,0,4};
        restore(normal,correct);restore(divergent,displaced);restore(resumed,displaced);
        assert(save(divergent)==displaced);
        normal.step();divergent.step();resumed.step();
        assert(save(divergent)==save(resumed));
        const auto& a=normal.world().wildlifePopulations.front().animals.front();
        const auto& b=divergent.world().wildlifePopulations.front().animals.front();
        const auto distance=[&](GridPos p){return std::abs(p.x-canonical.x)+std::abs(p.y-canonical.y);};
        std::cout<<"wildlife-owner "<<(daily?"daily":"hourly")
            <<" minute="<<divergent.world().minute<<" expectedDistance="<<distance(a.position)
            <<" actualDistance="<<distance(b.position)<<" expectedStock="<<node(normal.world()).quantity
            <<" actualStock="<<node(divergent.world()).quantity<<" expectedHunger="<<a.hunger01
            <<" actualHunger="<<b.hunger01<<std::endl;
        if(daily){assert(a.hunger01<deer.hunger01);}
        else{assert(distance(a.position)==2);assert(node(normal.world()).quantity==70);}
        all &= sameGridPos(a.position,b.position) && a.hunger01==b.hunger01
            && node(normal.world()).quantity==node(divergent.world()).quantity;
        assert(sameGridPos(node(divergent.world()).pos,stale));
    }
    // Same nonzero stale cache, now inside a real dry cell but far from the
    // authoritative resource. A deer at the cache must not debit this source.
    {
        Simulation setup{seed,0,4};
        auto& w=setup.world(); w.minute=1439;
        w.resourceNodes.clear();w.wildlifeEnabled=true;w.materializeNaturalChunk(region);
        auto& pop=w.wildlifePopulations.front();pop.animals.clear();
        auto deer=wildlifeCreateAnimal(pop,WildlifeSpecies::Deer,true);
        deer.hunger01=0.5;
        const auto land=wildlifeLandAdmission(pop);
        const auto origin=chunkOriginGrid(region);
        bool found=false;
        for(int y=0;y<WildlifeCellsPerChunk&&!found;++y)
            for(int x=0;x<WildlifeCellsPerChunk;++x){
                const GridPos p{origin.x+x,origin.y+y};
                if(std::abs(p.x-canonical.x)+std::abs(p.y-canonical.y)>6 &&land.allows(p)){
                    deer.position=p;found=true;break;
                }
            }
        assert(found);
        for(auto& r:w.resourceNodes){
            if(r.id!=sourceId&&(r.material==MaterialKind::PlantFood
              ||r.material==MaterialKind::Fiber||r.material==MaterialKind::Wood)){
                assert(r.trees.empty());r.quantity=0;
            }
        }
        node(w).quantity=70;
        pop.animals.push_back(deer);
        const auto correct=save(setup);
        node(w).pos=deer.position;
        const auto displaced=save(setup);
        Simulation normal{seed,0,4},divergent{seed,0,4};
        restore(normal,correct);restore(divergent,displaced);
        normal.step();divergent.step();
        const auto& a=normal.world().wildlifePopulations.front().animals.front();
        const auto& b=divergent.world().wildlifePopulations.front().animals.front();
        std::cout<<"wildlife-owner remote cache minute="<<divergent.world().minute
            <<" expectedStock="<<node(normal.world()).quantity<<" actualStock="<<node(divergent.world()).quantity
            <<" expectedHunger="<<a.hunger01<<" actualHunger="<<b.hunger01<<std::endl;
        assert(a.hunger01>deer.hunger01);
        all &= a.hunger01==b.hunger01 && node(normal.world()).quantity==node(divergent.world()).quantity;
        // Without a new schema, preserve the original cached coordinate.
        assert(sameGridPos(node(divergent.world()).pos,deer.position));
    }
    assert(all);
}

static void verifyCompatibilityPlantIdentityPrecedence()
{
    // Synthetic duplicate IDs exercise exact selection precedence, not a
    // valid generated save. Check against the original single-node lookup.
    World world{77};
    GeneratedNaturalChunk first,origin,last;
    first.coord={-1,0};origin.coord={0,0};last.coord={1,0};
    const auto patch=[](ResourceNodeId id,GridPos position,MaterialKind material){
        NaturalResourcePatch value;
        value.nodeId=id;value.pos=position;value.material=material;
        return value;
    };
    first.resourcePatches={patch(11,{-2,0},MaterialKind::Wood),
                           patch(22,{-1,0},MaterialKind::Wood),
                           patch(22,{-1,1},MaterialKind::Fiber)};
    origin.resourcePatches={patch(11,{0,1},MaterialKind::PlantFood),
                            patch(11,{0,0},MaterialKind::Fiber),
                            patch(22,{0,2},MaterialKind::PlantFood),
                            patch(0,{0,0},MaterialKind::PlantFood)};
    last.resourcePatches={patch(22,{32,0},MaterialKind::PlantFood),
                          patch(33,{33,1},MaterialKind::PlantFood)};
    world.generatedNaturalChunks={first,origin,last};
    world.resourceNodes={{11,MaterialKind::PlantFood,1,2,true,1,{0,0}},
                         {22,MaterialKind::Fiber,1,2,true,1,{0,0}},
                         {44,MaterialKind::Fiber,1,2,true,1,{0,0}},
                         {33,MaterialKind::PlantFood,1,2,true,1,{33,1}},
                         {55,MaterialKind::Water,1,2,true,1,{0,0}},
                         {0,MaterialKind::PlantFood,1,2,true,1,{0,0}}};
    NaturalPlantCompatibilityPositions positions;
    findNaturalPlantCompatibilityPositions(world,positions);
    assert(positions.size()==3);
    for(const auto& n:world.resourceNodes){
        if(n.id==11 || n.id==22 || n.id==44){
            assert(positions.at(n.id)==findGeneratedNaturalResourcePatch(world,n));
        }else{
            assert(positions.find(n.id)==positions.end());
        }
    }
    assert(sameGridPos(positions.at(11)->pos,{0,0}));
    assert(sameGridPos(positions.at(22)->pos,{-1,0}));
    assert(positions.at(22)->material==MaterialKind::Wood);
    assert(positions.at(44)==nullptr);
}

static void verifyNonOriginPlantOwnerAfterRestore()
{
    // Existing saves accept a cached non-origin node position even when the
    // generated patch owns a different coordinate. Access and the daily
    // recharge already use the patch. Flowering must use the same climate.
    constexpr ResourceNodeId id=8830580813408763938ULL;
    constexpr ChunkCoord region{26,27};
    constexpr int midnight=72*SimulationMinutesPerDay;
    constexpr GridPos legacyOrigin{846,870};
    Simulation setup{77,0,4};
    setup.world().minute=midnight-1;
    setup.world().materializeNaturalChunk(region);
    const auto plant=[&](World& world)->ResourceNode&{
        const auto it=std::find_if(world.resourceNodes.begin(),world.resourceNodes.end(),
            [&](const ResourceNode& n){return n.id==id;});
        assert(it!=world.resourceNodes.end());
        return *it;
    };
    auto& world=setup.world();
    auto& n=plant(world);
    assert(n.material==MaterialKind::PlantFood && sameGridPos(n.pos,legacyOrigin));
    n.quantity=84;
    const auto phase=deriveSimulationCalendar(midnight).annualPhase;
    const auto flowering=[&](GridPos pos){
        const auto e=deriveDynamicEnvironment(world.genesisIdentity(),chunkCoordForGrid(pos),midnight);
        return climateClamp01((e.airTemperatureC-3.0)/12.0)
            *climateClamp01(1.0-std::abs(phase-0.30)*9.0);
    };
    const double expected=flowering(legacyOrigin);
    GridPos divergent{};
    for(const GridPos position:{GridPos{-934,-619},GridPos{80,80},GridPos{-342,1130},GridPos{-10,90}}){
        if(std::abs(flowering(position)-expected)>0.005){divergent=position;break;}
    }
    assert(!sameGridPos(divergent,GridPos{0,0}));
    assert(!sameGridPos(divergent,legacyOrigin));
    n.pos=divergent;
    constexpr ResourceNodeId independentId=618;
    world.resourceNodes.push_back({independentId,MaterialKind::Fiber,10,20,true,1,divergent});
    const auto encode=[](const Simulation& sim){
        std::vector<std::uint8_t> out;std::string error;
        if(!encodeSimulationSnapshot(sim.captureSnapshot(),out,&error)){
            std::cerr<<"E06 encode: "<<error<<std::endl;std::abort();
        }
        return out;
    };
    const auto bytes=encode(setup);
    SimulationStateSnapshot snap;std::string error;
    assert(decodeSimulationSnapshot(bytes,snap,&error));
    Simulation restored{77,0,4};
    assert(restored.restoreSnapshot(snap,&error));
    assert(encode(restored)==bytes);
    assert(sameGridPos(plant(restored.world()).pos,divergent));
    GridPos authoritative{};
    assert(resolveCivilizationResourceGridPosition(restored.world(),id,authoritative));
    assert(sameGridPos(authoritative,legacyOrigin));
    setup.step();restored.step();
    const auto& result=plant(restored.world());
    std::cout<<"E06 canonical plant id="<<id<<" position=("<<divergent.x<<","<<divergent.y
        <<") canonical=("<<legacyOrigin.x<<","<<legacyOrigin.y<<") minute="<<restored.world().minute
        <<" stock="<<result.quantity<<" flower="<<result.flower01
        <<" expected="<<expected<<" divergent="<<flowering(divergent)<<std::endl;
    assert(result.quantity==91 && result.regenerationPerDay==7);
    assert(sameGridPos(result.pos,divergent));
    assert(encode(restored)==encode(setup));
    const auto& nodes=restored.world().resourceNodes;
    const auto independent=std::find_if(nodes.begin(),nodes.end(),
        [](const ResourceNode& n){return n.id==independentId;});
    assert(independent!=nodes.end() && independent->quantity==11);
    assert(sameGridPos(independent->pos,divergent));
    assert(std::abs(independent->flower01-flowering(divergent)*11.0/20.0)<1e-12);
    assert(std::abs(result.flower01-expected)<1e-12);
}

int main()
{
    verifyFreshMaterializedWoodFellingMinute();
    verifyNaturalGatherCreditAtomicity();
    verifyMacroOceanResourceAccessAuthority();
    verifyNonOriginPlantOwnerAfterRestore();
    verifySameTickPlantTemperatureReuse();
    verifyNonOriginWildlifePlantOwner();
    verifyBrowseIndexDemand();
    verifyWildlifePlantIndexInvalidation();
    verifyCompatibilityPlantIdentityPrecedence();
    verifyLegacyPlantClimateAfterHarvest();
    // Real generated patch seen in the seed-77 day-72 public WASM run.
    // Match the stock pressure on a bounded native midnight fixture.
    {
        constexpr ChunkCoord region{26,27};
        constexpr ResourceNodeId plantId=8830580813408763938ULL;
        constexpr int midnight=72*SimulationMinutesPerDay;
        Simulation continuous{77,0,4};
        auto& world=continuous.world();
        world.minute=midnight-1;
        world.materializeNaturalChunk(region);
        const auto findPlant=[](World& target){
            const auto it=std::find_if(target.resourceNodes.begin(),target.resourceNodes.end(),
                [](const ResourceNode& n){return n.id==plantId;});
            assert(it!=target.resourceNodes.end());
            return &*it;
        };
        auto* plant=findPlant(world);
        assert(plant->material==MaterialKind::PlantFood && plant->maxQuantity==91);
        assert(plant->pos.x==846 && plant->pos.y==870);
        plant->quantity=84;
        const auto count=world.resourceNodes.size();

        const auto encode=[](const Simulation& sim){
            std::vector<std::uint8_t> out;std::string error;
            if(!encodeSimulationSnapshot(sim.captureSnapshot(),out,&error)){
                std::cerr << "plant ecology save: " << error << '\n';
                std::abort();
            }
            return out;
        };
        const auto before=encode(continuous);
        SimulationStateSnapshot decoded;std::string error;
        assert(decodeSimulationSnapshot(before,decoded,&error));
        Simulation resumed{77,0,4};
        assert(resumed.restoreSnapshot(decoded,&error));
        assert(encode(resumed)==before);
        continuous.step();resumed.step();
        assert(world.minute==midnight && world.resourceNodes.size()==count);
        plant=findPlant(world);
        assert(plant->regenerationPerDay==7 && plant->quantity==91);
        const auto weather=deriveDynamicEnvironment(world.genesisIdentity(),region,midnight);
        const double phase=deriveSimulationCalendar(midnight).annualPhase;
        const double expected=climateClamp01((weather.airTemperatureC-3.0)/12.0)
            *climateClamp01(1.0-std::abs(phase-0.30)*9.0);
        assert(expected>.07 &&std::abs(expected-expected*84.0/91.0)>.005);
        assert(std::abs(plant->flower01-expected)<1e-12 && plant->fruit01==0);
        assert(encode(continuous)==encode(resumed));

        // Controlled wildlife graze on a copy; source plant and weather are
        // real, but positioning a deer on the patch is not a natural outcome.
        {
            WildlifePopulation grazers;
            grazers.worldSeed=77;
            grazers.generationVersion=4;
            grazers.habitat.coord=region;
            auto land=wildlifeLandAdmission(grazers);
            WildlifeAnimal deer;
            deer.species=WildlifeSpecies::Deer;
            auto copy=*plant;
            const auto origin=chunkOriginGrid(region);
            GridPos dry{};
            bool foundDry=false;
            for(int y=0;y<WildlifeCellsPerChunk&&!foundDry;++y)
                for(int x=0;x<WildlifeCellsPerChunk&&!foundDry;++x){
                    const GridPos cell{origin.x+x,origin.y+y};
                    if(land.allows(cell)){dry=cell;foundDry=true;}
                }
            assert(foundDry);
            deer.position=copy.pos=dry;
            std::vector<ResourceNode> browsed{copy};
            assert(wildlifeConsumePlants(grazers,deer,browsed,midnight,land)==3);
            assert(browsed[0].quantity==88 && plant->quantity==91);
            assert(std::abs(browsed[0].flower01-expected*(88.0/91.0))<1e-12);
        }

        // Harvest at this same simulation minute, preserving the effective
        // climate factor. No clock advance or regeneration is permitted.
        const auto observeHarvest=[&](Simulation& sim){
            auto* patch=findPlant(sim.world());
            Inventory gathered;
            assert(patch->harvest(11,gathered)==11 && patch->quantity==80);
            assert(std::abs(patch->flower01-expected*(80.0/91.0))<1e-12);
            assert(patch->harvest(20,gathered)==20 && patch->quantity==60);
            assert(std::abs(patch->flower01-expected*(60.0/91.0))<1e-12);
            assert(patch->harvest(1000,gathered)==60 && patch->quantity==0);
            assert(patch->harvest(1,gathered)==0);
            assert(patch->flower01==0.0 && patch->fruit01==0.0);
            assert(gathered.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==91);
            assert(sim.world().minute==midnight && patch->regenerationPerDay==7);
        };
        observeHarvest(continuous);
        observeHarvest(resumed);
        const auto depleted=encode(continuous);
        assert(depleted==encode(resumed));
        assert(decodeSimulationSnapshot(depleted,decoded,&error));
        assert(findPlant(decoded.world)->flower01==0.0);
        assert(findPlant(decoded.world)->quantity==0);
    }
    World rewound{77}; rewound.materializeNaturalChunk({0,0}); rewound.minute=5;
    advanceNaturalEcology(rewound); assert(validNaturalEcology(rewound));
    World w{77}; w.minute=10000;
    auto& node=w.resourceNodes[2]; node.ecologyMinute=w.minute; node.ensureTrees();
    assert(node.trees[0].bornMinute!=node.trees[1].bornMinute);
    auto delayed=node; delayed.trees.clear(); delayed.ecologyMinute+=5000; delayed.ensureTrees();
    assert(delayed.trees[0].bornMinute==node.trees[0].bornMinute);
    auto rng=w.rng; Inventory inventory;
    const auto id=node.id;
    const int before=node.quantity;
    assert(node.harvest(25,inventory)==25);
    assert(node.quantity==before-25 && node.id==id);
    assert(node.trees[0].remainingWood==0 && node.trees[0].felledMinute==w.minute);
    assert(node.harvest(0,inventory)==0);
    assert(w.rng==rng);
    node.regenerateDay();
    assert(node.trees[0].generation==1 && node.trees[0].bornMinute==w.minute);
    int remaining=0; for(const auto& t:node.trees) remaining+=t.remainingWood;
    assert(remaining==node.quantity);
    SnowpackState snow{{0,0},0.0,0}; DynamicEnvironmentObservation weather;
    weather.simulationMinute=60; weather.airTemperatureC=-5;
    weather.precipitationType=PrecipitationType::Snow; weather.precipitationIntensity01=1;
    advanceSnowpack(snow,weather); const double depth=snow.depthMeters; assert(depth>0);
    advanceSnowpack(snow,weather); assert(snow.depthMeters==depth);
    weather.simulationMinute=120; weather.precipitationType=PrecipitationType::None;
    advanceSnowpack(snow,weather); assert(snow.depthMeters==depth);
    weather.simulationMinute=180; weather.airTemperatureC=10;
    advanceSnowpack(snow,weather); assert(snow.depthMeters<depth);
    Simulation a{77}; a.runMinutes(10);
    auto snapshot=a.captureSnapshot(); snapshot.world.materializeNaturalChunk({0,0});
    snapshot.world.snowpacks.push_back({{0,0},0.17,snapshot.world.minute});
    auto& wood=snapshot.world.resourceNodes[2]; wood.ecologyMinute=snapshot.world.minute; wood.ensureTrees();
    wood.harvest(24,inventory);
    std::vector<std::uint8_t> bytes; std::string error;
    assert(encodeSimulationSnapshot(snapshot,bytes,&error));
    SimulationStateSnapshot decoded; assert(decodeSimulationSnapshot(bytes,decoded,&error));
    assert(decoded.world.snowpacks[0].depthMeters==0.17);
    assert(decoded.world.resourceNodes[2].trees[0].felledMinute==wood.trees[0].felledMinute);
    Simulation b{77},c{77}; assert(b.restoreSnapshot(decoded,&error)); assert(c.restoreSnapshot(decoded,&error));
    b.runMinutes(60); c.runMinutes(60);
    std::vector<std::uint8_t> x,y;
    assert(encodeSimulationSnapshot(b.captureSnapshot(),x,&error));
    assert(encodeSimulationSnapshot(c.captureSnapshot(),y,&error)); assert(x==y);
    const char marker[]={'L','L','E','C','O','L','0','1'};
    const auto found=std::search(bytes.begin(),bytes.end(),marker,marker+8);
    std::vector<std::uint8_t> legacy(bytes.begin(),found);
    assert(decodeSimulationSnapshot(legacy,decoded,&error));
    assert(decoded.world.snowpacks.empty());
    assert(c.restoreSnapshot(decoded,&error)); c.runMinutes(2);
    bytes.pop_back(); assert(!decodeSimulationSnapshot(bytes,decoded,&error));
    Simulation v4{77,0,4}; v4.setupNewGame();
    assert(v4.world().characters.size()==4 && v4.world().facilities.empty());
    const auto residentId=v4.world().characters.front().id;
    v4.runMinutes(40);
    assert(encodeSimulationSnapshot(v4.captureSnapshot(),bytes,&error));
    assert(decodeSimulationSnapshot(bytes,decoded,&error));
    Simulation v4Copy{77,0,4}; assert(v4Copy.restoreSnapshot(decoded,&error));
    assert(v4Copy.world().characters.front().id==residentId);
    v4.runMinutes(10); v4Copy.runMinutes(10);
    assert(encodeSimulationSnapshot(v4.captureSnapshot(),x,&error));
    assert(encodeSimulationSnapshot(v4Copy.captureSnapshot(),y,&error)); assert(x==y);
}
