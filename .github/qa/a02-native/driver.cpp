#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <algorithm>
#include <array>
#include <charconv>
#include <cmath>
#include <cstdint>
#include <iomanip>
#include <iostream>
#include <limits>
#include <string>
#include <string_view>
#include <vector>

using namespace lifelens;

template <typename T>
bool parseNumber(std::string_view input, T& out) {
    const auto result=std::from_chars(input.data(),input.data()+input.size(),out);
    return result.ec==std::errc{} && result.ptr==input.data()+input.size();
}

// This program is compiled on a public runner without any world input.
// Actual measurements take place elsewhere on a private frozen snapshot.
int main(int argc, char** argv) {
    std::uint64_t actor=0;
    int start=-1;
    if(argc!=3 || !parseNumber(argv[1],actor) || !parseNumber(argv[2],start)
        || actor==0 || start<0 || start>std::numeric_limits<int>::max()-5) {
        std::cerr<<"usage: driver actor-id exact-start-minute < private-snapshot\n";
        return 1;
    }
    const CharacterId actorId=actor;
    constexpr std::size_t maxBytes=16u*1024u*1024u;
    std::vector<std::uint8_t> bytes;
    std::array<char,65536> block{};
    while(std::cin) {
        std::cin.read(block.data(),static_cast<std::streamsize>(block.size()));
        const auto n=static_cast<std::size_t>(std::cin.gcount());
        if(n>maxBytes-bytes.size())return 2;
        bytes.insert(bytes.end(),block.begin(),block.begin()+n);
    }
    if(!std::cin.eof() || bytes.empty())return 2;
    SimulationStateSnapshot snapshot;
    std::string error;
    Simulation sim{1};
    if(!decodeSimulationSnapshot(bytes,snapshot,&error) ||
        !sim.restoreSnapshot(snapshot,&error) || sim.world().minute!=start)return 2;
    sim.enableSleepDiagnostics(true);
    std::cout<<std::fixed<<std::setprecision(9)
        <<"minute,x,y,thirst,kind,phase,physicalGoal,targetX,targetY,token,lastFailureMinute,lastFailedGoal,lastFailureWasRoute\n";
    for(int i=0;i<=5;++i) {
        const auto& world=sim.world();
        const auto found=std::find_if(world.characters.begin(),world.characters.end(),
            [actorId](const Character& c){return c.id==actorId;});
        GridPos p{};
        if(world.minute!=start+i || found==world.characters.end() || !found->alive ||
            !sim.runtimePosition(actorId,p) || !std::isfinite(found->needs.thirst))return 3;
        const auto action=sim.observeResidentPresentation(actorId);
        const auto diag=sim.observeSleepRuntimeDiagnostic(actorId).counters;
        std::cout<<world.minute<<','<<p.x<<','<<p.y<<','<<found->needs.thirst<<','
            <<static_cast<int>(action.kind)<<','<<static_cast<int>(action.phase)<<','
            <<static_cast<int>(action.physicalGoal)<<','
            <<(action.hasTargetGrid?action.targetGrid.x:0)<<','<<(action.hasTargetGrid?action.targetGrid.y:0)<<','
            <<action.contextActionToken<<','<<diag.lastFailureMinute<<','
            <<static_cast<int>(diag.lastFailedGoal)<<','<<diag.lastFailureWasRoute<<'\n';
        if(i<5)sim.step();
    }
    std::cout<<"DIAGNOSTIC_ROWS_COMPLETE_NOT_PARITY_CHECKED\n";
}
