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

// ---- E09 request/step-scoped wildlife plant view -------------------------
// The wildlife boundary keeps no persistent World index: positions are
// derived from the live World on demand inside the hourly/midnight block and
// stock is always debited from the live resourceNodes entry. The generated
// patch position authority is the intended E09 change; everything else is
// preserved, including the public legacy compatibility callback contract.

template <typename T,typename=void> struct WildlifeScopeHasPlantIndex : std::false_type {};
template <typename T> struct WildlifeScopeHasPlantIndex<T,std::void_t<
    decltype(std::declval<T&>().wildlifePlantIndex)>> : std::true_type {};
template <typename T,typename=void> struct WildlifeScopeHasRevision : std::false_type {};
template <typename T> struct WildlifeScopeHasRevision<T,std::void_t<
    decltype(std::declval<T&>().naturalResourceStructureRevision)>> : std::true_type {};
template <typename T,typename=void> struct WildlifeScopeHasInvalidate : std::false_type {};
template <typename T> struct WildlifeScopeHasInvalidate<T,std::void_t<
    decltype(std::declval<T&>().invalidateWildlifePlantIndex())>> : std::true_type {};
static_assert(!WildlifeScopeHasPlantIndex<World>::value
    && "E09 request scope must not add a persistent plant index to World");
static_assert(!WildlifeScopeHasRevision<World>::value
    && "E09 request scope must not add a persistent structure revision to World");
static_assert(!WildlifeScopeHasInvalidate<World>::value
    && "E09 request scope must not add an invalidation hook to World");

struct WildlifeScopeOutcome {
    int a=-1,b=-1,c=-1;
    double hunger=-1.0;
    int dx=0,dy=0;
};

struct WildlifeScopeMutationFixture {
    Simulation sim{77,0,4};
    GridPos nearPos{};
    GridPos remotePos{};
    std::size_t iA=0;
    std::size_t iB=0;
};

static void findWildlifeScopeDryPair(
    const WildlifePopulation& pop,GridPos& nearOut,GridPos& remoteOut)
{
    const auto land=wildlifeLandAdmission(pop);
    const auto origin=chunkOriginGrid(pop.habitat.coord);
    bool nearFound=false;
    for(int y=0;y<WildlifeCellsPerChunk && !nearFound;++y)
        for(int x=0;x<WildlifeCellsPerChunk;++x){
            const GridPos p{origin.x+x,origin.y+y};
            if(land.allows(p)){nearOut=p;nearFound=true;break;}
        }
    assert(nearFound);
    bool remoteFound=false;
    for(int y=0;y<WildlifeCellsPerChunk && !remoteFound;++y)
        for(int x=0;x<WildlifeCellsPerChunk;++x){
            const GridPos p{origin.x+x,origin.y+y};
            const int d=std::abs(p.x-nearOut.x)+std::abs(p.y-nearOut.y);
            if(d>=20 && land.allows(p)){remoteOut=p;remoteFound=true;break;}
        }
    assert(remoteFound);
}

static void findWildlifeScopeDryCells(
    const WildlifePopulation& pop,GridPos& nearOut,GridPos& neighborOut)
{
    const auto land=wildlifeLandAdmission(pop);
    const auto origin=chunkOriginGrid(pop.habitat.coord);
    bool found=false;
    for(int y=0;y<WildlifeCellsPerChunk && !found;++y)
        for(int x=0;x<WildlifeCellsPerChunk && !found;++x){
            const GridPos p{origin.x+x,origin.y+y};
            if(!land.allows(p)) continue;
            for(const GridPos d:WildlifeCardinalSteps){
                const GridPos q{p.x+d.x,p.y+d.y};
                if(wildlifeLandStepAllowed(land,p,q)){
                    nearOut=p;neighborOut=q;found=true;break;
                }
            }
        }
    assert(found);
}

static void findWildlifeScopeDryLine(
    const WildlifePopulation& pop,GridPos& firstOut,GridPos& secondOut,GridPos& endOut)
{
    const auto land=wildlifeLandAdmission(pop);
    const auto origin=chunkOriginGrid(pop.habitat.coord);
    for(const GridPos d:WildlifeCardinalSteps){
        for(int y=0;y<WildlifeCellsPerChunk;++y)
            for(int x=0;x<WildlifeCellsPerChunk;++x){
                const GridPos p{origin.x+x,origin.y+y};
                const GridPos q{p.x+d.x,p.y+d.y};
                const GridPos r{q.x+d.x,q.y+d.y};
                const GridPos s{r.x+d.x,r.y+d.y};
                if(wildlifeLandStepAllowed(land,p,q)
                   && wildlifeLandStepAllowed(land,q,r)
                   && wildlifeLandStepAllowed(land,r,s)){
                    firstOut=p;secondOut=q;endOut=s;return;
                }
            }
    }
    assert(false && "no dry three-step line in habitat");
}

