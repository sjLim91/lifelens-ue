#include <iostream>
#include <iomanip>
#include <random>
#include <string>
#include <stdexcept>
#include "lifelens/WorldGenesis.h"
static unsigned long long seed=0,steps=0;static std::mt19937_64 cursor{};
static void record_rng(const char* label,unsigned long long id,const std::mt19937_64& actual){unsigned d=0;while(cursor!=actual){cursor();if(++d>10000)throw std::runtime_error("not a simple forward subsequence");}steps+=d;std::cout<<"DRAW "<<seed<<" "<<id<<" "<<label<<" "<<d<<" "<<steps<<"\n";}
#include "FounderMeasured.h"
int main(){for(auto sd:{874213954ULL,4242001ULL,17ULL}){seed=sd;auto p=lifelens::deriveDefaultPopulationSeed(seed);std::mt19937_64 actual(p);cursor.seed(p);steps=0;auto founders=lifelens::generateInitialFounders(actual,480);for(const auto& a:founders)std::cout<<"FOUNDER "<<seed<<" "<<p<<" "<<a.id<<" "<<a.name<<" "<<std::setprecision(17)<<a.needs.hunger<<"\n";}}