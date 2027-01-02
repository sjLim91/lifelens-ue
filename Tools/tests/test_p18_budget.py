"""Check the committed P18 evidence without a native build or external files."""
import csv
import hashlib
import json
import unittest
from collections import Counter
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / 'docs' / 'evidence' / 'p18'


class BudgetEvidence(unittest.TestCase):
    def test_minutes(self):
        recorded = json.loads((DATA / 'result.json').read_text())
        seq = {1: [], 3: []}
        with (DATA / 'runs.csv').open() as f:
            for r in csv.DictReader(f):
                n = int(r['minutes'])
                self.assertTrue(0 < n <= 43200)
                self.assertIn(r['urgent'], ('0','1'))
                seq[int(r['actor'])].extend([(r['lane'],r['detail'],r['urgent'])] * n)
        checksum = hashlib.sha256(b'minute,actor,lane,detail,urgent\n')
        for i in range(43200):
            for actor in (1,3):
                row = ','.join(seq[actor][i])
                checksum.update(f'{806221+i},{actor},{row}\n'.encode())
        self.assertEqual(checksum.hexdigest(), recorded['sha256']['trace.csv'])
        for actor, rows in seq.items():
            self.assertEqual(len(rows),43200)
            for days in (1,7,30):
                sample = rows[:days*1440]
                entry = recorded[f'{days}d-{actor}']
                self.assertEqual(Counter(x[0] for x in sample), entry['branch'])
                self.assertEqual(sum(entry['budget'].values()),len(sample))
                self.assertEqual(entry['overlays']['urgentWait'],sum(
                    lane in ('ContextPause','CadenceWait') and urgent == '1'
                    for lane, _, urgent in sample))
                self.assertEqual(entry['budget']['Wait'],sum(
                    lane in ('ContextPause','CadenceWait') for lane, _, _ in sample))
                self.assertEqual(entry['budget'].get('Teaching',0),entry['branch'].get('Teaching',0))
                self.assertEqual(entry['budget'].get('ChosenIdle',0),0)
                self.assertEqual(entry['budget'].get('Social',0),0)


if __name__ == '__main__':
    unittest.main()
