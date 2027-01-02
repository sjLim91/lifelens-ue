#include <algorithm>
#include <array>
#include <sstream>
#include <iostream>
#include <string>
#include <vector>

#include "lifelens/PrimitiveFireProgression.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return 1; \
    } \
} while(false)

#if defined(__GLIBCXX__) || defined(_LIBCPP_VERSION)
static bool portableRngRestore(const std::vector<std::uint8_t>& base)
{
    using Engine=std::mt19937_64;
    constexpr auto n=Engine::state_size;
    constexpr auto m=Engine::shift_size;
    constexpr auto lowMask=(std::uint64_t{1}<<Engine::mask_bits)-1;
    constexpr unsigned rngLengthOffset=8+4+4+4+8; // magic, version, generation, minute, seed
    constexpr unsigned rngBegin=rngLengthOffset+4;
    std::uint32_t oldLength=0;
    for(unsigned i=0;i<4;++i)
        oldLength|=std::uint32_t{base[rngLengthOffset+i]}<<(8*i);
    if(rngBegin+oldLength>base.size())return false;
    const auto withRng=[&](const std::string& rng){
        std::vector<std::uint8_t> bytes(base.begin(),base.begin()+rngLengthOffset);
        for(unsigned i=0;i<4;++i)
            bytes.push_back(static_cast<std::uint8_t>((rng.size()>>(8*i))&0xff));
        bytes.insert(bytes.end(),rng.begin(),rng.end());
        bytes.insert(bytes.end(),base.begin()+rngBegin+oldLength,base.end());
        return bytes;
    };
    const auto rngText=[&](const std::vector<std::uint8_t>& bytes,std::string& out){
        if(bytes.size()<rngBegin)return false;
        std::uint32_t length=0;
        for(unsigned i=0;i<4;++i)
            length|=std::uint32_t{bytes[rngLengthOffset+i]}<<(8*i);
        if(rngBegin+length>bytes.size())return false;
        out.assign(bytes.begin()+rngBegin,bytes.begin()+rngBegin+length);
        return true;
    };
    constexpr std::uint64_t seed=874213954;
    std::array<std::uint64_t,n> initial{};
    initial[0]=seed;
    for(std::size_t i=1;i<n;++i)
        initial[i]=Engine::initialization_multiplier*(initial[i-1]^(initial[i-1]>>(Engine::word_size-2)))+i;
    const auto forwardTwist=[](auto& words){
        for(std::size_t i=0;i<n;++i){
            const auto joined=(words[i]&~lowMask)|(words[(i+1)%n]&lowMask);
            words[i]=words[(i+m)%n]^(joined>>1)^((joined&1) ? Engine::xor_mask : 0);
        }
    };
    const auto decimal=[](const auto& first,const auto& last){
        std::ostringstream text;
        for(auto p=first;p!=last;++p){ if(p!=first)text<<' '; text<<*p; }
        return text.str();
    };
    auto batch=initial;
    forwardTwist(batch);
    // More than 2n draws so every restore crosses at least two twist
    // boundaries (n = 312), where a lost cursor silently diverges.
    constexpr int verificationDraws=3*static_cast<int>(n)+10;
    for(const std::size_t cursor:{std::size_t(0),std::size_t(1),std::size_t(155),std::size_t(156),
                                  std::size_t(206),std::size_t(311),std::size_t(312)}){
        const auto& native=cursor==n ? initial : batch;
        // Canonical 313-token text: 312 state words then the explicit cursor.
        const auto libstdcxx=decimal(native.begin(),native.end())+" "+std::to_string(cursor);
        // Legacy libc++ 312-token text: the ring rotated at the cursor, no cursor.
        std::array<std::uint64_t,n> ring=initial;
        if(cursor<n){
            std::copy(initial.begin()+cursor,initial.end(),ring.begin());
            std::copy_n(batch.begin(),cursor,ring.begin()+n-cursor);
        }
        const auto libcpp=decimal(ring.begin(),ring.end());
        for(const std::string& rng:{libstdcxx,libcpp}){
            SimulationStateSnapshot decoded;
            if(!decodeSimulationSnapshot(withRng(rng),decoded)) return false;
            // Saving the restored state again must emit canonical 313-token
            // text; mid-batch canonical words are byte-identical to the
            // native libstdc++ layout on every runtime.
            std::vector<std::uint8_t> reencoded;
            std::string error;
            if(!encodeSimulationSnapshot(decoded,reencoded,&error)) return false;
            std::string rewritten;
            if(!rngText(reencoded,rewritten)) return false;
            std::istringstream tokens(rewritten);
            std::vector<std::string> fields;
            for(std::string token;tokens>>token;) fields.push_back(token);
            if(fields.size()!=n+1) return false;
            std::uint64_t savedCursor=0;
            for(char c:fields.back()){
                if(c<'0'||c>'9') return false;
                savedCursor=savedCursor*10+std::uint64_t(c-'0');
            }
            if(savedCursor>n) return false;
            // libstdc++ and the vectorized libc++ ABI write the same canonical
            // words + cursor; the classic libc++ ABI writes the equivalent
            // rotated batch with cursor 0, verified by the replay below.
#if !defined(_LIBCPP_VERSION) || defined(_LIBCPP_ABI_VECTORIZED_MERSENNE_TWISTER_ENGINE)
            if(rng==libstdcxx && cursor<n && rewritten!=libstdcxx) return false;
#endif
            SimulationStateSnapshot again;
            if(!decodeSimulationSnapshot(reencoded,again)) return false;
            Engine expected(seed);
            expected.discard(cursor==n ? 0 : cursor);
            Engine replay(seed);
            replay.discard(cursor==n ? 0 : cursor);
            for(int i=0;i<verificationDraws;++i)
                if(decoded.world.rng()!=expected()||again.world.rng()!=replay()) return false;
        }
    }
    // A save produced exactly after a complete batch (cursor 312 over the
    // twisted batch) must restore the next batch identically as well.
    {
        const auto boundary=decimal(batch.begin(),batch.end())+" 312";
        SimulationStateSnapshot decoded;
        if(!decodeSimulationSnapshot(withRng(boundary),decoded)) return false;
        Engine expected(seed);
        expected.discard(n);
        for(int i=0;i<verificationDraws;++i)
            if(decoded.world.rng()!=expected()) return false;
    }
    const auto valid=decimal(initial.begin(),initial.end());
    for(const std::string& wrong:{valid+" 313",valid+" 312 0",valid+" abc",valid+"18446744073709551616"}){
        SimulationStateSnapshot unchanged;
        unchanged.world.minute=123;
        std::string error;
        if(decodeSimulationSnapshot(withRng(wrong),unchanged,&error)
           ||unchanged.world.minute!=123||error!="invalid world payload") return false;
    }
    return true;
}
#endif

