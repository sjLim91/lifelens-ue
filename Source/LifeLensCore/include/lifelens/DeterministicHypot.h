#pragma once

#include <cmath>
#include <cstdint>
#include <cstring>

namespace lifelens::settlement_detail {

// Fixed binary64 hypot preserving the published Web (Emscripten 3.1.69 musl)
// evaluation. Native glibc hypot is correctly rounded while musl's splitting
// algorithm rounds about 13% of real terrain slopes one binary64 step
// apart. settlementTerrainHabitabilityScore feeds hypot(gradientX, gradientY)
// into facility site ranking, so that bit made the computed habitability
// score differ between Native and Web for the same world seed. Adapted from
// musl 1.2.5 src/math/hypot.c with the same operation grouping and without
// FMA contraction (-ffp-contract=off).
/*
 * musl as a whole is licensed under the following standard MIT license:
 *
 * Copyright (c) 2005-2020 Rich Felker, et al.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to
 * deal in the Software without restriction, including without limitation the
 * rights to use, copy, modify, merge, publish, distribute, sublicense, and/or
 * sell copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
inline double deterministicHypot(double x, double y);

namespace detail {

inline double asdouble(std::uint64_t bits)
{
    double value=0.0;
    std::memcpy(&value,&bits,sizeof(value));
    return value;
}

inline std::uint64_t asuint64(double value)
{
    std::uint64_t bits=0;
    std::memcpy(&bits,&value,sizeof(bits));
    return bits;
}

// Split x into hi+lo squares without overflow or underflow in binary64.
inline void square(double x, double& hi, double& lo)
{
    constexpr double Split=0x1p27+1.0;
    const double xc=x*Split;
    const double xh=(x-xc)+xc;
    const double xl=x-xh;
    hi=x*x;
    lo=((xh*xh-hi)+2.0*xh*xl)+xl*xl;
}

} // namespace detail

inline double deterministicHypot(double x, double y)
{
    std::uint64_t ux=detail::asuint64(x)&(~0ULL>>1U);
    std::uint64_t uy=detail::asuint64(y)&(~0ULL>>1U);
    // Arrange |x| >= |y|.
    if(ux<uy){
        const std::uint64_t swapped=ux;
        ux=uy;
        uy=swapped;
    }
    const int ex=static_cast<int>(ux>>52U);
    const int ey=static_cast<int>(uy>>52U);
    x=detail::asdouble(ux);
    y=detail::asdouble(uy);
    // note: hypot(inf,nan) == inf
    if(ey==0x7ff) return y;
    if(ex==0x7ff || uy==0) return x;
    // note: hypot(x,y) ~= x + y*y/x/2 with inexact for small y/x
    if(ex-ey>64) return x+y;

    double z=1.0;
    if(ex>0x3ff+510){
        z=0x1p700;
        x*=0x1p-700;
        y*=0x1p-700;
    }else if(ey<0x3ff-450){
        z=0x1p-700;
        x*=0x1p700;
        y*=0x1p700;
    }
    double hx=0.0,lx=0.0,hy=0.0,ly=0.0;
    detail::square(x,hx,lx);
    detail::square(y,hy,ly);
    return z*std::sqrt(((ly+lx)+hy)+hx);
}

} // namespace lifelens::settlement_detail
