"""Every centralized social connector color must be enforced by the Web motion validator."""
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VALIDATOR = "Tools/validate_web_resident_motion.py"
READS = (
    "web/src/render/resident-world-layer.ts",
    "web/src/runtime/lifelens-contract.ts",
    "web/src/render/resident-appearance.ts",
    "web/src/render/resident-motion-library.ts",
    "web/src/render/resident-sleep-motion.ts",
    "web/src/render/resident-anatomical-body.ts",
    "web/src/render/resident-semantic-motion.ts",
    "web/src/render/resident-action-context.ts",
    "web/src/render/resident-social-cues.ts",
)
# Each centralized connector color is returned by ResidentWorldLayer.socialCueColor.
COLORS = (
    "socialConnectorApproachColorHex",
    "socialConnectorComfortColorHex",
    "socialConnectorRepairColorHex",
    "socialConnectorTeachingColorHex",
    "socialConnectorParentingColorHex",
    "socialConnectorDefaultColorHex",
)


class ResidentMotionValidator(unittest.TestCase):
    def tree(self, directory):
        for path in (VALIDATOR,) + READS:
            target = Path(directory) / path
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / path, target)
        return Path(directory)

    def run_validator(self, root):
        return subprocess.run(
            [sys.executable, str(root / VALIDATOR)],
            capture_output=True, text=True, check=False,
        )

    def test_unchanged_sources_pass(self):
        with tempfile.TemporaryDirectory() as directory:
            result = self.run_validator(self.tree(directory))
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("PASS", result.stdout)

    def test_every_connector_color_must_come_from_the_contract(self):
        # A hard-coded literal in ResidentWorldLayer.socialCueColor is the
        # regression this validator exists to reject. Every one of the six
        # connector colors, including the default (Social) color, must fail.
        with tempfile.TemporaryDirectory() as directory:
            baseline = self.tree(directory)
            source = baseline / "web/src/render/resident-world-layer.ts"
            original = source.read_text(encoding="utf-8")
            for token in COLORS:
                with self.subTest(color=token):
                    reference = f"RESIDENT_PRESENTATION_CONTRACT.{token}"
                    self.assertIn(reference, original, f"{token} is not consumed by the resident layer")
                    source.write_text(original.replace(reference, "0x123456"), encoding="utf-8")
                    try:
                        result = self.run_validator(baseline)
                    finally:
                        source.write_text(original, encoding="utf-8")
                    self.assertNotEqual(
                        result.returncode, 0,
                        f"validator silently accepted hard-coded {token}",
                    )
                    self.assertIn(
                        f"resident social connector did not consume centralized color: {token}",
                        result.stdout + result.stderr,
                    )


if __name__ == "__main__":
    unittest.main()