static WildlifeScopeMutationFixture wildlifeScopeMutationFixture(bool midnight)
{
    constexpr ResourceNodeId idA=990001;
    constexpr ResourceNodeId idB=990002;
    constexpr int quantity=30;
    WildlifeScopeMutationFixture f;
    auto& w=f.sim.world();
    w.minute=59;
    w.resourceNodes.clear();
    w.wildlifeEnabled=true;
    w.materializeNaturalChunk({25,32});
    auto& pop=w.wildlifePopulations.front();
    pop.animals.clear();
    for(auto& n:w.resourceNodes){
        if(n.material==MaterialKind::PlantFood || n.material==MaterialKind::Fiber
           || n.material==MaterialKind::Wood){
            n.trees.clear();n.quantity=0;n.regenerationPerDay=0;
        }
    }
    findWildlifeScopeDryPair(pop,f.nearPos,f.remotePos);
    w.resourceNodes.push_back({idA,MaterialKind::PlantFood,quantity,quantity*2,
        false,0,f.nearPos});
    w.resourceNodes.push_back({idB,MaterialKind::PlantFood,quantity,quantity*2,
        false,0,f.remotePos});
    f.iA=static_cast<std::size_t>(std::find_if(w.resourceNodes.begin(),w.resourceNodes.end(),
        [](const ResourceNode& n){return n.id==idA;})-w.resourceNodes.begin());
    f.iB=static_cast<std::size_t>(std::find_if(w.resourceNodes.begin(),w.resourceNodes.end(),
        [](const ResourceNode& n){return n.id==idB;})-w.resourceNodes.begin());
    f.sim.step(); // minute 59->60: warm step before inserting the deer.
    auto deer=wildlifeCreateAnimal(pop,WildlifeSpecies::Deer,true);
    deer.sex=WildlifeSex::Male;
    deer.hunger01=0.5;
    deer.position=f.nearPos;
    pop.animals.push_back(deer);
    w.minute=midnight?1439:119;
    return f;
}

static WildlifeScopeOutcome wildlifeScopeOutcome(const GridPos& nearPos,const World& w)
{
    WildlifeScopeOutcome o;
    for(const auto& n:w.resourceNodes){
        if(n.id==990001) o.a=n.quantity;
        else if(n.id==990002) o.b=n.quantity;
        else if(n.id==990003) o.c=n.quantity;
    }
    assert(!w.wildlifePopulations.empty() && !w.wildlifePopulations.front().animals.empty());
    const auto& a=w.wildlifePopulations.front().animals.front();
    o.hunger=a.hunger01;
    o.dx=a.position.x-nearPos.x;
    o.dy=a.position.y-nearPos.y;
    return o;
}

static void verifyWildlifeRequestScopeStructure()
{
    // The static_assert checks above own the World structural contract; there
    // is no persistent index, revision or invalidation hook to exercise.
    std::cout<<"wildlife request scope structural contract passed"<<std::endl;
}

static std::vector<std::uint8_t> wildlifeScopeEncode(const Simulation& sim)
{
    std::vector<std::uint8_t> bytes;std::string error;
    if(!encodeSimulationSnapshot(sim.captureSnapshot(),bytes,&error)){
        std::cerr<<"wildlife scope encode: "<<error<<std::endl;
        std::abort();
    }
    return bytes;
}

static void wildlifeScopeRestore(
    Simulation& sim,const std::vector<std::uint8_t>& bytes)
{
    SimulationStateSnapshot decoded;std::string error;
    assert(decodeSimulationSnapshot(bytes,decoded,&error));
    assert(sim.restoreSnapshot(decoded,&error));
}

