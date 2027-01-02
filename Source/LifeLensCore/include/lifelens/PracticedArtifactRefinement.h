#pragma once

#include "ArtifactModel.h"

namespace lifelens {

// Change a single dimension of a design this individual can reproduce and
// has actually used. This produces hypotheses, never knowledge or inventory.
template<class Offer>
inline void offerPracticedRefinements(const ArtifactTechnique& technique,Offer offer) {
    if(!technique.reproducible() || technique.uses<=0 || !validArtifactDesign(technique.design))return;
    const auto& base=technique.design;
    const auto before=measureArtifact(base);
    for(std::size_t i=0;i<base.parts.size();++i){
        const auto& part=base.parts[i];
        if(part.size>=3 || (part.shape!=ArtifactShape::Rod && part.shape!=ArtifactShape::Bowl))continue;
        auto next=base;
        ++next.parts[i].size;
        const auto after=measureArtifact(next);
        // Compare against the pristine parent, not the worn object. A
        // fractional change cannot carry another whole unit of water.
        if(part.shape==ArtifactShape::Bowl){
            if(std::floor(after.carrying)<=std::floor(before.carrying))continue;
        }else if(after.cutting<=before.cutting && after.digging<=before.digging)continue;
        offer(next);
    }
}

// Test the same material and shape one size smaller only if it still
// transports a whole unit and frees enough material for a real second try.
// A taught, attempted or practiced design is no longer a first prototype.
inline void budgetFirstVessel(ArtifactDesign& design,const ArtifactLearning& learning,
    int available,double skill,double riskTolerance) {
    if(design.parts.size()!=1)return;
    auto& part=design.parts.front();
    if(part.shape!=ArtifactShape::Bowl || part.size<=1)return;
    if(available>=2*part.size || available<2*(part.size-1))return;
    const auto chance=std::clamp(0.2+0.35*skill+0.3*measureArtifact(design).durability,0.0,0.95);
    if(riskTolerance>=1.0-chance)return;
    for(const auto& t:learning.techniques){
        if(t.design.parts.size()!=1)continue;
        const auto& prior=t.design.parts.front();
        if(prior.shape==part.shape && prior.material==part.material
           && (t.trials>0 || t.demonstrations>0 || t.uses>0))return;
    }
    --part.size;
    if(measureArtifact(design).carrying<1.0)++part.size;
}

} // namespace lifelens
