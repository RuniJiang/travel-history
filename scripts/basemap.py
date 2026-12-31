"""Pack Natural Earth 1:10m land and lakes for the offline close-up map.
Run with pyshp installed and the unpacked Natural Earth .shp files as argument.
Public domain sources https://www.naturalearthdata.com/downloads/10m-physical-vectors/
"""
from pathlib import Path
import sys
import shapefile

root = Path(sys.argv[1])
packed = bytearray()

def integer(n):
    while n > 127:
        packed.append(128 | n & 127)
        n >>= 7
    packed.append(n)

def signed(n):
    integer(2*n if n >= 0 else -2*n - 1)

def pack(name):
    shapes = shapefile.Reader(str(root / ('ne_10m_' + name + '.shp')))
    rings = []
    for shape in shapes.iterShapes():
        for start, end in zip(shape.parts, [*shape.parts[1:], len(shape.points)]):
            ring = []
            for lon, lat in shape.points[start:end-1]:
                p = round(lon * 10000), round(lat * 10000)
                if not ring or p != ring[-1]:
                    ring.append(p)
            if len(ring) > 2:
                rings.append(ring)
    integer(len(rings))
    for ring in rings:
        integer(len(ring))
        dx = dy = 0
        for x, y in ring:
            signed(x - dx)
            signed(y - dy)
            dx, dy = x, y

for layer in ['land', 'lakes', 'lakes_north_america']:
    pack(layer)
dest = Path(__file__).resolve().parents[1] / 'data' / 'ne_10m.bin'
dest.write_bytes(packed)
print('Packed', len(packed), 'bytes')
