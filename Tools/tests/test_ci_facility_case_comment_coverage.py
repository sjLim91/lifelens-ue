"""Commented-out facility cases must not satisfy the coverage validators.

Both facility validators assert that every FacilityKind has a switch case:
Core `facilityFootprintRadiusGrid` for spacing authority and the Web facility
layer for visible 3D structures. A `case` label that only survives inside a
`//` or `/* */` comment is missing behaviour, so it must not be counted as
implemented. Both validators run against an isolated copy of their sources.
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


class FacilityKindCommentCaseCoverage(unittest.TestCase):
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

    def assert_rejected(self, root, validator, kind, label):
        result = self.run_validator(root, validator)
        self.assertNotEqual(
            result.returncode, 0,
            f"validator silently accepted {label} case: {kind}",
        )
        self.assertIn(label, result.stdout + result.stderr)

    def test_unchanged_sources_pass(self):
        with tempfile.TemporaryDirectory() as directory:
            root = self.tree(directory)
            for validator in (FOOTPRINT_VALIDATOR, WEB_VALIDATOR):
                with self.subTest(validator=validator):
                    result = self.run_validator(root, validator)
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertIn("PASS", result.stdout)

    def mutate_core(self, root, kind, style):
        facility_h = root / "Source/LifeLensCore/include/lifelens/Facility.h"
        original = facility_h.read_text(encoding="utf-8")
        pattern = re.compile(
            rf"\n([ \t]*)case FacilityKind::{kind}: return (\d+);"
        )
        match = pattern.search(original)
        self.assertIsNotNone(match, f"missing Core case for {kind}")
        line = match.group(0)[1:]
        if style == "line":
            replacement = "\n" + match.group(1) + "// " + line
        else:
            replacement = (
                "\n" + match.group(1) + "/* temporarily disabled:\n"
                + line + "\n" + match.group(1) + "*/"
            )
        facility_h.write_text(
            original[:match.start()] + replacement + original[match.end():],
            encoding="utf-8",
        )
        try:
            self.assert_rejected(
                root, FOOTPRINT_VALIDATOR, kind,
                f"시설 Footprint 반경 등록 누락: {kind}",
            )
        finally:
            facility_h.write_text(original, encoding="utf-8")

    def mutate_web(self, root, kind, style):
        layer = root / "web/src/render/facility-layer.ts"
        original = layer.read_text(encoding="utf-8")
        pattern = re.compile(
            rf"\n([ \t]*)case '{kind}':\n([^\n]*)\n[ \t]*break;"
        )
        match = pattern.search(original)
        self.assertIsNotNone(match, f"missing Web case for {kind}")
        lines = match.group(0)[1:].splitlines()
        if style == "line":
            replacement = "\n" + "\n".join(
                match.group(1) + "// " + item.strip() for item in lines
            )
        else:
            replacement = (
                "\n" + match.group(1) + "/* temporarily disabled:\n"
                + "\n".join(lines) + "\n" + match.group(1) + "*/"
            )
        layer.write_text(
            original[:match.start()] + replacement + original[match.end():],
            encoding="utf-8",
        )
        try:
            self.assert_rejected(
                root, WEB_VALIDATOR, kind,
                f"Web 3D 시설 외형 구현 누락: {kind}",
            )
        finally:
            layer.write_text(original, encoding="utf-8")

    def test_commented_out_core_case_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            root = self.tree(directory)
            for style in ("line", "block"):
                for kind in KINDS:
                    with self.subTest(style=style, kind=kind):
                        self.mutate_core(root, kind, style)

    def test_commented_out_web_case_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            root = self.tree(directory)
            for style in ("line", "block"):
                for kind in KINDS:
                    with self.subTest(style=style, kind=kind):
                        self.mutate_web(root, kind, style)


if __name__ == "__main__":
    unittest.main()