static void verifyWildlifeRequestScopeMutations()
{
    enum class Mutation { Swap, MovePos, ReplaceId, StoneToPlant };
    const char* names[]={"swap","move-pos","replace-id","stone->plantfood"};
    std::cout<<"wildlife-request-scope mutations: 4 mutations x hourly/midnight"<<std::endl;
    for(const bool midnight:{false,true}){
        // Normal control: an unmutated boundary must match a binary restore
        // and keep the existing single-source outcome.
        {
            auto f=wildlifeScopeMutationFixture(midnight);
            const auto before=wildlifeScopeEncode(f.sim);
            Simulation cold{77,0,4};
            wildlifeScopeRestore(cold,before);
            assert(wildlifeScopeEncode(cold)==before);
            f.sim.step();cold.step();
            const auto warm=wildlifeScopeOutcome(f.nearPos,f.sim.world());
            const auto restored=wildlifeScopeOutcome(f.nearPos,cold.world());
            assert(warm.a==restored.a && warm.b==restored.b && warm.c==restored.c
                && warm.hunger==restored.hunger && warm.dx==restored.dx && warm.dy==restored.dy);
            assert(wildlifeScopeEncode(f.sim)==wildlifeScopeEncode(cold));
            if(!midnight){
                assert(warm.a==30 && warm.b==30 && warm.hunger==0.5
                    && warm.dx==0 && warm.dy==0);
            }else{
                assert(warm.a==27 && warm.b==30 && std::abs(warm.hunger-0.34)<1e-12
                    && warm.dx==0 && warm.dy==0);
            }
        }
        for(const Mutation mutation:{Mutation::Swap,Mutation::MovePos,
                                    Mutation::ReplaceId,Mutation::StoneToPlant}){
            auto f=wildlifeScopeMutationFixture(midnight);
            auto& w=f.sim.world();
            switch(mutation){
                case Mutation::Swap:
                    std::swap(w.resourceNodes[f.iA],w.resourceNodes[f.iB]);
                    break;
                case Mutation::MovePos:
                    w.resourceNodes[f.iA].pos=f.remotePos;
                    break;
                case Mutation::ReplaceId:
                    w.resourceNodes[f.iA]=ResourceNode{
                        990003,MaterialKind::PlantFood,30,60,false,0,f.remotePos};
                    break;
                case Mutation::StoneToPlant:
                    w.resourceNodes[f.iA].material=MaterialKind::PlantFood;
                    break;
            }
            const auto mutatedBytes=wildlifeScopeEncode(f.sim);
            Simulation cold{77,0,4};
            wildlifeScopeRestore(cold,mutatedBytes);
            assert(wildlifeScopeEncode(cold)==mutatedBytes);
            f.sim.step();cold.step();
            const auto warm=wildlifeScopeOutcome(f.nearPos,f.sim.world());
            const auto restored=wildlifeScopeOutcome(f.nearPos,cold.world());
            assert(warm.a==restored.a && warm.b==restored.b && warm.c==restored.c
                && warm.hunger==restored.hunger
                && warm.dx==restored.dx && warm.dy==restored.dy);
            assert(wildlifeScopeEncode(f.sim)==wildlifeScopeEncode(cold));
            if(!midnight){
                switch(mutation){
                    case Mutation::Swap:
                        assert(warm.a==30 && warm.b==30 && warm.hunger==0.5
                            && warm.dx==0 && warm.dy==0);
                        break;
                    case Mutation::MovePos:
                        assert(warm.a==30 && warm.b==30 && warm.hunger==0.5
                            && warm.dx==1 && warm.dy==0);
                        break;
                    case Mutation::ReplaceId:
                        assert(warm.a==-1 && warm.b==30 && warm.c==30 && warm.hunger==0.5
                            && warm.dx==1 && warm.dy==0);
                        break;
                    case Mutation::StoneToPlant:
                        assert(warm.a==30 && warm.b==30 && warm.hunger==0.5
                            && warm.dx==0 && warm.dy==0);
                        break;
                }
            }else{
                switch(mutation){
                    case Mutation::Swap:
                        assert(warm.a==27 && warm.b==30 && std::abs(warm.hunger-0.34)<1e-12
                            && warm.dx==0 && warm.dy==0);
                        break;
                    case Mutation::MovePos:
                        assert(warm.a==30 && warm.b==30 && std::abs(warm.hunger-0.62)<1e-12
                            && warm.dx==0 && warm.dy==0);
                        break;
                    case Mutation::ReplaceId:
                        assert(warm.a==-1 && warm.b==30 && warm.c==30
                            && std::abs(warm.hunger-0.62)<1e-12
                            && warm.dx==0 && warm.dy==0);
                        break;
                    case Mutation::StoneToPlant:
                        assert(warm.a==27 && warm.b==30 && std::abs(warm.hunger-0.34)<1e-12
                            && warm.dx==0 && warm.dy==0);
                        break;
                }
            }
            std::cout<<"  ["<<(midnight?"midnight":"hourly")<<" "<<names[static_cast<int>(mutation)]
                <<"] A="<<warm.a<<" B="<<warm.b<<" C="<<warm.c
                <<" hunger="<<warm.hunger<<std::endl;
        }
    }
}

