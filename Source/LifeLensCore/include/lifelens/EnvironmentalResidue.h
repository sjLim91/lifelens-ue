#pragma once

#include <algorithm>
#include <cstdint>
#include <unordered_set>
#include <utility>
#include <vector>

#include "Ids.h"
#include "SmartObject.h"

namespace lifelens {

using EnvironmentalResidueId = std::uint64_t;

enum class EnvironmentalResidueKind {
    HumanWaste
};

struct EnvironmentalResidueRecord {
    EnvironmentalResidueId id=0;
    EnvironmentalResidueKind kind=EnvironmentalResidueKind::HumanWaste;
    GridPos pos{};
    CharacterId sourceCharacter=0;
    int createdMinute=0;
    int lastUpdatedMinute=0;
    double amount=0.0;
    double intensity=0.0;
    int radiusTiles=1;
};

inline bool validEnvironmentalResidueRecord(const EnvironmentalResidueRecord& record)
{
    return record.id!=0
        && record.sourceCharacter!=0
        && record.createdMinute>=0
        && record.lastUpdatedMinute>=record.createdMinute
        && record.amount>0.0 && record.amount<=100.0
        && record.intensity>0.0 && record.intensity<=1.0
        && record.radiusTiles>=1 && record.radiusTiles<=16;
}

inline std::uint64_t environmentalMix(std::uint64_t value)
{
    value+=0x9e3779b97f4a7c15ULL;
    value=(value^(value>>30))*0xbf58476d1ce4e5b9ULL;
    value=(value^(value>>27))*0x94d049bb133111ebULL;
    return value^(value>>31);
}

inline GridPos deterministicOutdoorReliefPosition(
    std::uint64_t worldSeed,
    CharacterId character,
    GridPos /*currentPosition*/={})
{
    const std::uint64_t mixed=environmentalMix((worldSeed?worldSeed:1)^environmentalMix(character));
    static const GridPos directions[8]={
        {1,0},{1,1},{0,1},{-1,1},{-1,0},{-1,-1},{0,-1},{1,-1}
    };
    const GridPos direction=directions[mixed%8ULL];
    const int distance=5+static_cast<int>((mixed>>8)%3ULL);
    // v1 has no authoritative settlement transform yet. Use Core grid origin as
    // the settlement reference so each resident gets one stable outdoor site;
    // repeated use accumulates instead of drifting farther away every visit.
    return {direction.x*distance,direction.y*distance};
}

class EnvironmentalResidueField {
public:
    const std::vector<EnvironmentalResidueRecord>& all() const { return records_; }

    void clear() { records_.clear(); }

    bool restoreState(std::vector<EnvironmentalResidueRecord> records)
    {
        std::unordered_set<EnvironmentalResidueId> ids;
        for(const auto& record:records){
            if(!validEnvironmentalResidueRecord(record)) return false;
            if(!ids.insert(record.id).second) return false;
        }
        records_=std::move(records);
        return true;
    }

    void advanceToMinute(int minute)
    {
        if(minute<0) return;
        auto keep=records_.begin();
        for(auto it=records_.begin();it!=records_.end();++it){
            if(minute>it->lastUpdatedMinute){
                const int elapsed=minute-it->lastUpdatedMinute;
                it->amount=std::max(0.0,it->amount-static_cast<double>(elapsed)*0.00035);
                it->intensity=std::max(0.0,it->intensity-static_cast<double>(elapsed)*0.00020);
                it->lastUpdatedMinute=minute;
                if(it->amount<=0.01 || it->intensity<=0.01) continue;
            }
            // Containment may just have lowered intensity to its floor. A
            // second operation in that minute must not consume the residue.
            if(keep!=it) *keep=std::move(*it);
            ++keep;
        }
        records_.erase(keep,records_.end());
    }

