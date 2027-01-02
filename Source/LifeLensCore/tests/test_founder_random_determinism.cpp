#include <cstdint>
#include <cstdio>
#include <cstring>
#include <random>

#include "lifelens/InitialPopulation.h"

using namespace lifelens;

namespace {

std::uint64_t bitsOf(double value)
{
    std::uint64_t bits=0;
    std::memcpy(&bits,&value,sizeof(bits));
    return bits;
}

int failures=0;

void expectBits(
    const char* label,
    double actual,
    std::uint64_t expected)
{
    const std::uint64_t actualBits=bitsOf(actual);
    if(actualBits!=expected){
        std::fprintf(stderr,
            "FAIL %s: expected %016llx got %016llx (%.17g)\n",
            label,(unsigned long long)expected,
            (unsigned long long)actualBits,actual);
        ++failures;
    }
}

}

int main()
{
    // The published v4 Web population is generated with Emscripten's musl
    // libm log(). glibc rounds a small fraction of the Marsaglia polar
    // log(r2) draws one binary64 step differently, and that last-bit
    // difference survives in founder traits/needs for the population seeds
    // below. The New Game stream must match the published Web evaluation
    // (and therefore every other supported runtime) bit-for-bit.
    {
        std::mt19937_64 rng(1801);
        const auto founders=
            generateInitialFounders<FounderRandomV4>(rng,480);
        expectBits("1801.founder2.hunger",founders[1].needs.hunger,0x3fcfa38f10a7e622ULL);
        expectBits("1801.founder2.thirst",founders[1].needs.thirst,0x3fd2e70cfbd2f127ULL);
        expectBits("1801.founder2.sleep",founders[1].needs.sleep,0x3fcce3249f7d5609ULL);
        expectBits("1801.founder2.bladder",founders[1].needs.bladder,0x3fcc2b2f3ef2e308ULL);
        expectBits("1801.founder2.hygiene",founders[1].needs.hygiene,0x3fcd93f14b7796beULL);
        expectBits("1801.founder2.patience",founders[1].personality.patience,0x3feaf3fa3f742fd2ULL);
        expectBits("1801.founder2.conscientiousness",
            founders[1].personality.conscientiousness,0x3fe84a9a0a657a6cULL);
    }
    {
        std::mt19937_64 rng(2766);
        const auto founders=
            generateInitialFounders<FounderRandomV4>(rng,480);
        expectBits("2766.founder2.conscientiousness",
            founders[1].personality.conscientiousness,0x3fe4593d69343054ULL);
        expectBits("2766.founder2.patience",
            founders[1].personality.patience,0x3fe2434e55f4e062ULL);
    }
    {
        std::mt19937_64 rng(4717);
        const auto founders=
            generateInitialFounders<FounderRandomV4>(rng,480);
        expectBits("4717.founder2.sleep",founders[1].needs.sleep,0x3fd1e0e08b243f63ULL);
        expectBits("4717.founder2.bladder",founders[1].needs.bladder,0x3fd407fd1f518640ULL);
    }
    {
        std::mt19937_64 rng(5002);
        const auto founders=
            generateInitialFounders<FounderRandomV4>(rng,480);
        expectBits("5002.founder2.empathy",
            founders[1].personality.empathy,0x3fddebcd0021eedcULL);
        expectBits("5002.founder2.conscientiousness",
            founders[1].personality.conscientiousness,0x3fe64342bfc041f4ULL);
    }
    {
        std::mt19937_64 rng(6984);
        const auto founders=
            generateInitialFounders<FounderRandomV4>(rng,480);
        expectBits("6984.founder1.hygiene",founders[0].needs.hygiene,0x3fbdfe70796207a3ULL);
        expectBits("6984.founder1.bladder",founders[0].needs.bladder,0x3fc352393c3f67cbULL);
    }
    // Streams that already agreed with the published Web must keep their
    // exact values and draw order.
    {
        std::mt19937_64 rng(42);
        const auto founders=
            generateInitialFounders<FounderRandomV4>(rng,480);
        expectBits("42.founder1.patience",
            founders[0].personality.patience,0x3fdae870531f00d2ULL);
        expectBits("42.founder1.hunger",founders[0].needs.hunger,0x3fd541482a074d05ULL);
        expectBits("42.founder1.sleepTendency",
            founders[0].baseSleepTendency,0x3feb4484f47f0821ULL);
    }
    if(failures!=0){
        std::fprintf(stderr,
            "test_founder_random_determinism FAILED: %d mismatched values\n",
            failures);
        return 1;
    }
    std::printf("test_founder_random_determinism PASS\n");
    return 0;
}
