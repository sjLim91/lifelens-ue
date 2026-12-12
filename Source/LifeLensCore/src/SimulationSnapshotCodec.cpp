#include "lifelens/ResidentProductionPlanCodec.h"
#include "lifelens/ArtifactSnapshotCodec.h"
#include "lifelens/NaturalEcologyValidation.h"
#include "lifelens/DependentEscortSnapshotCodec.h"
#include "lifelens/DependentRestSnapshotCodec.h"
#include "lifelens/NaturalEcologySnapshotCodec.h"
#include "lifelens/AutonomousGoalActionLinkSnapshotCodec.h"
#include "lifelens/ResidentGatherGoalSnapshotCodec.h"
#include "lifelens/ResidentCognitiveActionLinkSnapshotCodec.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/CivilizationSnapshotCodec.h"
#include "lifelens/EnvironmentalResidueSnapshotCodec.h"
#include "lifelens/PrimitiveSanitationSnapshotCodec.h"
#include "lifelens/SimulationRulesetSnapshotCodec.h"
#include "lifelens/SocialKnowledgeSnapshotCodec.h"
#include "lifelens/WorldGenerationSnapshotCodec.h"
#include "lifelens/HealthSnapshotCodec.h"
#include "lifelens/TradeJourneySnapshotCodec.h"
#include "lifelens/CognitiveJournalSnapshotCodec.h"
#include "lifelens/EarthScenarioSnapshotCodec.h"

#include <algorithm>
#include <cstdint>
#include <unordered_set>
#include <utility>
#include <vector>

#define encodeSimulationSnapshot encodeSimulationSnapshotBaseBody
#define decodeSimulationSnapshot decodeSimulationSnapshotBaseBody
#include "SimulationSnapshotCodecLegacy.cpp"
#undef encodeSimulationSnapshot
#undef decodeSimulationSnapshot

namespace lifelens {
namespace {

// The validated outer envelopes only shorten a prefix of the original bytes.
struct ReadOnlySnapshotPrefix {
    const std::vector<std::uint8_t>& storage;
    std::size_t length;

