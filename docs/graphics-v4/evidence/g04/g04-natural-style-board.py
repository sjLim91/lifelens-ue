#!/usr/bin/env python3
"""Build a two-scale reference sheet from pinned local LifeLens art."""
import argparse
import hashlib
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont


def source(im, item):
    crop = item["atlasCrop"]
    if crop is None:
        return im, None
    x, y, w, h = crop
    rendered = im.crop((x, y, x + w, y + h))
    a = rendered.getchannel("A")
    box = a.getbbox()
    if box is None:
        raise ValueError(item["id"] + ": empty sprite")
    threshold = 185
    strong = a.point(lambda v: 255 if v >= threshold else 0).getbbox()
    if strong is None:
        raise ValueError(item["id"] + ": no opaque contact")
    bottom = strong[3]
    start = max(strong[1], bottom - max(2, round((bottom - strong[1]) * .06)))
    mass = weighted = 0
    px = a.load()
    for j in range(start, bottom):
        for i in range(strong[0], strong[2]):
            weight = px[i, j]
            if weight >= threshold:
                weighted += (i + .5) * weight
                mass += weight
    return rendered, ((weighted / mass) / w, bottom / h)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--repo", type=Path, required=True)
    p.add_argument("--manifest", type=Path, required=True)
    p.add_argument("--out", type=Path, required=True)
    args = p.parse_args()
    assets = json.loads(args.manifest.read_text())["assets"]
    sheet = Image.new("RGB", (840, 460), "#2d342c")
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default()
    landmarks = {}
    order = ["pine", "cedar", "oak", "bush", "rock", "cliff", "flowers", "meadow-floor"]
    for i, ident in enumerate(order):
        item = next(a for a in assets if a["id"] == ident)
        f = args.repo / item["path"]
        if hashlib.sha256(f.read_bytes()).hexdigest() != item["sha256"]:
            raise ValueError(ident + ": source does not match pinned bytes")
        with Image.open(f) as file:
            art, contact = source(file.convert("RGBA"), item)
        landmarks[ident] = [round(v, 4) for v in contact] if contact is not None else None
        x, y = 12 + (i % 4) * 207, 12 + (i // 4) * 222
        draw.rectangle((x, y, x + 196, y + 201), fill="#7b896d" if i < 4 else "#9d9f7b")
        draw.text((x + 9, y + 8), ident, font=font, fill="#28342a")
        for where, size, base in [(x + 67, 105, y + 160), (x + 159, 25, y + 160)]:
            copy = art.copy()
            copy.thumbnail((size, size), Image.Resampling.LANCZOS)
            w, h = copy.size
            attach = contact if contact else (.5, 1)
            left, top = round(where - w * attach[0]), round(base - h * attach[1])
            sheet.paste(copy, (left, top), copy)
            if contact:
                draw.line((where - 7, base + 2, where + 7, base + 2), fill="#38352c", width=1)
                draw.line((where, base + 1, where, base + 5), fill="#38352c", width=1)
        draw.text((x + 11, y + 182), "crop and base mark" if contact else "opaque texture reference", font=font, fill="#29332b")
    sheet.save(args.out, quality=80, optimize=True)
    print(json.dumps(landmarks, indent=2))


if __name__ == "__main__":
    main()
