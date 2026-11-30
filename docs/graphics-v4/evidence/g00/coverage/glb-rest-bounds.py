"""Measure the shipped glTF scene origin relative to decoded rest-pose geometry."""
import json
import struct
from pathlib import Path

import numpy as np

DTYPES = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
ELEMENTS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def node_transform(node):
    if 'matrix' in node:
        return np.asarray(node['matrix']).reshape((4, 4)).T
    x, y, z, w = node.get('rotation', [0, 0, 0, 1])
    result = np.eye(4)
    result[:3, :3] = [
        [1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)],
        [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)],
        [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)],
    ]
    result[:3, :3] *= node.get('scale', [1, 1, 1])
    result[:3, 3] = node.get('translation', [0, 0, 0])
    return result


def inspect(path):
    data = path.read_bytes()
    magic, version, file_bytes, json_bytes, chunk_kind = struct.unpack_from('<4sIII4s', data)
    assert (magic, version, file_bytes, chunk_kind) == (b'glTF', 2, len(data), b'JSON')
    model = json.loads(data[20:20+json_bytes])
    bin_bytes, bin_kind = struct.unpack_from('<I4s', data, 20+json_bytes)
    assert bin_kind == b'BIN\x00'
    binary = memoryview(data)[28+json_bytes:28+json_bytes+bin_bytes]

    def read_accessor(index):
        item = model['accessors'][index]
        assert 'sparse' not in item
        view = model['bufferViews'][item['bufferView']]
        count = ELEMENTS[item['type']]
        dtype = np.dtype(DTYPES[item['componentType']])
        size = dtype.itemsize
        values = np.ndarray((item['count'], count), dtype=dtype, buffer=binary,
                            offset=view.get('byteOffset', 0)+item.get('byteOffset', 0),
                            strides=(view.get('byteStride', size*count), size))
        if item.get('normalized'):
            info = np.iinfo(dtype)
            return np.maximum(values.astype(float)/info.max, -1 if info.min < 0 else 0)
        return values

    world = {}
    def visit(index, parent):
        node = model['nodes'][index]
        world[index] = parent @ node_transform(node)
        for child in node.get('children', []):
            visit(child, world[index])
    scene = model['scenes'][model.get('scene', 0)]
    for top in scene.get('nodes', []):
        visit(top, np.eye(4))

    low, high = np.full(3, np.inf), np.full(3, -np.inf)
    vertices = 0
    for index, transform in world.items():
        node = model['nodes'][index]
        if 'mesh' not in node:
            continue
        for primitive in model['meshes'][node['mesh']]['primitives']:
            attr = primitive['attributes']
            pos = read_accessor(attr['POSITION'])
            homogeneous = np.column_stack((pos, np.ones(len(pos))))
            if 'skin' in node and 'JOINTS_0' in attr:
                skin = model['skins'][node['skin']]
                joints = read_accessor(attr['JOINTS_0'])
                weights = read_accessor(attr['WEIGHTS_0']).astype(float)
                sums = weights.sum(axis=1, keepdims=True)
                weights = np.divide(weights, sums, out=np.zeros_like(weights), where=sums!=0)
                joint_world = np.stack([world[joint] for joint in skin['joints']])
                bind = (read_accessor(skin['inverseBindMatrices']).reshape((-1, 4, 4)).transpose(0, 2, 1)
                        if 'inverseBindMatrices' in skin else np.eye(4))
                matrices = joint_world @ bind
                positions = np.einsum('nv,nvij,nj->ni', weights, matrices[joints], homogeneous)[:, :3]
            else:
                positions = (homogeneous @ transform.T)[:, :3]
            assert np.isfinite(positions).all()
            low = np.minimum(low, positions.min(axis=0))
            high = np.maximum(high, positions.max(axis=0))
            vertices += len(positions)
    return {'path':str(path), 'sceneOrigin':[0, 0, 0], 'restMeshMin':low.tolist(), 'restMeshMax':high.tolist(),
            'evaluatedVertices':vertices, 'originAboveMeshMinY':-float(low[1])}


rows = [inspect(path) for path in sorted(Path('web/public/vendor').rglob('*.glb'))]
assert len(rows) == 24
print(json.dumps(rows, indent=2))
