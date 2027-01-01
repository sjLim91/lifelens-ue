#pragma once

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <limits>
#include <string>
#include <utility>
#include <vector>

#include "Ids.h"

namespace lifelens {

// Fixed binary64 exponential for memory and belief weights. libm exp differs
// by up to one bit between Native glibc and Emscripten musl; sanitation
// recognition recomputes a belief's supportWeight every tick from decayed
// memory evidence, so that one bit surfaced as a transient Native/WASM save
// difference (+3161..4025, seed 874213954). This is the fdlibm e_exp
// evaluation with explicit operation grouping (-ffp-contract=off), so every
// runtime returns the same bits.
//
// Adapted from fdlibm e_exp.c 1.6 (04/04/22), https://netlib.org/fdlibm/e_exp.c
// Applies only to deterministicExp below: its constants and evaluation
// structure come from __ieee754_exp in that file, with the original file
// identification and copyright/permission notice preserved here verbatim.
/* @(#)e_exp.c 1.6 04/04/22 */
/*
 * ====================================================
 * Copyright (C) 2004 by Sun Microsystems, Inc. All rights reserved.
 *
 * Permission to use, copy, modify, and distribute this
 * software is freely granted, provided that this notice
 * is preserved.
 * ====================================================
 */
inline double deterministicExp(double x)
{
    constexpr double ln2hi=0x1.62e42fee00000p-1;
    constexpr double ln2lo=0x1.a39ef35793c76p-33;
    constexpr double invln2=0x1.71547652b82fep+0;
    constexpr double p1=0x1.555555555553ep-3;
    constexpr double p2=-0x1.6c16c16bebd93p-9;
    constexpr double p3=0x1.1566aaf25de2cp-14;
    constexpr double p4=-0x1.bbd41c5d26bf1p-20;
    constexpr double p5=0x1.6376972bea4d0p-25;
    constexpr double twom1000=0x1p-1000;
    constexpr double huge=0x1.7e43c8800759cp+996;
    constexpr double overflowThreshold=0x1.62e42fefa39efp+9;
    constexpr double underflowThreshold=-0x1.74910d52d3051p+9;
    constexpr double ln2hiSigned[2]={ln2hi,-ln2hi};
    constexpr double ln2loSigned[2]={ln2lo,-ln2lo};
    constexpr double halfSigned[2]={0.5,-0.5};

    std::uint64_t bits=0;
    std::memcpy(&bits,&x,sizeof(bits));
    std::uint32_t hx=static_cast<std::uint32_t>(bits>>32);
    const std::uint32_t lx=static_cast<std::uint32_t>(bits&0xffffffffu);
    const int xsb=static_cast<int>(hx>>31);
    hx&=0x7fffffffu;

    if(hx>=0x40862e42u){
        if(hx>=0x7ff00000u){
            if(((hx&0xfffffu)|lx)!=0) return x+x;
            return xsb==0 ? x : 0.0;
        }
        if(x>overflowThreshold) return huge*huge;
        if(x<underflowThreshold) return twom1000*twom1000;
    }

    double hi=0.0;
    double lo=0.0;
    int k=0;
    if(hx>0x3fd62e42u){
        if(hx<0x3ff0a2b2u){
            hi=x-ln2hiSigned[xsb];
            lo=ln2loSigned[xsb];
            k=1-xsb-xsb;
        }else{
            k=static_cast<int>(invln2*x+halfSigned[xsb]);
            const double t=static_cast<double>(k);
            hi=x-t*ln2hi;
            lo=t*ln2lo;
        }
        x=hi-lo;
    }else if(hx<0x3e300000u){
        if(huge+x>1.0) return 1.0+x;
    }

    const double t=x*x;
    const std::uint32_t exponentHigh=static_cast<std::uint32_t>(
        0x3ff00000+(k>=-1021 ? k : k+1000)*(1<<20));
    const std::uint64_t twopkBits=static_cast<std::uint64_t>(exponentHigh)<<32;
    double twopk=0.0;
    std::memcpy(&twopk,&twopkBits,sizeof(twopk));
    const double c=x-t*(p1+t*(p2+t*(p3+t*(p4+t*p5))));
    if(k==0) return 1.0-((x*c)/(c-2.0)-x);
    const double y=1.0-((lo-(x*c)/(2.0-c))-hi);
    if(k>=-1021){
        if(k==1024) return y*2.0*0x1p1023;
        return y*twopk;
    }
    return y*twopk*twom1000;
}

enum class MemorySource {
    DirectWitness,
    ToldByOther,
    Inferred
};

struct MemoryRecord {
    CharacterId who = 0;
    CharacterId sourceCharacter = 0;
    std::string what;
    std::string where;
    int minute = 0;