static int wildlifeScopeSeasonMidnight(const World& world,bool fruit)
{
    constexpr ChunkCoord region{25,32};
    for(int day=1;day<=SimulationDaysPerYear;++day){
        const int minute=day*SimulationMinutesPerDay;
        const auto weather=deriveDynamicEnvironment(
            world.genesisIdentity(),region,minute);
        const double phase=deriveSimulationCalendar(minute).annualPhase;
        const double factor=climateClamp01((weather.airTemperatureC-3.0)/12.0)
            *climateClamp01(1.0-std::abs(phase-(fruit?0.60:0.30))*(fruit?7.0:9.0));
        if(factor>0.15) return minute;
    }
    assert(false && "no active plant phenology midnight in the fixture chunk");
    return 0;
}

static Simulation wildlifeScopePlantFixture(
    int midnight,int quantity,GridPos& nearPos,GridPos& remotePos)
{
    Simulation sim{77,0,4};
    auto& w=sim.world();
    w.minute=midnight-1;
    w.resourceNodes.clear();
    w.wildlifeEnabled=true;
    w.materializeNaturalChunk({25,32});
    auto& pop=w.wildlifePopulations.front();
    pop.animals.clear();
    pop.dayIndex=midnight/SimulationMinutesPerDay-1;
    for(auto& n:w.resourceNodes){
        if(n.material==MaterialKind::PlantFood || n.material==MaterialKind::Fiber
           || n.material==MaterialKind::Wood){
            n.trees.clear();n.quantity=0;n.regenerationPerDay=0;
        }
    }
    findWildlifeScopeDryPair(pop,nearPos,remotePos);
    w.resourceNodes.push_back({880001,MaterialKind::PlantFood,quantity,20,
        false,0,nearPos});
    return sim;
}

static void wildlifeScopeAddDeer(Simulation& sim,GridPos position,double hunger)
{
    auto& pop=sim.world().wildlifePopulations.front();
    auto deer=wildlifeCreateAnimal(pop,WildlifeSpecies::Deer,true);
    deer.sex=WildlifeSex::Male;
    deer.hunger01=hunger;
    deer.position=position;
    pop.animals.push_back(deer);
}

static const ResourceNode& wildlifeScopeFindNode(const World& w,ResourceNodeId id)
{
    const auto it=std::find_if(w.resourceNodes.begin(),w.resourceNodes.end(),
        [&](const ResourceNode& n){return n.id==id;});
    assert(it!=w.resourceNodes.end());
    return *it;
}

