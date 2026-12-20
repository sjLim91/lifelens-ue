// Only reuse the repository's exact approved native setup and encoder.
#define main lifelens_official_family_planning_choice_not_run
#include "test_family_planning_choice.cpp"
#undef main
int main() {
  using namespace lifelens;
  std::string error;
  Simulation s{1};
  if (!s.restoreSnapshot(setup(Case::Dating), &error)) {
    std::cerr << error << '\n'; return 2;
  }
  const auto control = encode(s);
  assert(control.size() > 28 && control[8] == SimulationSnapshotBinaryFormatVersion);
  exportGuardProbe("dating-before.bin", control);
  return 0;
}
