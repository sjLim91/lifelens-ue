"""Run at the repository root to record field and vendor binary metadata."""
import hashlib
import io
import json
import re
import struct
from pathlib import Path
from xml.etree import ElementTree
from PIL import Image

atlas = Path('web/src/render/field-asset-atlas.ts').read_text()
crops = {name: [int(value) for value in bounds.split(',')]
         for name, bounds in re.findall(r'\b(\w+):\[([\d,]+)\]', atlas)}
wildlife_root = Path('web/public/vendor/wildlife')
native = json.loads((wildlife_root / 'native-wildlife-receipt.json').read_text())
tiger = json.loads((wildlife_root / 'receipt.json').read_text())
resident = json.loads(Path('docs/asset-reviews/resident-makehuman/generated/retarget.json').read_text())
staged = json.loads(Path('web/public/vendor/characters/receipt.json').read_text()) if Path('web/public/vendor/characters/receipt.json').exists() else []
receipts = {}
for item in native['files']:
    receipts[item['file']] = ('web/public/vendor/wildlife/native-wildlife-receipt.json',
                              native['sourcePins'][item['species']]['license'], item['sha256'])
for item in tiger['receipts']:
    receipts[item['file']] = ('web/public/vendor/wildlife/receipt.json', 'CC-BY-4.0', item['sha256'])
for model in resident['assets']:
    for item in (model, *model['lods']):
        receipts[item['file']] = ('docs/asset-reviews/resident-makehuman/generated/retarget.json',
                                  resident['license'], item['sha256'])
for item in staged:
    receipts[item['file']] = ('web/public/vendor/characters/receipt.json',
                              item['license'], item['sha256'])
for root in ('web/public/field', 'web/public/vendor'):
    for path in sorted(Path(root).rglob('*')):
        info = {'path': str(path)}
        if path.suffix == '.webp':
            with Image.open(path) as image:
                alpha = image.convert('RGBA').getchannel('A')
                info.update(size=image.size, alphaBounds=alpha.getbbox(), alphaRange=alpha.getextrema())
                if path.stem in crops:
                    x, y, width, height = crops[path.stem]
                    info['atlasCrop'] = [x, y, x+width, y+height]
                if path.stem.startswith('motion-'):
                    cell = image.width // 4
                    info['soleBaselineRow'] = 186
                    info['frameAlphaBounds'] = [
                        alpha.crop((x, y, x+cell, y+cell)).getbbox()
                        for y in range(0, image.height, cell)
                        for x in range(0, image.width, cell)]
        elif path.suffix == '.svg':
            root_node = ElementTree.parse(path).getroot()
            info['svgGeometry'] = {key: root_node.get(key) for key in ('width', 'height', 'viewBox')}
        elif path.suffix == '.glb':
            with path.open('rb') as source:
                magic, version, size, json_size, kind = struct.unpack('<4sIII4s', source.read(20))
                assert magic == b'glTF' and version == 2 and kind == b'JSON' and size == path.stat().st_size
                model = json.loads(source.read(json_size))
                binary = b''
                if source.tell() < size:
                    binary_size, binary_kind = struct.unpack('<I4s', source.read(8))
                    assert binary_kind == b'BIN\x00'
                    binary = source.read(binary_size)
            texture_dimensions = []
            for metadata in model.get('images', []):
                if 'bufferView' not in metadata:
                    texture_dimensions.append({'externalUri': metadata.get('uri')})
                    continue
                view = model['bufferViews'][metadata['bufferView']]
                start = view.get('byteOffset', 0)
                with Image.open(io.BytesIO(binary[start:start + view['byteLength']])) as texture:
                    texture_dimensions.append({'size': texture.size, 'format': texture.format})
            triangles = 0
            for mesh in model.get('meshes', []):
                for primitive in mesh['primitives']:
                    mode = primitive.get('mode', 4)
                    accessor = primitive.get('indices', primitive['attributes']['POSITION'])
                    count = model['accessors'][accessor]['count']
                    triangles += count // 3 if mode == 4 else max(0, count-2) if mode in (5, 6) else 0
            info.update(trianglesPerMeshOnce=triangles, textures=len(model.get('textures', [])),
                        images=texture_dimensions,
                        animations=[clip.get('name') for clip in model.get('animations', [])],
                        skins=len(model.get('skins', [])))
        else:
            continue
        if path.name in receipts:
            receipt, license_id, expected = receipts[path.name]
            actual = hashlib.file_digest(path.open('rb'), 'sha256').hexdigest()
            info.update(receipt=receipt, license=license_id, sha256=actual, matchesReceipt=actual==expected)
        print(json.dumps(info, separators=(',', ':')))
