#include "lifelens/WebClientBridge.h"
#include <fstream>
#include <iostream>
#include <vector>
#include <algorithm>
#include <memory>
#include <string>
#include <sstream>
using namespace lifelens;
int main(int argc,char** argv){if(argc!=2)return 1;std::string dir=argv[1];int ts[]={0,1,7,60,1440,10080};for(std::string seed:{"874213954","4242001","17"})for(std::string arm:{"quiet","look","restore","wasm-in"}){auto c=std::make_unique<WebClientBridge>();if(arm=="wasm-in"){std::ifstream in(dir+"/wasm-"+seed+"-0.b64");std::string b;in>>b;if(!c->restoreSnapshotBase64(b))return 11;}else if(!c->newGame(seed,"",static_cast<WorldGenerationVersion>(4)))return 12;int last=0;for(int t:ts){if(t>last){if(arm=="look"){for(int i=last;i<t;){int dt=std::min(97,t-i);c->runMinutes(dt);i+=dt;int x=((i/97)%2?40:-42);c->terrainWindowJson(x,-x,1);c->humanTracesWindowJson(-x,x,1);c->civilizationWorldWindowJson(10,x,-x,1);c->residentsJson();c->cognitiveCausalJournalJson("1");c->worldObjectsJson();}}else c->runMinutes(t-last);}std::string v=c->saveSnapshotBase64();if(arm=="restore"){c=std::make_unique<WebClientBridge>();if(!c->restoreSnapshotBase64(v)||c->saveSnapshotBase64()!=v)return 13;}std::ofstream(dir+"/native-"+seed+"-"+arm+"-"+std::to_string(t)+".b64")<<v;std::cout<<seed<<" "<<arm<<" "<<t<<" "<<v.size()<<std::endl;last=t;}}}