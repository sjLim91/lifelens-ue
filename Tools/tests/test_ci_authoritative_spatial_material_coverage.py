"""Core/Web natural-resource material coverage must ignore source comments.

`validate_web_authoritative_spatial_targets.py` compares the Core
`NaturalWorldChunk.h` material catalogue with the Web
`AUTHORITATIVE_NATURAL_RESOURCE_MATERIALS` list. Both sides are initializer
lists that can carry `//` or `/* */` comments. A commented-out entry is not a
rendered/generated material: it must neither hide a removed material nor add a
material that is not really present.
"""
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VALIDATOR = "Tools/validate_web_authoritative_spatial_targets.py"
CORE_ARRAY = "Source/LifeLensCore/include/lifelens/NaturalWorldChunk.h"
WEB_ARRAY = "web/src/render/authoritative-spatial-target-layer.ts"
READS = (
    "Source/LifeLensCore/include/lifelens/NaturalWorldChunk.h",
    "Source/LifeLensCore/include/lifelens/CivilizationSpatial.h",
    "Source/LifeLensCore/include/lifelens/ContextAction.h",
    "Source/LifeLensCore/src/ContextActionRuntime.cpp",
    "Source/LifeLensCore/include/lifelens/Simulation.h",
    "Source/LifeLensCore/include/lifelens/CivilizationObserverReadModel.h",
    "Source/LifeLensCore/src/WebClientBridge.cpp",
    "web/src/runtime/core-types.ts",
    "web/src/runtime/core-bridge.ts",
    "web/src/runtime/world-session.ts",
    "Source/LifeLensCore/wasm/LifeLensWebBindings.cpp",
    "web/src/render/authoritative-spatial-target-layer.ts",
    "web/src/render/water-geometry.ts",
    "web/src/render/vegetation-layer.ts",
    "web/src/render/ground-detail-layer.ts",
    "web/src/render/terrain-dressing-signature.ts",
    "web/src/render/world-scene.ts",
    "web/src/render/world-renderer.ts",
    "web/src/observer-engine.ts",
    "web/src/render/resident-action-context.ts",
    "Source/LifeLensCore/tests/test_civilization_spatial_targets.cpp",
    "web/tests/presentation/run.mjs",
    "web/tests/action-context/run.mjs",
    "Source/LifeLensCore/tests/test_civilization_observer_read_model.cpp",
    "web/src/render/natural-resource-projection.ts",
    "web/src/render/world-presentation-config.ts",
)
MATERIALS = (
    "Wood",
    "Stone",
    "Flint",
    "Fiber",
    "Clay",
    "PlantFood",
    "CopperOre",
    "TinOre",
)
COVERAGE_ERROR = "Core/Web natural resource visual coverage differs"


class AuthoritativeSpatialMaterialCoverage(unittest.TestCase):
    def tree(self, directory):
        root = Path(directory)
        for path in (VALIDATOR,) + READS:
            target = root / path
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / path, target)
        return root

    def run_validator(self, root):
        return subprocess.run(
            [sys.executable, str(root / VALIDATOR)],
            capture_output=True, text=True, check=False,
        )

    def coverage_sets(self, output):
        match = re.search(r"Core=(\[.*?\]) Web=(\[.*?\])", output, flags=re.S)
        self.assertIsNotNone(match, output)
        return (
            set(re.findall(r"'([A-Za-z0-9_]+)'", match.group(1))),
            set(re.findall(r"'([A-Za-z0-9_]+)'", match.group(2))),
        )

    def test_unchanged_sources_pass(self):
        with tempfile.TemporaryDirectory() as directory:
            result = self.run_validator(self.tree(directory))
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn(
            "LifeLens authoritative spatial target visibility: PASS", result.stdout
        )

    def test_commented_out_core_material_is_not_a_core_material(self):
        with tempfile.TemporaryDirectory() as directory:
            root = self.tree(directory)
            header = root / CORE_ARRAY
            original = header.read_text(encoding="utf-8")
            for material in MATERIALS:
                with self.subTest(material=material):
                    # The last initializer has no trailing comma.
                    entry = f"        MaterialKind::{material},\n"
                    if entry not in original:
                        entry = f"        MaterialKind::{material}\n"
                    self.assertTrue(entry in original, f"entry missing: {entry!r}")
                    header.write_text(
                        original.replace(entry, "        // " + entry.strip() + "\n", 1),
                        encoding="utf-8",
                    )
                    try:
                        result = self.run_validator(root)
                    finally:
                        header.write_text(original, encoding="utf-8")
                    self.assertNotEqual(
                        result.returncode, 0,
                        f"validator silently counted commented-out Core material: {material}",
                    )
                    self.assertIn(COVERAGE_ERROR, result.stdout + result.stderr)
                    core, web = self.coverage_sets(result.stdout + result.stderr)
                    self.assertNotIn(material, core)
                    self.assertIn(material, web)

    def test_commented_out_web_material_is_not_a_web_material(self):
        with tempfile.TemporaryDirectory() as directory:
            root = self.tree(directory)
            layer = root / WEB_ARRAY
            original = layer.read_text(encoding="utf-8")
            for material in MATERIALS:
                with self.subTest(material=material):
                    entry = f"  '{material}',\n"
                    self.assertTrue(entry in original, f"entry missing: {entry!r}")
                    layer.write_text(
                        original.replace(entry, f"  // '{material}',\n", 1),
                        encoding="utf-8",
                    )
                    try:
                        result = self.run_validator(root)
                    finally:
                        layer.write_text(original, encoding="utf-8")
                    self.assertNotEqual(
                        result.returncode, 0,
                        f"validator silently counted commented-out Web material: {material}",
                    )
                    self.assertIn(COVERAGE_ERROR, result.stdout + result.stderr)
                    core, web = self.coverage_sets(result.stdout + result.stderr)
                    self.assertIn(material, core)
                    self.assertNotIn(material, web)

    def test_web_comment_does_not_add_a_material(self):
        with tempfile.TemporaryDirectory() as directory:
            root = self.tree(directory)
            layer = root / WEB_ARRAY
            original = layer.read_text(encoding="utf-8")
            marker = "export const AUTHORITATIVE_NATURAL_RESOURCE_MATERIALS = [\n"
            self.assertIn(marker, original)
            layer.write_text(
                original.replace(marker, marker + "  // 'Plastic',\n", 1),
                encoding="utf-8",
            )
            result = self.run_validator(root)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn(
            "LifeLens authoritative spatial target visibility: PASS", result.stdout
        )

    def test_core_comment_does_not_add_a_material(self):
        with tempfile.TemporaryDirectory() as directory:
            root = self.tree(directory)
            header = root / CORE_ARRAY
            original = header.read_text(encoding="utf-8")
            marker = "    const std::array<MaterialKind, 9> materials = {\n"
            self.assertIn(marker, original)
            header.write_text(
                original.replace(marker, marker + "        // MaterialKind::Plastic,\n", 1),
                encoding="utf-8",
            )
            result = self.run_validator(root)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn(
            "LifeLens authoritative spatial target visibility: PASS", result.stdout
        )


if __name__ == "__main__":
    unittest.main()
