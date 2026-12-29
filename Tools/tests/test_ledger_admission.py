"""Admission regressions against the repository's canonical table."""
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "Tools"))
import validate_ledger_admission as gate

LEDGER = (ROOT / "docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md").read_text(encoding="utf-8")


class AdmissionRegression(unittest.TestCase):
    def test_verification_only(self):
        gate.validate(LEDGER, "dot/check", "", ["Source/LifeLensCore/tests/test_x.cpp"])

    def test_workflow_is_not_docs(self):
        with self.assertRaises(ValueError):
            gate.validate(LEDGER, "dot/check", "", [".github/workflows/web-wasm.yml"])

    def test_unowned_product(self):
        with self.assertRaises(ValueError):
            gate.validate(LEDGER, "audit/ledger-admission-ci-20261228",
                          "Ledger-ID: C14", ["web/src/app.ts"])
