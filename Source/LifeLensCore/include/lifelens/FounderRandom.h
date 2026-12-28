#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <random>
#include <string>
#include <vector>

namespace lifelens {

// Keep earlier generation versions on their original platform's sequence.
struct LegacyFounderRandom {
    using Normal = std::normal_distribution<double>;

    static int integer(std::mt19937_64& rng,int low,int high)
    {
        return std::uniform_int_distribution<int>(low,high)(rng);
    }

    static void shuffle(std::vector<std::string>& names,std::mt19937_64& rng)
    {
        std::shuffle(names.begin(),names.end(),rng);
    }
};

// Reproduce the published v4 Web population stream. Only the engine sequence
// is standardized in C++: shuffle, integer mapping and normal pair order vary.
struct FounderRandomV4 {
    static double unit(std::mt19937_64& rng)
    {
        return static_cast<double>(rng())*0x1p-64;
    }

    // Inclusive, small nonnegative ranges. Reject unused low-bit patterns so
    // every index is equally likely, including for non-power-of-two pools.
    static int integer(std::mt19937_64& rng,int low,int high)
    {
        if(low==high) return low;
        const auto span=static_cast<std::uint64_t>(high-low);
        std::uint64_t mask=1;
        while(mask<span) mask=(mask<<1)|1;
        std::uint64_t value;
        do { value=rng()&mask; } while(value>span);
        return low+static_cast<int>(value);
    }

    static void shuffle(std::vector<std::string>& names,std::mt19937_64& rng)
    {
        // Complete the forward Fisher-Yates pass even though only two names
        // are used. The next draw belongs to the following pool or trait.
        const int last=static_cast<int>(names.size())-1;
        for(int i=0;i<last;++i){
            const int j=integer(rng,i,last);
            std::swap(names[i],names[j]);
        }
    }

    // Marsaglia polar, x first. A spare belongs only to this distribution
    // instance: never carry it across trait groups or residents.
    class Normal {
    public:
        Normal(double mean,double deviation):mean_(mean),deviation_(deviation){}

        double operator()(std::mt19937_64& rng)
        {
            if(hasSpare_){
                hasSpare_=false;
                return spare_*deviation_+mean_;
            }
            double x,y,r2;
            do {
                x=2.0*unit(rng)-1.0;
                y=2.0*unit(rng)-1.0;
                r2=x*x+y*y;
            } while(r2==0.0 || r2>1.0);
            const double scale=std::sqrt(-2.0*std::log(r2)/r2);
            spare_=y*scale;
            hasSpare_=true;
            return (x*scale)*deviation_+mean_;
        }

    private:
        double mean_,deviation_;
        double spare_=0.0;
        bool hasSpare_=false;
    };
};

} // namespace lifelens