    // Emotional snapshot attached to the event, not the resident's full current state.
    double emotionValence = 0.0; // [-1, 1]
    double emotionIntensity = 0.0; // [0, 1]

    double importance = 0.5; // [0, 1]
    double confidence = 1.0; // [0, 1]
    bool witnessed = true;
    MemorySource source = MemorySource::DirectWitness;

    // Fractional confidence decay per in-world day before importance/emotion protection.
    double decayPerDay = 0.02;
    std::vector<std::string> tags;
    int gatheredQuantity = 0; // Positive only for a confirmed extraction batch.

    static double clamp01(double value) {
        return std::max(0.0, std::min(1.0, value));
    }

    static double clampSigned(double value) {
        return std::max(-1.0, std::min(1.0, value));
    }

    void normalize() {
        emotionValence = clampSigned(emotionValence);
        emotionIntensity = clamp01(emotionIntensity);
        importance = clamp01(importance);
        confidence = clamp01(confidence);
        decayPerDay = std::max(0.0, decayPerDay);
    }

    double sourceReliability() const {
        switch (source) {
            case MemorySource::DirectWitness: return witnessed ? 1.0 : 0.85;
            case MemorySource::ToldByOther: return 0.72;
            case MemorySource::Inferred: return 0.55;
        }
        return 0.5;
    }

    double ageDays(int currentMinute) const {
        if (currentMinute <= minute) return 0.0;
        return static_cast<double>(currentMinute - minute) / 1440.0;
    }

    double effectiveConfidence(int currentMinute) const {
        const double days = ageDays(currentMinute);
        const double protection = clamp01(0.55 * importance + 0.25 * emotionIntensity);
        const double effectiveDecay = decayPerDay * (1.0 - 0.75 * protection);
        const double ageFactor = deterministicExp(-effectiveDecay * days);
        return clamp01(confidence * sourceReliability() * ageFactor);
    }

    double recallScore(
        int currentMinute,
        CharacterId relatedWho = 0,
        const std::vector<std::string>& queryTags = {}) const {

        const double days = ageDays(currentMinute);
        const double recency = deterministicExp(-0.08 * days);
        const double confidenceScore = effectiveConfidence(currentMinute);

        double personMatch = 0.0;
        if (relatedWho != 0 && who == relatedWho) personMatch = 1.0;

        double tagMatch = 0.0;
        if (!queryTags.empty() && !tags.empty()) {
            std::size_t matched = 0;
            for (const auto& query : queryTags) {
                if (std::find(tags.begin(), tags.end(), query) != tags.end()) ++matched;
            }
            tagMatch = static_cast<double>(matched) / static_cast<double>(queryTags.size());
        }

        return clamp01(
            0.28 * importance +
            0.18 * emotionIntensity +
            0.20 * confidenceScore +
            0.14 * recency +
            0.10 * personMatch +
            0.10 * tagMatch);
    }
};

// Compatibility name retained for earlier Core code/tests.
using MemoryEntry = MemoryRecord;

struct MemoryState {
    std::vector<MemoryRecord> entries;

    void add(MemoryRecord memory) {
        memory.normalize();
        entries.push_back(std::move(memory));
    }

    const MemoryRecord* bestRecall(
        int currentMinute,
        CharacterId relatedWho = 0,
        const std::vector<std::string>& queryTags = {}) const {

        const MemoryRecord* best = nullptr;
        double bestScore = -std::numeric_limits<double>::infinity();

        for (const auto& memory : entries) {
            const double score = memory.recallScore(currentMinute, relatedWho, queryTags);
            if (score > bestScore) {
                bestScore = score;
                best = &memory;
            }
        }
        return best;
    }

    std::vector<const MemoryRecord*> recallAbove(
        int currentMinute,
        double threshold,
        CharacterId relatedWho = 0,
        const std::vector<std::string>& queryTags = {}) const {

        std::vector<const MemoryRecord*> result;
        for (const auto& memory : entries) {
            if (memory.recallScore(currentMinute, relatedWho, queryTags) >= threshold) {
                result.push_back(&memory);
            }
        }
        std::sort(result.begin(), result.end(), [&](const MemoryRecord* a, const MemoryRecord* b) {
            return a->recallScore(currentMinute, relatedWho, queryTags) >
                   b->recallScore(currentMinute, relatedWho, queryTags);
        });
        return result;
    }
};

} // namespace lifelens
