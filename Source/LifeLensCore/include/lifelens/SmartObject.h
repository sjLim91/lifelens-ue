#pragma once
#include <cstdint>
#include <cstdlib>
#include <limits>
#include <optional>
#include "Ids.h"
#include "Needs.h"
namespace lifelens {
struct GridPos { int x=0; int y=0; };
enum class ObjectKind { Bed, Toilet, Sink, Fridge, Chair, Table, Sofa };
struct SmartObject {
    ObjectId id=0;
    ObjectKind kind=ObjectKind::Chair;
    GridPos pos{};
    std::optional<CharacterId> reservedBy;
    NeedsDelta effectPerTick{};
    int useDurationTicks=1;
};
// Valid i32 coordinates at opposite extremes make the int subtraction (and
// std::abs(INT_MIN)) overflow. Measure in 64 bits and saturate at INT_MAX so
// callers keep a "far away" distance instead of a wrapped small or negative
// one.
inline int manhattan(GridPos a, GridPos b) {
    const std::int64_t dx = std::abs(static_cast<std::int64_t>(a.x) - b.x);
    const std::int64_t dy = std::abs(static_cast<std::int64_t>(a.y) - b.y);
    const std::int64_t total = dx + dy;
    return total > std::numeric_limits<int>::max()
        ? std::numeric_limits<int>::max()
        : static_cast<int>(total);
}
}
