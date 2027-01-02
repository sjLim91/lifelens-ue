#pragma once

#include "ArtifactInvention.h"

namespace lifelens {

// Recover the workload from this maker's own receipts. The design search
// already paid attention to material cost, failures and feasibility.
// Here we only rank that exact, still-unproven improvement against other work.
inline double practicedWorkDemand(const Character& actor,const ArtifactDesign& proposal,int minute)
{
    const auto& learning=actor.civilization.invention;
    const auto target=artifactDesignId(proposal);
    for(const auto& known:learning.techniques)
        if(artifactDesignId(known.design)==target && known.reproducible())return 0;

    double demand=0;
    for(const auto& t:learning.techniques){
        if(t.uses<2)continue;
        offerPracticedRefinements(t,[&](const ArtifactDesign& next){
            if(artifactDesignId(next)!=target)return;
            const auto parent=artifactDesignId(t.design);
            int trips=0,last=-1;
            double units=0;
            for(auto it=learning.ledger.rbegin();it!=learning.ledger.rend();++it){
                const auto& e=*it;
                if(e.minute>minute)continue;
                if(minute-e.minute>2*1440)break;
                // A paid failure spends the evidence. Require new work
                // before prioritising another attempt at the same design.
                if(e.design==target && e.kind==ArtifactEventKind::Failed)break;
                if(e.design!=parent || e.kind!=ArtifactEventKind::Used ||
                   !e.artifact || e.effect<=0 || e.minute==last)continue;
                last=e.minute;
                ++trips;
                units+=e.effect;
            }
            if(trips<2)return;
            const auto before=measureArtifact(t.design);
            const auto after=measureArtifact(next);
            double pressure=0;
            if(after.carrying>before.carrying){
                // Compare recent throughput with ALL functional slots.
                const int capacity=std::max(1,simpleContainerCount(actor.civilization.inventory));
                pressure=std::clamp((units-capacity)/(2.0*capacity),0.0,1.0);
            }else{
                // Expected additional output over the observed workload.
                const double gain=std::max(after.cutting-before.cutting,after.digging-before.digging);
                pressure=std::clamp(units*gain,0.0,1.0);
            }
            demand=std::max(demand,0.45*pressure*std::min(1.0,trips/3.0));
        });
    }
    return demand;
}

}
