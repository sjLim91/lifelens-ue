#include "al1_natural_witness.h"
#include "lifelens/CoreNavigation.h"

using namespace lifelens;
using namespace al1_test;

namespace {
int rawHeld(const Simulation& sim,CharacterId id,MaterialKind kind)
{
    return resident(sim,id).civilization.inventory.count(ItemKind::RawMaterial,kind);
}
// Natural Core-issued linked Gather, then controlled replay at the ORIGINAL
// goal deadline. The earlier replacement token does not acquire more time.
int checkLinkedGatherExpiryOwnership(WorldGenerationVersion generation,int minute,
                                     std::uint64_t token,std::uint64_t goalId,
                                     int issuedMinute,int deadline,ResourceNodeId sourceId)
{
    constexpr WorldSeed seed=42;
    constexpr CharacterId actor=3;
    Simulation natural(seed,0,generation);
    natural.setupNewGame();
    while(natural.world().minute<minute) natural.step();
    const auto initial=natural.captureSnapshot();
    const auto& start=initial.runtime.at(actor);
    const auto& issued=start.pendingContext;
    assert(issued.active()&&issued.kind==ContextActionKind::Civilization
        &&issued.civilization.intent==CivilizationIntent::Gather
        &&issued.civilization.material==MaterialKind::Wood&&issued.hasSpatialTarget
        &&issued.civilization.resourceNode==sourceId&&issued.token==token
        &&issued.issuedMinute==issuedMinute&&issued.gatherGoal.active()
        &&issued.gatherGoal.goalId==goalId&&issued.gatherGoal.expiresMinute==deadline);
    assert(!contextActionExpired(issued,minute)&&start.navigationHasTarget
        &&sameGridPos(start.navigationTarget,issued.targetPos)&&start.navigationArrivalRadius==1
        &&!start.navigationRoute.empty()&&!start.navigationArrived&&start.plan.empty()
        &&!start.dependentEscort.active()&&!start.gatherProspect.active()&&!start.tradeJourney.active);
    const auto material=issued.civilization.material;
    const int stock=resource(natural,sourceId).quantity;
    const int held=rawHeld(natural,actor,material);
    assert(stock>0&&held<issued.gatherGoal.targetQuantity);

    GridPos alternate{};
    bool found=false;
    std::vector<GridPos> route;
    for(GridPos delta:{GridPos{4,0},GridPos{-4,0},GridPos{0,4},GridPos{0,-4}}){
        const GridPos p{start.pos.x+delta.x,start.pos.y+delta.y};
        if(!sameGridPos(p,issued.targetPos)&&coreGroundTraversable(initial.world,p)
           &&buildCoreGroundRoute(initial.world,start.pos,p,1,route)&&!route.empty()){
            alternate=p;found=true;break;
        }
    }
    assert(found);
    int violations=0;
    for(int mode:{0,1,2})for(int owner:{0,1,2,3}){
        auto input=initial;
        auto& r=input.runtime.at(actor);
        input.world.minute=deadline;
        assert(contextActionExpired(r.pendingContext,input.world.minute));
        r.navigationHasTarget=true;r.navigationArrived=false;r.navigationRouteFailed=false;
        r.navigationTarget=owner==1?alternate:issued.targetPos;
        r.navigationArrivalRadius=owner==2?0:1;r.navigationRouteIndex=0;
        assert(buildCoreGroundRoute(input.world,r.pos,r.navigationTarget,r.navigationArrivalRadius,
            r.navigationRoute)&&!r.navigationRoute.empty());
        if(owner==3){r.goal=Goal::Drink;r.plan={{ActionType::EmergencyUse,0,3}};r.actionIndex=0;}
        const auto frozen=bytes(input);
        SimulationStateSnapshot decoded;
        std::string error;
        assert(decodeSimulationSnapshot(frozen,decoded,&error));
        Simulation live(seed);
        assert(live.restoreSnapshot(decoded,&error)&&bytes(live.captureSnapshot())==frozen);
        live.setExternalPhysicalExecution(mode!=0);
        int expired=0;
        live.onEvent([&](const std::string& e){
            if(e.find("AL1_CORE_GOAL_RESULT actor=")!=std::string::npos
               &&number(e,"actor")==actor&&number(e,"goal_id")==goalId
               &&number(e,"pending_token")==token&&field(e,"outcome")=="expired") ++expired;
        });
        if(mode==2) assert(!live.completeExternalContextAction(actor,token,r.pos));
        else live.step();
        const auto after=live.captureSnapshot();
        const auto& out=after.runtime.at(actor);
        assert(!out.pendingContext.active()&&sameGridPos(out.pos,r.pos));
        assert(resource(live,sourceId).quantity==stock&&rawHeld(live,actor,material)==held);
        const bool sameRoute=out.navigationRoute.size()==r.navigationRoute.size()
            &&std::equal(out.navigationRoute.begin(),out.navigationRoute.end(),r.navigationRoute.begin(),
                [](GridPos a,GridPos b){return sameGridPos(a,b);});
        const bool samePlan=out.plan.size()==r.plan.size()
            &&std::equal(out.plan.begin(),out.plan.end(),r.plan.begin(),[](const Action& a,const Action& b){
                return a.type==b.type&&a.objectId==b.objectId&&a.remainingTicks==b.remainingTicks;
            })&&out.goal==r.goal&&out.actionIndex==r.actionIndex;
        assert(samePlan&&expired==1);
        const bool retained=out.navigationHasTarget&&sameGridPos(out.navigationTarget,r.navigationTarget)
            &&out.navigationArrivalRadius==r.navigationArrivalRadius&&sameRoute
            &&out.navigationRouteIndex==r.navigationRouteIndex;
        if(owner==0?out.navigationHasTarget||!out.navigationRoute.empty():!retained) ++violations;
        const auto saved=bytes(after);
        if(mode==2){
            assert(!live.completeExternalContextAction(actor,token,r.pos));
            assert(bytes(live.captureSnapshot())==saved&&expired==1);
        }
        Simulation same(seed);
        assert(decodeSimulationSnapshot(saved,decoded,&error)&&same.restoreSnapshot(decoded,&error));
        assert(bytes(same.captureSnapshot())==saved);
        same.setExternalPhysicalExecution(mode!=0);
        live.step();same.step();
        assert(bytes(live.captureSnapshot())==bytes(same.captureSnapshot()));
    }

    // Last eligible minute: paid actual source contact, remote refusal and
    // actual depleted stock. Keep any authorized successor of a partial goal.
    for(int lane:{0,1,2}){
        auto input=initial;auto& r=input.runtime.at(actor);
        input.world.minute=deadline-1;
        assert(!contextActionExpired(r.pendingContext,input.world.minute));
        if(lane!=1){
            assert(coreGroundTraversable(input.world,issued.targetPos));
            r.pos=issued.targetPos;r.navigationHasTarget=true;r.navigationTarget=issued.targetPos;
            r.navigationArrivalRadius=1;r.navigationArrived=true;r.navigationRouteFailed=false;
            r.navigationRoute.clear();r.navigationRouteIndex=0;
        }
        auto node=std::find_if(input.world.resourceNodes.begin(),input.world.resourceNodes.end(),
            [&](const ResourceNode& n){return n.id==sourceId;});
        assert(node!=input.world.resourceNodes.end()&&node->quantity==stock);
        if(lane==2){Inventory consumed;assert(node->harvest(stock,consumed)==stock&&node->quantity==0);}
        const int stockBefore=node->quantity;
        const auto frozen=bytes(input);
        SimulationStateSnapshot decoded;
        std::string error;
        assert(decodeSimulationSnapshot(frozen,decoded,&error));
        Simulation live(seed);
        assert(live.restoreSnapshot(decoded,&error)&&bytes(live.captureSnapshot())==frozen);
        live.setExternalPhysicalExecution(true);
        assert(live.completeExternalContextAction(actor,token,r.pos)==(lane==0));
        const auto after=live.captureSnapshot();
        const auto& pending=after.runtime.at(actor).pendingContext;
        assert((pending.active()&&pending.token==token)==(lane==1));
        const int paid=stockBefore-resource(live,sourceId).quantity;
        assert(paid==(lane==0?3:0)&&rawHeld(live,actor,material)==held+paid);
        if(lane==0&&generation==2){
            assert(pending.active()&&pending.token!=token&&pending.gatherGoal.goalId==goalId
                &&pending.gatherGoal.previousToken==token&&pending.gatherGoal.expiresMinute==deadline);
        }else if(lane!=1) assert(!pending.active());
        const auto saved=bytes(after);
        assert(!live.completeExternalContextAction(actor,token,r.pos)&&bytes(live.captureSnapshot())==saved);
        Simulation same(seed);
        assert(decodeSimulationSnapshot(saved,decoded,&error)&&same.restoreSnapshot(decoded,&error));
        assert(bytes(same.captureSnapshot())==saved);
        same.setExternalPhysicalExecution(true);live.step();same.step();
        assert(bytes(live.captureSnapshot())==bytes(same.captureSnapshot()));
    }
    std::cout<<"linked Gather expiry generation="<<generation<<" violations="<<violations
        <<"/12 last-eligible controls=3/3"<<std::endl;
    return violations;
}
} // namespace