static void verifyWildlifeRequestScopeLiveDebit()
{
    // Flower and fruit are refreshed by advanceNaturalEcology before the
    // wildlife block; the live debit must scale them from the current stock.
    for(const bool fruit:{false,true}){
        GridPos nearPos{},remotePos{};
        Simulation probe{77,0,4};
        const int midnight=wildlifeScopeSeasonMidnight(probe.world(),fruit);
        auto control=wildlifeScopePlantFixture(midnight,10,nearPos,remotePos);
        auto test=wildlifeScopePlantFixture(midnight,10,nearPos,remotePos);
        wildlifeScopeAddDeer(test,nearPos,0.5);
        control.step();test.step();
        const auto& before=wildlifeScopeFindNode(control.world(),880001);
        const auto& after=wildlifeScopeFindNode(test.world(),880001);
        const double signalBefore=fruit?before.fruit01:before.flower01;
        const double signalAfter=fruit?after.fruit01:after.flower01;
        assert(before.quantity==10);
        assert(signalBefore>0.01);
        assert(after.quantity==7);
        assert(std::abs(signalAfter-signalBefore*7.0/10.0)<1e-12);
        assert(std::abs(after.flower01-before.flower01*7.0/10.0)<1e-12);
        assert(std::abs(after.fruit01-before.fruit01*7.0/10.0)<1e-12);
        std::cout<<"wildlife-debit "<<(fruit?"fruit":"flower")
            <<" midnight="<<midnight<<" signal "<<signalBefore
            <<" -> "<<signalAfter<<" stock 10 -> "<<after.quantity<<std::endl;

        // Depleting the node zeroes both stored reproductive signals.
        auto empty=wildlifeScopePlantFixture(midnight,2,nearPos,remotePos);
        wildlifeScopeAddDeer(empty,nearPos,0.5);
        empty.step();
        const auto& drained=wildlifeScopeFindNode(empty.world(),880001);
        assert(drained.quantity==0);
        assert(drained.flower01==0.0 && drained.fruit01==0.0);
        assert(std::abs(empty.world().wildlifePopulations.front().animals.front().hunger01
            -(0.62-0.28*2.0/3.0))<1e-12);
    }
    // Wood debit is tree-aware: young regrowth is bitten before stock settles.
    {
        constexpr int midnight=SimulationMinutesPerDay;
        GridPos nearPos{},remotePos{};
        auto build=[&](bool withDeer){
            auto sim=wildlifeScopePlantFixture(midnight,0,nearPos,remotePos);
            auto& w=sim.world();
            ResourceNode wood{880010,MaterialKind::Wood,5,40,false,0,nearPos};
            wood.trees.push_back({0,midnight-100,2,2,-1,0});
            wood.trees.push_back({1,midnight-100,4,4,-1,0});
            w.resourceNodes.push_back(wood);
            if(withDeer) wildlifeScopeAddDeer(sim,nearPos,0.5);
            return sim;
        };
        auto control=build(false);
        auto test=build(true);
        control.step();test.step();
        const auto& untouched=wildlifeScopeFindNode(control.world(),880010);
        const auto& eaten=wildlifeScopeFindNode(test.world(),880010);
        assert(untouched.quantity==5 && untouched.trees[0].remainingWood==2
            && untouched.trees[1].remainingWood==4);
        assert(eaten.quantity==2);
        assert(eaten.trees[0].remainingWood==0 && eaten.trees[0].felledMinute==midnight);
        assert(eaten.trees[1].remainingWood==3 && eaten.trees[1].felledMinute==-1);
        const auto& deer=test.world().wildlifePopulations.front().animals.front();
        assert(std::abs(deer.hunger01-0.34)<1e-12);
        std::cout<<"wildlife-debit wood stock 5 -> "<<eaten.quantity
            <<" trees "<<eaten.trees[0].remainingWood<<"/"<<eaten.trees[1].remainingWood
            <<std::endl;
    }
}

