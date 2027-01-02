"""Commented-out weather presentation code must not satisfy the Preflight check.

`Tools/validate_web_weather_visibility.py` guards the visible weather contract:
authoritative precipitation intensity floor, soft snow material, observer-focus
tracking, wet ground/snow surface math and storm atmosphere colors. It used to
search raw TypeScript text, so a commented-out implementation line still counted
as implementation (false PASS) and a comment mentioning `new THREE.PointsMaterial`
triggered the forbidden-token assertion (false FAIL). The tokens that live in
shader template literals must keep counting because they are real code.
"""
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VALIDATOR = "Tools/validate_web_weather_visibility.py"
WEATHER = "web/src/render/weather-layer.ts"
SCENE = "web/src/render/world-scene.ts"
SURFACE = "web/src/render/environment-surface-presentation.ts"
ATMOSPHERE = "web/src/render/atmosphere-layer.ts"
READS = (WEATHER, SCENE, SURFACE, ATMOSPHERE)
PASS_LINE = "LifeLens web visible weather recovery: PASS"

LINE_COMMENT_CASES = (
    (WEATHER, "Math.max(reportedIntensity, visibleFloor)"),
    (WEATHER, "private readonly snowMaterial = new THREE.ShaderMaterial"),
    (WEATHER, "snow.onBeforeRender"),
    (WEATHER, "setFocus(worldX: number, worldZ: number)"),
    (SCENE, "this.weatherLayer.setFocus(panX, panZ)"),
    (SCENE, "applyGroundWetness(material, this.surfaceWetness01)"),
    (SURFACE, "material.color.setScalar(1 - wet * config.wetGroundDarkening)"),
    (ATMOSPHERE, "storm ? 0.72 : rain || snow ? 0.34 : 0"),
    (ATMOSPHERE, "rain ? 0x526369"),
)

BLOCK_COMMENT_CASES = (
    (SURFACE, "material.roughness"),
    (SURFACE, "SurfaceSnowModifier"),
)


def comment_unique_line(text, token):
    lines = []
    hits = 0
    for line in text.split("\n"):
        if token in line:
            hits += 1
            indent = line[: len(line) - len(line.lstrip())]
            lines.append(indent + "// " + line.lstrip())
        else:
            lines.append(line)
    assert hits == 1, f"expected exactly one line containing {token!r}, got {hits}"
    return "\n".join(lines)


def block_comment_unique_line(text, token):
    lines = []
    hits = 0
    for line in text.split("\n"):
        if token in line:
            hits += 1
            indent = line[: len(line) - len(line.lstrip())]
            lines.append(indent + "/* " + line.lstrip() + " */")
        else:
            lines.append(line)
    assert hits == 1, f"expected exactly one line containing {token!r}, got {hits}"
    return "\n".join(lines)


class WebWeatherVisibilityCommentCoverage(unittest.TestCase):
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

    def test_unchanged_sources_pass(self):
        with tempfile.TemporaryDirectory() as directory:
            result = self.run_validator(self.tree(directory))
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn(PASS_LINE, result.stdout)

    def test_line_commented_implementation_is_not_implementation(self):
        for path, token in LINE_COMMENT_CASES:
            with self.subTest(token=token), tempfile.TemporaryDirectory() as directory:
                root = self.tree(directory)
                target = root / path
                original = target.read_text(encoding="utf-8")
                target.write_text(comment_unique_line(original, token), encoding="utf-8")
                try:
                    result = self.run_validator(root)
                finally:
                    target.write_text(original, encoding="utf-8")
                self.assertNotEqual(
                    result.returncode, 0,
                    f"validator silently accepted line-commented token: {token}",
                )
                self.assertIn("AssertionError", result.stdout + result.stderr)

    def test_block_commented_implementation_is_not_implementation(self):
        for path, token in BLOCK_COMMENT_CASES:
            with self.subTest(token=token), tempfile.TemporaryDirectory() as directory:
                root = self.tree(directory)
                target = root / path
                original = target.read_text(encoding="utf-8")
                target.write_text(block_comment_unique_line(original, token),
                                  encoding="utf-8")
                try:
                    result = self.run_validator(root)
                finally:
                    target.write_text(original, encoding="utf-8")
                self.assertNotEqual(
                    result.returncode, 0,
                    f"validator silently accepted block-commented token: {token}",
                )

    def test_comment_mentioning_forbidden_material_does_not_fail(self):
        with tempfile.TemporaryDirectory() as directory:
            root = self.tree(directory)
            target = root / WEATHER
            original = target.read_text(encoding="utf-8")
            target.write_text(
                original + "\n// Never draw snow with new THREE.PointsMaterial.\n",
                encoding="utf-8",
            )
            try:
                result = self.run_validator(root)
            finally:
                target.write_text(original, encoding="utf-8")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn(PASS_LINE, result.stdout)

    def test_template_interpolation_comment_does_not_break_scanning(self):
        with tempfile.TemporaryDirectory() as directory:
            root = self.tree(directory)
            target = root / SURFACE
            original = target.read_text(encoding="utf-8")
            marker = "${WORLD_PRESENTATION.weather.snowRoughness.toFixed(2)}"
            self.assertIn(marker, original)
            target.write_text(
                original.replace(
                    marker,
                    "${/* ${WORLD_PRESENTATION.weather.snowRoughness.toFixed(2)} */ "
                    "WORLD_PRESENTATION.weather.snowRoughness.toFixed(2)}",
                    1,
                ),
                encoding="utf-8",
            )
            try:
                result = self.run_validator(root)
            finally:
                target.write_text(original, encoding="utf-8")
        # Template interpolation boundaries stay intact while scanning, so the
        # remaining weather tokens are still recognised.
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn(PASS_LINE, result.stdout)

    def test_shader_template_literal_tokens_remain_implementation(self):
        # `smoothstep(0.28, 0.5, radius)` lives inside a GLSL template literal,
        # not a comment. Deleting that real shader line must fail the contract,
        # while unchanged sources keep passing above.
        with tempfile.TemporaryDirectory() as directory:
            root = self.tree(directory)
            target = root / WEATHER
            original = target.read_text(encoding="utf-8")
            line = "          1.0 - smoothstep(0.28, 0.5, radius)\n"
            self.assertIn(line, original)
            target.write_text(original.replace(line, "", 1), encoding="utf-8")
            try:
                result = self.run_validator(root)
            finally:
                target.write_text(original, encoding="utf-8")
        self.assertNotEqual(result.returncode, 0,
                            "removed shader template literal token was accepted")
        self.assertIn("AssertionError", result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
