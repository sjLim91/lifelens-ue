"""M0-05: guard masterplan completion evidence against optimistic bookkeeping."""
import unittest
from pathlib import Path
from Tools.validate_masterplan_tracking import effort_plan, verify_masterplan_ledger, verify_unified_ledger, verify_system_coverage

PLAN = """| 단위 | 개발 산출물 | 완료 판정 |
| M0-01 | Real trade | Live results |
| M1-01 | Perception | Real facts |
"""
GOOD = """- 완료: **1/2** (M0-01).
- 검증 완료·병합 검토: **0**.
- 진행: **1**.
- 미완 또는 미검증: **0**.

| 완료 | 단위 | 계획에 정의된 작업 | 상태 | 근거 / 후속 |
| [x] | **M0-01** | Real trade | ✅ 완료 | [PR](https://github.com/sjLim91/lifelens-ue/pull/816) main e6061967 |
| [ ] | **M1-01** | Perception | 🚧 진행 | Core test still pending |
"""


class TestMasterplanTracking(unittest.TestCase):
    def test_valid_partial_implementation(self):
        self.assertEqual(verify_masterplan_ledger(PLAN, GOOD),
                         dict(complete=1, review=0, in_progress=1,
                              unfinished=0, total=2))

    def test_unknown_or_duplicate_unit_rejected(self):
        with self.assertRaisesRegex(ValueError, "duplicate tracked"):
            verify_masterplan_ledger(PLAN, GOOD + GOOD.splitlines()[-1] + "\n")
        with self.assertRaisesRegex(ValueError, "drift"):
            verify_masterplan_ledger(PLAN, GOOD.replace("M1-01", "M9-99"))

    def test_false_checked_completion_rejected(self):
        with self.assertRaisesRegex(ValueError, "checkbox"):
            verify_masterplan_ledger(PLAN, GOOD.replace("[ ] | **M1-01**", "[x] | **M1-01**"))
        with self.assertRaisesRegex(ValueError, "main/PR"):
            verify_masterplan_ledger(PLAN, GOOD.replace(
                "[PR](https://github.com/sjLim91/lifelens-ue/pull/816) main e6061967",
                "local tests passed"))

    def test_stale_aggregates_rejected(self):
        with self.assertRaisesRegex(ValueError, "summary mismatch"):
            verify_masterplan_ledger(PLAN, GOOD.replace("- 진행: **1**", "- 진행: **2**"))
        with self.assertRaisesRegex(ValueError, "summary mismatch"):
            verify_masterplan_ledger(PLAN, GOOD.replace("**1/2**", "**2/2**"))

    def test_empty_and_duplicate_plan_rejected(self):
        with self.assertRaisesRegex(ValueError, "empty or duplicated"):
            verify_masterplan_ledger("", GOOD)
        with self.assertRaisesRegex(ValueError, "empty or duplicated"):
            verify_masterplan_ledger(PLAN + "| M0-01 | Duplicate | No |\n", GOOD)

 
class TestUnifiedLedger(unittest.TestCase):
    def setUp(self):
        root = Path(__file__).resolve().parents[2]
        self.doc = (root / "docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md").read_text(encoding="utf-8")

    def test_unified_current_register(self):
        result = verify_unified_ledger(self.doc)
        self.assertEqual(result["research_graphics"], 19)
        self.assertGreaterEqual(result["checkpoints"], 44)

    def test_duplicate_and_missing_research_row_rejected(self):
        row = next(line for line in self.doc.splitlines() if line.startswith("| **R1** |"))
        with self.assertRaisesRegex(ValueError, "duplicate unified"):
            verify_unified_ledger(self.doc.replace(row, row + "\n" + row, 1))
        with self.assertRaisesRegex(ValueError, "unified units missing"):
            verify_unified_ledger(self.doc.replace(row, "", 1))

    def test_effort_and_dependencies(self):
        targets, order = effort_plan(self.doc)
        self.assertEqual(targets, dict(A=40, B=34, C=20, D=6))
        self.assertEqual(sum(targets.values()), 100)
        seen = set()
        for unit, tier, reach, parents in order:
            self.assertTrue(set(parents) <= seen)
            self.assertNotIn(unit, seen)
            seen.add(unit)
        self.assertNotIn("E16", seen)
        self.assertNotIn("K01", seen)

    def test_wrong_distribution_rejected(self):
        with self.assertRaisesRegex(ValueError, "unified effort distribution"):
            verify_unified_ledger(self.doc.replace("(40%)", "(30%)", 1))


class TestSystemCoverage(unittest.TestCase):
    def setUp(self):
        self.doc = (Path(__file__).resolve().parents[2] / "docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md").read_text(encoding="utf-8")

    def test_all_units_classified(self):
        result = verify_system_coverage(self.doc)
        self.assertGreaterEqual(result["classified_units"], 149)
        self.assertGreaterEqual(result["precision_units"], 30)

    def test_duplicate_and_missing_ownership(self):
        row = next(line for line in self.doc.splitlines() if line.startswith("| AS1 |"))
        with self.assertRaisesRegex(ValueError, "duplicate system"):
            verify_system_coverage(self.doc.replace(row, row + "\n" + row, 1))
        with self.assertRaisesRegex(ValueError, "system coverage mismatch"):
            verify_system_coverage(self.doc.replace(row, "", 1))

    def test_unknown_dependency_and_cycle(self):
        row = next(line for line in self.doc.splitlines() if line.startswith("| **A-05** |"))
        prefix = row.rsplit("|", 2)[0]
        with self.assertRaisesRegex(ValueError, "missing, self or duplicate"):
            verify_system_coverage(self.doc.replace(row, prefix + "| A-99 |", 1))
        row2 = next(line for line in self.doc.splitlines() if line.startswith("| **A-06** |"))
        broken = self.doc.replace(row, prefix + "| A-06 |", 1).replace(row2, row2.rsplit("|", 2)[0] + "| A-05 |", 1)
        with self.assertRaisesRegex(ValueError, "dependency cycle"):
            verify_system_coverage(broken)


if __name__ == "__main__":
    unittest.main()
