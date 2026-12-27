"""Regression checks for the main-delivery/acceptance split."""
import contextlib
import hashlib
import io
import json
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
            add("web/src/base", "baseline (#10)")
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
                owners = {14: "D17", 16: "D17"}
                index = ({"D17"}, owners, set())
                self.assertEqual([], tracker.report_changes(index, rows)[2])
                # Baseline, side branch, docs, tools and absent PRs cannot fill the gap.
                for pr in (10, 11, 12, 13, 15, 9999):
                    with self.subTest(pr=pr), self.assertRaisesRegex(ValueError, "unverified product refs"):
                        tracker.report_changes(({"D17"}, {14: "D17", pr: "D17"}, set()), rows)
                with self.assertRaisesRegex(ValueError, "unverified product refs"):
                    tracker.report_changes(index, tracker.main_history(root, "HEAD^"))
                add("web/src/c", "duplicate (#16)")
                with self.assertRaisesRegex(ValueError, "repeated product PR 16"):
                    tracker.report_changes(index, tracker.main_history(root, "HEAD"))


class AcceptanceReportTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = (ROOT / tracker.LEDGER).read_bytes()
        cls.ledger = cls.data.decode("utf-8")
        cls.fixture = "\n".join(
            tracker.DECLARATION.sub(".", line[:-2]) + " |"
            if line.endswith(" |") and "전체 인수 근거" in line else line
            for line in cls.ledger.splitlines())
        cls.plan = (ROOT / "docs/AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md").read_text(encoding="utf-8")
        cls.spec = (ROOT / tracker.REVIEW).read_text(encoding="utf-8")

    def snapshot(self, ledger):
        return tracker._snapshot(ledger.encode("utf-8"), self.plan, self.spec)

    @staticmethod
    def append(ledger, unit, text):
        row = next(line for line in ledger.splitlines() if line.startswith(f"| {unit} |"))
        return ledger.replace(row, row[:-2].rstrip(".") + ". " + text + " |", 1)

    @staticmethod
    def declaration(number):
        return f"[전체 인수 근거]({tracker.REPO}/issues/1179#issuecomment-{number})"

    def test_real_report_cli_and_traceability(self):
        result = subprocess.check_output([sys.executable, tracker.__file__, "--acceptance-report"])
        report = json.loads(result)
        self.assertIsNone(report["main_sha"])
        self.assertIsNone(report["comparison"])
        self.assertIsNone(report["final_acceptance_percent"])
        self.assertEqual(hashlib.sha256(self.data).hexdigest(), report["ledger_sha256"])
        active, owners, declared = tracker.design_index(self.ledger)
        self.assertEqual(127, len(report["units"]))
        self.assertEqual(active, report["units"].keys())
        self.assertEqual(24, len(report["excluded"]["deferred"]))
        self.assertEqual(["K01"], report["excluded"]["baseline"])
        self.assertTrue(active.isdisjoint(report["excluded"]["deferred"] + ["K01"]))
        self.assertEqual(len(owners), report["indexed_product_pr_count"])
        self.assertEqual(len(declared), report["declaration_count"])
        self.assertEqual(172, report["coverage"]["classified_units"])
        self.assertEqual(27, report["coverage"]["systems"])
        lines = self.ledger.splitlines()
        for unit, row in report["units"].items():
            source = lines[row["source_line"] - 1]
            self.assertTrue(source.startswith(f"| {unit} |"))
            self.assertIn(row["criterion"], source)
            self.assertTrue(row["references"])
            for link in row["references"]:
                self.assertIn(link["href"], source)
            self.assertEqual("unknown", row["independent_acceptance"])
            self.assertEqual(sorted(n for n, u in owners.items() if u == unit), row["primary_prs"])

    def test_only_standalone_declarations_count(self):
        extra = f"부분 성공 병합 배포 [인수]({tracker.PR_BASE}1605) [공식 CI]({tracker.REPO}/actions/runs/42)."
        ledger = self.append(self.fixture, "C14", extra)
        ledger += "\n이전 M11-08 및 부모 C-07 " + self.declaration(42)
        before = self.snapshot(ledger)
        self.assertIsNone(before["units"]["C14"]["full_scope_declaration"])
        self.assertEqual(0, before["declaration_count"])
        self.assertIn("actions", {x["kind"] for x in before["units"]["C14"]["references"]})
        after = self.snapshot(self.append(ledger, "C14", self.declaration(43)))
        self.assertEqual(before["declaration_count"] + 1, after["declaration_count"])
        row = after["units"]["C14"]
        self.assertTrue(row["full_scope_declaration"].endswith("#issuecomment-43"))
        self.assertEqual(["C-07", "M11-08"], row["official_ids"])
        self.assertEqual("unknown", row["independent_acceptance"])
        self.assertEqual("unknown", row["deployment"])
        self.assertEqual(127, after["independent_acceptance_unknown"])
        self.assertIsNone(after["final_acceptance_percent"])

    def test_ambiguous_or_excluded_declarations_fail(self):
        marker = self.declaration(42)
        for text in ("전체 인수 취소. " + marker, "전체 인수 근거", marker + " 취소", "부분 " + marker, "!" + marker,
                     "`" + marker + "`", marker + " " + self.declaration(43),
                     marker.replace("sjLim91", "other"), marker.replace("#issuecomment-42", ""),
                     marker.replace("issues/1179#issuecomment-42", "pull/1605"),
                     marker.replace("issues/1179#issuecomment-42", "actions/runs/123")):
            with self.subTest(text=text), self.assertRaises(ValueError):
                tracker.design_index(self.append(self.ledger, "C14", text))
        for unit in ("K01", "E16"):
            with self.assertRaisesRegex(ValueError, "non-active"):
                tracker.design_index(self.append(self.ledger, unit, marker))
        one = self.append(self.fixture, "K02", marker)
        with self.assertRaisesRegex(ValueError, "duplicate acceptance"):
            tracker.design_index(self.append(one, "C14", marker.replace("issues/", "pull/")))

    def test_previous_add_remove_and_relink(self):
        before = self.snapshot(self.append(self.fixture, "C14", self.declaration(1)))
        after = self.snapshot(self.append(self.append(self.fixture, "K02", self.declaration(2)),
                                          "K03", self.declaration(3)))
        delta = tracker._compare(before, after)
        self.assertEqual(["K02", "K03"], delta["added"])
        self.assertEqual(["C14"], delta["removed"])
        self.assertEqual(before["ledger_sha256"], delta["previous_ledger_sha256"])
        self.assertAlmostEqual(100 / 127, delta["declaration_delta_pp"])
        self.assertAlmostEqual(-100 / 127, tracker._compare(after, before)["declaration_delta_pp"])
        revised = self.snapshot(self.append(self.fixture, "C14", self.declaration(4)))
        self.assertEqual(["C14"], tracker._compare(before, revised)["changed_citations"])
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "previous.md"
            path.write_bytes(self.fixture.encode())
            self.assertEqual(0, tracker.acceptance_report(ROOT, path)["comparison"]["previous_declaration_percent"])

    def test_invalid_inputs_and_equal_size_cohort_drift(self):
        row = next(line for line in self.ledger.splitlines() if line.startswith("| C14 |"))
        for bad in (self.ledger.replace(row, ""), self.ledger.replace(row, row + "\n" + row),
                    self.ledger.replace(row, row[:-1]), self.ledger.replace("#L829)", "#L828)"),
                    self.ledger + "\n- MAIN K02 1602", self.ledger + "\n- MAIN K02 abc"):
            with self.assertRaises(ValueError):
                self.snapshot(bad)
        # Same 127 IDs and class totals, different approved scope per ID.
        changed = self.ledger.replace("| C14 | C-07, M11-08 | 검증·계측 |", "| C14 | C-07, M11-08 | 보강 |")
        changed = changed.replace("| C13 | C-07, M11-08 | 보강 |", "| C13 | C-07, M11-08 | 검증·계측 |")
        with self.assertRaisesRegex(ValueError, "design scope mismatch"):
            self.snapshot(self.ledger.replace("단일 세부 인수·증거·진척·회귀 집계", "다른 인수 조건", 1))
        with self.assertRaisesRegex(ValueError, "different design cohort"):
            tracker._compare(self.snapshot(changed), self.snapshot(self.ledger))
        result = subprocess.run([sys.executable, tracker.__file__, "--acceptance-report",
                                 "--previous-ledger", tracker.__file__], capture_output=True)
        self.assertNotEqual(0, result.returncode)
        self.assertFalse(result.stdout)
        self.assertIn(b"design table", result.stderr)

    def test_main_requires_exact_ref_and_matching_bytes(self):
        sha = "a" * 40
        response = f"{sha}\trefs/heads/main\n".encode()
        with patch("subprocess.check_output", side_effect=[response, self.data]):
            report = tracker.acceptance_report(ROOT, check_main=True)
            self.assertEqual(sha, report["main_sha"])
            self.assertIn(f"/blob/{sha}/", report["units"]["C14"]["source_url"])
        for replies in ([b"short\trefs/heads/main\n"], [response, self.data + b" "]):
            with patch("subprocess.check_output", side_effect=replies), self.assertRaises(ValueError):
                tracker._checked_main(ROOT, self.data)


if __name__ == "__main__":
    unittest.main()
