"""Generate the extension mark from simple geometry using the standard library."""
import struct
import zlib
from pathlib import Path


def chunk(kind, data):
    return struct.pack('>I', len(data))+kind+data+struct.pack('>I', zlib.crc32(kind+data))


def pixel(x, y):
    if max(abs(x)-.65, 0)**2+max(abs(y)-.65, 0)**2 > .34**2:
        return bytes(4)
    if abs(x)*.58+abs(y+.29) < .41 or (abs(x)<.69 and any(abs(y+.58*abs(x)-v)<.07 for v in [.37, .63])):
        return bytes([255]*4)
    return bytes([int(88-26*y), int(67-23*y), int(210-27*y), 255])


for n in (16, 32, 48, 128):
    header = struct.pack('>2I5B', n, n, 8, 6, 0, 0, 0)
    image = b''.join(bytes(1)+b''.join(pixel((2*x+1)/n-1, (2*y+1)/n-1) for x in range(n)) for y in range(n))
    Path(f'extension/public/icon{n}.png').write_bytes(bytes.fromhex('89504e470d0a1a0a')+chunk(b'IHDR', header)+chunk(b'IDAT', zlib.compress(image))+chunk(b'IEND', b''))
