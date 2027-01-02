#include <cassert>
#include <cmath>
#include <cstdint>
#include <cstring>

#include "lifelens/SimulationCalendar.h"
#include "lifelens/DeterministicEarthSolarTrig.h"

using namespace lifelens;

static std::uint64_t doubleBits(double value)
{
    std::uint64_t bits=0;
    std::memcpy(&bits,&value,sizeof(bits));
    return bits;
}

int main()
{
    {
        const auto midnight=deriveSimulationCalendar(0);
        assert(midnight.totalMinute==0);
        assert(midnight.dayIndex==0);
        assert(midnight.yearIndex==0);
        assert(midnight.dayOfYear==0);
        assert(midnight.hourOfDay==0);
        assert(midnight.minuteOfHour==0);
        assert(midnight.isNight && !midnight.isDay);
        assert(midnight.daylight01==0.0);
        assert(midnight.season==SeasonSummary::Spring);
    }

    {
        const auto beforeDawn=deriveSimulationCalendar(5*60+59);
        const auto dawn=deriveSimulationCalendar(6*60);
        const auto noon=deriveSimulationCalendar(12*60);
        const auto beforeSunset=deriveSimulationCalendar(18*60-1);
        const auto sunset=deriveSimulationCalendar(18*60);
        assert(beforeDawn.isNight);
        assert(dawn.isDay);
        assert(dawn.daylight01==0.0);
        assert(noon.isDay);
        assert(std::abs(noon.daylight01-1.0)<1e-9);
        assert(beforeSunset.isDay);
        assert(sunset.isNight);
        assert(sunset.daylight01==0.0);
    }

    {
        const auto endDay=deriveSimulationCalendar(1439);
        const auto nextDay=deriveSimulationCalendar(1440);
        assert(endDay.dayIndex==0 && endDay.minuteOfDay==1439);
        assert(nextDay.dayIndex==1 && nextDay.minuteOfDay==0);
    }

    {
        const auto yearBoundary=deriveSimulationCalendar(
            static_cast<std::int64_t>(SimulationDaysPerYear)*SimulationMinutesPerDay);
        assert(yearBoundary.yearIndex==1);
        assert(yearBoundary.dayOfYear==0);
        assert(yearBoundary.annualPhase==0.0);
        assert(yearBoundary.season==SeasonSummary::Spring);
    }

    {
        const auto summer=deriveSimulationCalendar(
            static_cast<std::int64_t>(92)*SimulationMinutesPerDay);
        const auto autumn=deriveSimulationCalendar(
            static_cast<std::int64_t>(183)*SimulationMinutesPerDay);
        const auto winter=deriveSimulationCalendar(
            static_cast<std::int64_t>(274)*SimulationMinutesPerDay);
        assert(summer.season==SeasonSummary::Summer);
        assert(autumn.season==SeasonSummary::Autumn);
        assert(winter.season==SeasonSummary::Winter);
        assert(summer.annualPhase>=0.0 && summer.annualPhase<1.0);
        assert(autumn.annualPhase>=0.0 && autumn.annualPhase<1.0);
        assert(winter.annualPhase>=0.0 && winter.annualPhase<1.0);
    }

    {
        const auto clamped=deriveSimulationCalendar(-100);
        assert(clamped.totalMinute==0);
        assert(clamped.dayIndex==0);
    }

    {
        // Fixed binary64 musl (Emscripten 3.1.69) daylight01 bits for every
        // daytime minute where native glibc sin rounds one step from musl.
        struct FrozenDaylight { int minuteOfDay; std::uint64_t bits; };
        const FrozenDaylight frozen[]={
            {425,0x3fd1e8b7f3ef0ad4ULL},
            {503,0x3fe2b22c5ad3932cULL},
            {507,0x3fe32579a1fafbdaULL},
            {511,0x3fe39748b17968b8ULL},
            {543,0x3fe6ebf20da23e85ULL},
            {553,0x3fe7dfb3b75a8c21ULL},
            {590,0x3feafd100eafc28fULL},
            {592,0x3feb2335c2cda946ULL},
            {595,0x3feb5b7023b01460ULL},
            {785,0x3feeb8ba78e3bf7eULL},
            {841,0x3feba48a5b7f3fa1ULL},
            {852,0x3fead663a8ae2fdcULL},
            {855,0x3fea9b66290ea1a4ULL},
            {869,0x3fe978d9310df98aULL},
            {875,0x3fe8f4d04db1565cULL},
            {882,0x3fe8553ee43def13ULL},
            {1040,0x3fc63a1a7e0b7397ULL}
        };
        for(const auto& expected: frozen){
            const auto calendar=deriveSimulationCalendar(expected.minuteOfDay);
            assert(calendar.isDay);
            if(doubleBits(calendar.daylight01)!=expected.bits) return 41;
        }
        for(int minuteOfDay=0;minuteOfDay<SimulationMinutesPerDay;++minuteOfDay){
            const auto calendar=deriveSimulationCalendar(minuteOfDay);
            if(!calendar.isDay){
                assert(calendar.daylight01==0.0);
                continue;
            }
            const double progress=static_cast<double>(
                calendar.minuteOfDay-SimulationSunriseMinute)
                /static_cast<double>(SimulationSunsetMinute-SimulationSunriseMinute);
            const double expected=std::clamp(
                earth_solar_detail::deterministicSin(
                    3.14159265358979323846*progress),0.0,1.0);
            if(doubleBits(calendar.daylight01)!=doubleBits(expected)) return 42;
        }
    }

    return 0;
}
