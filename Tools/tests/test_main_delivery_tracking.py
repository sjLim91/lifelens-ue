"""Regression checks for the main-delivery/acceptance split."""
import contextlib
import io
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "Tools"))
import validate_masterplan_tracking as tracker


class DeliveryTest(unittest.TestCase):
    def test_ledger(self):
        ledger = (ROOT / "docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md").read_text(encoding="utf-8")
        active, owners, accepted = tracker.design_index(ledger)
        self.assertEqual(127, len(active))
        self.assertEqual("D17", owners[1602])
        self.assertTrue(accepted <= active)
        for extra in ("- MAIN D17 1602", "- MAIN K01 9999", "- MAIN E16 9999"):
            with self.assertRaises(ValueError):
                tracker.design_index(ledger + "\n" + extra)

    def test_review_requires_evidence(self):
        ledger = (ROOT / "docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md").read_text(encoding="utf-8")
        spec = (ROOT / "docs/rearchitecture/LifeLens_rearchitecture_2026-12-10_final_review.md").read_text(encoding="utf-8")
        active = tracker.design_index(ledger)[0]
        counts = tracker.verify_review(ledger, spec, active)
        self.assertEqual(sum(counts.values()), 127)
        for marker in ("12/25 대조 · 일부 확인", "12/25 대조 · 조건 불일치", "final_review.md#L674)"):
            with self.assertRaises(ValueError):
                tracker.verify_review(ledger.replace(marker, "", 1), spec, active)

    def test_real_first_parent(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)

            def git(*args):
                return subprocess.check_output(["git", "-c", "user.name=Test", "-c",
                    "user.email=test@example.invalid", *args], cwd=root, text=True).strip()

            def add(path, subject):
                (root / path).parent.mkdir(parents=True, exist_ok=True)
                (root / path).write_text("1", encoding="utf-8")
                git("add", path)
                git("commit", "-qm", subject)

            git("init", "-q", "-b", "main")
            add("docs/base", "baseline")
            base = git("rev-parse", "HEAD")
            git("checkout", "-qb", "candidate")
            add("web/src/a", "old candidate (#11)")
            add("Source/LifeLensCore/src/b", "old candidate (#12)")
            git("checkout", "-q", "main")
            add("tasks/log", "docs (#13)")
            git("merge", "--no-ff", "-qm", "Merge pull request #14 from test", "candidate")
            add("Tools/check", "audit (#15)")
            add("web/public/b", "new (#16)")
            with patch.object(tracker, "BASE", base), contextlib.redirect_stdout(io.StringIO()):
                rows = list(tracker.main_history(root, "HEAD"))
                counts, primary, pending = tracker.report_changes(({"D17"}, {14: "D17"}, set()), rows)
                self.assertEqual(dict(counts), {"docs": 1, "both": 1, "other": 1, "web": 1})
                self.assertEqual(dict(primary), {"D17": 1})
                self.assertEqual([p[1] for p in pending], ["new (#16)"])
                with self.assertRaises(ValueError):
                    tracker.report_changes(({"D17"}, {13: "D17"}, set()), rows)


if __name__ == "__main__":
    unittest.main()
