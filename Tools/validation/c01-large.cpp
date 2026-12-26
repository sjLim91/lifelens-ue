#include "lifelens/WebClientBridge.h"
#include <fstream>
#include <iostream>
#include <string>
int main(int ac,char**av){if(ac!=2)return 1;std::string d=av[1],s;std::ifstream(d+"/public-large.b64")>>s;lifelens::WebClientBridge c;if(!c.restoreSnapshotBase64(s))return 2;std::ofstream(d+"/native-Chrome0.b64")<<c.saveSnapshotBase64();c.runMinutes(8);std::ofstream(d+"/native-Chrome8.b64")<<c.saveSnapshotBase64();return 0;}