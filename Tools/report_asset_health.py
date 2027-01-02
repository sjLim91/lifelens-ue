#!/usr/bin/env python3
"""Read-only closure of known Field/3D assets. No browser or downloads."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import struct
import sys

sys.dont_write_bytecode = True


def require(ok, message):
    if not ok:
        raise ValueError(message)


def quoted(source):
    return re.findall(r"['\"]([\w-]+)['\"]", source)


def section(source, pattern):
    match = re.search(pattern, source, re.S)
    require(match is not None, f"Loader declaration changed: {pattern}")
    return match[1]


def sha256(data):
    return hashlib.sha256(data).hexdigest()


# D14: exact offline derivatives of the LifeLens original artwork from #1546.
# No external art or runtime synthesis. New pixels require reviewed provenance
# and a reproducible generation/visual acceptance, not an arbitrary replacement.
CROP_STAGE_SOURCE = 'c9153bce5c69ad937692534fcd9f2ae74ad3c154e76379c8de0d529e6ad6a24d'
CROP_STAGE_PINS = {
    'dwell-land-crop-young.png': (149459, '147d4b64071a557910cc2ea760ca0d6415c0bef35bd580c7e4d987a1633cd022'),
    'dwell-land-crop-sprout.png': (151211, 'db3bcee5ed302181f9fb82dc7b06c58886eb824b078f7adffecf493912cbd4de'),
    'dwell-land-crop-developing.png': (152943, '8f5418a06c632fac0f1260354e12e65957e76a56f97071a1dcd242e7acb1162c'),
}


def image_size(data):
    if data[:8] == b'\x89PNG\r\n\x1a\n' and data[12:16] == b'IHDR':
        return struct.unpack_from('>II', data, 16)
    if data[:4] != b'RIFF' or data[8:12] != b'WEBP':
        raise ValueError('unsupported atlas format')
    kind = data[12:16]
    if kind == b'VP8X' and len(data) >= 30:
        return tuple(1 + int.from_bytes(data[p:p+3], 'little') for p in (24, 27))
    if kind == b'VP8L' and data[20:21] == b'\x2f':
        packed, = struct.unpack_from('<I', data, 21)
        return (1 + (packed & 16383), 1 + ((packed >> 14) & 16383))
    if kind == b'VP8 ' and data[23:26] == b'\x9d\x01\x2a':
        return tuple(v & 16383 for v in struct.unpack_from('<HH', data, 26))
    raise ValueError('invalid WebP atlas header')


def field_contract(render):
    atlas = (render/'field-asset-atlas.ts').read_text()
    motion = (render/'field-wildlife-motion.ts').read_text()
    life = (render/'resident-life-presentation.ts').read_text()
    actions = (render/'field-rig-actions.ts').read_text()
    still = quoted(section(atlas, r'const FIELD_SPRITES\s*=\s*\[(.*?)\]'))
    stages = quoted(section(life, r'type LifeVisualStage\s*=\s*([^;]+)'))
    old = quoted(section(atlas, r'\? \[\] : \[(.*?)\]\)\s*\{'))
    wildlife = quoted(section(atlas, r'const wildlifeSheetName[^=]+=\s*\{(.*?)\}'))
    action_clips = set(quoted(section(actions, r'const fieldRigActions\s*=\s*\{(.*?)\}')))
    cell, deer, directions, frames = (
        int(section(motion, rf'\b{key}:\s*(\d+)')) for key in ('cell','deerCell','directions','frames'))
    land_clips, fish_clips = (
        len(quoted(section(motion, rf'const {key}\s*=\s*\[(.*?)\]')))
        for key in ('FIELD_WILDLIFE_CLIPS','FIELD_WILDLIFE_FISH_CLIPS'))
    require(all((still, stages, old, wildlife, action_clips, land_clips, fish_clips)),
            'Empty Field loader declaration')
    files = {f'{name}.{ext}': None for name in still for ext in ('svg','webp')}
    files['meadow-floor.webp'] = None
    files['v4-dry-floor-pigment.webp'] = (640,640)
    files['meadow-plants.webp'] = (756,756)
    files['brook.webp'] = (900,900)
    for style in ('early','settler','agrarian','copper','bronze','hearth','land','upgrade'):
        files[f'dwell-{style}.webp'] = (768,768)
    files['ponds.webp'] = (1024,1024)
    files['open-sea.webp'] = (768,768)
    files['bank-stones.webp'] = (512,512)
    files['packed-earth.webp'] = (640,640)
    files.update({f'motion-{key}.webp': None for key in old})
    for sex in ('female','male'):
        for wrap in ('','-wrap'):
            key = sex + wrap
            files[f'walk-rig-adult-{key}.png'] = (1248,896)
            files[f'gather-rig-adult-{key}.webp'] = (768,896)
            files[f'action-rig-adult-{key}.webp'] = (96*4*len(action_clips),896)
            for stage in stages:
                files[f'sleep-rig-{stage.lower()}-{key}.webp'] = (96,896)
    for key in [*wildlife,'deer-antlers']:
        size = deer if key.startswith('deer') else cell
        clips = fish_clips if key == 'freshwater-fish' else land_clips
        files[f'wildlife-{key}.webp'] = (size*directions,size*frames*clips)
    # Keep packaged legacy store files checked, but also follow the actual
    # normal/fallback artwork name used by FieldAssetAtlas for both requests.
    alias = re.search(r"const artwork = name === '([\w-]+)' \? '([\w-]+)' : name;", atlas)
    require(alias and alias[1] in still, 'Unknown field artwork alias; review active and fallback assets')
    artwork = alias[2]
    files[f'{artwork}.svg'] = None
    files[f'{artwork}.webp'] = (512,512)
    # Follow the real loader declaration, demand only these three pinned PNGs.
    crop_names = re.findall(r"['\"](dwell-land-crop-[\w-]+\.png)['\"]",
                            section(atlas, r'const FIELD_CROP_STAGE_ASSETS\s*=\s*\{(.*?)\}'))
    require(len(crop_names) == 3 and set(crop_names) == set(CROP_STAGE_PINS),
            'Crop stage loader declaration changed; review provenance')
    for name in crop_names:
        files[name] = (337,253)
    return files


def inventory(repo, dist=None):
    # Import repository-owned validators, not a second downloader or GLB parser.
    sys.path.insert(0, str(repo/'Tools'))
    from prepare_web_character_assets import ASSETS, git_digest, glb_document
    from assets.render_wildlife_credits import render as render_credits

    public = repo/'web/public'
    packaged = {}
    warnings = []

    def register(path):
        data = path.read_bytes()
        require(data, f'Empty asset: {path}')
        packaged[path.relative_to(public).as_posix()] = sha256(data)
        return data

    for name, dimensions in field_contract(repo/'web/src/render').items():
        path = public/'field'/name
        data = register(path)
        if dimensions is not None:
            require(image_size(data) == dimensions, f'Wrong atlas dimensions: {path}')
        if name == 'dwell-land.webp':
            require(sha256(data) == CROP_STAGE_SOURCE, f'Crop stage source pin mismatch: {path}')
        if name in CROP_STAGE_PINS:
            size, digest = CROP_STAGE_PINS[name]
            require(len(data) == size and sha256(data) == digest,
                    f'Offline crop stage receipt mismatch: {path}')

    def verified_rows(directory, entries):
        names = set()
        for row in entries:
            name = row['file']
            require(Path(name).name == name and name.endswith('.glb') and name not in names,
                    f'Invalid or duplicate asset name: {name}')
            names.add(name)
            path = directory/name
            data = register(path)
            require(len(data) == row['bytes'] and sha256(data) == row['sha256'],
                    f'Receipt mismatch: {path}')
            glb_document(data)
        return names

    def closure(directory, expected, ignored=()):
        actual = {p.name for p in directory.iterdir() if p.is_file() and not p.name.startswith('.')}
        extra = actual - set(expected) - set(ignored)
        if extra:
            warnings.append({'unclassified':str(directory.relative_to(public)), 'names':sorted(extra)})

    wild = public/'vendor/wildlife'
    receipt = json.loads(register(wild/'native-wildlife-receipt.json'))
    tiger = json.loads(register(wild/'receipt.json'))
    source = json.loads((repo/'Tools/assets/native-wildlife-pins.json').read_bytes())
    runtime = json.loads(section((repo/'web/src/render/native-wildlife-manifest.ts').read_text(),
                                r'NATIVE_WILDLIFE_SOURCES\s*=\s*(\{.*\})\s*as const'))
    variants = ('rigged','mid','far')
    require(set(runtime) == set(source), 'Native wildlife species disagree with pinned sources')
    for species, pin in source.items():
        require(runtime[species]['sha256'] == pin['sha256'] == receipt['sourcePins'][species]['sha256'],
                f'Wildlife source pin mismatch: {species}')
    native_names = verified_rows(wild, receipt['files'])
    tiger_names = verified_rows(wild, tiger['receipts'])
    require(native_names == {f"{row['slug']}-{tier}.glb" for row in runtime.values() for tier in variants},
            'Native wildlife loader names disagree with receipt')
    require(tiger_names == {f'tiger-{tier}.glb' for tier in variants}, 'Tiger loader names disagree with receipt')
    credits = register(wild/'CREDITS.md').decode('utf-8')
    require(render_credits(credits).encode('utf-8') == register(wild/'CREDITS.html'), 'Wildlife credits page is stale')
    closure(wild, (Path(p).name for p in packaged if p.startswith('vendor/wildlife/')))

    resident = public/'vendor/characters'
    retarget = json.loads((repo/'docs/asset-reviews/resident-makehuman/generated/retarget.json').read_bytes())
    names = verified_rows(resident, [row for group in retarget['assets'] for row in (group,*group['lods'])])
    require(names == {f'resident-{sex}{tier}.glb' for sex in ('female','male') for tier in ('','-mid','-far')},
            'Resident template loader names disagree with retarget receipt')
    staged = {name: blob for name, _, _, _, blob in ASSETS}
    closure(resident, names, {*staged,'receipt.json','LICENSE.txt'})
    closure(public/'field', (Path(p).name for p in packaged if p.startswith('field/')))
    for x in ('launch.html','launch.svg','earth/ne_110m_land.geojson'):
        register(public/x)

    if dist is not None:
        for path, digest in packaged.items():
            require(sha256((dist/path).read_bytes()) == digest, f'Dist asset differs: {path}')
        staged_root = dist/'vendor/characters'
        metadata = {row['file']:row for row in json.loads((staged_root/'receipt.json').read_bytes())}
        require(set(metadata) == set(staged), 'Incorrect staged CC0 receipt keys')
        for name, blob in staged.items():
            data = (staged_root/name).read_bytes()
            row = metadata[name]
            require(git_digest(data) == blob == row['gitBlob'] and row['license'] == 'CC0-1.0'
                    and len(data) == row['bytes'] and sha256(data) == row['sha256'],
                    f'Staged CC0 asset mismatch: {name}')
            glb_document(data)
        require((staged_root/'LICENSE.txt').stat().st_size > 0, 'Missing staged CC0 notice')
    return dict(mode='dist' if dist else 'source', checked=len(packaged), field=sum(
        p.startswith('field/') for p in packaged), wildlife=len(native_names|tiger_names),
        residents=len(names), staged=len(staged) if dist else 'not_checked',
        wildlife_receipt_status=receipt['status'], tiger_receipt_status=tiger['status'],
        crop_stage_provenance=dict(source_commit='5951da2eac10a1b55a3a158318fdf7f06ef9c262',
            source_sha256=CROP_STAGE_SOURCE, source_art='LifeLens original #1546; no external art',
            generated_bytes=sum(size for size, _ in CROP_STAGE_PINS.values()),
            maximum_decoded_rgba_bytes=3*337*253*4),
        warnings=warnings, not_checked=['browser rendering', 'runtime/WASM and compatibility',
                                       'device performance', 'unreferenced assets outside declared families'])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument('--dist', type=Path, help='also compare a built Vite public tree')
    args = parser.parse_args()
    try:
        print(json.dumps(inventory(args.repo.resolve(),args.dist and args.dist.resolve()), indent=2))
    except (OSError, ValueError, KeyError, struct.error) as e:
        print(f'Asset health check failed: {e}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
