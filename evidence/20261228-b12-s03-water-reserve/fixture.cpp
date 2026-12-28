#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <cassert>
#include <fstream>
#include <iostream>
using namespace lifelens;
int main(int n,char** av){
    if(n!=2)return 1;
    const std::string out=av[1]; Simulation core(42,0,4);core.setupNewGame();
    for(int spent:{0,1,2}){
        auto s=core.captureSnapshot();s.world.storageSites.clear();s.world.facilities.clear();
        auto& c=s.world.characters.at(0);auto& rt=s.runtime.at(c.id);const auto home=rt.pos;
        for(auto& other:s.world.characters)other.needs={.12,.10,.11,.08,.10};
        rt.pendingContext.clear();rt.plan.clear();rt.goal=Goal::Idle;rt.actionIndex=0;
        rt.navigationHasTarget=false;rt.navigationRoute.clear();rt.navigationArrived=false;
        StorageSite stock;stock.id=501;stock.pos=home;s.world.storageSites.push_back(stock);
        auto& bag=c.civilization.inventory;bag=Inventory{};
        bag.add({ItemKind::SimpleContainer,MaterialKind::Clay,4,.66,1});
        bag.add({ItemKind::RawMaterial,MaterialKind::Water,4,.55,1});
        auto decision=bestStoreDecisionAtPosition(s.world,c,home);
        assert(decision.intent==CivilizationIntent::Store && decision.quantity==2);
        auto& token=rt.pendingContext;token.kind=ContextActionKind::Civilization;
        token.token=s.nextContextActionToken++;token.issuedMinute=s.world.minute;token.civilization=decision;
        token.targetPos=home;token.hasSpatialTarget=true;
        assert(consumePortableWater(bag,spent)); // explicitly controlled debit, not a natural drink.
        Simulation checked(1);std::string error;
        if(!checked.restoreSnapshot(s,&error)){std::cerr<<error<<"\n";return 2;}
        checked.setExternalPhysicalExecution(false);
        std::vector<std::uint8_t> bytes;
        assert(encodeSimulationSnapshot(checked.captureSnapshot(),bytes,&error));
        std::ofstream(out+"/spent-"+std::to_string(spent)+".bin",std::ios::binary).write((const char*)bytes.data(),bytes.size());
        auto q=checked.captureSnapshot();std::cout<<spent<<","<<q.world.minute<<","<<c.id<<","<<home.x<<","<<home.y<<","<<decision.quantity<<","<<token.token<<","<<bytes.size()<<"\n";
    }
}