int main()
{
    // Natural unmodified New Game first, then only the stock quantity of the
    // already-issued local source is changed in the counterfactual branch.
    constexpr WorldSeed seed=4;
    constexpr int boundaryMinute=541;
    constexpr CharacterId actor=3;
    Simulation normal(seed);
    normal.setupNewGame();
    while(normal.world().minute<boundaryMinute) normal.step();
    const auto before=normal.captureSnapshot();
    const auto original=normal.observePendingContextAction(actor);
    assert(original.active &&original.kind==ContextActionKind::Civilization
        &&original.civilizationIntent==CivilizationIntent::Gather
        &&original.gatherGoal.active() &&original.hasSpatialTarget);
    const int heldBefore=rawHeld(normal,actor,original.material);
    const auto& originalSource=resource(normal,original.resourceNode);
    const int stock=originalSource.quantity;
    assert(!originalSource.renewable&&originalSource.trees.empty()&&stock>0
        &&heldBefore<original.gatherGoal.targetQuantity);
    GridPos at{};
    assert(normal.runtimePosition(actor,at)&&contextActionNearTarget(at,original.targetPos,1));

    auto altered=before;
    auto node=std::find_if(altered.world.resourceNodes.begin(),altered.world.resourceNodes.end(),
        [&](const auto& n){return n.id==original.resourceNode;});
    assert(node!=altered.world.resourceNodes.end());
    node->quantity=0;
    const auto originalBytes=bytes(before),depletedBytes=bytes(altered);
    assert(depletedBytes!=originalBytes);
    node->quantity=stock;
    assert(bytes(altered)==originalBytes);
    node->quantity=0;

    std::string error;
    Simulation depleted(1);
    assert(depleted.restoreSnapshot(altered,&error)&&error.empty());
    assert(bytes(depleted.captureSnapshot())==depletedBytes);
    const auto sameOrder=depleted.observePendingContextAction(actor);
    assert(sameOrder.token==original.token&&sameOrder.resourceNode==original.resourceNode
        &&sameOrder.gatherGoal.goalId==original.gatherGoal.goalId);

    bool ordinaryResult=false,firsthandFailure=false,secondExecuted=false,goalAchieved=false;
    ResourceNodeId alternateSource=0;
    std::uint64_t alternateToken=0;
    normal.onEvent([&](const std::string& e){
        if(e.find("AL1_CORE_GATHER_RESULT actor=")!=std::string::npos&&number(e,"actor")==actor
           &&number(e,"pending_token")==original.token&&number(e,"source")==original.resourceNode
           &&number(e,"actual_quantity")>0)ordinaryResult=true;
    });
    depleted.onEvent([&](const std::string& e){
        if(e.find("AL1_CORE_GATHER_FAILURE actor=")!=std::string::npos&&number(e,"actor")==actor
           &&number(e,"pending_token")==original.token&&number(e,"source")==original.resourceNode
           &&field(e,"cause")=="source-exhausted")firsthandFailure=true;
        if(firsthandFailure&&e.find("AL1_CORE_RESOURCE_REPLAN actor=")!=std::string::npos
           &&number(e,"actor")==actor&&number(e,"failed_pending_token")==original.token){
            alternateSource=number(e,"selected_source");
            alternateToken=number(e,"pending_token");
        }
        if(alternateToken&&e.find("AL1_CORE_GATHER_RESULT actor=")!=std::string::npos&&number(e,"actor")==actor
           &&number(e,"pending_token")==alternateToken&&number(e,"source")==alternateSource
           &&number(e,"actual_quantity")>0)secondExecuted=true;
        if(secondExecuted&&e.find("AL1_CORE_GOAL_RESULT actor=")!=std::string::npos&&number(e,"actor")==actor
           &&number(e,"goal_id")==original.gatherGoal.goalId&&field(e,"outcome")=="achieved")goalAchieved=true;
    });
    normal.step();
    depleted.step();
    assert(ordinaryResult&&firsthandFailure);
    assert(resource(normal,original.resourceNode).quantity<stock);
    assert(rawHeld(normal,actor,original.material)>heldBefore);
    assert(resource(depleted,original.resourceNode).quantity==0&&rawHeld(depleted,actor,original.material)==heldBefore);
    const auto next=depleted.observePendingContextAction(actor);
    assert(next.active&&alternateToken&&next.token==alternateToken&&next.resourceNode==alternateSource
        &&alternateSource!=original.resourceNode&&next.gatherGoal.previousToken==original.token
        &&next.gatherGoal.goalId==original.gatherGoal.goalId
        &&next.gatherGoal.expiresMinute==original.gatherGoal.expiresMinute
        &&next.gatherGoal.targetQuantity==original.gatherGoal.targetQuantity);
    const int alternativeStock=resource(depleted,alternateSource).quantity;
    GridPos from{},to{};
    assert(depleted.runtimePosition(actor,from));
    while(!goalAchieved&&depleted.world().minute<=original.gatherGoal.expiresMinute)depleted.step();
    assert(goalAchieved&&secondExecuted&&depleted.world().minute-1<=original.gatherGoal.expiresMinute);
    assert(depleted.runtimePosition(actor,to)&&!sameGridPos(from,to));
    const auto taken=rawHeld(depleted,actor,original.material)-heldBefore;
    const auto remaining=resource(depleted,alternateSource).quantity;
    assert(taken>0&&taken==alternativeStock-remaining
        &&heldBefore+taken>=original.gatherGoal.targetQuantity);
    std::cout<<"GENESIS_RESOURCE_REPLAN seed="<<seed<<" minute="<<boundaryMinute
        <<" actor="<<actor<<" first_source="<<original.resourceNode<<" original_token="<<original.token
        <<" alternate_source="<<alternateSource<<" alternate_token="<<alternateToken
        <<" same_goal="<<original.gatherGoal.goalId<<" original_deadline="<<original.gatherGoal.expiresMinute
        <<" finished="<<depleted.world().minute<<" inventory="<<heldBefore<<"->"<<heldBefore+taken
        <<" alternate_stock="<<alternativeStock<<"->"<<remaining<<"\n";
    const int legacyViolations=checkLinkedGatherExpiryOwnership(2,737,38,37,736,840,7983918870485811340ULL);
    const int currentViolations=checkLinkedGatherExpiryOwnership(4,981,62,62,945,1065,9058415916864988904ULL);
    const int violations=legacyViolations+currentViolations;
    std::cout<<"linked Gather expiry ownership violations "<<violations<<"/24"<<std::endl;
    assert(violations==0);
}
