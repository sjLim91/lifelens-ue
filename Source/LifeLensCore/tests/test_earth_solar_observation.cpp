#include "lifelens/EarthSolarObservation.h"
#include <cassert>
#include <cmath>
#include <limits>
#include <cstdint>
#include <cstring>

using namespace lifelens;

static EarthSolarObservation at(double lat,double lon,int day,int hour=12)
{
    EarthSolarObservation out{};
    assert(earthSolarObservationAt({lat,lon},
        static_cast<std::int64_t>(day)*SimulationMinutesPerDay
        +hour*SimulationMinutesPerHour,out));
    return out;
}
static bool near(double a,double b,double epsilon=1e-8)
{return std::abs(a-b)<=epsilon;}

int main()
{
    const auto equinox=at(0,0,0);
    assert(near(equinox.localSolarHour,12));
    assert(near(equinox.daylightHours,12));
    // At noon, annualPhase includes 0.5 simulation day so the sun is
    // about 0.20 degrees past the equinox, not at exact declination zero.
    assert(equinox.solarElevationDeg>89.5 && equinox.solarElevationDeg<90.0);
    assert(equinox.sunlightAboveHorizon);

    // At the same UTC minute, longitude changes local solar time only,
    // not the global simulation minute or the planet-wide solar declination.
    const auto eastern=at(0,90,0);
    const auto western=at(0,-90,0);
    assert(near(eastern.localSolarHour,18));
    assert(near(western.localSolarHour,6));
    assert(near(eastern.solarDeclinationDeg,western.solarDeclinationDeg));
    assert(eastern.simulationMinute==western.simulationMinute);
    assert(near(at(0,-180,0).localSolarHour,0));
    assert(near(at(0,180,0).localSolarHour,0));

    // Northern and southern hemispheres have opposite seasonal sunshine,
    // without modifying the previous 6-to-18 legacy Calendar rule.
    const auto nSummer=at(55,0,91);
    const auto sWinter=at(-55,0,91);
    assert(nSummer.daylightHours>16);
    assert(sWinter.daylightHours<8);
    assert(nSummer.sunshinePotential01>sWinter.sunshinePotential01);
    const auto nWinter=at(55,0,274);
    const auto sSummer=at(-55,0,274);
    assert(nWinter.daylightHours<8);
    assert(sSummer.daylightHours>16);
    assert(nWinter.sunshinePotential01<sSummer.sunshinePotential01);

    assert(at(90,0,91).daylightHours==24);
    assert(at(-90,0,91).daylightHours==0);
    assert(at(90,0,274).daylightHours==0);
    assert(at(-90,0,274).daylightHours==24);
    assert(near(at(0,0,91).daylightHours,12));
    assert(near(at(0,0,274).daylightHours,12));

    const auto a=at(37,127,130,15),b=at(37,127,130,15);
    assert(a.localSolarHour==b.localSolarHour);
    assert(a.solarElevationDeg==b.solarElevationDeg);
    assert(a.daylightHours==b.daylightHours);
    assert(a.sunshinePotential01>=0 && a.sunshinePotential01<=1);
    EarthSolarObservation unchanged{};

    assert(!earthSolarObservationAt({91,0},100,unchanged));
    assert(!earthSolarObservationAt({0,181},100,unchanged));
    assert(!earthSolarObservationAt(
        {std::numeric_limits<double>::quiet_NaN(),0},100,unchanged));
    EarthSolarObservation negative{};
    assert(earthSolarObservationAt({0,0},-999,negative));
    assert(negative.simulationMinute==0);

    // Solar observation cannot mutate population, save/load, resources
    // or climate; it does not hold a pointer/reference to the world.
    static_assert(EarthSolarAxialTiltDeg>23 && EarthSolarAxialTiltDeg<24);
    // Published Web (Emscripten 3.1.69 musl 1.2.5) binary64 identity.
    // Native glibc sin/cos/tan/asin/acos round part of these Earth solar
    // inputs one step apart from musl, which changed the digits of
    // WebClientBridge::earthSolarJson observation fields.
    auto bitsOf=[](double value){
        std::uint64_t bits=0;
        std::memcpy(&bits,&value,sizeof(bits));
        return bits;
    };
    {
        EarthSolarObservation o{};
        assert(earthSolarObservationAt({37.0,127.0},4860,o));
        assert(bitsOf(o.localSolarHour)==0x4031777777777778ULL);
        assert(bitsOf(o.solarDeclinationDeg)==0x3ff5c6b077cb9e07ULL);
        assert(bitsOf(o.solarElevationDeg)==0x401cd16cbecc7d2aULL);
        assert(bitsOf(o.daylightHours)==0x40284607deb09ef5ULL);
        assert(bitsOf(o.sunshinePotential01)==0x3fc00d7b63615801ULL);
        assert(o.sunlightAboveHorizon);
    }
    {
        EarthSolarObservation o{};
        assert(earthSolarObservationAt({37.0,127.0},697,o));
        assert(bitsOf(o.solarElevationDeg)==0xc03858c108c370faULL);
        assert(!o.sunlightAboveHorizon);
        assert(o.sunshinePotential01==0.0);
    }
    {
        EarthSolarObservation o{};
        assert(earthSolarObservationAt({37.0,127.0},725,o));
        assert(bitsOf(o.solarElevationDeg)==0xc03d7dcf33d9afcbULL);
    }
    {
        EarthSolarObservation o{};
        assert(earthSolarObservationAt({37.0,127.0},29340,o));
        assert(bitsOf(o.solarElevationDeg)==0x40266a555e0f669dULL);
        assert(bitsOf(o.daylightHours)==0x4029a1d731809dcaULL);
        assert(bitsOf(o.sunshinePotential01)==0x3fc8e0fb30941392ULL);
    }
    {
        EarthSolarObservation o{};
        assert(earthSolarObservationAt({37.0,127.0},94200,o));
        assert(bitsOf(o.solarElevationDeg)==0x401d0fe8ebfd9e7bULL);
        assert(bitsOf(o.daylightHours)==0x402c85acc377496bULL);
        assert(bitsOf(o.sunshinePotential01)==0x3fc0301a348069c6ULL);
    }
    {
        // Full-year hourly observation bit digest for both hemispheres.
        // Expected value measured from the published Web WASM earthSolarJson
        // evaluation (Emscripten 3.1.69 musl 1.2.5).
        std::uint64_t digest=14695981039346656037ULL;
        auto mix=[&](std::uint64_t value){
            digest^=value;
            digest*=1099511628211ULL;
        };
        const double locations[2][2]={{37.0,127.0},{-33.8688,151.2093}};
        for(int l=0;l<2;l++){
            for(std::int64_t minute=0;minute<365LL*1440LL;minute+=60){
                EarthSolarObservation o{};
                assert(earthSolarObservationAt({locations[l][0],locations[l][1]},minute,o));
                mix(bitsOf(o.localSolarHour));
                mix(bitsOf(o.solarDeclinationDeg));
                mix(bitsOf(o.solarElevationDeg));
                mix(bitsOf(o.daylightHours));
                mix(bitsOf(o.sunshinePotential01));
                mix(o.sunlightAboveHorizon?1u:0u);
            }
        }
        assert(digest==0x9eeb3a8d90ef5ffcULL);
    }
    return 0;
}
