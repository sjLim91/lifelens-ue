"""Render the Korean public credit page without rewriting the attribution source."""
import argparse
from html import escape
from pathlib import Path
import re
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
WILDLIFE = ROOT / 'web/public/vendor/wildlife'
CC_BY = 'https://creativecommons.org/licenses/by/4.0/'
CC_ZERO = 'https://creativecommons.org/publicdomain/zero/1.0/'
MODEL_NAMES = {
    'fc2c7fd74dd04e39935803b884c77258': ('호랑이', '몸체와 달리기 원본'),
    '733afd855f5d4c378f041cc89e231770': ('호랑이', '걷기 동작 원본'),
    '347e5d4fbee14e53811c5df2221be8d0': ('사슴', '동작 원본'),
    '06598a376fb64c909a69dbfb9fe28d84': ('사슴', '몸체와 뼈대 원본'),
    '073eef14ae3c4d06808498c3ba895e67': ('토끼', '몸체 원본'),
    '9e7aceacef0f4486b605abdf1f62e4ac': ('늑대', '몸체 원본'),
    '4fa0cb7afc004d65bd49f406bffd5b2b': ('담수어', '몸체와 헤엄 동작 원본'),
}
CREDIT = re.compile(r'“([^”]+)” by (.+?)\. \[Original\]\((https://[^\s)]+)\)')
INLINE = re.compile(r'\[([^\]\n]+)\]\((https://[^\s)<>]+)\)|(https://[^\s)<>]+)')


def safe_link(url):
    try:
        parsed = urlsplit(url)
        return (parsed.scheme == 'https' and bool(parsed.hostname)
                and parsed.username is None and parsed.password is None)
    except ValueError:
        return False


def link(url, label):
    if not safe_link(url):
        return escape(label)
    return f'<a href="{escape(url, quote=True)}">{escape(label)}</a>'


def linked_text(line):
    """Only link approved URL syntax; never copy source markup as HTML."""
    parts, end = [], 0
    for m in INLINE.finditer(line):
        parts.append(escape(line[end:m.start()]))
        if m[1]:
            labels = {'Original': '원본', 'Terms §4': '이용약관 §4'}
            parts.append(link(m[2], labels.get(m[1], m[1])))
        else:
            url = m[3].rstrip('.,;')
            parts.append(link(url, url))
            parts.append(escape(m[3][len(url):]))
        end = m.end()
    parts.append(escape(line[end:]))
    return ''.join(parts)


def render(text):
    cards = []
    seen = set()
    for m in CREDIT.finditer(text):
        title, author, url = m.groups()
        if url in seen or not safe_link(url):
            continue
        seen.add(url)
        species, use = MODEL_NAMES.get(urlsplit(url).path.rsplit('/', 1)[-1], ('야생동물', '기록된 원본'))
        cards.append(f'<li><strong>{species}</strong> · {use}<br>{link(url, title)} · {escape(author)}</li>')
    listing = '<ol class="sources">' + ''.join(cards) + '</ol>' if cards else '<p>파일별 원본은 아래 상세 기록을 확인하세요.</p>'
    evidence = '<br>\n'.join(linked_text(line) for line in text.splitlines())
    field_summary = ('현장 동작 그림은 기록된 모델을 정사영으로 그렸습니다. '
                     if 'Field 2.5D animation sheets' in text else '')
    return f'''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>라이프렌즈 야생동물 자산 출처</title>
<style>
:root {{color-scheme: light dark}}
body {{font: 1rem/1.6 system-ui,sans-serif; max-width: 48rem; margin: auto; padding: 1.4rem; overflow-wrap: anywhere}}
h1 {{font-size: 1.6rem}} h2 {{font-size: 1.2rem}} a {{text-underline-offset: .2em}}
.sources {{padding-inline-start: 1.7rem}} .sources li {{padding-block: .35rem}}
details {{padding-block: .8rem}} summary {{cursor: pointer; font-weight: 650}}
.audit {{font-size: .9rem; margin-top: .8rem}}
</style>
</head>
<body>
<main>
<h1>라이프렌즈 야생동물 자산 출처</h1>
<p>라이프렌즈의 야생동물 모델과 현장 동작 그림의 원본 제작자, 이용 조건, 라이프렌즈에서 바꾼 내용을 확인할 수 있습니다.</p>
<section aria-labelledby="models">
<h2 id="models">모델과 동작 원본</h2>
{listing}
</section>
<section aria-labelledby="licenses">
<h2 id="licenses">이용 조건과 변경 내역</h2>
<p>모델별 이용 조건은 원본 기록에 적혀 있습니다. 모델의 <a href="{CC_BY}">CC BY 4.0</a>과 일부 소재에 기록된 <a href="{CC_ZERO}">CC0</a>는 서로 다른 조건입니다.</p>
<p>라이프렌즈는 종에 따라 원본의 크기·방향, 동작, 색, 거리별 상세도를 조정했습니다. {field_summary}이 기록은 화면 품질이나 실기기 성능 검증을 대신하지 않습니다.</p>
</section>
<details><summary>원본 취득 기록, 배포 경로와 변경 상세 원문</summary>
<p class="audit">{evidence}</p>
</details>
</main>
</body>
</html>
'''


def write_page(directory):
    source = (directory / 'CREDITS.md').read_text(encoding='utf-8')
    (directory / 'CREDITS.html').write_text(render(source), encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Generate or check public wildlife credits.')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    if args.check:
        expected = render((WILDLIFE / 'CREDITS.md').read_text(encoding='utf-8'))
        if (WILDLIFE / 'CREDITS.html').read_text(encoding='utf-8') != expected:
            raise SystemExit('CREDITS.html is out of sync; run Tools/assets/render_wildlife_credits.py')
    else:
        write_page(WILDLIFE)
