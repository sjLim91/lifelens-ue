#!/usr/bin/env python3
"""Check actual field WebPs without changing artwork, licensing, or the app."""
import argparse
import hashlib
import json
from pathlib import Path
import re

from PIL import Image


def verify(manifest, repo):
    errors = []
    seen = set()
    atlas = (repo / manifest["atlasDefinition"]).read_text(encoding="utf-8")
    for asset in manifest["assets"]:
        ident = asset["id"]
        if ident in seen:
            errors.append(f"{ident}: duplicate ID")
        seen.add(ident)
        if asset["licenseStatus"] == "unverified" and asset["approvedForReplacement"]:
            errors.append(f"{ident}: provisional source is marked approved")
        if asset.get("sha256") != hashlib.sha256((repo / asset["path"]).read_bytes()).hexdigest():
            errors.append(f"{ident}: original bytes differ")
        with Image.open(repo / asset["path"]) as original:
            image = original.convert("RGBA")
        w, h = image.size
        if [w, h] != asset["imageSize"]:
            errors.append(f"{ident}: image size changed")
        alpha = image.getchannel("A")
        strong = alpha.point(lambda v: 255 if v >= manifest["alphaThreshold"] else 0).getbbox()
        if list(strong or ()) != asset["strongAlphaBounds"]:
            errors.append(f"{ident}: strong-alpha bounds changed")
        crop = asset["atlasCrop"]
        if crop is None:
            continue
        x, y, cw, ch = crop
        if not (x >= 0 and y >= 0 and cw > 0 and ch > 0 and x + cw <= w and y + ch <= h):
            errors.append(f"{ident}: crop falls outside source")
        match = re.search(r"^\s*" + re.escape(ident) + r":\[(\d+),(\d+),(\d+),(\d+)\],$", atlas, re.M)
        if not match or list(map(int, match.groups())) != crop:
            errors.append(f"{ident}: live atlas crop differs")
        if strong and not (x <= strong[0] and y <= strong[1] and x + cw >= strong[2] and y + ch >= strong[3]):
            errors.append(f"{ident}: crop clips strong alpha")
    return errors


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--manifest", type=Path, required=True)
    args.add_argument("--repo", type=Path, required=True)
    values = args.parse_args()
    manifest = json.loads(values.manifest.read_text(encoding="utf-8"))
    errors = verify(manifest, values.repo)
    if errors:
        raise SystemExit("\n".join(errors))
    print(f"Checked {len(manifest['assets'])} natural assets; rights and artistic approval are not inferred.")


if __name__ == "__main__":
    main()
