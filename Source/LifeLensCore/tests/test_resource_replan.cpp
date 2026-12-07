#include "al1_natural_witness.h"

using namespace lifelens;
using namespace al1_test;

namespace {
int rawHeld(const Simulation& sim,CharacterId id,MaterialKind kind)
{
    return resident(sim,id).civilization.inventory.count(ItemKind::RawMaterial,kind);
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
}