int main()
{
    SimulationRuleset rules=DefaultSimulationRuleset;
    rules.needs.hungerPerMinute=0.00105;
    rules.utilityAI.idleScore=0.036;
    rules.utilityAI.secondChoiceProbability=0.04;
    CHECK(validSimulationRuleset(rules));

    Simulation source(777331,0,CurrentWorldGenerationVersion,rules);
    source.setupNewGame();
    source.runMinutes(5000);

    // This is a codec fixture, not an autonomous-family integration test.
    // Long-running simulation may legitimately create relationship/family state
    // before we seed representative records below. Reset those books so codec
    // coverage remains deterministic and independent of decision-loop changes.
    source.romances()=RomanceBook{};
    source.households()=HouseholdBook{};
    source.genealogy()=GenealogyBook{};
    source.pregnancies()=PregnancyBook{};
    source.births()=BirthBook{};

    // Seed representative family/history state so book codecs are non-empty.
    Character& a=source.world().characters[0];
    Character& b=source.world().characters[2];
    Relationship& ab=source.relationships().getOrCreate(a.id,b.id);
    Relationship& ba=source.relationships().getOrCreate(b.id,a.id);
    ab.affection=0.83; ab.trust=0.72; ab.attraction=0.68; ab.romanticInterest=0.74; ab.commitment=0.61;
    ba.affection=0.79; ba.trust=0.75; ba.attraction=0.70; ba.romanticInterest=0.71; ba.commitment=0.64;
    CHECK(source.romances().startDating(a.id,b.id,a.id,source.world().minute-1000));
    CHECK(source.households().create(901,{a.id,b.id},9,2500.0));
    CHECK(source.genealogy().linkSpouses(a.id,b.id));
    PregnancyState* pregnancy=source.pregnancies().start(b.id,a.id,source.world().minute-100);
    CHECK(pregnancy!=nullptr);
    pregnancy->fatigue=0.31;
    pregnancy->stress=0.22;

    MemoryRecord memory;
    memory.who=b.id;
    memory.what="persistent-memory";
    memory.where="shared-home";
    memory.minute=source.world().minute-25;
    memory.importance=0.91;
    memory.tags={"save","family"};
    a.memory.add(memory);
    MemoryRecord gathered;
    gathered.who=a.id;
    gathered.sourceCharacter=a.id;
    gathered.what="confirmed gather";
    gathered.minute=source.world().minute-10;
    gathered.tags={"action_experience","Civilization:Gather:PlantFood","success"};
    gathered.gatheredQuantity=4;
    a.memory.add(gathered);
    a.beliefs.getOrCreate(b.id,"trusted").applyEvidence(true,0.88,source.world().minute);

    // Seed an actively burning FirePit so the binary codec must preserve all
    // authoritative runtime fields, not merely the physical facility shell.
    // This codec fixture must stay independent of whichever autonomous
    // sanitation project happened to progress during the 5,000-minute lead-in.
    source.world().primitiveSanitationSites.clear();

    // C6 multi-settlement sanitation is legitimate save truth. Two distant
    // active sites must round-trip together; the old world-global "one active
    // sanitation site" validator would reject this valid multi-settlement state.
    GridPos sanitationA{};
    GridPos sanitationB{};
    CHECK(source.runtimePosition(a.id,sanitationA));
    CHECK(source.runtimePosition(b.id,sanitationB));
    sanitationB.x+=SettlementServiceRadiusGrid*4;
    source.world().primitiveSanitationSites.push_back({
        7001,
        PrimitiveSanitationSiteKind::DesignatedArea,
        sanitationA,
        a.id,
        std::max(0,source.world().minute-20),
        true,
        3,
        0.0,
        0,
        -1
    });
    source.world().primitiveSanitationSites.push_back({
        7002,
        PrimitiveSanitationSiteKind::DesignatedArea,
        sanitationB,
        b.id,
        std::max(0,source.world().minute-10),
        true,
        1,
        0.0,
        0,
        -1
    });

    auto& facilities=source.world().facilities;
    facilities.erase(
        std::remove_if(facilities.begin(),facilities.end(),[](const ConstructedFacility& facility){
            return facility.kind==FacilityKind::FirePit;
        }),
        facilities.end());
    a.civilization.knowledge.learn(
        TechniqueId::FireMaking,KnowledgeLevel::Reproducible,0.9);
    a.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Stone,5,0.5,1.0});
    a.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Wood,4,0.5,1.0});
    GridPos fireActivityAnchor{};
    CHECK(source.runtimePosition(a.id,fireActivityAnchor));
    PrimitiveFirePitSiteOpportunity fireSite=
        choosePrimitiveFirePitSite(
            source.world(),a.id,fireActivityAnchor);
    // Autonomous progression may legitimately make the actor's immediate
    // neighborhood dense. Move the codec fixture anchor outward in stable
    // chunk-sized steps instead of depending on that incidental density.
    for(int step=1;step<=12 && !fireSite.available;++step){
        const GridPos alternateAnchor{
            fireActivityAnchor.x+step*WorldChunkSpanGridCells,
            fireActivityAnchor.y
        };
        fireSite=choosePrimitiveFirePitSite(
            source.world(),a.id,alternateAnchor);
    }
    CHECK(fireSite.available);
    ConstructedFacility* firePit=establishPrimitiveFirePitProject(source.world(),a,fireSite.pos);
    CHECK(firePit!=nullptr);
    const FacilityId firePitId=firePit->id;
    CHECK(deliverFacilityMaterial(*firePit,a.civilization.inventory,MaterialKind::Stone,5)==5);
    CHECK(deliverFacilityMaterial(*firePit,a.civilization.inventory,MaterialKind::Wood,2)==2);
    PrimitiveFirePitWorkResult fireWork;
    while(!fireWork.completed){
        fireWork=workOnPrimitiveFirePit(source.world(),a,2.0);
        CHECK(fireWork.worked);
    }
    CHECK(fuelPrimitiveFirePit(source.world(),a,firePitId,2)==2);
    CHECK(ignitePrimitiveFirePit(source.world(),a,firePitId));
    for(int i=0;i<7;++i){
        ++source.world().minute;
        advancePrimitiveFireOneMinute(source.world());
    }
    firePit=primitiveFirePitProject(source.world());
    CHECK(firePit!=nullptr && firePit->lit);
    CHECK(firePit->fuelUnits==2);
    CHECK(firePit->burnMinutesRemaining==PrimitiveFireBurnMinutesPerWoodUnit-7);
    const int savedBurnMinutes=firePit->burnMinutesRemaining;
    const double savedHeat=firePit->heatLevel;

    {
        // Explicit non-default pending context fixture. Headless locomotion now
        // keeps social/parenting/teaching actions alive while the actor walks,
        // so the binary codec must preserve that in-flight authority.
        SimulationStateSnapshot pendingSnapshot=source.captureSnapshot();
        auto actorRuntime=pendingSnapshot.runtime.find(a.id);
        auto targetRuntime=pendingSnapshot.runtime.find(b.id);
        CHECK(actorRuntime!=pendingSnapshot.runtime.end());
        CHECK(targetRuntime!=pendingSnapshot.runtime.end());

        PendingContextAction pending;
        pending.token=987654321ULL;
        pending.kind=ContextActionKind::Social;
        pending.issuedMinute=pendingSnapshot.world.minute;
        pending.social.intent=SocialIntent::Approach;
        pending.social.target=b.id;
        pending.social.utility=0.73;
        pending.hasSpatialTarget=true;
        pending.targetPos=targetRuntime->second.pos;
        actorRuntime->second.pendingContext=pending;

        std::vector<std::uint8_t> pendingBytes;
        std::string pendingError;
        CHECK(encodeSimulationSnapshot(
            pendingSnapshot,pendingBytes,&pendingError));
        CHECK(pendingError.empty());

        SimulationStateSnapshot pendingDecoded;
        CHECK(decodeSimulationSnapshot(
            pendingBytes,pendingDecoded,&pendingError));
        CHECK(pendingError.empty());

        const auto decodedRuntime=pendingDecoded.runtime.find(a.id);
        CHECK(decodedRuntime!=pendingDecoded.runtime.end());
        const PendingContextAction& decodedPending=
            decodedRuntime->second.pendingContext;
        CHECK(decodedPending.token==pending.token);
        CHECK(decodedPending.kind==pending.kind);
        CHECK(decodedPending.issuedMinute==pending.issuedMinute);
        CHECK(decodedPending.social.intent==pending.social.intent);
        CHECK(decodedPending.social.target==pending.social.target);
        CHECK(decodedPending.social.utility==pending.social.utility);
        CHECK(decodedPending.hasSpatialTarget);
        CHECK(decodedPending.targetPos.x==pending.targetPos.x);
        CHECK(decodedPending.targetPos.y==pending.targetPos.y);

        std::vector<std::uint8_t> pendingReencoded;
        CHECK(encodeSimulationSnapshot(
            pendingDecoded,pendingReencoded,&pendingError));
        CHECK(pendingBytes==pendingReencoded);
    }

    const auto liveLogs=source.logs();
    const SimulationStateSnapshot snapshot=source.captureSnapshot();
    CHECK(snapshot.version==SimulationSnapshotVersion);
    CHECK(sameSimulationRuleset(snapshot.ruleset,rules));
    CHECK(snapshot.logs.size()==std::min(
        liveLogs.size(),MaxPersistedSnapshotLogs));
    CHECK(std::equal(
        snapshot.logs.begin(),
        snapshot.logs.end(),
        liveLogs.end()-static_cast<std::ptrdiff_t>(snapshot.logs.size())));
    std::vector<std::uint8_t> bytes;
    std::string error;
    CHECK(encodeSimulationSnapshot(snapshot,bytes,&error));
    // A valid ecology extension may list the same resource IDs in a different
    // order from the base world. Normalizing it must preserve each ID's state.
    {
        const std::string magic="LLECOL01";
        auto sample=snapshot;
        CHECK(sample.world.resourceNodes.size()>=2 && sample.world.minute>0);
        sample.world.resourceNodes[0].ecologyMinute=0;
        sample.world.resourceNodes[1].ecologyMinute=sample.world.minute;
        std::vector<std::uint8_t> original;
        CHECK(encodeSimulationSnapshot(sample,original,&error));
        auto alternate=original;
        const auto start=std::search(alternate.begin(),alternate.end(),magic.begin(),magic.end());
        CHECK(start!=alternate.end());
        const std::size_t first=static_cast<std::size_t>(start-alternate.begin())+magic.size()+8;
        const auto entrySize=[](const ResourceNode& node){return 32u+24u*node.trees.size();};
        const auto second=first+entrySize(sample.world.resourceNodes[0]);
        const auto after=second+entrySize(sample.world.resourceNodes[1]);
        CHECK(after<=alternate.size());
        std::rotate(alternate.begin()+first,alternate.begin()+second,alternate.begin()+after);
        SimulationStateSnapshot shuffled;
        std::vector<std::uint8_t> canonical;
        CHECK(decodeSimulationSnapshot(alternate,shuffled,&error));
        CHECK(encodeSimulationSnapshot(shuffled,canonical,&error) && canonical==original);
    }