    EnvironmentalResidueRecord& deposit(
        EnvironmentalResidueKind kind,
        GridPos pos,
        CharacterId sourceCharacter,
        int minute,
        double amount=1.0,
        double intensity=0.42,
        int radiusTiles=3)
    {
        // advanceToMinute ignores time before zero. A deposit must never
        // persist createdMinute<0 or rewind lastUpdatedMinute below created/
        // lastUpdated, which would make restoreState reject the record and
        // make a later forward step subtract across signed int limits.
        const int safeMinute=std::max(0,minute);
        advanceToMinute(safeMinute);
        amount=std::max(0.01,std::min(10.0,amount));
        intensity=std::max(0.01,std::min(1.0,intensity));
        radiusTiles=std::max(1,std::min(16,radiusTiles));

        for(auto& record:records_){
            if(record.kind==kind && record.pos.x==pos.x && record.pos.y==pos.y){
                record.amount=std::min(100.0,record.amount+amount);
                record.intensity=std::min(1.0,record.intensity+intensity*0.35);
                record.radiusTiles=std::max(record.radiusTiles,radiusTiles);
                record.sourceCharacter=sourceCharacter;
                record.lastUpdatedMinute=std::max(record.lastUpdatedMinute,safeMinute);
                return record;
            }
        }

        EnvironmentalResidueId nextId=1;
        for(const auto& record:records_) nextId=std::max(nextId,record.id+1);
        records_.push_back({
            nextId,kind,pos,sourceCharacter,safeMinute,safeMinute,amount,intensity,radiusTiles
        });
        return records_.back();
    }

    bool containHumanWasteAt(
        GridPos pos,
        int minute,
        double intensityFactor,
        int maxRadiusTiles)
    {
        const int safeMinute=std::max(0,minute);
        advanceToMinute(safeMinute);
        intensityFactor=std::max(0.01,std::min(1.0,intensityFactor));
        maxRadiusTiles=std::max(1,std::min(16,maxRadiusTiles));

        bool changed=false;
        for(auto& record:records_){
            if(record.kind!=EnvironmentalResidueKind::HumanWaste
               || record.pos.x!=pos.x || record.pos.y!=pos.y) continue;
            // Containment changes exposure, not the amount of waste present.
            record.intensity=std::max(0.01,record.intensity*intensityFactor);
            record.radiusTiles=std::min(record.radiusTiles,maxRadiusTiles);
            record.lastUpdatedMinute=std::max(record.lastUpdatedMinute,safeMinute);
            changed=true;
        }
        return changed;
    }

    double exposureAt(GridPos pos) const
    {
        double total=0.0;
        for(const auto& record:records_){
            const int distance=manhattan(pos,record.pos);
            if(distance>record.radiusTiles) continue;
            const double falloff=1.0-static_cast<double>(distance)/static_cast<double>(record.radiusTiles+1);
            total+=record.intensity*std::max(0.0,falloff);
        }
        return std::max(0.0,std::min(1.0,total));
    }

private:
    std::vector<EnvironmentalResidueRecord> records_;
};

struct EnvironmentalResidueObservation {
    EnvironmentalResidueId id=0;
    EnvironmentalResidueKind kind=EnvironmentalResidueKind::HumanWaste;
    GridPos pos{};
    CharacterId sourceCharacter=0;
    int ageMinutes=0;
    double amount=0.0;
    double intensity=0.0;
    int radiusTiles=1;
};

struct EnvironmentObservation {
    int minute=0;
    std::size_t totalResidues=0;
    std::size_t humanWasteResidues=0;
    double aggregateAmount=0.0;
    double peakIntensity=0.0;
    std::vector<EnvironmentalResidueObservation> residues;
};

inline EnvironmentObservation buildEnvironmentObservation(
    int currentMinute,
    const EnvironmentalResidueField& field,
    std::size_t maxResidues=64)
{
    EnvironmentObservation result;
    result.minute=currentMinute;
    result.totalResidues=field.all().size();
    for(const auto& record:field.all()){
        if(record.kind==EnvironmentalResidueKind::HumanWaste) ++result.humanWasteResidues;
        result.aggregateAmount+=record.amount;
        result.peakIntensity=std::max(result.peakIntensity,record.intensity);
        if(result.residues.size()>=maxResidues) continue;
        result.residues.push_back({
            record.id,
            record.kind,
            record.pos,
            record.sourceCharacter,
            std::max(0,currentMinute-record.createdMinute),
            record.amount,
            record.intensity,
            record.radiusTiles
        });
    }
    return result;
}

} // namespace lifelens