static void verifyWildlifeRequestScopeOrdering()
{
    constexpr int midnight=SimulationMinutesPerDay;
    const auto fixture=[&](GridPos& nearPos,GridPos& neighborPos,
                           std::vector<ResourceNode> nodes){
        Simulation sim{77,0,4};
        auto& w=sim.world();
        w.minute=midnight-1;
        w.resourceNodes.clear();
        w.wildlifeEnabled=true;
        w.materializeNaturalChunk({25,32});
        auto& pop=w.wildlifePopulations.front();
        pop.animals.clear();
        w.resourceNodes.clear();
        findWildlifeScopeDryCells(pop,nearPos,neighborPos);
        w.resourceNodes=std::move(nodes);
        wildlifeScopeAddDeer(sim,nearPos,0.5);
        return sim;
    };
    // Duplicate IDs: ascending original resource index wins the equal-distance,
    // equal-id tie (the later duplicate is skipped by the existing >= rule).
    {
        GridPos nearPos{},neighborPos{};
        auto sim=fixture(nearPos,neighborPos,{
            {500,MaterialKind::PlantFood,10,20,false,0,{0,0}},
            {500,MaterialKind::PlantFood,10,20,false,0,{0,0}}});
        sim.world().resourceNodes[0].pos=nearPos;
        sim.world().resourceNodes[1].pos=nearPos;
        sim.step();
        assert(wildlifeScopeFindNode(sim.world(),500).quantity==7);
        assert(sim.world().resourceNodes[1].quantity==10);
    }
    // Lower ID wins an equal-distance tie even at a later original index.
    {
        GridPos nearPos{},neighborPos{};
        auto sim=fixture(nearPos,neighborPos,{
            {600,MaterialKind::PlantFood,10,20,false,0,{0,0}},
            {400,MaterialKind::PlantFood,10,20,false,0,{0,0}}});
        sim.world().resourceNodes[0].pos=nearPos;
        sim.world().resourceNodes[1].pos=nearPos;
        sim.step();
        assert(sim.world().resourceNodes[0].quantity==10);
        assert(wildlifeScopeFindNode(sim.world(),400).quantity==7);
    }
    // Distance is ranked before the ID tie-break.
    {
        GridPos nearPos{},neighborPos{};
        auto sim=fixture(nearPos,neighborPos,{
            {100,MaterialKind::PlantFood,10,20,false,0,{0,0}},
            {200,MaterialKind::PlantFood,10,20,false,0,{0,0}}});
        sim.world().resourceNodes[0].pos=neighborPos;
        sim.world().resourceNodes[1].pos=nearPos;
        sim.step();
        assert(sim.world().resourceNodes[0].quantity==10);
        assert(wildlifeScopeFindNode(sim.world(),200).quantity==7);
    }
    // ID 0 has no generated patch match and keeps its literal position.
    {
        GridPos nearPos{},neighborPos{};
        auto sim=fixture(nearPos,neighborPos,{
            {0,MaterialKind::PlantFood,10,20,false,0,{0,0}}});
        sim.world().resourceNodes[0].pos=nearPos;
        sim.step();
        assert(sim.world().resourceNodes[0].quantity==7);
    }
    // A non-generated node falls back to its literal stored position.
    {
        GridPos nearPos{},neighborPos{};
        auto sim=fixture(nearPos,neighborPos,{
            {770001,MaterialKind::PlantFood,10,20,false,0,{0,0}}});
        sim.world().resourceNodes[0].pos=nearPos;
        sim.step();
        assert(sim.world().resourceNodes[0].quantity==7);
    }
    std::cout<<"wildlife ordering/id0/fallback passed"<<std::endl;
}

static void verifyWildlifeRequestScopeCompetition()
{
    constexpr int midnight=SimulationMinutesPerDay;
    const auto build=[&](int stock){
        Simulation sim{77,0,4};
        auto& w=sim.world();
        w.minute=midnight-1;
        w.resourceNodes.clear();
        w.wildlifeEnabled=true;
        w.materializeNaturalChunk({25,32});
        auto& pop=w.wildlifePopulations.front();
        pop.animals.clear();
        w.resourceNodes.clear();
        GridPos nearPos{},neighborPos{};
        findWildlifeScopeDryCells(pop,nearPos,neighborPos);
        w.resourceNodes.push_back({880020,MaterialKind::PlantFood,stock,20,
            false,0,nearPos});
        wildlifeScopeAddDeer(sim,nearPos,0.5);
        wildlifeScopeAddDeer(sim,nearPos,0.5);
        return sim;
    };
    {
        auto sim=build(5);
        sim.step();
        assert(sim.world().resourceNodes[0].quantity==0);
        const auto& animals=sim.world().wildlifePopulations.front().animals;
        assert(animals.size()==2);
        assert(std::abs(animals[0].hunger01-0.34)<1e-12);
        assert(std::abs(animals[1].hunger01-(0.62-0.28*2.0/3.0))<1e-12);
    }
    {
        auto sim=build(4);
        sim.step();
        assert(sim.world().resourceNodes[0].quantity==0);
        const auto& animals=sim.world().wildlifePopulations.front().animals;
        assert(std::abs(animals[0].hunger01-0.34)<1e-12);
        assert(std::abs(animals[1].hunger01-(0.62-0.28*1.0/3.0))<1e-12);
    }
    {
        auto sim=build(0);
        sim.step();
        assert(sim.world().resourceNodes[0].quantity==0);
        const auto& animals=sim.world().wildlifePopulations.front().animals;
        assert(std::abs(animals[0].hunger01-0.62)<1e-12);
        assert(std::abs(animals[1].hunger01-0.62)<1e-12);
    }
    std::cout<<"wildlife competition/live quantity0 passed"<<std::endl;
}

