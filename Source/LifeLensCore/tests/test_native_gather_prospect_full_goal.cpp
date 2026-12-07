#include "al1_natural_witness.h"
#include "lifelens/ResidentGatherAssessment.h"

using namespace al1_test;
int main(){
    constexpr CharacterId actor=2;
    constexpr ResourceNodeId replacement=7767326392301263844ULL;
    Simulation origin(1);origin.setupNewGame();
    while(origin.world().minute<571)origin.step();
    const auto original=origin.captureSnapshot();
    const auto pending=origin.observePendingContextAction(actor);
    assert(pending.active&&pending.token==17&&pending.gatherGoal.targetQuantity==5);
    assert(pending.gatherGoal.expiresMinute==690);
    auto find=[](auto& snapshot,ResourceNodeId id)->ResourceNode&{
        auto& nodes=snapshot.world.resourceNodes;
        const auto at=std::find_if(nodes.begin(),nodes.end(),[&](const auto& n){return n.id==id;});
        assert(at!=nodes.end());return *at;
    };
    auto depleted=original;
    auto& depletedSource=find(depleted,pending.resourceNode);
    const int originalStock=depletedSource.quantity;
    assert(originalStock==107&&!depletedSource.renewable);
    auto masked=original;
    find(masked,pending.resourceNode).quantity=0;
    auto& maskedSource=find(masked,replacement);
    const int freshStock=maskedSource.quantity;
    assert(freshStock==106&&!maskedSource.renewable);
    maskedSource.quantity=0;
    depletedSource.quantity=0;
    const auto altered=bytes(depleted);
    depletedSource.quantity=originalStock;
    assert(bytes(depleted)==bytes(original));
    depletedSource.quantity=0;
    maskedSource.quantity=freshStock;
    assert(bytes(masked)==altered);
    maskedSource.quantity=0;

    Simulation scout(1),control(1),replay(1),old(1);
    std::string error;
    scout.setGatherProspectingForValidation(true);
    control.setGatherProspectingForValidation(true);
    replay.setGatherProspectingForValidation(true);
    assert(scout.restoreSnapshot(depleted,&error)&&error.empty());
    assert(control.restoreSnapshot(masked,&error)&&error.empty());
    assert(old.restoreSnapshot(depleted,&error)&&error.empty());
    old.setGatherProspectingForValidation(false);
    old.step();
    assert(!old.captureSnapshot().runtime.at(actor).gatherProspect.active());

    int found=0,extracted=0,controlHarvest=0,achieved=0;
    std::uint64_t foundToken=0;
    const auto originPos=original.runtime.at(actor).pos;
    const auto sourcePos=resource(scout,replacement).pos;
    assert(perceptionGridDistance(originPos,sourcePos)>6);
    scout.onEvent([&](const auto& e){
        if(field(e,"actor")!="2"||field(e,"source")!=std::to_string(replacement))return;
        if(e.find(" AL1_CORE_PROSPECT_FOUND ")!=std::string::npos){
            assert(number(e,"goal_id")==17&&number(e,"failed_pending_token")==17);
            foundToken=number(e,"pending_token");++found;
        }
        if(e.find(" AL1_CORE_GOAL_RESULT ")!=std::string::npos&&number(e,"goal_id")==17&&field(e,"outcome")=="achieved"){
            assert(number(e,"result_minute")<690);++achieved;
        }
        if(e.find(" AL1_CORE_GATHER_RESULT ")!=std::string::npos)
            extracted+=static_cast<int>(number(e,"actual_quantity"));
    });
    control.onEvent([&](const auto& e){
        if(field(e,"actor")=="2"&&field(e,"source")==std::to_string(replacement)
             &&e.find(" AL1_CORE_GATHER_RESULT ")!=std::string::npos)++controlHarvest;
    });

    bool restored=false;
    for(int n=0;n<40&&scout.world().minute<600;++n){
        const bool runReplay=restored;
        scout.step();control.step();
        const auto probe=scout.captureSnapshot();
        const auto counter=control.captureSnapshot();
        const auto& r=probe.runtime.at(actor);
        const auto& c=counter.runtime.at(actor);
        if(n==0){
            assert(r.gatherProspect.active()&&c.gatherProspect.active());
            assert(sameGridPos(r.gatherProspect.waypoint,c.gatherProspect.waypoint));
            assert(r.navigationRoute.size()==c.navigationRoute.size());
            for(std::size_t i=0;i<r.navigationRoute.size();++i)
                assert(sameGridPos(r.navigationRoute[i],c.navigationRoute[i]));
        }
        if(r.gatherProspect.active()&&found==0){
            assert(sameGridPos(r.pos,c.pos));
            assert(c.gatherProspect.active()&&r.navigationRouteIndex==c.navigationRouteIndex);
            assert(resource(scout,replacement).quantity==freshStock);
            if(!restored&&r.navigationRouteIndex>0){
                SimulationStateSnapshot decoded;
                const auto save=bytes(probe);
                assert(decodeSimulationSnapshot(save,decoded,&error)&&error.empty());
                assert(replay.restoreSnapshot(decoded,&error)&&error.empty());
                assert(bytes(replay.captureSnapshot())==save);

                // An external-mode transition must release the native path;
                // an old Gather receipt is not a new harvest authorization.
                Simulation external(1);
                assert(external.restoreSnapshot(decoded,&error)&&error.empty());
                external.setExternalPhysicalExecution(true);
                const auto switched=external.captureSnapshot();
                assert(switched.world.externalPhysicalExecution);
                assert(!switched.runtime.at(actor).gatherProspect.active());
                assert(!switched.runtime.at(actor).navigationHasTarget);
                assert(!external.completeExternalContextAction(actor,pending.token,r.pos));

                // A diagonal in the existing route vector is structurally
                // illegal even when its endpoint and cursor still match.
                auto diagonal=decoded;
                auto& d=diagonal.runtime.at(actor);
                const auto at=d.gatherProspect.origin;
                d.navigationRoute={{at.x+1,at.y+1}};
                d.navigationRouteIndex=0;
                d.pos=at;
                d.navigationTarget=d.gatherProspect.waypoint=d.navigationRoute.back();
                std::vector<std::uint8_t> out;
                assert(!encodeSimulationSnapshot(diagonal,out,&error));
                restored=true;
            }
        }
        if(found==1&&extracted==0){
            const auto next=scout.observePendingContextAction(actor);
            assert(next.active&&next.token==foundToken&&next.resourceNode==replacement);
            assert(next.gatherGoal.goalId==pending.gatherGoal.goalId);
            assert(next.gatherGoal.previousToken==pending.token);
            assert(next.gatherGoal.expiresMinute==pending.gatherGoal.expiresMinute);
            assert(perceptionGridDistance(r.pos,sourcePos)<=6&&!sameGridPos(r.pos,originPos));
        }
        if(runReplay){
            replay.step();
            assert(bytes(replay.captureSnapshot())==bytes(probe));
        }
    }
    assert(found==1&&restored&&controlHarvest==0&&achieved==1);
    const auto got=resident(scout,actor).civilization.inventory.count(ItemKind::RawMaterial,pending.material);
    assert(got==5&&extracted==got&&freshStock-resource(scout,replacement).quantity==got);
    assert(resident(control,actor).civilization.inventory.count(ItemKind::RawMaterial,pending.material)==0);
    assert(resource(scout,pending.resourceNode).quantity==0);
    std::cout<<"PROSPECT_FULL_GOAL same_goal_deadline=1 movement_before_discovery=1 "
                "actual_stock=106->101 inventory=0->5 target=5 absent_control=0 byte_exact_replay=1 external_releases_route=1 diagonal_rejected=1\n";
}
