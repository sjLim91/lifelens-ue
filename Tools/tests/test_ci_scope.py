import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]


def load(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / "Tools" / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


scope = load("ci_scope")
web = load("ci_web")


class ScopeTests(unittest.TestCase):
    def test_docs_require_no_compilation_or_rendering(self):
        self.assertEqual(scope.select_scope(["docs/new.md"]),
                         {"web": False, "core": False, "long_run": False})

    def test_web_readout_does_not_run_core_or_365_days(self):
        result = scope.select_scope(["web/src/ui/resident-status.ts"])
        self.assertTrue(result["web"])
        self.assertFalse(result["core"])
        self.assertFalse(result["long_run"])
        self.assertNotIn("screens", result)

    def test_rendering_sources_still_run_web_checks_without_capture(self):
        for path in ("web/src/render/social-event-layer.ts",
                     "web/src/render/resident-grounding.ts",
                     "web/package-lock.json",
                     "web/src/runtime/core-bridge.ts",
                     "web/src/render/new-shared-pass.ts"):
            result = scope.select_scope([path])
            self.assertTrue(result["web"], path)
            self.assertNotIn("screens", result)

    def test_core_simulation_runs_native_long_run_and_web_contract(self):
        result = scope.select_scope(["Source/LifeLensCore/src/Simulation.cpp"])
        self.assertTrue(result["core"] and result["web"] and result["long_run"])

    def test_core_tests_and_bridge_only_avoid_behavioral_long_run(self):
        for path in ("Source/LifeLensCore/tests/test_snapshot_codec.cpp",
                     "Source/LifeLensCore/src/WebClientBridge.cpp"):
            result = scope.select_scope([path])
            self.assertTrue(result["core"])
            self.assertEqual(result["web"], "/tests/" not in path)
            self.assertFalse(result["long_run"])

    def test_core_ecology_contract_runs_native_and_web_regressions(self):
        result = scope.select_scope(["Source/LifeLensCore/include/lifelens/ContinuousTerrain.h"])
        self.assertTrue(result["core"])
        self.assertTrue(result["web"])
        self.assertTrue(result["long_run"])
        self.assertNotIn("screens", result)

    def test_manual_and_nightly_request_full_verification(self):
        for event in ("schedule", "workflow_dispatch"):
            paths, full = scope.changed_paths({}, event)
            result = scope.select_scope(paths, full)
            self.assertTrue(result["web"] and result["core"] and result["long_run"])
            self.assertNotIn("screens", result)

    def test_new_branch_fails_conservatively(self):
        paths, full = scope.changed_paths({"before": "0" * 40, "after": "abc"}, "push")
        self.assertTrue(full)

    def test_policy_changes_verify_web_checks_without_screenshots(self):
        result = scope.select_scope([".github/workflows/web-checks.yml", "Tools/ci_scope.py"])
        self.assertTrue(result["web"])
        self.assertNotIn("screens", result)
        self.assertFalse(result["long_run"])

    def test_longrun_policy_paths_select_core_and_long_run(self):
        for path in (".github/workflows/core-tests.yml", "Tools/core_longrun_lanes.py"):
            with self.subTest(file=path):
                result = scope.select_scope([path])
                self.assertTrue(result["core"])
                self.assertTrue(result["long_run"])
        self.assertFalse(scope.select_scope(["Tools/core_longrun_lanes_notes.py"])["long_run"])

    def test_git_diff_tracks_deletions_renames_and_literal_filenames(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            def git(*args):
                return subprocess.run(["git", *args], cwd=root, check=True,
                                      capture_output=True, text=True).stdout.strip()
            git("init", "-q")
            git("config", "user.name", "CI test")
            git("config", "user.email", "ci@example.invalid")
            old = root / "web/src/render/social-event-layer.ts"
            old.parent.mkdir(parents=True)
            old.write_text("old")
            git("add", "."); git("commit", "-qm", "base")
            base = git("rev-parse", "HEAD")
            old.unlink()
            weird = "web/src/render/with space\n$(literal).ts"
            (root / weird).write_text("old")  # Exact-content rename, not just delete + unrelated add.
            git("add", "."); git("commit", "-qm", "rename")
            head = git("rev-parse", "HEAD")
            paths, full = scope.changed_paths({"pull_request": {"base": {"sha": base}, "head": {"sha": head}}},
                                              "pull_request", root)
            self.assertFalse(full)
            self.assertIn(weird, paths)
            self.assertIn("web/src/render/social-event-layer.ts", paths)
            self.assertTrue(scope.select_scope(paths)["web"])
            with self.assertRaises(subprocess.CalledProcessError):
                scope.changed_paths({"before": "missing", "after": head}, "push", root)


class RunnerTests(unittest.TestCase):
    def test_entrypoints_integrations_and_future_feature_tests_run_once(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            files = ("a/run.mjs", "b/run.mjs", "b/integration.mjs", "runtime-resilience/continuity.mjs", "cognitive-agent/shadow-ui.mjs",
                     "procedural-environment/lifecycle.mjs", "procedural-environment/grounding-wildlife.mjs")
            for name in files:
                file = root / name; file.parent.mkdir(parents=True, exist_ok=True); file.touch()
            entries = web.regression_entries(root)
            self.assertEqual(len(entries), len(files))
            self.assertEqual(set(entries), {root / p for p in files})

    def test_no_capture_mode_or_screen_dependent_steps_in_web_ci(self):
        self.assertFalse(hasattr(web, "capture_entries"))
        workflow = (ROOT / ".github/workflows/web-checks.yml").read_text()
        self.assertNotIn("screens:", workflow)
        self.assertNotIn("playwright install", workflow)
        self.assertNotIn("ci_web.py captures", workflow)
        self.assertNotIn("Capture affected scenes", workflow)
        self.assertNotIn("upload-artifact", workflow)
        self.assertIn("ci_web.py regressions", workflow)
        self.assertIn("npm run typecheck", workflow)
        self.assertIn("npm run build", workflow)

    def test_legacy_automatic_workflows_are_manual_diagnostics(self):
        names = ("web-runtime-resilience", "web-typecheck", "procedural-environment-check",
                 "facility-construction-check", "settlement-trade-check", "resident-lifecycle-check",
                 "social-events-check", "production-logistics-check", "environment-consequences-check",
                 "sleep-era-check", "character-assets-check", "earth-life-navigation", "earth-solar-web",
                 "globe-region-selection", "natural-earth-globe-preview", "resident-experience-readout")
        for name in names:
            source = (ROOT / ".github/workflows" / f"{name}.yml").read_text().split("jobs:")[0]
            self.assertIn("workflow_dispatch:", source)
            self.assertNotIn("pull_request:", source)
            self.assertNotIn("  push:", source)
        common = (ROOT / ".github/workflows/web-checks.yml").read_text()
        self.assertEqual(common.count("run: npm run typecheck"), 1)
        self.assertEqual(common.count("run: npm run build"), 1)

    def test_official_web_workflows_share_one_verified_install(self):
        web_checks = (ROOT / ".github/workflows/web-checks.yml").read_text()
        pages_preview = (ROOT / ".github/workflows/web-preview-pages.yml").read_text()
        helper = (ROOT / "web/scripts/install-ci-dependencies.sh").read_text()
        install = "run: bash scripts/install-ci-dependencies.sh"
        for workflow in (web_checks, pages_preview):
            self.assertEqual(workflow.count(install), 1)
            self.assertNotIn("run: npm install", workflow)
        self.assertTrue((ROOT / "web/package-lock.json").is_file())
        self.assertEqual(helper.count("npm ci "), 1)
        self.assertNotIn("npm install ", helper)
        self.assertIn("npm ci --ignore-scripts --no-audit --no-fund --include=optional", helper)
        self.assertIn("set -euo pipefail", helper)
        self.assertIn("rollup.optionalDependencies[platform]", helper)
        self.assertIn("assert.equal(platformRequire(platform + '/package.json').version, expected,", helper)
        self.assertIn("platformRequire(platform);", helper)


if __name__ == "__main__":
    unittest.main()
