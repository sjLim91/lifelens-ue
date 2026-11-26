"""Generate an audit-only snapshot exporter from the existing native sleep test."""
from pathlib import Path

source = Path('Source/LifeLensCore/tests/test_sleep_environment.cpp').read_text()
point = '    assert(arrived);'
assert source.count(point) == 1
# Preserve the full roster and runtime-owned object graph for transferable saves.
source = source.replace("auto& world=sim.world(); world.characters.resize(1); world.objects.clear();",
                        "auto& world=sim.world();", 1)
prefix = '#include <fstream>\n#include "lifelens/SimulationSnapshotCodec.h"\n'
driver = '''
    std::vector<std::uint8_t> bytes;
    std::string error;
    if (!encodeSimulationSnapshot(sim.captureSnapshot(), bytes, &error)) {
        std::cerr << error << '\\n';
        return 2;
    }
    std::ofstream output(argv[1], std::ios::binary);
    output.write(reinterpret_cast<const char*>(bytes.data()), static_cast<std::streamsize>(bytes.size()));
    return output ? 0 : 3;
}
'''
print(prefix + source.split(point)[0].replace('int main()', 'int main(int argc, char** argv)').replace(
    '    DynamicEnvironmentObservation clear;', '    assert(argc == 2);\n    DynamicEnvironmentObservation clear;', 1)
      + point + driver)
