import os
from pathlib import Path
import subprocess
import tempfile
import unittest

from Tools.report_source_health import compare, inventory


class SourceHealthTests(unittest.TestCase):
    def test_baseline_new_duplicates_and_special_entries(self):
        with tempfile.TemporaryDirectory() as root:
            old_cwd = os.getcwd()
            os.chdir(root)
            try:
                def git(*args):
                    subprocess.run(("git", *args), check=True, stdout=subprocess.DEVNULL)

                git("init", "-q")
                git("config", "user.name", "Test")
                git("config", "user.email", "test@example.invalid")
                Path("web/public").mkdir(parents=True)
                Path("web/public/가 나.png").write_bytes(b"asset")
                Path("original").write_bytes(b"asset")
                Path("link").symlink_to("original")
                git("add", ".")
                git("commit", "-qm", "base")
                base = inventory("HEAD")
                self.assertEqual({"files": 1, "bytes": 5}, base["scopes"]["web-public"])
                self.assertEqual(["link"], base["links_or_submodules"])
                self.assertEqual([["original", "web/public/가 나.png"]], list(base["identical_blobs"].values()))

                Path("new").write_bytes(b"asset")
                Path("different").write_bytes(b"not the same")
                git("add", ".")
                git("commit", "-qm", "candidate")
                result = compare(base, inventory("HEAD"))
                self.assertEqual([["new"]], list(result["new_duplicate_paths"].values()))
                self.assertEqual({"files": 2, "bytes": 17}, result["scope_delta"]["other"])
            finally:
                os.chdir(old_cwd)


if __name__ == "__main__":
    unittest.main()