static void verifyWildlifeLegacyPublicContract()
{
    WildlifePopulation pop;
    pop.worldSeed=77;
    pop.generationVersion=4;
    pop.habitat.available=true;
    pop.habitat.coord={25,32};
    pop.nextSerial=1;
    const auto land=wildlifeLandAdmission(pop);
    GridPos nearPos{},neighborPos{},firstLine{},secondLine{},endLine{};
    findWildlifeScopeDryCells(pop,nearPos,neighborPos);
    findWildlifeScopeDryLine(pop,firstLine,secondLine,endLine);
    auto deer=wildlifeCreateAnimal(pop,WildlifeSpecies::Deer,true);
    deer.sex=WildlifeSex::Male;
    deer.position=nearPos;
    deer.hunger01=0.5;

    std::vector<ResourceNodeId> calls;
    const WildlifePlantPosition compat=[&](const ResourceNode& node)->GridPos{
        calls.push_back(node.id);
        if(node.id==10) return nearPos;
        if(node.id==14) return neighborPos;
        return GridPos{0,0};
    };
    std::vector<ResourceNode> resources{
        {0,MaterialKind::PlantFood,5,10,false,0,{0,0}},
        {10,MaterialKind::PlantFood,5,10,false,0,{0,0}},
        {11,MaterialKind::PlantFood,5,10,false,0,neighborPos},
        {12,MaterialKind::Stone,5,10,false,0,{0,0}},
        {13,MaterialKind::Fiber,5,10,false,0,{0,0}},
        {14,MaterialKind::Wood,5,10,false,0,{0,0}},
        {15,MaterialKind::Water,5,10,false,0,{0,0}}};
    GridPos selected{};
    const auto* nearest=wildlifeNearestPlant(
        pop,deer,resources,1440,2,land,&compat,&selected);
    assert(nearest==&resources[1]);
    assert(sameGridPos(selected,nearPos));
    // Only id!=0 plant nodes with a {0,0} stored position call the legacy
    // callback, once each in ascending resource order.
    assert((calls==std::vector<ResourceNodeId>{10,13,14}));

    // Equal-distance selection precedence is preserved for public callers.
    {
        std::vector<ResourceNode> nodes{
            {20,MaterialKind::PlantFood,5,10,false,0,nearPos},
            {20,MaterialKind::PlantFood,5,10,false,0,nearPos}};
        assert(wildlifeNearestPlant(pop,deer,nodes,1440,2,land)==&nodes[0]);
    }
    {
        std::vector<ResourceNode> nodes{
            {30,MaterialKind::PlantFood,5,10,false,0,nearPos},
            {25,MaterialKind::PlantFood,5,10,false,0,nearPos}};
        assert(wildlifeNearestPlant(pop,deer,nodes,1440,2,land)==&nodes[1]);
    }
    {
        std::vector<ResourceNode> nodes{
            {5,MaterialKind::PlantFood,5,10,false,0,neighborPos},
            {99,MaterialKind::PlantFood,5,10,false,0,nearPos}};
        assert(wildlifeNearestPlant(pop,deer,nodes,1440,2,land)==&nodes[1]);
    }
    {
        std::vector<ResourceNode> nodes{
            {0,MaterialKind::PlantFood,5,10,false,0,nearPos}};
        calls.clear();
        assert(wildlifeNearestPlant(pop,deer,nodes,1440,2,land,&compat)==&nodes[0]);
        assert(calls.empty());
    }
    {
        std::vector<ResourceNode> nodes{
            {40,MaterialKind::PlantFood,5,10,false,0,nearPos},
            {41,MaterialKind::PlantFood,5,10,false,0,neighborPos}};
        std::vector<GridPos> approachCalls;
        const WildlifePlantApproachable approachable=[&](GridPos p){
            approachCalls.push_back(p);
            return sameGridPos(p,neighborPos);
        };
        (void)approachable;
        selected={};
        assert(wildlifeNearestPlant(pop,deer,nodes,1440,2,land,nullptr,
            &selected,&approachable)==&nodes[1]);
        assert(sameGridPos(selected,neighborPos));
        assert(approachCalls.size()==2 && sameGridPos(approachCalls[0],nearPos)
            && sameGridPos(approachCalls[1],neighborPos));
    }

    // Public consume keeps the callback contract and debits live stock.
    {
        std::vector<ResourceNode> nodes{
            {0,MaterialKind::PlantFood,5,10,false,0,{0,0}},
            {10,MaterialKind::PlantFood,5,10,false,0,{0,0}},
            {13,MaterialKind::Fiber,5,10,false,0,{0,0}},
            {14,MaterialKind::Wood,5,10,false,0,{0,0}}};
        calls.clear();
        assert(wildlifeConsumePlants(pop,deer,nodes,1440,land,&compat)==3);
        assert(nodes[1].quantity==2);
        assert((calls==std::vector<ResourceNodeId>{10,13,14}));
        calls.clear();
        assert(wildlifeConsumePlants(pop,deer,nodes,1440,land,&compat)==2);
        assert(nodes[1].quantity==0);
        assert((calls==std::vector<ResourceNodeId>{10,13,14}));
        assert(wildlifeConsumePlants(pop,deer,nodes,1440,land,&compat)==0);
        assert((calls==std::vector<ResourceNodeId>{10,13,14,10,13,14}));
        std::vector<ResourceNode> plain{
            {10,MaterialKind::PlantFood,5,10,false,0,nearPos}};
        deer.hunger01=0.5;
        assert(wildlifeConsumePlants(pop,deer,plain,1440)==3);
        assert(plain[0].quantity==2);
    }
    // Public approach still moves one dry step toward the resolved target.
    {
        auto mover=wildlifeCreateAnimal(pop,WildlifeSpecies::Deer,true);
        mover.sex=WildlifeSex::Male;
        mover.position=firstLine;
        mover.hunger01=0.5;
        const WildlifePlantPosition targetCompat=[&](const ResourceNode& node)->GridPos{
            calls.push_back(node.id);
            return node.id==50?endLine:GridPos{0,0};
        };
        std::vector<ResourceNode> nodes{
            {50,MaterialKind::PlantFood,5,10,false,0,{0,0}}};
        calls.clear();
        assert(wildlifeApproachPlants(
            pop,mover,nodes,1440,{},land,&targetCompat));
        assert(sameGridPos(mover.position,secondLine));
        assert((calls==std::vector<ResourceNodeId>{50}));
    }
    // Public hourly and daily wrappers preserve the same callback order.
    {
        WildlifePopulation hourly;
        hourly.worldSeed=77;
        hourly.generationVersion=4;
        hourly.habitat.available=true;
        hourly.habitat.coord={25,32};
        hourly.nextSerial=1;
        auto walker=wildlifeCreateAnimal(hourly,WildlifeSpecies::Deer,true);
        walker.sex=WildlifeSex::Male;
        walker.position=nearPos;
        walker.hunger01=0.5;
        hourly.animals.push_back(walker);
        std::vector<ResourceNode> nodes{
            {0,MaterialKind::PlantFood,5,10,false,0,{0,0}},
            {10,MaterialKind::PlantFood,5,10,false,0,{0,0}},
            {13,MaterialKind::Fiber,5,10,false,0,{0,0}},
            {14,MaterialKind::Wood,5,10,false,0,{0,0}}};
        calls.clear();
        stepWildlifeHour(hourly,24,{},&nodes,&compat);
        assert((calls==std::vector<ResourceNodeId>{10,13,14}));
    }
    {
        WildlifePopulation daily;
        daily.worldSeed=77;
        daily.generationVersion=4;
        daily.habitat.available=true;
        daily.habitat.coord={25,32};
        daily.nextSerial=1;
        auto feeder=wildlifeCreateAnimal(daily,WildlifeSpecies::Deer,true);
        feeder.sex=WildlifeSex::Male;
        feeder.position=nearPos;
        feeder.hunger01=0.5;
        daily.animals.push_back(feeder);
        std::vector<ResourceNode> nodes{
            {0,MaterialKind::PlantFood,5,10,false,0,{0,0}},
            {10,MaterialKind::PlantFood,5,10,false,0,{0,0}},
            {13,MaterialKind::Fiber,5,10,false,0,{0,0}},
            {14,MaterialKind::Wood,5,10,false,0,{0,0}}};
        calls.clear();
        const auto report=stepWildlifeDay(daily,1,{},&nodes,&compat);
        assert(report.advanced);
        assert(nodes[1].quantity==2);
        assert(std::abs(daily.animals.front().hunger01-0.34)<1e-12);
        assert((calls==std::vector<ResourceNodeId>{10,13,14}));
    }
    std::cout<<"wildlife legacy public contract passed"<<std::endl;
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
    verifyWildlifeRequestScopeStructure();
    verifyWildlifeRequestScopeMutations();
    verifyWildlifeRequestScopeLiveDebit();
    verifyWildlifeRequestScopeOrdering();
    verifyWildlifeRequestScopeCompetition();
    verifyWildlifeLegacyPublicContract();
    verifyNonOriginWildlifePlantOwner();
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
