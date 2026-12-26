#include "lifelens/WebClientBridge.h"
#include <fstream>
#include <string>
#include <iostream>
int main(){lifelens::WebClientBridge c;std::string s;std::ifstream("proof/wasm-in.b64")>>s;if(!c.restoreSnapshotBase64(s))return 1;int last=0;for(int t:{43200,144000}){c.runMinutes(t-last);last=t;const auto z=c.saveSnapshotBase64();if(z.empty())return 2;std::ofstream("proof/native-"+std::to_string(t)+".b64")<<z;std::cout<<t<<" native encoded chars "<<z.size()<<std::endl;}}