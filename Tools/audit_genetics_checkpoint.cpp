#include <array>
#include <cmath>
#include <iostream>
#include <string>
#include <vector>

#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;
#define CHECK(X) do{ if(!(X)){std::cerr<<"failed: "<<#X<<'\n';return 1;} }while(false)
using Traits=std::array<double,9>;
static Traits traits(const GeneticsProfile& g)
{
    return {g.faceShape,g.eyePigment,g.hairPigment,g.skinTone,g.heightPotential,
        g.buildPotential,g.healthPotential,g.learningPotential,g.temperamentSensitivity};
}
int main()
{
    for(const auto seed:{77U,874213954U,874213955U}){
        Simulation source(seed,0,CurrentWorldGenerationVersion);
        source.setupNewGame();
        auto uninterrupted=source.captureSnapshot();
        CHECK(uninterrupted.world.characters.size() >= 2);
        // Move off the founder-generation RNG boundary before making the save.
        for(int k=0;k<13;++k) static_cast<void>(uninterrupted.world.rng());
        std::vector<std::uint8_t> bytes;
        std::string error;
        CHECK(encodeSimulationSnapshot(uninterrupted,bytes,&error));
        SimulationStateSnapshot resumed;
        CHECK(decodeSimulationSnapshot(bytes,resumed,&error));
        CHECK(resumed.world.characters.size()==uninterrupted.world.characters.size());
        auto& original=uninterrupted.world;
        auto& restored=resumed.world;
        for(std::size_t i=0;i<original.characters.size();++i){
            CHECK(original.characters[i].id==restored.characters[i].id);
            CHECK(traits(original.characters[i].genetics)==traits(restored.characters[i].genetics));
        }
        Traits first{};
        bool varied=false;
        // These are candidate profiles, not births or reproductive outcomes.
        for(unsigned k=0;k<32;++k){
            const auto a=traits(inheritGenetics(original.characters[0].genetics,
                original.characters[1].genetics,original.rng));
            const auto b=traits(inheritGenetics(restored.characters[0].genetics,
                restored.characters[1].genetics,restored.rng));
            CHECK(a==b);
            for(const double v:a) CHECK(std::isfinite(v)&&v>=0.0&&v<=1.0);
            if(k==0) first=a; else varied|=a!=first;
        }
        CHECK(varied);
        CHECK(original.rng==restored.rng);
        std::cout<<seed<<": 32 complete candidate profiles preserved\n";
    }
}
