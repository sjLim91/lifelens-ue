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


int main(int argc,char**argv){
std::ifstream f(argv[1],std::ios::binary);std::vector<std::uint8_t> b((std::istreambuf_iterator<char>(f)),{});assert(b.size());auto t=encodeBase64(b);std::vector<std::uint8_t> result;assert(decodeBase64(t,result)&&result==b);result.clear();assert(candidate(t,result)&&result==b);
for(int i=0;i<14;++i){bool arm=(i%4==1||i%4==2);const auto run=arm?candidate:decodeBase64;auto start=std::chrono::steady_clock::now();for(int k=0;k<9;++k){std::vector<std::uint8_t> out;assert(run(t,out));assert(out.size()==b.size()&&out[out.size()/2]==b[b.size()/2]);}auto end=std::chrono::steady_clock::now();std::cout<<argv[1]<<" "<<(arm?"new":"stock")<<" "<<std::chrono::duration<double,std::milli>(end-start).count()/9<<"\n";}}

