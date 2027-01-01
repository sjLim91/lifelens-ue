"""Every FacilityKind enumerator must stay covered by the facility validators.

Both validators split the FacilityKind enum body on commas. A comment line
between enumerators (Core keeps an explanatory comment above CultivatedPlot)
must not hide the following enumerator from the coverage check.
"""
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FOOTPRINT_VALIDATOR = "Tools/validate_facility_footprint_spacing.py"
WEB_VALIDATOR = "Tools/validate_web_facility_structures.py"
READS = (
    "Source/LifeLensCore/include/lifelens/Facility.h",
    "Source/LifeLensCore/include/lifelens/SettlementProgression.h",
    "Source/LifeLensCore/include/lifelens/PrimitiveStorageProgression.h",
    "Source/LifeLensCore/include/lifelens/PrimitiveFireProgression.h",
    "Source/LifeLensCore/include/lifelens/PrimitiveSmeltingProgression.h",
    "Source/LifeLensCore/tests/test_facility_authority.cpp",
    "Source/LifeLensCore/tests/test_settlement_autonomy.cpp",
    "Source/LifeLensCore/tests/test_primitive_furnace_smelting.cpp",
    "web/src/render/facility-layer.ts",
    "web/src/render/human-trace-layer.ts",
    "web/src/render/world-scene.ts",
    "web/src/ui/human-traces.tsx",
    "web/src/render/ground-detail-layer.ts",
    "web/src/render/vegetation-layer.ts",
)
KINDS = (
    "PrimitiveStorage",
    "FirePit",
    "WorkSurface",
    "SleepingPlace",
    "Shelter",
    "Furnace",
    "CultivatedPlot",
)


class FacilityKindEnumCoverage(unittest.TestCase):
    def tree(self, directory):
        root = Path(directory)
        for path in (FOOTPRINT_VALIDATOR, WEB_VALIDATOR) + READS:
            target = root / path
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / path, target)
        return root

    def run_validator(self, root, validator):
        return subprocess.run(
            [sys.executable, str(root / validator)],
            capture_output=True, text=True, check=False,
        )

    def test_unchanged_sources_pass(self):
        with tempfile.TemporaryDirectory() as directory:
            root = self.tree(directory)
            for validator in (FOOTPRINT_VALIDATOR, WEB_VALIDATOR):
                with self.subTest(validator=validator):
                    result = self.run_validator(root, validator)
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertIn("PASS", result.stdout)

    def test_every_facility_kind_needs_a_footprint_radius_case(self):
        with tempfile.TemporaryDirectory() as directory:
            root = self.tree(directory)
            facility_h = root / "Source/LifeLensCore/include/lifelens/Facility.h"
            original = facility_h.read_text(encoding="utf-8")
            for kind in KINDS:
                with self.subTest(kind=kind):
                    pattern = rf"\n[ \t]*case FacilityKind::{kind}: return \d+;"
                    self.assertRegex(original, pattern)
                    mutated = re.sub(pattern, "", original, count=1)
                    facility_h.write_text(mutated, encoding="utf-8")
                    try:
                        result = self.run_validator(root, FOOTPRINT_VALIDATOR)
                    finally:
                        facility_h.write_text(original, encoding="utf-8")
                    self.assertNotEqual(
                        result.returncode, 0,
                        f"validator silently accepted missing footprint radius: {kind}",
                    )
                    self.assertIn(
                        f"시설 Footprint 반경 등록 누락: {kind}",
                        result.stdout + result.stderr,
                    )

    def test_every_facility_kind_needs_a_web_structure_case(self):
        with tempfile.TemporaryDirectory() as directory:
            root = self.tree(directory)
            layer = root / "web/src/render/facility-layer.ts"
            original = layer.read_text(encoding="utf-8")
            for kind in KINDS:
                with self.subTest(kind=kind):
                    pattern = (rf"\n[ \t]*case '{kind}':\n"
                               r"[^\n]*\n[ \t]*break;")
                    self.assertRegex(original, pattern)
                    mutated = re.sub(pattern, "", original, count=1)
                    layer.write_text(mutated, encoding="utf-8")
                    try:
                        result = self.run_validator(root, WEB_VALIDATOR)
                    finally:
                        layer.write_text(original, encoding="utf-8")
                    self.assertNotEqual(
                        result.returncode, 0,
                        f"validator silently accepted missing web structure: {kind}",
                    )
                    self.assertIn(
                        f"Web 3D 시설 외형 구현 누락: {kind}",
                        result.stdout + result.stderr,
                    )


if __name__ == "__main__":
    unittest.main()
