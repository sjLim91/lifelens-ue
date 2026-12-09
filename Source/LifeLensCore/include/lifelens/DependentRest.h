#pragma once
#include "ContextAction.h"

namespace lifelens {

// Only completed caregiver contact can authorize stationary, elapsed rest for a direct dependent.
struct DependentRestState {
    CharacterId caregiver=0;
    GridPos position{};
    int startedMinute=0;
    int remainingMinutes=0;
    bool active() const { return caregiver!=0; }
    void clear() { *this=DependentRestState{}; }
};

} // namespace lifelens
