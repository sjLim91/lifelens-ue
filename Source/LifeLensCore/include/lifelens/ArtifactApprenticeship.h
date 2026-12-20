#pragma once

#include "ArtifactInvention.h"

namespace lifelens {

// Only an actual learner without a successful copy has a practice need.
// Two paid failures exhaust this extra priority, not ordinary invention.
inline bool needsArtifactPractice(const ArtifactTechnique& t) {
    return t.demonstrations>=2 && !t.successes && t.trials<2 && validArtifactDesign(t.design);
}

inline double artifactPracticePriority(const Character& c,const ArtifactDesign& design) {
    const auto id=artifactDesignId(design);
    for(const auto& t:c.civilization.invention.techniques)
        if(needsArtifactPractice(t) && artifactDesignId(t.design)==id)
            return .34-.12*t.trials;
    return 0;
}

// Aggregate repeated parts of the SAME design. The returned shortfall
// influences existing gathering decisions only, never inventory.
inline int artifactPracticeTarget(const Character& c,MaterialKind material) {
    const auto& inv=c.civilization.inventory;
    if(!artifactSafeToWork(c) || inv.artifacts.size()>=32)return 0;
    int target=0;
    for(const auto& t:c.civilization.invention.techniques){
        if(!needsArtifactPractice(t))continue;
        int required=0;
        for(const auto& part:t.design.parts)if(part.material==material)required+=part.size;
        if(required<=target || required<=inv.count(ItemKind::RawMaterial,material))continue;
        const auto p=measureArtifact(t.design);
        bool useful=false;
        for(auto f:{ArtifactFunction::Cutting,ArtifactFunction::Digging,
                    ArtifactFunction::Carrying,ArtifactFunction::Heating}){
            if(f==ArtifactFunction::Heating && !c.civilization.knowledge.knowsAtLeast(
                    TechniqueId::FireMaking,KnowledgeLevel::Reproducible))continue;
            double value=usableArtifactFunctionValue(p,f);
            if(f==ArtifactFunction::Cutting || f==ArtifactFunction::Digging)value*=p.durability;
            if(value>artifactOwnedFunction(inv,f)+.12+.025*artifactRawCost(t.design)){
                useful=true;break;
            }
        }
        if(useful)target=required;
    }
    return target;
}
}
