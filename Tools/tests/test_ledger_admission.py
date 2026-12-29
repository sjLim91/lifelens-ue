"""Admission regressions against the repository's canonical table."""
from pathlib import Path
from unittest.mock import patch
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


# Use real #1765 paths on a copy of the canonical row. No write to the ledger.
BRANCH = "dot/s03-observer-inventory-total-overflow"
CORE = "Source/LifeLensCore/include/lifelens/CivilizationObserverReadModel.h"
TEST = "Source/LifeLensCore/tests/test_civilization_observer_read_model.cpp"
BODY = "Ledger-ID: S03"
LINK = f"{gate.ISSUE}#issuecomment-8175210982"
MARKER = f"[배정: {BRANCH}]({LINK}) 소유: `{CORE}`, `{TEST}`."
ROW = next(line for line in LEDGER.splitlines() if line.startswith("| S03 |"))
REGISTERED = LEDGER.replace(ROW, ROW[:-1] + MARKER + " |")
REGISTRATION = ("S03", 8175210982, [CORE, TEST])


class Policy(unittest.TestCase):
    def test_registered(self):
        self.assertEqual(gate.validate(REGISTERED, BRANCH, BODY + "\r\nEvidence", [CORE, TEST]),
                         REGISTRATION)

    def test_canonical_coverage(self):
        for path in (CORE, "Source/LifeLensCore/src/a.md", "web/src/test/a", "web/public/a",
                     "Clients/Web/app.js", "Source/LifeLensCore/wasm/a.cpp", "web/package.json",
                     "web/index.html", "Tools/build_web_client.py", "web/scripts/ci.sh",
                     "Source/LifeLensCore/CMakeLists.txt", ".github/workflows/web-checks.yml",
                     "web/backend/server.js", "unexpected/file"):
            with self.subTest(path=path), self.assertRaises(ValueError):
                gate.validate(LEDGER, BRANCH, "", [path])

    def test_docs_and_tests(self):
        self.assertIsNone(gate.validate(LEDGER, BRANCH, None, [
            gate.LEDGER, "tasks/WORK_STATE.md", "web/tests/run.mjs", TEST,
            "Tools/tests/test_x.py", "Tools/audit_x.py", "README.md"]))

    def test_metadata_errors(self):
        for body in (None, "", "ledger-id: S03", "Ledger-ID: S03 P01", "Ledger-ID: S03 ",
                     "Ledger-ID: S-03", "Ledger-ID: K01", "Ledger-ID: E16", "Ledger-ID: K02",
                     BODY + "\n" + BODY, BODY + "\nLedger-ID: P01", BODY + "\nledger-id: x",
                     "<!--\n" + BODY + "\n-->", "```\n" + BODY + "\n```",
                     BODY + "\n Ledger-ID: S03", "> " + BODY, "Ledger-ID: Z99"):
            with self.subTest(body=body), self.assertRaises(ValueError):
                gate.validate(REGISTERED, BRANCH, body, [CORE])

    def test_held_baseline_and_accepted_even_with_marker(self):
        for unit in ("E16", "K01"):
            row = next(line for line in LEDGER.splitlines() if line.startswith(f"| {unit} |"))
            with self.subTest(unit=unit), self.assertRaises(ValueError):
                gate.validate(LEDGER.replace(row, row[:-1] + MARKER + " |"),
                              BRANCH, "Ledger-ID: " + unit, [CORE])
        prefix = "|".join(ROW.split("|")[:5])
        accepted = LEDGER.replace(ROW, f"{prefix}| {MARKER} [전체 인수 근거]({gate.ISSUE}#issuecomment-123) |")
        self.assertIn("S03", gate.design_index(accepted)[2])
        with self.assertRaises(ValueError):
            gate.validate(accepted, BRANCH, BODY, [CORE])

    def test_registration_errors(self):
        for ledger in (LEDGER, LEDGER + MARKER, REGISTERED.replace(MARKER, MARKER * 2),
                       REGISTERED.replace(LINK, LINK.replace("1179#", "1180#")),
                       REGISTERED.replace(LINK, LINK + "?x"),
                       REGISTERED.replace(LINK, LINK.replace("github.com", "github.com.example")),
                       REGISTERED.replace(MARKER, MARKER.replace(CORE, "Source/*")),
                       REGISTERED.replace(MARKER, MARKER.replace(CORE, TEST)),
                       REGISTERED.replace(MARKER, MARKER.replace(TEST, "../docs/file")),
                       REGISTERED.replace(MARKER, MARKER.replace(BRANCH, BRANCH + "-next")),
                       REGISTERED.replace(MARKER, MARKER + " " + MARKER.replace(BRANCH, "other")),
                       REGISTERED.replace(MARKER, MARKER.split(" 소유:")[0]),
                       REGISTERED.replace("| K02 |", "| K01 |", 1)):
            with self.subTest(case=ledger.find(MARKER)), self.assertRaises(ValueError):
                gate.validate(ledger, BRANCH, BODY, [CORE])
        row = next(line for line in LEDGER.splitlines() if line.startswith("| K02 |"))
        with self.assertRaises(ValueError):
            gate.validate(REGISTERED.replace(row, row[:-1] + MARKER + " |"), BRANCH, BODY, [CORE])

    def test_scope_and_sources(self):
        for path in (*gate.CONTROL, gate.LEDGER, "web/src/a.ts", "Tools/tests/unowned.py"):
            with self.subTest(path=path), self.assertRaises(ValueError):
                gate.validate(REGISTERED, BRANCH, BODY, [CORE, path])

    def test_invalid_paths(self):
        for paths in ([], [""], ["/web/src/a"], ["docs/../web/src/a"], ["docs//a"],
                      ["docs/a\nb"], ["docs/a\0"], ["docs/./a"], ["docs/a\\b"]):
            with self.subTest(paths=paths), self.assertRaises(ValueError):
                gate.validate(LEDGER, BRANCH, "", paths)


