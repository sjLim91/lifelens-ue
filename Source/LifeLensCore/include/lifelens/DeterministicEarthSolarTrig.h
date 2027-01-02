#pragma once

#include <cmath>
#include <cstdint>
#include <cstring>

namespace lifelens::earth_solar_detail {

// Fixed binary64 trigonometric evaluation preserving the published Web
// (Emscripten 3.1.69 musl 1.2.5) values of EarthSolarObservation. Native
// glibc sin/cos/tan/asin/acos round a fraction of Earth solar inputs one
// binary64 step apart from musl; those values propagate into
// WebClientBridge::earthSolarJson (observer DTO/JSON), so the same world and
// minute reported different solarElevationDeg/daylightHours/sunshinePotential01
// digits between Native and Web. Adapted from Emscripten 3.1.69 musl
// src/math/{sin,cos,tan,__sin,__cos,__tan,__rem_pio2,asin,acos}.c with the same
// constants, operation grouping and without FMA contraction
// (-ffp-contract=off). Original file notices and the musl COPYRIGHT are
// preserved verbatim below.
inline double deterministicSin(double x);
inline double deterministicCos(double x);
inline double deterministicTan(double x);
inline double deterministicAsin(double x);
inline double deterministicAcos(double x);

namespace detail {

inline std::uint64_t asuint64(double value) {
    std::uint64_t bits;
    std::memcpy(&bits, &value, sizeof(bits));
    return bits;
}
inline double asdouble(std::uint64_t bits) {
    double value;
    std::memcpy(&value, &bits, sizeof(value));
    return value;
}
inline std::uint32_t highWord(double value) {
    return static_cast<std::uint32_t>(asuint64(value) >> 32U);
}
inline std::uint32_t lowWord(double value) {
    return static_cast<std::uint32_t>(asuint64(value));
}
inline double withLowWord(double value, std::uint32_t low) {
    return asdouble((asuint64(value) & 0xffffffff00000000ULL)
                    | static_cast<std::uint64_t>(low));
}
inline void forceEval(double value) {
    volatile double sink = value;
    (void)sink;
}

// __rem_pio2 (eventually from e_rem_pio2.c)
inline constexpr double ToInt = 1.5 / 0x1p-52;
inline constexpr double Pio4 = 0x1.921fb54442d18p-1;
inline constexpr double InvPio2 = 6.36619772367581382433e-01;
inline constexpr double Pio2_1 = 1.57079632673412561417e+00;
inline constexpr double Pio2_1t = 6.07710050650619224932e-11;
inline constexpr double Pio2_2 = 6.07710050630396597660e-11;
inline constexpr double Pio2_2t = 2.02226624879595063154e-21;
inline constexpr double Pio2_3 = 2.02226624871116645580e-21;
inline constexpr double Pio2_3t = 8.47842766036889956997e-32;

inline int remPio2Medium(double x, std::uint32_t ix, double* y)
{
    double fn = x * InvPio2 + ToInt - ToInt;
    int n = static_cast<std::int32_t>(fn);
    double r = x - fn * Pio2_1;
    double w = fn * Pio2_1t;
    if (r - w < -Pio4) {
        n--;
        fn--;
        r = x - fn * Pio2_1;
        w = fn * Pio2_1t;
    } else if (r - w > Pio4) {
        n++;
        fn++;
        r = x - fn * Pio2_1;
        w = fn * Pio2_1t;
    }
    y[0] = r - w;
    int ey = static_cast<int>((asuint64(y[0]) >> 52U) & 0x7ffU);
    int ex = static_cast<int>(ix >> 20U);
    if (ex - ey > 16) {
        double t = r;
        w = fn * Pio2_2;
        r = t - w;
        w = fn * Pio2_2t - ((t - r) - w);
        y[0] = r - w;
        ey = static_cast<int>((asuint64(y[0]) >> 52U) & 0x7ffU);
        if (ex - ey > 49) {
            t = r;
            w = fn * Pio2_3;
            r = t - w;
            w = fn * Pio2_3t - ((t - r) - w);
            y[0] = r - w;
        }
    }
    y[1] = (r - y[0]) - w;
    return n;
}

inline int remPio2(double x, double* y)
{
    const std::uint64_t ui = asuint64(x);
    const int sign = static_cast<int>(ui >> 63U);
    const std::uint32_t ix =
        static_cast<std::uint32_t>(ui >> 32U) & 0x7fffffffU;
    if (ix <= 0x400f6a7aU) {  // |x| ~<= 5pi/4
        if ((ix & 0xfffffU) == 0x921fbU)  // |x| ~= pi/2 or 2pi/2
            return remPio2Medium(x, ix, y);  // cancellation -- medium case
        if (ix <= 0x4002d97cU) {  // |x| ~<= 3pi/4
            if (!sign) {
                const double z = x - Pio2_1;
                y[0] = z - Pio2_1t;
                y[1] = (z - y[0]) - Pio2_1t;
                return 1;
            }
            const double z = x + Pio2_1;
            y[0] = z + Pio2_1t;
            y[1] = (z - y[0]) + Pio2_1t;
            return -1;
        }
        if (!sign) {
            const double z = x - 2 * Pio2_1;
            y[0] = z - 2 * Pio2_1t;
            y[1] = (z - y[0]) - 2 * Pio2_1t;
            return 2;
        }
        const double z = x + 2 * Pio2_1;
        y[0] = z + 2 * Pio2_1t;
        y[1] = (z - y[0]) + 2 * Pio2_1t;
        return -2;
    }
    if (ix <= 0x401c463bU) {  // |x| ~<= 9pi/4
        if (ix <= 0x4015fdbcU) {  // |x| ~<= 7pi/4
            if (ix == 0x4012d97cU)  // |x| ~= 3pi/2
                return remPio2Medium(x, ix, y);
            if (!sign) {
                const double z = x - 3 * Pio2_1;
                y[0] = z - 3 * Pio2_1t;
                y[1] = (z - y[0]) - 3 * Pio2_1t;
                return 3;
            }
            const double z = x + 3 * Pio2_1;
            y[0] = z + 3 * Pio2_1t;
            y[1] = (z - y[0]) + 3 * Pio2_1t;
            return -3;
        }
        if (ix == 0x401921fbU)  // |x| ~= 4pi/2
            return remPio2Medium(x, ix, y);
        if (!sign) {
            const double z = x - 4 * Pio2_1;
            y[0] = z - 4 * Pio2_1t;
            y[1] = (z - y[0]) - 4 * Pio2_1t;
            return 4;
        }
        const double z = x + 4 * Pio2_1;
        y[0] = z + 4 * Pio2_1t;
        y[1] = (z - y[0]) + 4 * Pio2_1t;
        return -4;
    }
    if (ix < 0x413921fbU)  // |x| ~< 2^20*(pi/2), medium size
        return remPio2Medium(x, ix, y);
    // All other (large) arguments are outside EarthSolarObservation's bounded
    // angles (|x| <= 2*pi). musl reduces them with __rem_pio2_large, which is
    // not included here; keep NaN semantics for inf/NaN and out-of-domain.
    y[0] = y[1] = x - x;
    return 0;
}

// __sin
inline double kernelSin(double x, double y, int iy)
{
    constexpr double S1 = -1.66666666666666324348e-01;
    constexpr double S2 = 8.33333333332248946124e-03;
    constexpr double S3 = -1.98412698298579493134e-04;
    constexpr double S4 = 2.75573137070700676789e-06;
    constexpr double S5 = -2.50507602534068634195e-08;
    constexpr double S6 = 1.58969099521155010221e-10;
    const double z = x * x;
    const double w = z * z;
    const double r = S2 + z * (S3 + z * S4) + z * w * (S5 + z * S6);
    const double v = z * x;
    if (iy == 0)
        return x + v * (S1 + z * r);
    return x - ((z * (0.5 * y - v * r) - y) - v * S1);
}

// __cos
inline double kernelCos(double x, double y)
{
    constexpr double C1 = 4.16666666666666019037e-02;
    constexpr double C2 = -1.38888888888741095749e-03;
    constexpr double C3 = 2.48015872894767294178e-05;
    constexpr double C4 = -2.75573143513906633035e-07;
    constexpr double C5 = 2.08757232129817482790e-09;
    constexpr double C6 = -1.13596475577881948265e-11;
    const double z = x * x;
    const double w = z * z;
    const double r = z * (C1 + z * (C2 + z * C3)) + w * w * (C4 + z * (C5 + z * C6));
    const double hz = 0.5 * z;
    const double ww = 1.0 - hz;
    return ww + (((1.0 - ww) - hz) + (z * r - x * y));
}

// __tan
inline double kernelTan(double x, double y, int odd)
{
    constexpr double T[13] = {
        3.33333333333334091986e-01,
        1.33333333333201242699e-01,
        5.39682539762260521377e-02,
        2.18694882948595424599e-02,
        8.86323982359930005737e-03,
        3.59207910759131235356e-03,
        1.45620945432529025516e-03,
        5.88041240820264096874e-04,
        2.46463134818469906812e-04,
        7.81794442939557092300e-05,
        7.14072491382608190305e-05,
        -1.85586374855275456654e-05,
        2.59073051863633712884e-05,
    };
    constexpr double pio4 = 7.85398163397448278999e-01;
    constexpr double pio4lo = 3.06161699786838301793e-17;
    const std::uint32_t hx = highWord(x);
    const int big = (hx & 0x7fffffffU) >= 0x3FE59428U;  // |x| >= 0.6744
    int sign = 0;
    if (big) {
        sign = static_cast<int>(hx >> 31U);
        if (sign) {
            x = -x;
            y = -y;
        }
        x = (pio4 - x) + (pio4lo - y);
        y = 0.0;
    }
    const double z = x * x;
    const double w = z * z;
    double r = T[1] + w * (T[3] + w * (T[5] + w * (T[7] + w * (T[9] + w * T[11]))));
    const double v = z * (T[2] + w * (T[4] + w * (T[6] + w * (T[8] + w * (T[10] + w * T[12])))));
    const double s = z * x;
    r = y + z * (s * (r + v) + y) + s * T[0];
    const double ww = x + r;
    if (big) {
        const double s2 = 1 - 2 * odd;
        const double v2 = s2 - 2.0 * (x + (r - ww * ww / (ww + s2)));
        return sign ? -v2 : v2;
    }
    if (!odd)
        return ww;
    const double w0 = withLowWord(ww, 0);
    const double vv = r - (w0 - x);  // w0+v = r+x
    double a0 = -1.0 / ww;
    const double a = a0;
    a0 = withLowWord(a0, 0);
    return a0 + a * (1.0 + a0 * w0 + a0 * vv);
}

// sin
inline double muslSin(double x)
{
    double y[2];
    const std::uint32_t ix = highWord(x) & 0x7fffffffU;
    if (ix <= 0x3fe921fbU) {  // |x| ~< pi/4
        if (ix < 0x3e500000U) {  // |x| < 2**-26
            forceEval(ix < 0x00100000U ? x / 0x1p120f : x + 0x1p120f);
            return x;
        }
        return kernelSin(x, 0.0, 0);
    }
    if (ix >= 0x7ff00000U)  // sin(Inf or NaN) is NaN
        return x - x;
    const unsigned n = static_cast<unsigned>(remPio2(x, y));
    switch (n & 3U) {
    case 0: return kernelSin(y[0], y[1], 1);
    case 1: return kernelCos(y[0], y[1]);
    case 2: return -kernelSin(y[0], y[1], 1);
    default: return -kernelCos(y[0], y[1]);
    }
}

// cos
inline double muslCos(double x)
{
    double y[2];
    const std::uint32_t ix = highWord(x) & 0x7fffffffU;
    if (ix <= 0x3fe921fbU) {  // |x| ~< pi/4
        if (ix < 0x3e46a09eU) {  // |x| < 2**-27 * sqrt(2)
            forceEval(x + 0x1p120f);
            return 1.0;
        }
        return kernelCos(x, 0.0);
    }
    if (ix >= 0x7ff00000U)  // cos(Inf or NaN) is NaN
        return x - x;
    const unsigned n = static_cast<unsigned>(remPio2(x, y));
    switch (n & 3U) {
    case 0: return kernelCos(y[0], y[1]);
    case 1: return -kernelSin(y[0], y[1], 1);
    case 2: return -kernelCos(y[0], y[1]);
    default: return kernelSin(y[0], y[1], 1);
    }
}

// tan
inline double muslTan(double x)
{
    double y[2];
    const std::uint32_t ix = highWord(x) & 0x7fffffffU;
    if (ix <= 0x3fe921fbU) {  // |x| ~< pi/4
        if (ix < 0x3e400000U) {  // |x| < 2**-27
            forceEval(ix < 0x00100000U ? x / 0x1p120f : x + 0x1p120f);
            return x;
        }
        return kernelTan(x, 0.0, 0);
    }
    if (ix >= 0x7ff00000U)  // tan(Inf or NaN) is NaN
        return x - x;
    const unsigned n = static_cast<unsigned>(remPio2(x, y));
    return kernelTan(y[0], y[1], static_cast<int>(n & 1U));
}

// asin / acos shared rational approximation R(x^2)
inline double asinAcosR(double z)
{
    constexpr double pS0 = 1.66666666666666657415e-01;
    constexpr double pS1 = -3.25565818622400915405e-01;
    constexpr double pS2 = 2.01212532134862925881e-01;
    constexpr double pS3 = -4.00555345006794114027e-02;
    constexpr double pS4 = 7.91534994289814532176e-04;
    constexpr double pS5 = 3.47933107596021167570e-05;
    constexpr double qS1 = -2.40339491173441421878e+00;
    constexpr double qS2 = 2.02094576023350569471e+00;
    constexpr double qS3 = -6.88283971605453293030e-01;
    constexpr double qS4 = 7.70381505559019352791e-02;
    const double p = z * (pS0 + z * (pS1 + z * (pS2 + z * (pS3 + z * (pS4 + z * pS5)))));
    const double q = 1.0 + z * (qS1 + z * (qS2 + z * (qS3 + z * qS4)));
    return p / q;
}

inline constexpr double Pio2Hi = 1.57079632679489655800e+00;
inline constexpr double Pio2Lo = 6.12323399573676603587e-17;

// asin
inline double muslAsin(double x)
{
    const std::uint32_t hx = highWord(x);
    const std::uint32_t ix = hx & 0x7fffffffU;
    if (ix >= 0x3ff00000U) {  // |x| >= 1 or nan
        const std::uint32_t lx = lowWord(x);
        if (((ix - 0x3ff00000U) | lx) == 0U)  // asin(1) = +-pi/2
            return x * Pio2Hi + 0x1p-120f;
        return 0 / (x - x);
    }
    if (ix < 0x3fe00000U) {  // |x| < 0.5
        if (ix < 0x3e500000U && ix >= 0x00100000U)
            return x;
        return x + x * asinAcosR(x * x);
    }
    // 1 > |x| >= 0.5
    const double z = (1 - std::fabs(x)) * 0.5;
    const double s = std::sqrt(z);
    const double r = asinAcosR(z);
    double result;
    if (ix >= 0x3fef3333U) {  // |x| > 0.975
        result = Pio2Hi - (2 * (s + s * r) - Pio2Lo);
    } else {
        const double f = withLowWord(s, 0);
        const double c = (z - f * f) / (s + f);
        result = 0.5 * Pio2Hi
            - (2 * s * r - (Pio2Lo - 2 * c) - (0.5 * Pio2Hi - 2 * f));
    }
    if (hx >> 31U)
        return -result;
    return result;
}

// acos
inline double muslAcos(double x)
{
    const std::uint32_t hx = highWord(x);
    const std::uint32_t ix = hx & 0x7fffffffU;
    if (ix >= 0x3ff00000U) {  // |x| >= 1 or nan
        const std::uint32_t lx = lowWord(x);
        if (((ix - 0x3ff00000U) | lx) == 0U) {  // acos(1)=0, acos(-1)=pi
            if (hx >> 31U)
                return 2 * Pio2Hi + 0x1p-120f;
            return 0;
        }
        return 0 / (x - x);
    }
    if (ix < 0x3fe00000U) {  // |x| < 0.5
        if (ix <= 0x3c600000U)  // |x| < 2**-57
            return Pio2Hi + 0x1p-120f;
        return Pio2Hi - (x - (Pio2Lo - x * asinAcosR(x * x)));
    }
    if (hx >> 31U) {  // x < -0.5
        const double z = (1.0 + x) * 0.5;
        const double s = std::sqrt(z);
        const double w = asinAcosR(z) * s - Pio2Lo;
        return 2 * (Pio2Hi - (s + w));
    }
    // x > 0.5
    const double z = (1.0 - x) * 0.5;
    const double s = std::sqrt(z);
    const double df = withLowWord(s, 0);
    const double c = (z - df * df) / (s + df);
    const double w = asinAcosR(z) * s + c;
    return 2 * (df + w);
}

} // namespace detail

// Original source notices and the musl COPYRIGHT for deterministicSin,
// deterministicCos, deterministicTan, deterministicAsin and deterministicAcos
// and their helpers above, preserved verbatim.
// Source: musl src/math/{sin,cos,tan,__sin,__cos,__tan,__rem_pio2,asin,acos}.c
// as shipped by Emscripten 3.1.69 (system/lib/libc/musl, musl 1.2.5):
//   https://github.com/emscripten-core/emscripten/blob/3.1.69/system/lib/libc/musl/src/math/sin.c
//   https://github.com/emscripten-core/emscripten/blob/3.1.69/system/lib/libc/musl/src/math/cos.c
//   https://github.com/emscripten-core/emscripten/blob/3.1.69/system/lib/libc/musl/src/math/tan.c
//   https://github.com/emscripten-core/emscripten/blob/3.1.69/system/lib/libc/musl/src/math/__sin.c
//   https://github.com/emscripten-core/emscripten/blob/3.1.69/system/lib/libc/musl/src/math/__cos.c
//   https://github.com/emscripten-core/emscripten/blob/3.1.69/system/lib/libc/musl/src/math/__tan.c
//   https://github.com/emscripten-core/emscripten/blob/3.1.69/system/lib/libc/musl/src/math/__rem_pio2.c
//   https://github.com/emscripten-core/emscripten/blob/3.1.69/system/lib/libc/musl/src/math/asin.c
//   https://github.com/emscripten-core/emscripten/blob/3.1.69/system/lib/libc/musl/src/math/acos.c
//   https://github.com/emscripten-core/emscripten/blob/3.1.69/system/lib/libc/musl/COPYRIGHT
// Applies only to the deterministicSin/deterministicCos/deterministicTan/
// deterministicAsin/deterministicAcos implementations and their helpers above:
// their constants and evaluation structure come from sin(), cos(), tan(),
// __sin(), __cos(), __tan(), __rem_pio2(), asin() and acos() (with the
// shared asin/acos rational approximation R). The large-argument branch of
// __rem_pio2.c (__rem_pio2_large) is not included: EarthSolarObservation only
// evaluates |x| <= 2*pi, which musl reduces without it.
// sin.c header (verbatim):
// /* origin: FreeBSD /usr/src/lib/msun/src/s_sin.c */
// /*
//  * ====================================================
//  * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//  *
//  * Developed at SunPro, a Sun Microsystems, Inc. business.
//  * Permission to use, copy, modify, and distribute this
//  * software is freely granted, provided that this notice
//  * is preserved.
//  * ====================================================
//  */
// /* sin(x)
//  * Return sine function of x.
//  *
//  * kernel function:
//  *      __sin            ... sine function on [-pi/4,pi/4]
//  *      __cos            ... cose function on [-pi/4,pi/4]
//  *      __rem_pio2       ... argument reduction routine
//  *
//  * Method.
//  *      Let S,C and T denote the sin, cos and tan respectively on
//  *      [-PI/4, +PI/4]. Reduce the argument x to y1+y2 = x-k*pi/2
//  *      in [-pi/4 , +pi/4], and let n = k mod 4.
//  *      We have
//  *
//  *          n        sin(x)      cos(x)        tan(x)
//  *     ----------------------------------------------------------
//  *          0          S           C             T
//  *          1          C          -S            -1/T
//  *          2         -S          -C             T
//  *          3         -C           S            -1/T
//  *     ----------------------------------------------------------
//  *
//  * Special cases:
//  *      Let trig be any of sin, cos, or tan.
//  *      trig(+-INF)  is NaN, with signals;
//  *      trig(NaN)    is that NaN;
//  *
//  * Accuracy:
//  *      TRIG(x) returns trig(x) nearly rounded
//  */
// cos.c header (verbatim):
// /* origin: FreeBSD /usr/src/lib/msun/src/s_cos.c */
// /*
//  * ====================================================
//  * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//  *
//  * Developed at SunPro, a Sun Microsystems, Inc. business.
//  * Permission to use, copy, modify, and distribute this
//  * software is freely granted, provided that this notice
//  * is preserved.
//  * ====================================================
//  */
// /* cos(x)
//  * Return cosine function of x.
//  *
//  * kernel function:
//  *      __sin           ... sine function on [-pi/4,pi/4]
//  *      __cos           ... cosine function on [-pi/4,pi/4]
//  *      __rem_pio2      ... argument reduction routine
//  *
//  * Method.
//  *      Let S,C and T denote the sin, cos and tan respectively on
//  *      [-PI/4, +PI/4]. Reduce the argument x to y1+y2 = x-k*pi/2
//  *      in [-pi/4 , +pi/4], and let n = k mod 4.
//  *      We have
//  *
//  *          n        sin(x)      cos(x)        tan(x)
//  *     ----------------------------------------------------------
//  *          0          S           C             T
//  *          1          C          -S            -1/T
//  *          2         -S          -C             T
//  *          3         -C           S            -1/T
//  *     ----------------------------------------------------------
//  *
//  * Special cases:
//  *      Let trig be any of sin, cos, or tan.
//  *      trig(+-INF)  is NaN, with signals;
//  *      trig(NaN)    is that NaN;
//  *
//  * Accuracy:
//  *      TRIG(x) returns trig(x) nearly rounded
//  */
// tan.c header (verbatim):
// /* origin: FreeBSD /usr/src/lib/msun/src/s_tan.c */
// /*
//  * ====================================================
//  * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//  *
//  * Developed at SunPro, a Sun Microsystems, Inc. business.
//  * Permission to use, copy, modify, and distribute this
//  * software is freely granted, provided that this notice
//  * is preserved.
//  * ====================================================
//  */
// /* tan(x)
//  * Return tangent function of x.
//  *
//  * kernel function:
//  *      __tan           ... tangent function on [-pi/4,pi/4]
//  *      __rem_pio2      ... argument reduction routine
//  *
//  * Method.
//  *      Let S,C and T denote the sin, cos and tan respectively on
//  *      [-PI/4, +PI/4]. Reduce the argument x to y1+y2 = x-k*pi/2
//  *      in [-pi/4 , +pi/4], and let n = k mod 4.
//  *      We have
//  *
//  *          n        sin(x)      cos(x)        tan(x)
//  *     ----------------------------------------------------------
//  *          0          S           C             T
//  *          1          C          -S            -1/T
//  *          2         -S          -C             T
//  *          3         -C           S            -1/T
//  *     ----------------------------------------------------------
//  *
//  * Special cases:
//  *      Let trig be any of sin, cos, or tan.
//  *      trig(+-INF)  is NaN, with signals;
//  *      trig(NaN)    is that NaN;
//  *
//  * Accuracy:
//  *      TRIG(x) returns trig(x) nearly rounded
//  */
// __sin.c header (verbatim):
// /* origin: FreeBSD /usr/src/lib/msun/src/k_sin.c */
// /*
//  * ====================================================
//  * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//  *
//  * Developed at SunSoft, a Sun Microsystems, Inc. business.
//  * Permission to use, copy, modify, and distribute this
//  * software is freely granted, provided that this notice
//  * is preserved.
//  * ====================================================
//  */
// /* __sin( x, y, iy)
//  * kernel sin function on ~[-pi/4, pi/4] (except on -0), pi/4 ~ 0.7854
//  * Input x is assumed to be bounded by ~pi/4 in magnitude.
//  * Input y is the tail of x.
//  * Input iy indicates whether y is 0. (if iy=0, y assume to be 0).
//  *
//  * Algorithm
//  *      1. Since sin(-x) = -sin(x), we need only to consider positive x.
//  *      2. Callers must return sin(-0) = -0 without calling here since our
//  *         odd polynomial is not evaluated in a way that preserves -0.
//  *         Callers may do the optimization sin(x) ~ x for tiny x.
//  *      3. sin(x) is approximated by a polynomial of degree 13 on
//  *         [0,pi/4]
//  *                               3            13
//  *              sin(x) ~ x + S1*x + ... + S6*x
//  *         where
//  *
//  *      |sin(x)         2     4     6     8     10     12  |     -58
//  *      |----- - (1+S1*x +S2*x +S3*x +S4*x +S5*x  +S6*x   )| <= 2
//  *      |  x                                               |
//  *
//  *      4. sin(x+y) = sin(x) + sin'(x')*y
//  *                  ~ sin(x) + (1-x*x/2)*y
//  *         For better accuracy, let
//  *                   3      2      2      2      2
//  *              r = x *(S2+x *(S3+x *(S4+x *(S5+x *S6))))
//  *         then                   3    2
//  *              sin(x) = x + (S1*x + (x *(r-y/2)+y))
//  */
// __cos.c header (verbatim):
// /* origin: FreeBSD /usr/src/lib/msun/src/k_cos.c */
// /*
//  * ====================================================
//  * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//  *
//  * Developed at SunSoft, a Sun Microsystems, Inc. business.
//  * Permission to use, copy, modify, and distribute this
//  * software is freely granted, provided that this notice
//  * is preserved.
//  * ====================================================
//  */
// /*
//  * __cos( x,  y )
//  * kernel cos function on [-pi/4, pi/4], pi/4 ~ 0.785398164
//  * Input x is assumed to be bounded by ~pi/4 in magnitude.
//  * Input y is the tail of x.
//  *
//  * Algorithm
//  *      1. Since cos(-x) = cos(x), we need only to consider positive x.
//  *      2. if x < 2^-27 (hx<0x3e400000 0), return 1 with inexact if x!=0.
//  *      3. cos(x) is approximated by a polynomial of degree 14 on
//  *         [0,pi/4]
//  *                                       4            14
//  *              cos(x) ~ 1 - x*x/2 + C1*x + ... + C6*x
//  *         where the remez error is
//  *
//  *      |              2     4     6     8     10    12     14 |     -58
//  *      |cos(x)-(1-.5*x +C1*x +C2*x +C3*x +C4*x +C5*x  +C6*x  )| <= 2
//  *      |                                                      |
//  *
//  *                     4     6     8     10    12     14
//  *      4. let r = C1*x +C2*x +C3*x +C4*x +C5*x  +C6*x  , then
//  *             cos(x) ~ 1 - x*x/2 + r
//  *         since cos(x+y) ~ cos(x) - sin(x)*y
//  *                        ~ cos(x) - x*y,
//  *         a correction term is necessary in cos(x) and hence
//  *              cos(x+y) = 1 - (x*x/2 - (r - x*y))
//  *         For better accuracy, rearrange to
//  *              cos(x+y) ~ w + (tmp + (r-x*y))
//  *         where w = 1 - x*x/2 and tmp is a tiny correction term
//  *         (1 - x*x/2 == w + tmp exactly in infinite precision).
//  *         The exactness of w + tmp in infinite precision depends on w
//  *         and tmp having the same precision as x.  If they have extra
//  *         precision due to compiler bugs, then the extra precision is
//  *         only good provided it is retained in all terms of the final
//  *         expression for cos().  Retention happens in all cases tested
//  *         under FreeBSD, so don't pessimize things by forcibly clipping
//  *         any extra precision in w.
//  */
// __tan.c header (verbatim):
// /* origin: FreeBSD /usr/src/lib/msun/src/k_tan.c */
// /*
//  * ====================================================
//  * Copyright 2004 Sun Microsystems, Inc.  All Rights Reserved.
//  *
//  * Permission to use, copy, modify, and distribute this
//  * software is freely granted, provided that this notice
//  * is preserved.
//  * ====================================================
//  */
// /* __tan( x, y, k )
//  * kernel tan function on ~[-pi/4, pi/4] (except on -0), pi/4 ~ 0.7854
//  * Input x is assumed to be bounded by ~pi/4 in magnitude.
//  * Input y is the tail of x.
//  * Input odd indicates whether tan (if odd = 0) or -1/tan (if odd = 1) is returned.
//  *
//  * Algorithm
//  *      1. Since tan(-x) = -tan(x), we need only to consider positive x.
//  *      2. Callers must return tan(-0) = -0 without calling here since our
//  *         odd polynomial is not evaluated in a way that preserves -0.
//  *         Callers may do the optimization tan(x) ~ x for tiny x.
//  *      3. tan(x) is approximated by a odd polynomial of degree 27 on
//  *         [0,0.67434]
//  *                               3             27
//  *              tan(x) ~ x + T1*x + ... + T13*x
//  *         where
//  *
//  *              |tan(x)         2     4            26   |     -59.2
//  *              |----- - (1+T1*x +T2*x +.... +T13*x    )| <= 2
//  *              |  x                                    |
//  *
//  *         Note: tan(x+y) = tan(x) + tan'(x)*y
//  *                        ~ tan(x) + (1+x*x)*y
//  *         Therefore, for better accuracy in computing tan(x+y), let
//  *                   3      2      2       2       2
//  *              r = x *(T2+x *(T3+x *(...+x *(T12+x *T13))))
//  *         then
//  *                                  3    2
//  *              tan(x+y) = x + (T1*x + (x *(r+y)+y))
//  *
//  *      4. For x in [0.67434,pi/4],  let y = pi/4 - x, then
//  *              tan(x) = tan(pi/4-y) = (1-tan(y))/(1+tan(y))
//  *                     = 1 - 2*(tan(y) - (tan(y)^2)/(1+tan(y)))
//  */
// __rem_pio2.c header (verbatim):
// /* origin: FreeBSD /usr/src/lib/msun/src/e_rem_pio2.c */
// /*
//  * ====================================================
//  * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//  *
//  * Developed at SunSoft, a Sun Microsystems, Inc. business.
//  * Permission to use, copy, modify, and distribute this
//  * software is freely granted, provided that this notice
//  * is preserved.
//  * ====================================================
//  *
//  * Optimized by Bruce D. Evans.
//  */
// /* __rem_pio2(x,y)
//  *
//  * return the remainder of x rem pi/2 in y[0]+y[1]
//  * use __rem_pio2_large() for large x
//  */
// asin.c header (verbatim):
// /* origin: FreeBSD /usr/src/lib/msun/src/e_asin.c */
// /*
//  * ====================================================
//  * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//  *
//  * Developed at SunSoft, a Sun Microsystems, Inc. business.
//  * Permission to use, copy, modify, and distribute this
//  * software is freely granted, provided that this notice
//  * is preserved.
//  * ====================================================
//  */
// /* asin(x)
//  * Method :
//  *      Since  asin(x) = x + x^3/6 + x^5*3/40 + x^7*15/336 + ...
//  *      we approximate asin(x) on [0,0.5] by
//  *              asin(x) = x + x*x^2*R(x^2)
//  *      where
//  *              R(x^2) is a rational approximation of (asin(x)-x)/x^3
//  *      and its remez error is bounded by
//  *              |(asin(x)-x)/x^3 - R(x^2)| < 2^(-58.75)
//  *
//  *      For x in [0.5,1]
//  *              asin(x) = pi/2-2*asin(sqrt((1-x)/2))
//  *      Let y = (1-x), z = y/2, s := sqrt(z), and pio2_hi+pio2_lo=pi/2;
//  *      then for x>0.98
//  *              asin(x) = pi/2 - 2*(s+s*z*R(z))
//  *                      = pio2_hi - (2*(s+s*z*R(z)) - pio2_lo)
//  *      For x<=0.98, let pio4_hi = pio2_hi/2, then
//  *              f = hi part of s;
//  *              c = sqrt(z) - f = (z-f*f)/(s+f)         ...f+c=sqrt(z)
//  *      and
//  *              asin(x) = pi/2 - 2*(s+s*z*R(z))
//  *                      = pio4_hi+(pio4-2s)-(2s*z*R(z)-pio2_lo)
//  *                      = pio4_hi+(pio4-2f)-(2s*z*R(z)-(pio2_lo+2c))
//  *
//  * Special cases:
//  *      if x is NaN, return x itself;
//  *      if |x|>1, return NaN with invalid signal.
//  *
//  */
// acos.c header (verbatim):
// /* origin: FreeBSD /usr/src/lib/msun/src/e_acos.c */
// /*
//  * ====================================================
//  * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//  *
//  * Developed at SunSoft, a Sun Microsystems, Inc. business.
//  * Permission to use, copy, modify, and distribute this
//  * software is freely granted, provided that this notice
//  * is preserved.
//  * ====================================================
//  */
// /* acos(x)
//  * Method :
//  *      acos(x)  = pi/2 - asin(x)
//  *      acos(-x) = pi/2 + asin(x)
//  * For |x|<=0.5
//  *      acos(x) = pi/2 - (x + x*x^2*R(x^2))     (see asin.c)
//  * For x>0.5
//  *      acos(x) = pi/2 - (pi/2 - 2asin(sqrt((1-x)/2)))
//  *              = 2asin(sqrt((1-x)/2))
//  *              = 2s + 2s*z*R(z)        ...z=(1-x)/2, s=sqrt(z)
//  *              = 2f + (2c + 2s*z*R(z))
//  *     where f=hi part of s, and c = (z-f*f)/(s+f) is the correction term
//  *     for f so that f+c ~ sqrt(z).
//  * For x<-0.5
//  *      acos(x) = pi - 2asin(sqrt((1-|x|)/2))
//  *              = pi - 0.5*(s+s*z*R(z)), where z=(1-|x|)/2,s=sqrt(z)
//  *
//  * Special cases:
//  *      if x is NaN, return x itself;
//  *      if |x|>1, return NaN with invalid signal.
//  *
//  * Function needed: sqrt
//  */
// musl COPYRIGHT, verbatim (Emscripten 3.1.69 system/lib/libc/musl/COPYRIGHT):
// musl as a whole is licensed under the following standard MIT license:
//
// ----------------------------------------------------------------------
// Copyright © 2005-2020 Rich Felker, et al.
//
// Permission is hereby granted, free of charge, to any person obtaining
// a copy of this software and associated documentation files (the
// "Software"), to deal in the Software without restriction, including
// without limitation the rights to use, copy, modify, merge, publish,
// distribute, sublicense, and/or sell copies of the Software, and to
// permit persons to whom the Software is furnished to do so, subject to
// the following conditions:
//
// The above copyright notice and this permission notice shall be
// included in all copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
// EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
// MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
// IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
// CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
// TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
// SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
// ----------------------------------------------------------------------
//
// Authors/contributors include:
//
// A. Wilcox
// Ada Worcester
// Alex Dowad
// Alex Suykov
// Alexander Monakov
// Andre McCurdy
// Andrew Kelley
// Anthony G. Basile
// Aric Belsito
// Arvid Picciani
// Bartosz Brachaczek
// Benjamin Peterson
// Bobby Bingham
// Boris Brezillon
// Brent Cook
// Chris Spiegel
// Clément Vasseur
// Daniel Micay
// Daniel Sabogal
// Daurnimator
// David Carlier
// David Edelsohn
// Denys Vlasenko
// Dmitry Ivanov
// Dmitry V. Levin
// Drew DeVault
// Emil Renner Berthing
// Fangrui Song
// Felix Fietkau
// Felix Janda
// Gianluca Anzolin
// Hauke Mehrtens
// He X
// Hiltjo Posthuma
// Isaac Dunham
// Jaydeep Patil
// Jens Gustedt
// Jeremy Huntwork
// Jo-Philipp Wich
// Joakim Sindholt
// John Spencer
// Julien Ramseier
// Justin Cormack
// Kaarle Ritvanen
// Khem Raj
// Kylie McClain
// Leah Neukirchen
// Luca Barbato
// Luka Perkov
// M Farkas-Dyck (Strake)
// Mahesh Bodapati
// Markus Wichmann
// Masanori Ogino
// Michael Clark
// Michael Forney
// Mikhail Kremnyov
// Natanael Copa
// Nicholas J. Kain
// orc
// Pascal Cuoq
// Patrick Oppenlander
// Petr Hosek
// Petr Skocik
// Pierre Carrier
// Reini Urban
// Rich Felker
// Richard Pennington
// Ryan Fairfax
// Samuel Holland
// Segev Finer
// Shiz
// sin
// Solar Designer
// Stefan Kristiansson
// Stefan O'Rear
// Szabolcs Nagy
// Timo Teräs
// Trutz Behn
// Valentin Ochs
// Will Dietz
// William Haddon
// William Pitcock
//
// Portions of this software are derived from third-party works licensed
// under terms compatible with the above MIT license:
//
// The TRE regular expression implementation (src/regex/reg* and
// src/regex/tre*) is Copyright © 2001-2008 Ville Laurikari and licensed
// under a 2-clause BSD license (license text in the source files). The
// included version has been heavily modified by Rich Felker in 2012, in
// the interests of size, simplicity, and namespace cleanliness.
//
// Much of the math library code (src/math/* and src/complex/*) is
// Copyright © 1993,2004 Sun Microsystems or
// Copyright © 2003-2011 David Schultz or
// Copyright © 2003-2009 Steven G. Kargl or
// Copyright © 2003-2009 Bruce D. Evans or
// Copyright © 2008 Stephen L. Moshier or
// Copyright © 2017-2018 Arm Limited
// and labelled as such in comments in the individual source files. All
// have been licensed under extremely permissive terms.
//
// The ARM memcpy code (src/string/arm/memcpy.S) is Copyright © 2008
// The Android Open Source Project and is licensed under a two-clause BSD
// license. It was taken from Bionic libc, used on Android.
//
// The AArch64 memcpy and memset code (src/string/aarch64/*) are
// Copyright © 1999-2019, Arm Limited.
//
// The implementation of DES for crypt (src/crypt/crypt_des.c) is
// Copyright © 1994 David Burren. It is licensed under a BSD license.
//
// The implementation of blowfish crypt (src/crypt/crypt_blowfish.c) was
// originally written by Solar Designer and placed into the public
// domain. The code also comes with a fallback permissive license for use
// in jurisdictions that may not recognize the public domain.
//
// The smoothsort implementation (src/stdlib/qsort.c) is Copyright © 2011
// Valentin Ochs and is licensed under an MIT-style license.
//
// The x86_64 port was written by Nicholas J. Kain and is licensed under
// the standard MIT terms.
//
// The mips and microblaze ports were originally written by Richard
// Pennington for use in the ellcc project. The original code was adapted
// by Rich Felker for build system and code conventions during upstream
// integration. It is licensed under the standard MIT terms.
//
// The mips64 port was contributed by Imagination Technologies and is
// licensed under the standard MIT terms.
//
// The powerpc port was also originally written by Richard Pennington,
// and later supplemented and integrated by John Spencer. It is licensed
// under the standard MIT terms.
//
// All other files which have no copyright comments are original works
// produced specifically for use as part of this library, written either
// by Rich Felker, the main author of the library, or by one or more
// contibutors listed above. Details on authorship of individual files
// can be found in the git version control history of the project. The
// omission of copyright and license comments in each file is in the
// interest of source tree size.
//
// In addition, permission is hereby granted for all public header files
// (include/* and arch/*/bits/*) and crt files intended to be linked into
// applications (crt/*, ldso/dlstart.c, and arch/*/crt_arch.h) to omit
// the copyright notice and permission notice otherwise required by the
// license, and to use these files without any requirement of
// attribution. These files include substantial contributions from:
//
// Bobby Bingham
// John Spencer
// Nicholas J. Kain
// Rich Felker
// Richard Pennington
// Stefan Kristiansson
// Szabolcs Nagy
//
// all of whom have explicitly granted such permission.
//
// This file previously contained text expressing a belief that most of
// the files covered by the above exception were sufficiently trivial not
// to be subject to copyright, resulting in confusion over whether it
// negated the permissions granted in the license. In the spirit of
// permissive licensing, and of not having licensing issues being an
// obstacle to adoption, that text has been removed.

inline double deterministicSin(double x) { return detail::muslSin(x); }
inline double deterministicCos(double x) { return detail::muslCos(x); }
inline double deterministicTan(double x) { return detail::muslTan(x); }
inline double deterministicAsin(double x) { return detail::muslAsin(x); }
inline double deterministicAcos(double x) { return detail::muslAcos(x); }

} // namespace lifelens::earth_solar_detail