#if defined(__GLIBCXX__) || defined(_LIBCPP_VERSION)
    CHECK(portableRngRestore(bytes));
#endif

    CHECK(error.empty());
    CHECK(bytes.size()>64);

    SimulationStateSnapshot decoded;
    CHECK(decodeSimulationSnapshot(bytes,decoded,&error));
    const auto restoredActor=std::find_if(decoded.world.characters.begin(),decoded.world.characters.end(),
        [&](const Character& character){ return character.id==gathered.who; });
    CHECK(restoredActor!=decoded.world.characters.end());
    const auto& restoredMemories=restoredActor->memory.entries;
    const auto observedGather=std::find_if(restoredMemories.begin(),restoredMemories.end(),
        [](const MemoryRecord& entry){ return entry.what=="confirmed gather"; });
    CHECK(observedGather!=restoredMemories.end());
    CHECK(observedGather->gatheredQuantity==4);
    CHECK(observedGather->tags==gathered.tags);
    CHECK(error.empty());
    CHECK(sameSimulationRuleset(decoded.ruleset,rules));
    const ConstructedFacility* decodedFirePit=nullptr;
    for(const auto& facility:decoded.world.facilities){
        if(facility.id==firePitId){ decodedFirePit=&facility; break; }
    }
    CHECK(decodedFirePit!=nullptr);
    CHECK(decodedFirePit->kind==FacilityKind::FirePit);
    CHECK(decodedFirePit->lit);
    CHECK(decodedFirePit->fuelUnits==2);
    CHECK(decodedFirePit->burnMinutesRemaining==savedBurnMinutes);
    CHECK(decodedFirePit->heatLevel==savedHeat);
    CHECK(decoded.world.primitiveSanitationSites.size()==2);
    CHECK(decoded.world.primitiveSanitationSites[0].active);
    CHECK(decoded.world.primitiveSanitationSites[1].active);
    CHECK(decoded.world.primitiveSanitationSites[0].id==7001);
    CHECK(decoded.world.primitiveSanitationSites[1].id==7002);

    // Canonical codec contract: decode+encode must reproduce identical bytes.
    std::vector<std::uint8_t> reencoded;
    CHECK(encodeSimulationSnapshot(decoded,reencoded,&error));
    CHECK(bytes==reencoded);

    Simulation restored(
        decoded.world.seed,
        decoded.world.populationSeed,
        decoded.world.generationVersion,
        decoded.ruleset);
    CHECK(restored.restoreSnapshot(decoded,&error));
    CHECK(error.empty());

    // A simulation created under different immutable rules must not silently
    // accept state that was produced under another ruleset.
    Simulation wrongRuleset(decoded.world.seed);
    CHECK(!wrongRuleset.restoreSnapshot(decoded,&error));
    CHECK(!error.empty());

    // Restored Core must serialize identically immediately.
    std::vector<std::uint8_t> restoredBytes;
    CHECK(encodeSimulationSnapshot(restored.captureSnapshot(),restoredBytes,&error));
    CHECK(restoredBytes==bytes);

    // And must continue into the exact same future, proving RNG/runtime/ruleset state.
    source.runMinutes(10000);
    restored.runMinutes(10000);
    std::vector<std::uint8_t> futureA,futureB;
    CHECK(encodeSimulationSnapshot(source.captureSnapshot(),futureA,&error));
    CHECK(encodeSimulationSnapshot(restored.captureSnapshot(),futureB,&error));
    CHECK(futureA==futureB);

    // Keep a distinct, populated checkpoint as the destination for every failure.
    SimulationStateSnapshot rejected;
    CHECK(decodeSimulationSnapshot(futureA,rejected,&error));
    const auto rejectsWithoutApplying=[&](const std::vector<std::uint8_t>& input,
                                          const char* expectedError=nullptr){
        if(decodeSimulationSnapshot(input,rejected,&error) || error.empty()) return false;
        if(expectedError && error!=expectedError) return false;
        std::vector<std::uint8_t> after;
        return encodeSimulationSnapshot(rejected,after,&error) && after==futureA;
    };

    auto corrupted=bytes;
    corrupted[0]^=0xff;
    CHECK(rejectsWithoutApplying(corrupted,"invalid snapshot magic"));
    auto unsupported=bytes;
    unsupported[8]=0xff;
    CHECK(rejectsWithoutApplying(unsupported,"unsupported snapshot binary format"));
    std::vector<std::uint8_t> truncated(bytes.begin(),bytes.begin()+bytes.size()/2);
    CHECK(rejectsWithoutApplying(truncated));
    auto trailing=bytes;
    trailing.push_back(0x42);
    CHECK(rejectsWithoutApplying(trailing));

    // The zero ID parses, then fails during household reconstruction.
    auto invalidHousehold=snapshot;
    auto* household=invalidHousehold.households.find(901);
    CHECK(household!=nullptr);
    household->id=0;
    std::vector<std::uint8_t> invalidBytes;
    CHECK(encodeSimulationSnapshot(invalidHousehold,invalidBytes,&error));
    CHECK(rejectsWithoutApplying(invalidBytes,"invalid household payload"));

    // The body and extensions decode before the final reader requirement check.
    CHECK(bytes[8]==SimulationSnapshotBinaryFormatVersion);
    auto wrongReader=bytes;
    wrongReader[8]=SimulationSnapshotFamilyPlanningFormatVersion;
    CHECK(rejectsWithoutApplying(wrongReader,
        "family-planning snapshot reader requirement does not match its pending actions"));

    std::cout << "snapshot binary codec roundtrip + ruleset continuation passed\n";
    return 0;
}