class LiveContract(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch("builtins.print"))
        self.base, self.head = "1" * 40, "2" * 40
        repo = {"full_name": gate.REPO, "id": gate.REPO_ID}
        self.pr = dict(number=9001, state="open", body=BODY, created_at="2035-01-01T00:00:00Z",
                       base=dict(sha=self.base, ref="main", repo=repo.copy()),
                       head=dict(sha=self.head, ref=BRANCH, repo=repo.copy()))
        self.comment = dict(id=8175210982, issue_url="https://api.github.com" + gate.API + "/issues/1179",
                            user=dict(id=gate.OWNER_ID), html_url=LINK, created_at="2026-12-29T05:00:00Z",
                            body=f"{BODY}\nLedger-Branch: {BRANCH}\nLedger-Files: {CORE}, {TEST}")
        self.pulls = [self.pr]
        self.ledger = REGISTERED
        self.diff = {CORE: ("100644", "3" * 40)}
        self.main, self.ref, self.fetched = self.base, self.head, self.head
        self.enterContext(patch.object(gate, "api", side_effect=self.api))
        self.enterContext(patch.object(gate, "git", side_effect=self.git))
        self.enterContext(patch.object(gate, "changes", return_value=self.diff))

    def git(self, *args):
        if args == ("rev-parse", "HEAD"):
            return self.base.encode()
        if args == ("rev-parse", "FETCH_HEAD"):
            return self.fetched.encode()
        if args == ("show", self.base + ":" + gate.LEDGER):
            return self.ledger.encode()
        if args[0] == "fetch":
            self.assertEqual(args[-1], "refs/pull/9001/head")
            return b""
        if args == ("merge-base", "--is-ancestor", self.base, self.base):
            return b""
        self.fail(args)

    def api(self, path):
        if path.startswith("/pulls?"):
            self.assertIn("state=all", path)
            return self.pulls
        return {"/branches/main": {"commit": {"sha": self.main}},
                "/git/ref/heads/" + self.pr["head"]["ref"]: {"object": {"sha": self.ref}},
                "/pulls/9001": self.pr, "/issues/comments/8175210982": self.comment}[path]

    def run_check(self):
        import copy
        gate.check(dict(number=9001, pull_request=copy.deepcopy(self.pr)))

    def test_new_product_after_cutover(self):
        self.run_check()
        gate.changes.assert_called_once_with(self.base, self.head)

    def test_docs_only_live(self):
        self.diff.clear()
        self.diff[gate.LEDGER] = ("100644", "4" * 40)
        self.pr["body"] = None
        self.run_check()

    def test_recheck_after_lookup(self):
        def moved(path):
            result = self.api(path)
            if path.startswith("/issues/comments/"):
                self.main = "5" * 40
            return result

        gate.api.side_effect = moved
        with self.assertRaisesRegex(ValueError, "Stale"):
            self.run_check()

    def test_no_date_exemption(self):
        self.pr.update(created_at="2020-01-01T00:00:00Z", body=None)
        with self.assertRaises(ValueError):
            self.run_check()

    def test_head_cannot_register_itself(self):
        self.ledger = LEDGER
        with self.assertRaises(ValueError):
            self.run_check()

    def test_other_repo_or_branch(self):
        for key, value in (("ref", "other"), ("ref", "../escape"), ("sha", "bad"),
                           ("repo", dict(id=gate.REPO_ID, full_name="fork/lifelens-ue")),
                           ("repo", dict(id=0, full_name=gate.REPO))):
            with self.subTest(key=key), patch.dict(self.pr["head"], {key: value}), self.assertRaises(ValueError):
                self.run_check()

    def test_reused_branch(self):
        self.pulls.append(dict(number=9000))
        with self.assertRaises(ValueError):
            self.run_check()

    def test_forged_comment(self):
        for key, value in (("user", {"id": 1}), ("html_url", LINK + "0"), ("id", 1),
                           ("issue_url", "other"), ("created_at", "2036-01-01T00:00:00Z"),
                           ("body", self.comment["body"].replace(CORE, "web/src/x")),
                           ("body", self.comment["body"].replace(BRANCH, "other")),
                           ("body", self.comment["body"].replace("S03", "S04"))):
            with self.subTest(key=key), patch.dict(self.comment, {key: value}), self.assertRaises(ValueError):
                self.run_check()

    def test_stale_or_moved(self):
        for attr in ("main", "ref", "fetched"):
            with self.subTest(attr=attr), patch.object(self, attr, "4" * 40), self.assertRaises(ValueError):
                self.run_check()
        gate.api.side_effect = lambda path: {}
        with self.assertRaises(KeyError):
            self.run_check()

    def test_failed_lookup(self):
        gate.api.side_effect = OSError("offline")
        with self.assertRaises(OSError):
            self.run_check()


