#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <chrono>
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <sstream>
#include <unistd.h>
#include <string>
#include <vector>
#include <sys/resource.h>
#include <sys/time.h>
#include <signal.h>
#include <ucontext.h>
using namespace lifelens;
static volatile sig_atomic_t nSamples=0;
static std::uintptr_t samples[65536]{};
static void sample(int,siginfo_t*,void* ctx){
 auto* context=static_cast<ucontext_t*>(ctx); const auto n=nSamples;
 if(n<65536){samples[n]=static_cast<std::uintptr_t>(context->uc_mcontext.gregs[REG_RIP]);nSamples=n+1;}
}
static void profiler(bool run){
 struct itimerval tv{};
 if(run){struct sigaction sa{};sa.sa_sigaction=sample;sa.sa_flags=SA_SIGINFO|SA_RESTART;sigemptyset(&sa.sa_mask);
 if(sigaction(SIGPROF,&sa,nullptr)<0)throw std::runtime_error("sigaction failed");
 tv.it_interval.tv_usec=1000;tv.it_value=tv.it_interval;}
 if(setitimer(ITIMER_PROF,&tv,nullptr)<0)throw std::runtime_error("setitimer failed");
}
static long peak(){
 struct rusage r{};
 if(getrusage(RUSAGE_SELF,&r)<0)throw std::runtime_error("getrusage failed");
 return r.ru_maxrss;
}
static long residentRss(){
 std::ifstream in("/proc/self/statm");
 long allPages=0, resident=0;
 if(!(in>>allPages>>resident))throw std::runtime_error("statm unavailable");
 return resident*sysconf(_SC_PAGESIZE)/1024;
}
static std::uint64_t fingerprint(const std::string& s){
 std::uint64_t h=14695981039346656037ULL;
 for(unsigned char c:s){h^=c;h*=1099511628211ULL;}return h;
}
int main(int argc,char** argv){
 if(argc<5) return 2;
 std::string mode=argv[1];
 const auto seed=std::stoull(argv[2]);const auto minutes=std::stoi(argv[3]);const std::string file=argv[4];
 Simulation s(seed,0,4);
 if(mode=="fixture"){
  s.setupNewGame();
  std::vector<std::uint8_t> bytes;std::string error;
  if(!encodeSimulationSnapshot(s.captureSnapshot(),bytes,&error))throw std::runtime_error(error);
  std::ofstream f(file,std::ios::binary);f.write(reinterpret_cast<const char*>(bytes.data()),bytes.size());return f?0:3;
 }
 std::ifstream f(file,std::ios::binary);if(!f) return 3;
 const std::vector<std::uint8_t> bytes((std::istreambuf_iterator<char>(f)),{});
 SimulationStateSnapshot restored;std::string error;
 if(!decodeSimulationSnapshot(bytes,restored,&error)||!s.restoreSnapshot(restored,&error))throw std::runtime_error(error);
 if(s.world().seed!=seed)throw std::runtime_error("seed mismatch");
 const int before=s.world().minute;const long beforeRss=peak(),steadyBefore=residentRss();
 using Clock=std::chrono::steady_clock;
 std::vector<double> chunks;chunks.reserve((minutes+359)/360);
 const auto cpuStart=std::clock();
 const auto beginning=Clock::now();if(mode=="profile")profiler(true);
 for(int advanced=0;advanced<minutes;){
   const int chunk=std::min(360,minutes-advanced);const auto start=Clock::now();s.runMinutes(chunk);
   chunks.push_back(std::chrono::duration<double,std::milli>(Clock::now()-start).count());
   advanced+=chunk;
 }
 if(mode=="profile")profiler(false);
 const auto total=std::chrono::duration<double,std::milli>(Clock::now()-beginning).count();
 const double cpu=1000.0*(std::clock()-cpuStart)/CLOCKS_PER_SEC;
 if(s.world().minute!=before+minutes)throw std::runtime_error("time jump or stall");
 const long afterRss=peak(),steadyAfter=residentRss();
 std::ostringstream rngState,presentation;
 rngState<<s.world().rng;
 for(const auto& resident:s.world().characters){
     const auto dto=s.observeResidentPresentation(resident.id);
     presentation<<resident.id<<':'<<dto.active<<':'<<int(dto.kind)<<':'<<int(dto.phase)<<':'
         <<dto.contextActionToken<<':'<<dto.issuedMinute<<':'<<dto.targetGrid.x<<':'
         <<dto.targetGrid.y<<':'<<int(dto.civilizationIntent)<<'|';
 }
 std::vector<std::uint8_t> final;
 if(!encodeSimulationSnapshot(s.captureSnapshot(),final,&error))throw std::runtime_error(error);
 if(argc>5){std::ofstream out(argv[5],std::ios::binary);out.write(reinterpret_cast<const char*>(final.data()),final.size());if(!out)return 3;}
 std::cout<<"seed="<<seed<<" before="<<before<<" after="<<s.world().minute<<" wall_ms="<<total
          <<" cpu_ms="<<cpu<<" worst_chunk_ms="<<*std::max_element(chunks.begin(),chunks.end())
          <<" peak_before_kib="<<beforeRss<<" peak_after_kib="<<afterRss<<" snapshot_bytes="<<final.size()
          <<" steady_before_kib="<<steadyBefore<<" steady_after_kib="<<steadyAfter
          <<" rng_fingerprint="<<fingerprint(rngState.str())
          <<" presentation_fingerprint="<<fingerprint(presentation.str())
          <<" profile_samples="<<nSamples<<"\n";
 if(mode=="profile"){std::ofstream p("samples.hex");for(sig_atomic_t i=0;i<nSamples;++i)p<<std::hex<<samples[i]<<"\n";}
}
