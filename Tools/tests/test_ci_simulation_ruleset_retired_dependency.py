"""The SimulationRuleset validator must reject retired Unreal bridge dependencies.

The retired Unreal Config/SaveGame guard only tested the script path
(``__file__``), which never contains those tokens, so a validator that started
requiring a retired Unreal path or symbol still reported PASS. The guard now
checks the validator's own source outside that single retired declaration.
"""
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VALIDATOR = "Tools/validate_simulation_ruleset.py"
READS = (
    "Source/LifeLensCore/CMakeLists.txt",
    "Source/LifeLensCore/include/lifelens/Needs.h",
    "Source/LifeLensCore/include/lifelens/Simulation.h",
    "Source/LifeLensCore/include/lifelens/SimulationRuleset.h",
    "Source/LifeLensCore/include/lifelens/SimulationRulesetSnapshotCodec.h",
    "Source/LifeLensCore/include/lifelens/SimulationSnapshot.h",
    "Source/LifeLensCore/include/lifelens/SimulationSnapshotCodec.h",
    "Source/LifeLensCore/include/lifelens/SimulationSnapshotVersions.h",
    "Source/LifeLensCore/include/lifelens/UtilityAI.h",
    "Source/LifeLensCore/src/Simulation.cpp",
    "Source/LifeLensCore/src/SimulationSnapshotCodec.cpp",
)


class SimulationRulesetRetiredDependency(unittest.TestCase):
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
            root = self.tree(directory)
            result = self.run_validator(root)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn(
                "SimulationRuleset + Core persistence structural validation: PASS",
                result.stdout,
            )

    def test_retired_unreal_config_dependency_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            root = self.tree(directory)
            unreal_config = root / "Config/DefaultGame.ini"
            unreal_config.parent.mkdir(parents=True, exist_ok=True)
            unreal_config.write_text(
                "[/Script/LifeLens.LLCoreBridgeSubsystem]\n", encoding="utf-8"
            )
            validator = root / VALIDATOR
            validator.write_text(
                validator.read_text(encoding="utf-8")
                + '\nretired_bridge_input = read("Config/DefaultGame.ini")\n'
                + "assert retired_bridge_input\n",
                encoding="utf-8",
            )
            result = self.run_validator(root)
            self.assertNotEqual(
                result.returncode, 0,
                "validator silently accepted a retired Unreal config input",
            )
            self.assertIn("renderer-independent", result.stderr)

    def test_retired_unreal_savegame_symbol_reference_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            root = self.tree(directory)
            validator = root / VALIDATOR
            validator.write_text(
                validator.read_text(encoding="utf-8")
                + '\nretired_bridge_symbol = "ULLSaveGame"\n'
                + "assert retired_bridge_symbol\n",
                encoding="utf-8",
            )
            result = self.run_validator(root)
            self.assertNotEqual(
                result.returncode, 0,
                "validator silently accepted a retired Unreal SaveGame symbol",
            )
            self.assertIn("renderer-independent", result.stderr)


if __name__ == "__main__":
    unittest.main()