class GitBoundary(unittest.TestCase):
    def test_rename_delete_and_transition(self):
        import contextlib
        import subprocess
        import tempfile

        with tempfile.TemporaryDirectory() as directory:
            def git(*args):
                return subprocess.check_output(["git", "-c", "user.name=Test", "-c",
                                                "user.email=test@example.invalid", *args], cwd=directory)

            def commit():
                git("add", "-A")
                git("commit", "-qm", "test")
                return git("rev-parse", "HEAD").decode().strip()

            git("init", "-q", "-b", "main")
            root = Path(directory)
            (root / "web/src").mkdir(parents=True)
            (root / "docs").mkdir()
            first = root / "web/src/a.ts"
            second = root / "web/src/b.ts"
            first.write_text("one")
            second.write_text("two")
            base = commit()
            first.rename(root / "docs/a.md")
            second.unlink()
            head = commit()
            with (patch.object(gate, "git", git), patch.object(gate, "SNAPSHOT", base),
                  patch.object(gate, "TRANSITION", {77: (BRANCH, head)}),
                  contextlib.chdir(directory)):
                diff = gate.changes(base, head)
                self.assertEqual(set(diff), {"web/src/a.ts", "web/src/b.ts", "docs/a.md"})
                with self.assertRaises(ValueError):
                    gate.validate(LEDGER, BRANCH, "", diff)
                self.assertFalse(gate.unchanged(78, BRANCH, head, diff))
                self.assertFalse(gate.unchanged(77, "other", head, diff))
                self.assertTrue(gate.unchanged(77, BRANCH, head, diff))
                (root / "web/src/c.ts").write_text("extra")
                extra = commit()
                self.assertFalse(gate.unchanged(77, BRANCH, extra, gate.changes(base, extra)))
                (root / "web/src/c.ts").unlink()
                first.write_text("new")
                newer = commit()
                self.assertFalse(gate.unchanged(77, BRANCH, newer, gate.changes(base, newer)))
