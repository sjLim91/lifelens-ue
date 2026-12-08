"""The public source page must be reproducible, safe, and preserve attribution."""
from html.parser import HTMLParser
import re
import tempfile
import unittest
from pathlib import Path

from Tools.assets import render_wildlife_credits as credits


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hrefs = []
        self.elements = []
        self.words = []

    def handle_starttag(self, tag, attrs):
        self.elements.append(tag)
        if tag == 'a':
            self.hrefs.append(dict(attrs).get('href'))

    def handle_data(self, data):
        self.words.append(data)


class WildlifeCredits(unittest.TestCase):
    def test_public_page_exactly_matches_credit_source(self):
        source = (credits.WILDLIFE / 'CREDITS.md').read_text(encoding='utf-8')
        generated = (credits.WILDLIFE / 'CREDITS.html').read_text(encoding='utf-8')
        self.assertEqual(credits.render(source), generated)
        page = Page()
        page.feed(generated)
        # The renderer retains all source URLs and recorded digests as text.
        expected = {m.rstrip('.,;') for m in re.findall(r'https://[^\s)<>]+', source)}
        self.assertLessEqual(expected, set(page.hrefs))
        digest = set(re.findall(r'\b[0-9a-f]{64}\b', source))
        self.assertTrue(digest)
        self.assertTrue(all(value in ''.join(page.words) for value in digest))
        for original, (species, _) in credits.MODEL_NAMES.items():
            self.assertTrue(any(uri.endswith(original) for uri in page.hrefs))
            self.assertIn(species, page.words)
        self.assertIn('details', page.elements)
        self.assertNotIn('script', page.elements)

    def test_removed_or_invalid_source_markup_is_inert(self):
        text = '<script>alert(1)</script> [foo](javascript:alert(1)) https://bad.example@other.example/ https://[bad\n'
        page = Page()
        page.feed(credits.render(text))
        self.assertNotIn('script', page.elements)
        self.assertNotIn('https://bad.example@other.example/', page.hrefs)
        self.assertNotIn('https://[bad', page.hrefs)
        self.assertFalse(any(x.startswith('javascript:') for x in page.hrefs))

    def test_regeneration_does_not_rewrite_the_original_record(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            original = '“Original” by Author. [Original](https://example.com/source)\n'.encode()
            (root / 'CREDITS.md').write_bytes(original)
            credits.write_page(root)
            self.assertEqual((root / 'CREDITS.md').read_bytes(), original)
            self.assertIn('href="https://example.com/source"', (root / 'CREDITS.html').read_text())


if __name__ == '__main__':
    unittest.main()
