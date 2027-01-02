#pragma once
#include <algorithm>
#include <vector>
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/HealthSnapshotCodec.h"
#include "lifelens/TradeJourneySnapshotCodec.h"
#include "lifelens/NaturalEcologySnapshotCodec.h"
#include "lifelens/CognitiveJournalSnapshotCodec.h"

namespace lifelens {
// Exercise legacy omissions on real snapshots, preserving every later tail.
// The journal requires the trade section, even when there are no journeys.
inline bool checkLegacySnapshotCombinations(const std::vector<std::uint8_t>& original)
{
    using Bytes=std::vector<std::uint8_t>;
    const auto marker=[&](const auto& magic){
        return std::find_end(original.begin(),original.end(),magic,magic+sizeof(magic));
    };
    const auto health=marker(HealthSnapshotExtensionMagic);
    const auto trade=marker(TradeJourneySnapshotExtensionMagic);
    const auto ecology=marker(NaturalEcologyMagic);
    const auto journal=marker(CognitiveJournalSnapshotExtensionMagic);
    if(!(health<trade && trade<ecology && ecology<original.end())) return false;
    for(unsigned mask=0;mask<4;++mask){
        if(journal!=original.end() && !(mask&2)) continue;
        Bytes input(original.begin(),health);
        if(mask&1) input.insert(input.end(),health,trade);
        if(mask&2) input.insert(input.end(),trade,ecology);
        input.insert(input.end(),ecology,original.end());
        const auto untouched=input;
        SimulationStateSnapshot state;
        if(!decodeSimulationSnapshot(input,state) || input!=untouched) return false;
        Bytes canonical,again;
        SimulationStateSnapshot reopened;
        if(!encodeSimulationSnapshot(state,canonical)
           || !decodeSimulationSnapshot(canonical,reopened)
           || !encodeSimulationSnapshot(reopened,again) || canonical!=again) return false;
        for(auto version:{0u,SimulationSnapshotBinaryFormatVersion,
                          SimulationSnapshotFamilyPlanningFormatVersion,255u}){
            if(version==input.at(8)) continue;
            auto bad=input;
            bad[8]=static_cast<std::uint8_t>(version);
            const auto before=bad;
            Bytes after;
            if(decodeSimulationSnapshot(bad,state) || bad!=before
               || !encodeSimulationSnapshot(state,after) || after!=canonical) return false;
        }
    }
    return true;
}
} // namespace lifelens
