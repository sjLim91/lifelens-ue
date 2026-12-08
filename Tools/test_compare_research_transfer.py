import copy
import unittest

from compare_research_transfer import evaluate


def fixture():
    def row(seed, arm, outcome):
        return {"seed": seed, "arm": arm, "outcome": outcome,
                "startSha256": "a" * 64, "problemKey": "carry/plant",
                "budget": dict.fromkeys(("minutes", "rawUnits", "energyMilli", "computeSteps"), 20),
                "cost": dict.fromkeys(("minutes", "rawUnits", "energyMilli", "computeSteps"), 3),
                "evidenceRef": "synthetic/not-runtime-evidence",
                "solutionFamily": "carry:bound-container"}
    return {"developmentSeeds": [1], "evaluationSeeds": [2, 3, 4], "receipts": [
        row(2, "baseline", "failed"), row(2, "transfer", "solved"),
        row(3, "baseline", "solved"), row(3, "transfer", "solved"),
        row(4, "baseline", "not_observed"), row(4, "transfer", "solved")]}


class ComparisonTest(unittest.TestCase):
    def test_separate_unobserved_and_dedup(self):
        data = fixture()
        data["receipts"][3]["cost"]["minutes"] = 2
        out = evaluate(data)
        self.assertEqual(out["pairedTransfer"], {"win": 1, "loss": 0, "tie": 1, "unobserved": 1})
        self.assertEqual(out["jointSuccessCount"], 1)
        self.assertEqual(out["jointSuccessTransferMinusBaseline"]["minutes"], -1)
        self.assertEqual(len(out["deduplicatedSolvedFamilies"]["transfer"]), 1)

    def test_invalid_inputs(self):
        for mutate in (lambda d: d["developmentSeeds"].append(2),
                       lambda d: d["receipts"].pop(),
                       lambda d: d["receipts"].append(copy.deepcopy(d["receipts"][0])),
                       lambda d: d["receipts"][1].update(problemKey="unpaired"),
                       lambda d: d["receipts"][1]["cost"].update(minutes=21),
                       lambda d: d["receipts"][1].update(evidenceRef="")):
            with self.subTest(mutate=mutate):
                data = fixture()
                mutate(data)
                with self.assertRaises(ValueError):
                    evaluate(data)


if __name__ == "__main__":
    unittest.main()
