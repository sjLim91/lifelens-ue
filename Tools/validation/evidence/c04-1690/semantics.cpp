#include <array>
#include <string>
#include <vector>
#include <cstdint>
#include <algorithm>
#include <stdexcept>
#include <iostream>
#include <fstream>
#include <iterator>
#include <chrono>
#include <cassert>
std::string encodeBase64(const std::vector<std::uint8_t>& bytes)
{
    static constexpr char alphabet[]=
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const std::size_t tail=bytes.size()%3;
    const std::size_t completeBytes=bytes.size()-tail;
    const std::size_t quads=completeBytes/3+(tail!=0);
    std::string result;
    // Preserve the encoder's string limit; the restore input limit is separate.
    if(quads>result.max_size()/4) throw std::length_error("Base64 snapshot exceeds string capacity");
    result.resize(quads*4,'=');
    char* out=result.data();
    for(std::size_t i=0;i<completeBytes;i+=3){
        const std::uint32_t word=(static_cast<std::uint32_t>(bytes[i])<<16)
            |(static_cast<std::uint32_t>(bytes[i+1])<<8)
            |static_cast<std::uint32_t>(bytes[i+2]);
        *out++=alphabet[(word>>18)&63];
        *out++=alphabet[(word>>12)&63];
        *out++=alphabet[(word>>6)&63];
        *out++=alphabet[word&63];
    }
    if(tail!=0){
        const std::uint32_t word=(static_cast<std::uint32_t>(bytes[completeBytes])<<16)
            |(tail==2?static_cast<std::uint32_t>(bytes[completeBytes+1])<<8:0);
        out[0]=alphabet[(word>>18)&63];
        out[1]=alphabet[(word>>12)&63];
        if(tail==2) out[2]=alphabet[(word>>6)&63];
    }
    return result;
}

bool decodeBase64(const std::string& input,std::vector<std::uint8_t>& output)
{
    // Reject corrupt/oversized snapshots before allocating state. Mobile
    // storage is not a trusted Core serialization authority.
    constexpr std::size_t MaxEncodedSnapshotBytes=64U*1024U*1024U;
    if(input.empty() ||input.size()%4!=0
       ||input.size()>MaxEncodedSnapshotBytes) return false;
    std::vector<std::uint8_t> bytes;
    bytes.reserve((input.size()/4)*3);
    const auto digit=[](char c)->int{
        if(c>='A'&&c<='Z') return c-'A';
        if(c>='a'&&c<='z') return c-'a'+26;
        if(c>='0'&&c<='9') return c-'0'+52;
        if(c=='+') return 62;
        if(c=='/') return 63;
        return -1;
    };
    for(std::size_t i=0;i<input.size();i+=4){
        const bool last=i+4==input.size();
        const bool pad2=input[i+2]=='=';
        const bool pad3=input[i+3]=='=';
        if((pad2&&!pad3)||((pad2||pad3)&&!last)) return false;
        const int a=digit(input[i]),b=digit(input[i+1]);
        const int c=pad2?0:digit(input[i+2]);
        const int d=pad3?0:digit(input[i+3]);
        if(a<0||b<0||c<0||d<0) return false;
        if((pad2&&(b&15)!=0)||(pad3&&!pad2&&(c&3)!=0))
            return false;
        const std::uint32_t word=
            (static_cast<std::uint32_t>(a)<<18)
            |(static_cast<std::uint32_t>(b)<<12)
            |(static_cast<std::uint32_t>(c)<<6)
            |static_cast<std::uint32_t>(d);
        bytes.push_back(static_cast<std::uint8_t>(word>>16));
        if(!pad2) bytes.push_back(static_cast<std::uint8_t>(word>>8));
        if(!pad3) bytes.push_back(static_cast<std::uint8_t>(word));
    }
    output=std::move(bytes);
    return true;
}

