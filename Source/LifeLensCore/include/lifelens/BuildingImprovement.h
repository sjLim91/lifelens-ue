#pragma once

#include "SettlementProgression.h"

namespace lifelens {

// Grades describe the individual structure, not a global era unlock.
// The same resident must be qualified at selection and at each handoff.
inline bool canImproveBuilding(const Character& actor,const ConstructedFacility& f)
{
    if(!actor.alive || !lifeStageProfile(actor.lifeStage).canWork
       || !improvableBuilding(f.kind) || !facilityOperationalAndActive(f)
       || !validBuildingProgress(f) || f.buildingGrade>=MaximumBuildingGrade) return false;
    const auto& k=actor.civilization.knowledge;
    const auto knows=[&](TechniqueId t){return k.knowsAtLeast(t,KnowledgeLevel::Reproducible);};
    if(!knows(TechniqueId::FiberCordage)) return false;
    if(f.kind==FacilityKind::PrimitiveStorage && !knows(TechniqueId::PrimitiveStorage)) return false;
    switch(f.buildingGrade){
        case 0: return true;
        case 1: return knows(TechniqueId::Cultivation) && knows(TechniqueId::StoneHammer);
        case 2: return knows(TechniqueId::CopperSmelting) && knows(TechniqueId::StoneHammer);
        case 3: return knows(TechniqueId::BronzeAlloying) && knows(TechniqueId::BronzeAxe);
        default: return false;
    }
}

inline bool buildingNeedsImprovement(const World& world,const ConstructedFacility& f,
    const Character& worker,const SettlementPopulation* population)
{
    if(!canImproveBuilding(worker,f) || !settlementSleepFacilityGroundUsable(world,f)) return false;
    if(f.improvementStep>0) return true;
    if(f.kind==FacilityKind::PrimitiveStorage){
        for(const auto& site:world.storageSites){
            if(site.id!=f.linkedStorage || !site.id) continue;
            int wanted=8+8*f.buildingGrade;
            for(const auto& stack:site.inventory.stacks()){
                if(stack.kind==ItemKind::RawMaterial && stack.material==MaterialKind::PlantFood
                   && (wanted-=stack.quantity)<=0) return true;
            }
        }
        return false;
    }
    if(f.kind==FacilityKind::Shelter){
        const auto demand=observeSettlementFacilityDemand(world,worker.id,f.kind,f.pos,population);
        if(demand.canPlan()) return true;
    }
    // Sound, unused buildings never change merely because time passed.
    return f.durability<0.72 || (f.usageCount>=8*(f.buildingGrade+1) && f.durability<0.90);
}

} // namespace lifelens
