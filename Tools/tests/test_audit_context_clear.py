"""K02 compiler extraction, review completeness and execution evidence."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from Tools import audit_context_clear as audit


class ClearAuditTest(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.core = Path(work.name).resolve()
        self.site = ("src/a.cpp", 7, 9, "clear")
        self.row = "| src/a.cpp:7:9 | clear | 해제 | token | expired |"
        hashes = []
        for name in ("src/a.cpp", "src/CognitiveCausalJournal.cpp", "include/lifelens/ContextAction.h"):
            path = self.core / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(b"original")
            hashes.append(f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {name}")
        self.evidence = "\n".join([self.row, *hashes])

    @unittest.skipUnless(shutil.which("g++"), "requires GNU C++")
    def test_typed_calls_and_aliases(self):
        source = self.core / "src/a.cpp"
        source.write_text("""namespace lifelens {
struct PendingContextAction { void clear() {} };
struct Other { void clear() {} };
extern void log(const char*); void foo(PendingContextAction& token, Other& other) {
    auto& care = token;
    other.clear();
    care.clear(); token.clear();
    auto cancelOwnedContext = [&]{ care.clear(); };
    cancelOwnedContext();
    auto rejectCompetingEscort = [&]{ token.clear(); return true; };
    if (rejectCompetingEscort()) other.clear();
    log("lifelens::PendingContextAction::clear (ignored)");
}
}
""", encoding="utf-8")
        subprocess.run(["g++", "-std=c++17", "-O0", "-fdump-tree-gimple-lineno",
                        "-c", str(source)], cwd=self.core, check=True)
        dump, = self.core.glob("*.gimple")
        sites = set(audit.calls(dump.read_text().splitlines(), self.core))
        self.assertCountEqual([(s[1], s[3]) for s in sites], [
            (7, "clear"), (7, "clear"), (8, "clear"), (9, "cancelOwnedContext"),
            (10, "clear"), (11, "rejectCompetingEscort")])

    def test_missing_location_or_dump(self):
        with self.assertRaisesRegex(ValueError, "location"):
            list(audit.calls(["  lifelens::PendingContextAction::clear (p);"], self.core))
        obj = "CMakeFiles/lifelens_core.dir/src/a.cpp.o"
        (self.core / "compile_commands.json").write_text(json.dumps([{"output": obj}]))
        with self.assertRaisesRegex(ValueError, "objects"):
            audit.inventory(self.core, self.core)
        (self.core / obj).parent.mkdir(parents=True)
        (self.core / obj).touch()
        with self.assertRaisesRegex(ValueError, "GIMPLE"):
            audit.inventory(self.core, self.core)

    def test_missing_duplicate_stale_or_incomplete_review(self):
        audit.verify([self.site], self.evidence, self.core)
        for bad in ("", self.row, self.evidence + "\n" + self.row,
                    self.evidence.replace(":7:", ":8:"), self.evidence.replace("해제", "위임"),
                    self.evidence.replace("token", "")):
            with self.subTest(row=bad), self.assertRaises(ValueError):
                audit.verify([self.site], bad, self.core)
        with self.assertRaisesRegex(ValueError, "unreviewed"):
            audit.verify([self.site, ("src/a.cpp", 8, 1, "clear")], self.evidence, self.core)

    def test_guard_changed_without_moving_call(self):
        (self.core / "src/a.cpp").write_bytes(b"modified")
        with self.assertRaisesRegex(ValueError, "source changed"):
            audit.verify([self.site], self.evidence, self.core)

    def test_skipped_failed_missing_or_duplicate_ctest(self):
        path = self.core / "junit.xml"
        row = '<testcase name="only" status="run"/>'
        with patch.object(audit, "TESTS", ("only",)):
            path.write_text(f"<testsuite>{row}</testsuite>")
            audit.verify_tests(path)
            for bad in ("", row * 2, row.replace("run", "notrun"),
                        row.replace("/>", "><skipped/></testcase>"),
                        row.replace("/>", "><failure/></testcase>")):
                path.write_text(f"<testsuite>{bad}</testsuite>")
                with self.assertRaisesRegex(ValueError, "incomplete"):
                    audit.verify_tests(path)

    def test_zero_coverage_is_distinct_from_missing_data(self):
        obj = self.core / "CMakeFiles/lifelens_core.dir/src/a.cpp.gcda"
        with self.assertRaisesRegex(ValueError, "no fresh"):
            audit.line_counts(self.core, [self.site])
        obj.parent.mkdir(parents=True)
        obj.touch()
        data = {"files": [{"file": str(self.core / "src/a.cpp"),
                           "lines": [{"line_number": 7, "count": 0}]}]}
        with patch.object(audit, "CORE", self.core), patch("subprocess.check_output", return_value=json.dumps(data)):
            self.assertEqual(0, audit.line_counts(self.core, [self.site])[self.site[:2]])
            with self.assertRaisesRegex(ValueError, "missing gcov"):
                audit.line_counts(self.core, [("src/a.cpp", 8, 1, "clear")])


if __name__ == "__main__":
    unittest.main()