bool candidate(const std::string& input,std::vector<std::uint8_t>& output)
{
    constexpr std::size_t MaxEncodedSnapshotBytes=64U*1024U*1024U;
    if(input.empty() || input.size()%4!=0 || input.size()>MaxEncodedSnapshotBytes) return false;
    static constexpr auto digits=[](){
        std::array<std::uint8_t,256> table{};
        for(auto& value:table) value=0xff;
        constexpr char alphabet[]="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        for(std::uint8_t i=0;i<64;++i)
            table[static_cast<unsigned char>(alphabet[i])]=i;
        return table;
    }();
    const auto digit=[](char c){return digits[static_cast<unsigned char>(c)];};

    // Every group except the last must be complete. Validate first so a bad
    // prefix, padding or unused bit cannot allocate a large decoded buffer.
    const auto final=input.size()-4;
    for(std::size_t i=0;i<final;++i) if(digit(input[i])==0xff) return false;
    const bool pad2=input[final+2]=='=', pad3=input[final+3]=='=';
    if(pad2&&!pad3) return false;
    const unsigned a=digit(input[final]), b=digit(input[final+1]);
    const unsigned c=pad2?0:digit(input[final+2]), d=pad3?0:digit(input[final+3]);
    if((a|b|c|d)>=64 || (pad2&&(b&15)!=0) || (pad3&&!pad2&&(c&3)!=0)) return false;

    std::vector<std::uint8_t> bytes(input.size()/4*3-pad2-pad3);
    auto* dst=bytes.data();
    for(std::size_t i=0;i<final;i+=4){
        const std::uint32_t word=(std::uint32_t(digit(input[i]))<<18)
            | (std::uint32_t(digit(input[i+1]))<<12)
            | (std::uint32_t(digit(input[i+2]))<<6) | digit(input[i+3]);
        *dst++=static_cast<std::uint8_t>(word>>16);
        *dst++=static_cast<std::uint8_t>(word>>8);
        *dst++=static_cast<std::uint8_t>(word);
    }
    const auto word=(a<<18)|(b<<12)|(c<<6)|d;
    *dst++=static_cast<std::uint8_t>(word>>16);
    if(!pad2) *dst++=static_cast<std::uint8_t>(word>>8);
    if(!pad3) *dst=static_cast<std::uint8_t>(word);
    output=std::move(bytes);
    return true;
}


#include <cstdlib>
#include <new>
#include <iomanip>
static bool observe=false; static std::size_t nalloc=0,balloc=0;
void* operator new(std::size_t n){if(observe){++nalloc;balloc+=n;}auto* p=std::malloc(n?n:1);if(!p)throw std::bad_alloc();return p;}
void operator delete(void* p)noexcept{std::free(p);}
void operator delete(void* p,std::size_t)noexcept{std::free(p);}
int main(){
const std::string alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
std::size_t checks=0;const std::vector<std::uint8_t> prior={47,111,243};
auto check=[&](const std::string&s){auto a=prior,b=prior;auto ra=decodeBase64(s,a),rb=candidate(s,b);if(ra!=rb||a!=b||(!ra&&a!=prior))throw std::runtime_error("boundary mismatch "+std::to_string(checks));++checks;};
// Remainders 0/1/2, all last canonical/noncanonical bits, all 256 text bytes at all quartet locations.
for(int n=0;n<=200;++n){std::vector<std::uint8_t> raw(n);for(int i=0;i<n;++i)raw[i]=(74+i*137+n*11)&255;auto s=encodeBase64(raw);check(s);
 if(n<7&&s.size())for(std::size_t i=0;i<s.size();++i){auto v=s;for(int c=0;c<256;++c){v[i]=static_cast<char>(c);check(v);}}
}
for(auto n:{64u*1024*1024,64u*1024*1024+4}){for(int which:{0,1,2}){std::string v(n,'A');v[which==0?0:(which==1?n/2:n-1)]='!';for(bool isNew:{false,true}){auto out=prior;nalloc=balloc=0;observe=true;auto t=std::chrono::steady_clock::now();bool pass=isNew?candidate(v,out):decodeBase64(v,out);auto dt=std::chrono::duration<double,std::milli>(std::chrono::steady_clock::now()-t).count();observe=false;assert(!pass&&out==prior);std::cout<<"invalid n="<<n<<" at="<<which<<" new="<<isNew<<" allocations="<<nalloc<<" bytes="<<balloc<<" tMs="<<std::fixed<<std::setprecision(3)<<dt<<"\n";if(isNew)assert(nalloc==0&&balloc==0);}}
}
std::cout<<"SAME "<<checks<<"\n";}