    auto begin() const { return storage.cbegin(); }
    auto end() const { return begin()+length; }
    std::size_t size() const { return length; }
    std::uint8_t operator[](std::size_t offset) const { return storage[offset]; }
    ReadOnlySnapshotPrefix prefix(std::size_t count) const { return {storage,count}; }
};

std::uint32_t readBinaryFormatVersion(const ReadOnlySnapshotPrefix& bytes)
{
    if(bytes.size()<12) return 0;
    return static_cast<std::uint32_t>(bytes[8])
        | (static_cast<std::uint32_t>(bytes[9])<<8)
        | (static_cast<std::uint32_t>(bytes[10])<<16)
        | (static_cast<std::uint32_t>(bytes[11])<<24);
}

void writeBinaryFormatVersion(std::vector<std::uint8_t>& bytes,std::uint32_t version)
{
    for(unsigned offset=0;offset<4;++offset)
        bytes[8+offset]=static_cast<std::uint8_t>(version>>(8*offset));
}

bool hasPendingFamilyPlanning(const SimulationStateSnapshot& snapshot)
{
    return std::any_of(snapshot.runtime.begin(),snapshot.runtime.end(),[](const auto& entry){
        const PendingContextAction& action=entry.second.pendingContext;
        return action.active()&&action.kind==ContextActionKind::Social
            &&action.social.intent==SocialIntent::FamilyPlanning;
    });
}

bool validateCivilizationWorldForCodec(const World& world,std::string* error)
{
    std::unordered_set<CharacterId> characterIds;
    for(const Character& character:world.characters){
        if(character.id==0 || !characterIds.insert(character.id).second){
            setError(error,"invalid civilization character id");
            return false;
        }
        if(!validateIndividualCivilizationState(character.civilization,character.id)){
            setError(error,"invalid character civilization state");
            return false;
        }
    }

    std::unordered_set<ResourceNodeId> resourceIds;
    for(const ResourceNode& node:world.resourceNodes){
        if(node.id==0 || !resourceIds.insert(node.id).second
           || !validMaterialKind(node.material) || node.material==MaterialKind::Unknown
           || node.quantity<0 || node.maxQuantity<node.quantity || node.regenerationPerDay<0){
            setError(error,"invalid civilization resource node");
            return false;
        }
    }

    std::unordered_set<StorageId> storageIds;
    for(const StorageSite& storage:world.storageSites){
        if(storage.id==0 || !storageIds.insert(storage.id).second || !validateInventoryState(storage.inventory)){
            setError(error,"invalid civilization storage state");
            return false;
        }
    }
    return true;
}

bool validateEnvironmentalResiduesForCodec(const World& world,std::string* error)
{
    EnvironmentalResidueField rebuilt;
    if(!rebuilt.restoreState(world.environmentalResidues.all())){
        setError(error,"invalid environmental residue state");
        return false;
    }

    std::unordered_set<CharacterId> characterIds;
    for(const Character& character:world.characters) characterIds.insert(character.id);
    for(const auto& residue:world.environmentalResidues.all()){
        if(characterIds.count(residue.sourceCharacter)==0
           || residue.createdMinute>world.minute
           || residue.lastUpdatedMinute>world.minute){
            setError(error,"environmental residue references invalid character or minute");
            return false;
        }
    }
    return true;
}

bool validatePopulationHealthForCodec(const World& world,std::string* error)
{
    for(const Character& character:world.characters){
        if(!validHealthState(character.health)){
            setError(error,"invalid population health state");
            return false;
        }
    }
    return true;
}

bool validatePrimitiveSanitationSitesForCodec(const World& world,std::string* error)
{
    std::unordered_set<CharacterId> characterIds;
    for(const Character& character:world.characters) characterIds.insert(character.id);

    std::unordered_set<SanitationSiteId> siteIds;
    for(const PrimitiveSanitationSite& site:world.primitiveSanitationSites){
        if(!validPrimitiveSanitationSite(site)
           || !siteIds.insert(site.id).second
           || characterIds.count(site.establishedBy)==0
           || site.establishedMinute>world.minute){
            setError(error,"invalid primitive sanitation site state");
            return false;
        }
    }
    return true;
}

bool validateSocialKnowledgeForCodec(
    const SocialKnowledgeBook& book,
    const World& world,
    std::string* error)
{
    SocialKnowledgeBook rebuilt;
    if(!rebuilt.restoreState(book.facts(),book.receipts())){
        setError(error,"invalid social knowledge state");
        return false;
    }

    std::unordered_set<CharacterId> characterIds;
    for(const Character& character:world.characters) characterIds.insert(character.id);

    for(const SocialFact& fact:book.facts()){
        if(characterIds.count(fact.subject)==0 || fact.eventMinute<0 || fact.eventMinute>world.minute){
            setError(error,"social knowledge fact references invalid character or minute");
            return false;
        }
    }
    for(const KnowledgeReceipt& receipt:book.receipts()){
        if(characterIds.count(receipt.holder)==0 ||
           characterIds.count(receipt.originWitness)==0 ||
           characterIds.count(receipt.immediateSource)==0 ||
           characterIds.count(receipt.subject)==0 ||
           receipt.learnedMinute<0 || receipt.learnedMinute>world.minute){
            setError(error,"social knowledge receipt references invalid character or minute");
            return false;
        }
        for(CharacterId id:receipt.transmissionPath){
            if(characterIds.count(id)==0){
                setError(error,"social knowledge path references invalid character");
                return false;
            }
        }
    }
    return true;
}

} // namespace

bool encodeSimulationSnapshot(
    const SimulationStateSnapshot& snapshot,
    std::vector<std::uint8_t>& outBytes,
    std::string* error)
{
    if(!validSimulationRuleset(snapshot.ruleset)){
        setError(error,"invalid simulation ruleset");
        return false;
    }
    if(!validateCivilizationWorldForCodec(snapshot.world,error)) return false;
    if(!validateSocialKnowledgeForCodec(snapshot.socialKnowledge,snapshot.world,error)) return false;
    if(!validateEnvironmentalResiduesForCodec(snapshot.world,error)) return false;
    if(!validatePrimitiveSanitationSitesForCodec(snapshot.world,error)) return false;
    if(!validatePopulationHealthForCodec(snapshot.world,error)) return false;
    if(!validateWorldGenerationSnapshotState(snapshot.world)){
        setError(error,"invalid world generation state");
        return false;
    }

    std::vector<std::uint8_t> body;
    if(!encodeSimulationSnapshotBaseBody(snapshot,body,error)) return false;

    Writer civilizationExtension;
    writeCivilizationSnapshotExtension(civilizationExtension,snapshot.world);
    body.insert(body.end(),civilizationExtension.bytes.begin(),civilizationExtension.bytes.end());

    Writer knowledgeExtension;
    writeSocialKnowledgeSnapshotExtension(knowledgeExtension,snapshot.socialKnowledge);
    body.insert(body.end(),knowledgeExtension.bytes.begin(),knowledgeExtension.bytes.end());

    Writer environmentExtension;
    writeEnvironmentalResidueSnapshotExtension(environmentExtension,snapshot.world.environmentalResidues);
    body.insert(body.end(),environmentExtension.bytes.begin(),environmentExtension.bytes.end());

    Writer sanitationExtension;
    writePrimitiveSanitationSnapshotExtension(
        sanitationExtension,snapshot.world.primitiveSanitationSites);
    body.insert(body.end(),sanitationExtension.bytes.begin(),sanitationExtension.bytes.end());

    Writer worldGenerationExtension;
    writeWorldGenerationSnapshotExtension(worldGenerationExtension,snapshot.world);
    body.insert(body.end(),worldGenerationExtension.bytes.begin(),worldGenerationExtension.bytes.end());

    Writer rulesetExtension;
    writeSimulationRulesetSnapshotExtension(rulesetExtension,snapshot.ruleset);
    body.insert(body.end(),rulesetExtension.bytes.begin(),rulesetExtension.bytes.end());

    // Appended after the existing extension chain so pre-C4 snapshots remain
    // readable: decode treats this extension as optional and defaults health
    // state only when the marker is absent.
    Writer healthExtension;
    writeHealthSnapshotExtension(healthExtension,snapshot.world);
    body.insert(body.end(),healthExtension.bytes.begin(),healthExtension.bytes.end());

    // Trade journey persistence is an optional tail extension. The base v8
    // body and every earlier extension remain byte-layout compatible.
    Writer tradeJourneyExtension;
    writeTradeJourneySnapshotExtension(tradeJourneyExtension,snapshot);
    body.insert(
        body.end(),
        tradeJourneyExtension.bytes.begin(),
        tradeJourneyExtension.bytes.end());

    if(!validCognitiveCausalJournal(snapshot.cognitiveCausalJournal,snapshot.world,snapshot.acceptedCognitiveDecisions)){
        setError(error,"invalid cognitive causal journal");return false;
    }
    // Empty journal adds zero bytes, preserving byte-exact snapshots from
    // simulations that never received an externally accepted thought.
    if(!snapshot.acceptedCognitiveDecisions.empty() ||!snapshot.cognitiveCausalJournal.empty()){
        if(!validCognitiveDecisionJournal(
               snapshot.acceptedCognitiveDecisions,snapshot.world)){
            setError(error,"invalid accepted cognition journal");
            return false;
        }
        Writer cognitionExtension;
        writeCognitiveJournalSnapshotExtension(cognitionExtension,snapshot);
        body.insert(body.end(),cognitionExtension.bytes.begin(),
                    cognitionExtension.bytes.end());
    }

    if(!validNaturalEcology(snapshot.world)){ setError(error,"invalid natural ecology state"); return false; }
    for(const auto& runtime:snapshot.runtime){
        if(!validResidentGatherProspectBinding(runtime.first,runtime.second,snapshot.world.minute,
               snapshot.world.externalPhysicalExecution)){
            setError(error,"invalid resident gather prospect route");
            return false;
        }
        if(!validAttachedAutonomousGoalLink(
               runtime.first,runtime.second.pendingContext,snapshot.world.minute)){
            setError(error,"invalid autonomous goal action attribution");
            return false;
        }
        if(!validAttachedResidentGatherGoal(
               runtime.first,runtime.second.pendingContext,snapshot.world.minute)){
            setError(error,"invalid resident gather goal attribution");
            return false;
        }
        if(!validAttachedResidentCognitiveActionLink(
               runtime.first,runtime.second.pendingContext,
               snapshot.acceptedCognitiveDecisions,snapshot.world.minute)){
            setError(error,"invalid resident cognition action attribution");
            return false;
        }
        if(!validAttachedResidentSuspendedCognitiveLink(
               runtime.first,runtime.second.suspendedGather,
               snapshot.acceptedCognitiveDecisions,snapshot.world.minute)){
            setError(error,"invalid suspended resident cognition attribution");
            return false;
        }
        if(!validResidentSuspendedGatherGoal(
               runtime.first,runtime.second.suspendedGather,snapshot.world.minute)
           ||(runtime.second.suspendedGather.active()
              &&runtime.second.pendingContext.gatherGoal.active()
              &&runtime.second.suspendedGather.goal.goalId
                  ==runtime.second.pendingContext.gatherGoal.goalId)){
            setError(error,"invalid suspended resident gather goal");
            return false;
        }
    }
    if(!validEarthScenarioState(snapshot.world.earthScenario,snapshot.world.genesisIdentity())){
        setError(error,"invalid Earth scenario binding");
        return false;
    }
    // No extension for unbound worlds: old/ordinary saves stay byte-exact.
    if(snapshot.world.earthScenario.available){
        Writer earthExtension;
        writeEarthScenarioSnapshot(earthExtension,snapshot.world);
        body.insert(body.end(),earthExtension.bytes.begin(),earthExtension.bytes.end());
    }
    Writer ecologyExtension;
    writeNaturalEcology(ecologyExtension,snapshot.world);
    body.insert(body.end(),ecologyExtension.bytes.begin(),ecologyExtension.bytes.end());

    // Only a genuinely in-flight goal link requires the extension. Legacy
    // and settled worlds keep byte-exact old v8 saves.
    bool hasGoalLink=false;
    for(const auto& runtime:snapshot.runtime){
        if(runtime.second.pendingContext.autonomousGoal.active()){
            hasGoalLink=true;
            break;
        }
    }
    if(hasGoalLink){
        Writer goalExtension;
        writeAutonomousGoalActionLinkExtension(goalExtension,snapshot);
        body.insert(body.end(),goalExtension.bytes.begin(),
                    goalExtension.bytes.end());
    }
    if(!validDependentEscorts(snapshot)){
        setError(error,"invalid dependent escort state");return false;
    }
    bool hasEscort=false;
    for(const auto& entry:snapshot.runtime)
        hasEscort|=entry.second.dependentEscort.active();
    if(hasEscort){
        Writer escortExtension;writeDependentEscorts(escortExtension,snapshot);
        body.insert(body.end(),escortExtension.bytes.begin(),escortExtension.bytes.end());
    }
    bool hasGatherGoal=false;
    for(const auto& entry:snapshot.runtime)
        hasGatherGoal|=entry.second.pendingContext.gatherGoal.active()
            ||entry.second.suspendedGather.active()
            ||entry.second.gatherProspect.active();
    if(hasGatherGoal){
        Writer gatherExtension;
        writeResidentGatherGoalExtension(gatherExtension,snapshot);
        body.insert(body.end(),gatherExtension.bytes.begin(),gatherExtension.bytes.end());
    }
    // Strictly optional final tail: never alter old byte layouts for residents
    // with no cognition-linked physical action pending. A real issued token
    // has at most one Core-validated resident/accepted-thought link.
    bool hasCognitiveActionLink=false;
    for(const auto& entry:snapshot.runtime)
        hasCognitiveActionLink|=entry.second.pendingContext.cognitiveGoal.active()
            ||entry.second.suspendedGather.cognitiveGoal.active();
    if(hasCognitiveActionLink){
        Writer linkExtension;
        writeResidentCognitiveActionLinkExtension(linkExtension,snapshot);
        body.insert(body.end(),linkExtension.bytes.begin(),linkExtension.bytes.end());
    }
    if(!validDependentRests(snapshot)){
        setError(error,"invalid dependent rest state");return false;
    }
    // Save inactive dependents with the exact old byte shape.
    std::vector<CharacterId> restingChildren;
    for(const auto& entry:snapshot.runtime)
        if(entry.second.dependentRest.active()) restingChildren.push_back(entry.first);
    if(!restingChildren.empty()){
        if(restingChildren.size()>MaxCollectionCount){
            setError(error,"too many dependent rest records");return false;
        }
        std::sort(restingChildren.begin(),restingChildren.end());
        Writer rest;writeDependentRests(rest,restingChildren,snapshot);
        body.insert(body.end(),rest.bytes.begin(),rest.bytes.end());
        Writer footer;footer.u32(static_cast<std::uint32_t>(rest.bytes.size()));
        footer.raw(DependentRestTailMagic,sizeof(DependentRestTailMagic));
        body.insert(body.end(),footer.bytes.begin(),footer.bytes.end());
    }
    if(!validArtifactWorld(snapshot.world)){
        setError(error,"invalid artifact state");return false;
    }
    if(hasArtifactState(snapshot.world)){
        Writer artifact;writeArtifactState(artifact,snapshot.world);
        body.insert(body.end(),artifact.bytes.begin(),artifact.bytes.end());
        Writer footer;footer.u32(static_cast<std::uint32_t>(artifact.bytes.size()));
        footer.raw(ArtifactTailMagic,sizeof(ArtifactTailMagic));
        body.insert(body.end(),footer.bytes.begin(),footer.bytes.end());
    }
    if(!validProductionPlans(snapshot)){setError(error,"invalid resident production plan");return false;}
    if(hasProductionPlans(snapshot)) {
        Writer plan;writeProductionPlans(plan,snapshot);
        body.insert(body.end(),plan.bytes.begin(),plan.bytes.end());
        Writer footer;footer.u32(static_cast<std::uint32_t>(plan.bytes.size()));
        footer.raw(ProductionTailMagic,sizeof(ProductionTailMagic));
        body.insert(body.end(),footer.bytes.begin(),footer.bytes.end());
    }
    if(hasPendingFamilyPlanning(snapshot))
        writeBinaryFormatVersion(body,SimulationSnapshotFamilyPlanningFormatVersion);
    outBytes=std::move(body);
    if(error) error->clear();
    return true;
}

namespace {

bool decodeSimulationSnapshotPrefix(
    const ReadOnlySnapshotPrefix& bytes,
    SimulationStateSnapshot& outSnapshot,
    std::string* error)
{
    // At most two optional outer envelopes (artifact and production). Reject
    // adversarial alternating/nested footers before recursing into the body.
    static thread_local unsigned depth=0;
    struct DecodeDepth {unsigned& value;DecodeDepth(unsigned& d):value(d){++value;}~DecodeDepth(){--value;}} guard(depth);
    if(depth>3){setError(error,"nested snapshot extensions");return false;}
    if(bytes.size()>=12 &&std::equal(bytes.end()-8,bytes.end(),ProductionTailMagic)) {
        const auto footer=bytes.size()-12;std::uint32_t size=0;
        for(unsigned i=0;i<4;++i)size|=static_cast<std::uint32_t>(bytes[footer+i])<<(8*i);
        if(size>footer ||size>16*1024*1024 ||footer-size<12){setError(error,"invalid production tail length");return false;}
        const auto base=bytes.prefix(footer-size);
        SimulationStateSnapshot staged;
        if(!decodeSimulationSnapshotPrefix(base,staged,error))return false;
        if(hasProductionPlans(staged)){setError(error,"duplicate production extension");return false;}
        const std::vector<std::uint8_t> data(bytes.begin()+footer-size,bytes.begin()+footer);
        Reader reader(data);
        if(!readProductionPlans(reader,staged) ||!reader.done()) {setError(error,"invalid production extension");return false;}
        outSnapshot=std::move(staged);if(error)error->clear();return true;
    }
    // Length-delimited final footer avoids interpreting arbitrary memory/log
    // text or an embedded design ID as a tail marker. Old v8 saves add no bytes.
    if(bytes.size()>=12 &&std::equal(bytes.end()-8,bytes.end(),ArtifactTailMagic)){
        const std::size_t footer=bytes.size()-12;
        std::uint32_t size=0;
        for(unsigned i=0;i<4;++i)size|=static_cast<std::uint32_t>(bytes[footer+i])<<(8*i);
        if(size>footer ||size>16*1024*1024 ||footer-size<12){
            setError(error,"invalid artifact tail length");return false;
        }
        const auto base=bytes.prefix(footer-size);
        if(base.size()>=8 &&std::equal(base.end()-8,base.end(),ArtifactTailMagic)){
            setError(error,"duplicate artifact extension");return false;
        }
        SimulationStateSnapshot staged;
        if(!decodeSimulationSnapshotPrefix(base,staged,error))return false;
        if(hasArtifactState(staged.world)){setError(error,"duplicate artifact extension");return false;}
        const std::vector<std::uint8_t> data(bytes.begin()+footer-size,bytes.begin()+footer);
        Reader reader(data);
        if(!readArtifactState(reader,staged.world)||!reader.done()){
            setError(error,"invalid artifact extension");return false;
        }
        outSnapshot=std::move(staged);if(error)error->clear();return true;
    }
    const auto version=readBinaryFormatVersion(bytes);
    const bool familyPlanningReaderRequired=version==SimulationSnapshotFamilyPlanningFormatVersion;
    if(version!=SimulationSnapshotBinaryFormatVersion&&!familyPlanningReaderRequired){
        setError(error,"unsupported snapshot binary format");
        return false;
    }

    auto finalBodyEnd=bytes.end();
    auto restEnd=bytes.end();
    const bool hasRestExtension=bytes.size()>=12
        && std::equal(bytes.end()-8,bytes.end(),DependentRestTailMagic);
    if(hasRestExtension){
        const auto footer=bytes.size()-12;
        std::uint32_t restSize=0;
        for(unsigned i=0;i<4;++i)
            restSize|=static_cast<std::uint32_t>(bytes[footer+i])<<(8*i);
        if(footer<12 || restSize<4+DependentRestRecordBytes || restSize>footer-12
           || restSize>4+MaxCollectionCount*DependentRestRecordBytes
           || (restSize-4)%DependentRestRecordBytes!=0){
            setError(error,"invalid dependent rest snapshot footer");return false;
        }
        restEnd=bytes.begin()+footer;
        finalBodyEnd=restEnd-restSize;
    }
    const auto civilizationMarker=std::find_end(
        bytes.begin()+12,finalBodyEnd,
        CivilizationSnapshotExtensionMagic,
        CivilizationSnapshotExtensionMagic+sizeof(CivilizationSnapshotExtensionMagic));
    if(civilizationMarker==finalBodyEnd){
        setError(error,"missing civilization snapshot extension");
        return false;
    }

    const auto socialMarker=std::find_end(
        civilizationMarker,finalBodyEnd,
        SocialKnowledgeSnapshotExtensionMagic,
        SocialKnowledgeSnapshotExtensionMagic+sizeof(SocialKnowledgeSnapshotExtensionMagic));
    if(socialMarker==finalBodyEnd || socialMarker<=civilizationMarker){
        setError(error,"missing social knowledge snapshot extension");
        return false;
    }

    const auto environmentMarker=std::find_end(
        socialMarker,finalBodyEnd,
        EnvironmentalResidueSnapshotExtensionMagic,
        EnvironmentalResidueSnapshotExtensionMagic+sizeof(EnvironmentalResidueSnapshotExtensionMagic));
    if(environmentMarker==finalBodyEnd || environmentMarker<=socialMarker){
        setError(error,"missing environmental residue snapshot extension");
        return false;
    }

    const auto sanitationMarker=std::find_end(
        environmentMarker,finalBodyEnd,
        PrimitiveSanitationSnapshotExtensionMagic,
        PrimitiveSanitationSnapshotExtensionMagic+sizeof(PrimitiveSanitationSnapshotExtensionMagic));
    if(sanitationMarker==finalBodyEnd || sanitationMarker<=environmentMarker){
        setError(error,"missing primitive sanitation snapshot extension");
        return false;
    }

    const auto worldGenerationMarker=std::find_end(
        sanitationMarker,finalBodyEnd,
        WorldGenerationSnapshotExtensionMagic,
        WorldGenerationSnapshotExtensionMagic+sizeof(WorldGenerationSnapshotExtensionMagic));
    if(worldGenerationMarker==finalBodyEnd || worldGenerationMarker<=sanitationMarker){
        setError(error,"missing world generation snapshot extension");
        return false;
    }

    const auto rulesetMarker=std::find_end(
        worldGenerationMarker,finalBodyEnd,
        SimulationRulesetSnapshotExtensionMagic,
        SimulationRulesetSnapshotExtensionMagic+sizeof(SimulationRulesetSnapshotExtensionMagic));
    if(rulesetMarker==finalBodyEnd || rulesetMarker<=worldGenerationMarker){
        setError(error,"missing simulation ruleset snapshot extension");
        return false;
    }

    std::vector<std::uint8_t> baseBody(bytes.begin(),civilizationMarker);
    std::vector<std::uint8_t> civilizationBytes(civilizationMarker,socialMarker);
    std::vector<std::uint8_t> knowledgeBytes(socialMarker,environmentMarker);
    std::vector<std::uint8_t> environmentBytes(environmentMarker,sanitationMarker);
    std::vector<std::uint8_t> sanitationBytes(sanitationMarker,worldGenerationMarker);
    std::vector<std::uint8_t> worldGenerationBytes(worldGenerationMarker,rulesetMarker);
    const auto healthMarker=std::find_end(
        rulesetMarker,finalBodyEnd,
        HealthSnapshotExtensionMagic,
        HealthSnapshotExtensionMagic+sizeof(HealthSnapshotExtensionMagic));
    const bool hasHealthExtension=
        healthMarker!=finalBodyEnd && healthMarker>rulesetMarker;

    const auto tradeJourneyMarker=std::find_end(
        rulesetMarker,finalBodyEnd,
        TradeJourneySnapshotExtensionMagic,
        TradeJourneySnapshotExtensionMagic
            +sizeof(TradeJourneySnapshotExtensionMagic));
    const bool hasTradeJourneyExtension=
        tradeJourneyMarker!=finalBodyEnd
        && tradeJourneyMarker>rulesetMarker
        && (!hasHealthExtension || tradeJourneyMarker>healthMarker);

    const auto ecologyMarker=std::find_end(bytes.begin()+12,finalBodyEnd,NaturalEcologyMagic,NaturalEcologyMagic+sizeof(NaturalEcologyMagic));
    if(hasRestExtension && ecologyMarker==finalBodyEnd){
        setError(error,"misplaced dependent rest snapshot extension");return false;
    }
    // This optional binary tail can only follow ecology. Earlier payloads
    // contain ordinary resident-memory and log strings; the same eight
    // characters there must never be interpreted as an extension header.
    const auto gatherGoalSearchBegin=ecologyMarker!=finalBodyEnd
        ? ecologyMarker+sizeof(NaturalEcologyMagic) : finalBodyEnd;
    const auto cognitiveActionMarker=std::find_end(
        gatherGoalSearchBegin,finalBodyEnd,
        ResidentCognitiveActionLinkExtensionMagic,
        ResidentCognitiveActionLinkExtensionMagic
            +sizeof(ResidentCognitiveActionLinkExtensionMagic));
    const bool hasCognitiveActionExtension=cognitiveActionMarker!=finalBodyEnd;
    const auto finalTailEnd=hasCognitiveActionExtension
        ?cognitiveActionMarker:finalBodyEnd;
    const auto gatherGoalMarker=std::find_end(
        gatherGoalSearchBegin,finalTailEnd,ResidentGatherGoalExtensionMagic,
        ResidentGatherGoalExtensionMagic+sizeof(ResidentGatherGoalExtensionMagic));
    const bool hasGatherGoalExtension=gatherGoalMarker!=finalTailEnd;
    const auto legacyTailEnd=hasGatherGoalExtension ? gatherGoalMarker : finalTailEnd;
    const auto escortMarker=std::find_end(
        bytes.begin()+12,legacyTailEnd,DependentEscortMagic,
        DependentEscortMagic+sizeof(DependentEscortMagic));
    const bool hasEscortExtension=escortMarker!=legacyTailEnd;
    const auto tailEnd=hasEscortExtension?escortMarker:legacyTailEnd;
    if(hasEscortExtension &&(ecologyMarker==finalBodyEnd ||escortMarker<=ecologyMarker)){
        setError(error,"misplaced dependent escort extension");return false;
    }
    const auto goalMarker=ecologyMarker!=finalBodyEnd
        ?std::find_end(
            ecologyMarker,tailEnd,
            AutonomousGoalActionLinkExtensionMagic,
            AutonomousGoalActionLinkExtensionMagic
                +sizeof(AutonomousGoalActionLinkExtensionMagic))
        :finalBodyEnd;
    const bool hasGoalExtension=
        goalMarker!=tailEnd
        &&ecologyMarker!=finalBodyEnd
        &&goalMarker>ecologyMarker;
    const auto preEcologyEnd=ecologyMarker!=finalBodyEnd ? ecologyMarker : finalBodyEnd;
    const auto earthMarker=std::find_end(
        rulesetMarker,preEcologyEnd,
        EarthScenarioSnapshotMagic,
        EarthScenarioSnapshotMagic+sizeof(EarthScenarioSnapshotMagic));
    const bool hasEarthExtension=earthMarker!=preEcologyEnd;
    const auto extensionEnd=hasEarthExtension ? earthMarker : preEcologyEnd;
    const auto cognitionMarker=std::find_end(
        tradeJourneyMarker!=bytes.end() ? tradeJourneyMarker : rulesetMarker,
        extensionEnd,CognitiveJournalSnapshotExtensionMagic,
        CognitiveJournalSnapshotExtensionMagic
            +sizeof(CognitiveJournalSnapshotExtensionMagic));
    const bool hasCognitionExtension=
        cognitionMarker!=extensionEnd
        && hasTradeJourneyExtension
        && cognitionMarker>tradeJourneyMarker;

    const auto rulesetEnd=
        hasHealthExtension
            ? healthMarker
            : (hasTradeJourneyExtension ? tradeJourneyMarker : extensionEnd);
    std::vector<std::uint8_t> rulesetBytes(
        rulesetMarker,rulesetEnd);

    std::vector<std::uint8_t> healthBytes;
    if(hasHealthExtension){
        healthBytes.assign(
            healthMarker,
            hasTradeJourneyExtension ? tradeJourneyMarker : extensionEnd);
    }

    std::vector<std::uint8_t> tradeJourneyBytes;
    if(hasTradeJourneyExtension){
        tradeJourneyBytes.assign(
            tradeJourneyMarker,
            hasCognitionExtension ? cognitionMarker : extensionEnd);
    }

    std::vector<std::uint8_t> cognitionBytes;
    if(hasCognitionExtension){
        cognitionBytes.assign(cognitionMarker,extensionEnd);
    }

    SimulationStateSnapshot decoded;
    // Same payload and optional tails; only the outer reader capability is
    // different. The old shared parser never sees a new body layout.
    if(familyPlanningReaderRequired)
        writeBinaryFormatVersion(baseBody,SimulationSnapshotBinaryFormatVersion);
    if(!decodeSimulationSnapshotBaseBody(baseBody,decoded,error)) return false;

    Reader civilizationReader(civilizationBytes);
    if(!readCivilizationSnapshotExtension(civilizationReader,decoded.world) || !civilizationReader.done()){
        setError(error,"invalid civilization snapshot extension");
        return false;
    }
    if(!validateCivilizationWorldForCodec(decoded.world,error)) return false;

    Reader knowledgeReader(knowledgeBytes);
    if(!readSocialKnowledgeSnapshotExtension(knowledgeReader,decoded.socialKnowledge) || !knowledgeReader.done()){
        setError(error,"invalid social knowledge snapshot extension");
        return false;
    }
    if(!validateSocialKnowledgeForCodec(decoded.socialKnowledge,decoded.world,error)) return false;

    Reader environmentReader(environmentBytes);
    if(!readEnvironmentalResidueSnapshotExtension(environmentReader,decoded.world.environmentalResidues)
       || !environmentReader.done()){
        setError(error,"invalid environmental residue snapshot extension");
        return false;
    }
    if(!validateEnvironmentalResiduesForCodec(decoded.world,error)) return false;

    Reader sanitationReader(sanitationBytes);
    if(!readPrimitiveSanitationSnapshotExtension(
        sanitationReader,decoded.world.primitiveSanitationSites)
       || !sanitationReader.done()){
        setError(error,"invalid primitive sanitation snapshot extension");
        return false;
    }
    if(!validatePrimitiveSanitationSitesForCodec(decoded.world,error)) return false;

    Reader worldGenerationReader(worldGenerationBytes);
    if(!readWorldGenerationSnapshotExtension(worldGenerationReader,decoded.world)
       || !worldGenerationReader.done()){
        setError(error,"invalid world generation snapshot extension");
        return false;
    }

    Reader rulesetReader(rulesetBytes);
    if(!readSimulationRulesetSnapshotExtension(rulesetReader,decoded.ruleset)
       || !rulesetReader.done()){
        setError(error,"invalid simulation ruleset snapshot extension");
        return false;
    }

    if(hasHealthExtension){
        Reader healthReader(healthBytes);
        if(!readHealthSnapshotExtension(healthReader,decoded.world)
           || !healthReader.done()){
            setError(error,"invalid health snapshot extension");
            return false;
        }
        if(!validatePopulationHealthForCodec(decoded.world,error)) return false;
    }

    if(hasTradeJourneyExtension){
        Reader tradeJourneyReader(tradeJourneyBytes);
        if(!readTradeJourneySnapshotExtension(
                tradeJourneyReader,decoded)
           || !tradeJourneyReader.done()){
            setError(error,"invalid trade journey snapshot extension");
            return false;
        }
    }

    if(hasCognitionExtension){
        Reader cognitionReader(cognitionBytes);
        if(!readCognitiveJournalSnapshotExtension(cognitionReader,decoded)
           || !cognitionReader.done()){
            setError(error,"invalid accepted cognition snapshot extension");
            return false;
        }
    }

    if(hasEarthExtension){
        const std::vector<std::uint8_t> earthBytes(earthMarker,preEcologyEnd);
        Reader earthReader(earthBytes);
        if(!readEarthScenarioSnapshot(earthReader,decoded.world)
           ||!earthReader.done()){
            setError(error,"invalid Earth scenario snapshot extension");
            return false;
        }
    }

    if(ecologyMarker!=finalBodyEnd){
        std::vector<std::uint8_t> ecologyBytes(
            ecologyMarker,hasGoalExtension ? goalMarker : tailEnd);
        Reader ecologyReader(ecologyBytes);
        if(!readNaturalEcology(ecologyReader,decoded.world) || !ecologyReader.done()){
            setError(error,"invalid natural ecology snapshot extension"); return false;
        }
    }
    if(hasGoalExtension){
        const std::vector<std::uint8_t> goalBytes(goalMarker,tailEnd);
        Reader goalReader(goalBytes);
        if(!readAutonomousGoalActionLinkExtension(goalReader,decoded)
           ||!goalReader.done()){
            setError(error,"invalid autonomous goal action link extension");
            return false;
        }
    }
    if(hasEscortExtension){
        const std::vector<std::uint8_t> escortBytes(escortMarker,legacyTailEnd);
        Reader escortReader(escortBytes);
        if(!readDependentEscorts(escortReader,decoded) ||!escortReader.done()){
            setError(error,"invalid dependent escort extension");return false;
        }
    }
    if(hasGatherGoalExtension){
        const std::vector<std::uint8_t> gatherBytes(gatherGoalMarker,finalTailEnd);
        Reader gatherReader(gatherBytes);
        if(!readResidentGatherGoalExtension(gatherReader,decoded) ||!gatherReader.done()){
            setError(error,"invalid resident gather goal extension");return false;
        }
    }
    if(hasCognitiveActionExtension){
        const std::vector<std::uint8_t> linkBytes(cognitiveActionMarker,finalBodyEnd);
        Reader linkReader(linkBytes);
        if(!readResidentCognitiveActionLinkExtension(linkReader,decoded)
           ||!linkReader.done()){
            setError(error,"invalid resident cognition action link extension");
            return false;
        }
    }
    if(hasRestExtension){
        const std::vector<std::uint8_t> restBytes(finalBodyEnd,restEnd);
        Reader restReader(restBytes);
        if(!readDependentRests(restReader,decoded) || !restReader.done()){
            setError(error,"invalid dependent rest snapshot extension");return false;
        }
    }
    if(familyPlanningReaderRequired!=hasPendingFamilyPlanning(decoded)){
        setError(error,"family-planning snapshot reader requirement does not match its pending actions");
        return false;
    }
    outSnapshot=std::move(decoded);
    if(error) error->clear();
    return true;
}

} // namespace

bool decodeSimulationSnapshot(
    const std::vector<std::uint8_t>& bytes,
    SimulationStateSnapshot& outSnapshot,
    std::string* error)
{
    return decodeSimulationSnapshotPrefix({bytes,bytes.size()},outSnapshot,error);
}

} // namespace lifelens

