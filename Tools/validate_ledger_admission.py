"""Validate new product PR admission against the base branch's canonical ledger."""
import json
import re
import sys
from pathlib import Path
from validate_masterplan_tracking import design_rows, design_index

def validate(ledger, branch, body, paths):
    if not any(p.startswith(("Source/", "web/", "Clients/")) for p in paths):
        return
    active, _, accepted = design_index(ledger)
    rows = {u: scope for _, u, _, _, _, scope in design_rows(ledger)}
    matches = re.findall(r"(?m)^Ledger-ID: ([KPLEISCD]\d\d)\s*$", body or "")
    if len(matches) != 1 or matches[0] not in active - accepted:
        raise ValueError("Exactly one active, unaccepted Ledger-ID is required")
    unit = matches[0]
    if not re.fullmatch(r"[A-Za-z0-9._/-]+", branch):
        raise ValueError("Invalid branch")
    pattern = r"\[배정: " + re.escape(branch) + r"\]\(https://github\.com/sjLim91/lifelens-ue/issues/1179#issuecomment-[1-9][0-9]*\)"
    if len(re.findall(pattern, rows[unit])) != 1:
        raise ValueError("Branch must be registered in its canonical base ledger row")
    if sum(len(re.findall(pattern, scope)) for scope in rows.values()) != 1:
        raise ValueError("Branch has duplicate primary assignment")

if __name__ == "__main__":
    ledger, event, paths = map(Path, sys.argv[1:])
    pr = json.loads(event.read_text())["pull_request"]
    validate(ledger.read_text(encoding="utf-8"), pr["head"]["ref"], pr.get("body"), paths.read_text().splitlines())
