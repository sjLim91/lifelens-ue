#pragma once

#include <cmath>

namespace lifelens::climate_detail {

// Fixed binary64 evaluation for the three weather cycles. Even a one-bit
// libm difference can survive in snow depth or a resident's needs. Preserve
// the published Web evaluation, including its grouping (-ffp-contract=off).
// Adapted from Emscripten 3.1.69 musl src/math/{sin,__sin,__cos,__rem_pio2}.c.
/*
 * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
 *
 * Developed at SunSoft, a Sun Microsystems, Inc. business.
 * Permission to use, copy, modify, and distribute this
 * software is freely granted, provided that this notice
 * is preserved.
 *
 * Argument reduction optimized by Bruce D. Evans.
 */
inline double cycleSine(double radians)
{
    // The calendar supplies only [-0.375, 1.05] turns. Reduce to the
    // nearest quarter turn, keeping the smaller quadrant at exact ties.
    constexpr double quarterPi=0x1.921fb54442d18p-1;
    const double magnitude=std::abs(radians);
    const int quadrant=magnitude<=quarterPi ? 0 : magnitude<=3*quarterPi ? 1
        : magnitude<=5*quarterPi ? 2 : magnitude<=7*quarterPi ? 3 : 4;
    double x=magnitude;
    double tail=0;
    if(quadrant!=0){
        // Successive 33-bit pieces of pi/2 keep the products exact even
        // when the phase is a multiple of a quarter turn.
        const double first=magnitude-quadrant*1.57079632673412561417;
        const double second=quadrant*6.07710050630396597660e-11;
        const double third=quadrant*2.02226624871116645580e-21;
        const double reduced=first-second;
        const double high=reduced-third;
        const double low=quadrant*8.47842766036889956997e-32
            -(((first-reduced)-second)+((reduced-high)-third));
        x=high-low;
        tail=(high-x)-low;
    }

    const double z=x*x;
    const double w=z*z;
    double value;
    if(quadrant%2){
        constexpr double c1=4.16666666666666019037e-02, c2=-1.38888888888741095749e-03;
        constexpr double c3=2.48015872894767294178e-05, c4=-2.75573143513906633035e-07;
        constexpr double c5=2.08757232129817482790e-09, c6=-1.13596475577881948265e-11;
        const double r=z*(c1+z*(c2+z*c3))+w*w*(c4+z*(c5+z*c6));
        const double base=1.0-0.5*z;
        value=base+(((1.0-base)-0.5*z)+(z*r-x*tail));
    }else{
        constexpr double s1=-1.66666666666666324348e-01, s2=8.33333333332248946124e-03;
        constexpr double s3=-1.98412698298579493134e-04, s4=2.75573137070700676789e-06;
        constexpr double s5=-2.50507602534068634195e-08, s6=1.58969099521155010221e-10;
        const double r=s2+z*(s3+z*s4)+z*w*(s5+z*s6);
        const double v=z*x;
        value=quadrant==0 ? x+v*(s1+z*r) : x-((z*(0.5*tail-v*r)-tail)-v*s1);
    }
    if(quadrant==2 || quadrant==3) value=-value;
    return radians<0 ? -value : value;
}

} // namespace lifelens::climate_detail
