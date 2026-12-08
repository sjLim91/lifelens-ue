#!/usr/bin/env python3
"""Summarize paired LifeLens research receipts; never runs or modifies Core.

Input JSON: {"developmentSeeds":[...], "evaluationSeeds":[...], "receipts":[...]}.
Every evaluation seed has two receipts, one per arm. A receipt's start hash
represents the untouched common save *before* the controlled skill toggle.
Solution families must be assigned upstream by physical function and causal
mechanism, not arbitrary design IDs or recipe names.
"""
import argparse
import json
import re

ARMS = ("baseline", "transfer")
OUTCOMES = ("solved", "failed", "not_observed")
COSTS = ("minutes", "rawUnits", "energyMilli", "computeSteps")
DIGEST = re.compile(r"[0-9a-f]{64}\Z")


def check(condition, error):
    if not condition:
        raise ValueError(error)


def natural_int(value):
    return type(value) is int and value >= 0


def evaluate(data):
    dev, held = data["developmentSeeds"], data["evaluationSeeds"]
    for suite in (dev, held):
        check(isinstance(suite, list) and suite
              and all(natural_int(seed) and seed > 0 for seed in suite),
              "seed suites must be nonempty lists of positive integers")
        check(len(suite) == len(set(suite)), "duplicate seeds")
    check(not set(dev) & set(held), "evaluation seed leaked into development")
    by_pair = {}
    for record in data["receipts"]:
        seed, arm, outcome = record["seed"], record["arm"], record["outcome"]
        check(type(seed) is int and seed in held, "not a held-out seed")
        check(arm in ARMS and outcome in OUTCOMES, "invalid arm or outcome")
        check((seed, arm) not in by_pair, "duplicate receipt")
        check(isinstance(record["startSha256"], str)
              and DIGEST.fullmatch(record["startSha256"]), "missing start hash")
        check(isinstance(record["problemKey"], str) and record["problemKey"].strip(),
              "missing problem key")
        costs, limits = record["cost"], record["budget"]
        check(all(natural_int(costs[key]) and natural_int(limits[key])
                  and costs[key] <= limits[key] for key in COSTS),
              "invalid cost or exceeded preregistered budget")
        if outcome == "solved":
            check(isinstance(record["solutionFamily"], str) and record["solutionFamily"].strip(),
                  "solved result requires a causal solution family")
        if outcome != "not_observed":
            check(isinstance(record["evidenceRef"], str) and record["evidenceRef"].strip(),
                  "observed result requires evidence reference")
        by_pair[seed, arm] = record
    summary = {arm: dict.fromkeys(OUTCOMES, 0) for arm in ARMS}
    families = {arm: set() for arm in ARMS}
    paired = {"win": 0, "loss": 0, "tie": 0, "unobserved": 0}
    costs_on_joint_success = dict.fromkeys(COSTS, 0)
    for seed in held:
        check(all((seed, arm) in by_pair for arm in ARMS),
              f"missing evaluation arm: {seed}")
        a, b = (by_pair[seed, arm] for arm in ARMS)
        check(all(a[key] == b[key] for key in ("startSha256", "problemKey", "budget")),
              f"incomparable paired inputs: {seed}")
        for row in (a, b):
            summary[row["arm"]][row["outcome"]] += 1
            if row["outcome"] == "solved":
                families[row["arm"]].add(row["solutionFamily"])
        x, y = a["outcome"], b["outcome"]
        if "not_observed" in (x, y):
            paired["unobserved"] += 1
        elif x == y:
            paired["tie"] += 1
            if x == "solved":
                for key in COSTS:
                    costs_on_joint_success[key] += b["cost"][key] - a["cost"][key]
        else:
            paired["win" if y == "solved" else "loss"] += 1
    return {"heldOutSeeds": len(held), "armOutcomes": summary,
            "deduplicatedSolvedFamilies": {k: sorted(v) for k, v in families.items()},
            "pairedTransfer": paired, "jointSuccessTransferMinusBaseline": costs_on_joint_success,
            "jointSuccessCount": sum(by_pair[s, "baseline"]["outcome"] ==
                                     by_pair[s, "transfer"]["outcome"] == "solved" for s in held)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("receipts")
    args = parser.parse_args()
    try:
        with open(args.receipts, encoding="utf-8") as file:
            result = evaluate(json.load(file))
    except (OSError, ValueError, KeyError, TypeError) as exc:
        parser.error(f"invalid input: {exc}")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
