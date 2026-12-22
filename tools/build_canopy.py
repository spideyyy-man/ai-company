"""Build a seed-stable, Y-up open alder in metres. Run with Python 3 or Blender -b -P.

No textures or external assets. A single two-sided vertex-colour primitive
combines tapering limbs and folded leaf sprays for four near-field instances.
"""
import json
import math
from pathlib import Path
import random
import struct

output = Path(__file__).resolve().parents[1] / "public/palace/canopy.glb"
rng = random.Random(12943)
vertices, colours, faces = [], [], []


def offset(point, angle, distance, rise):
    x, y, z = point
    return x + math.cos(angle)*distance, y + rise, z + math.sin(angle)*distance


def vertex(point, rgb, gain=1):
    vertices.append(point)
    colours.append(tuple(round(min(255, gain*c)) for c in rgb) + (255,))
    return len(vertices)-1


def stem(a, b, low, high, sides=5):
    # Cross-sections perpendicular to the limb, including near-horizontal twigs.
    dx, dy, dz = (v-u for u,v in zip(a,b))
    angle = math.atan2(dz, dx)
    pitch = math.atan2(dy, math.hypot(dx, dz))
    first = len(vertices)
    for center, radius in [(a, low), (b, high)]:
        for i in range(sides):
            t = math.tau*i/sides
            axis = math.cos(t)*radius
            p = offset(center, angle, axis*math.sin(pitch), -axis*math.cos(pitch))
            vertex(offset(p, angle+math.pi/2, math.sin(t)*radius, 0),
                   (41, 29, 18), .76 + .10*(i%4))
    for i in range(sides):
        m, n = first+i, first+(i+1)%sides
        faces.extend([(m, m+sides, n), (n, m+sides, n+sides)])
    for i in range(1, sides-1):
        faces.extend([(first, first+i, first+i+1),
                      (first+sides, first+sides+i+1, first+sides+i)])


def spray(center, angle):
    # Fold along the midrib, with warm terminal growth and a shaded base.
    tint = rng.choice([(23, 48, 16), (32, 57, 19), (47, 69, 22), (43, 62, 26)])
    for j in range(10):
        a = angle + j*2.39996
        length = rng.uniform(.24, .54)
        rise = rng.uniform(-.28, .34)
        width = rng.uniform(.075, .15)
        gain = rng.uniform(.75, 1.18) * (1 + (center[1]-3.5)*.17)
        mid = offset(center, a, length*.48, rise*.56)
        base = vertex(center, tint, gain*.53)
        l = vertex(offset(mid, a+math.pi/2, width, -.04), tint, gain)
        tip = vertex(offset(center, a, length, rise), tint, gain*1.32)
        r = vertex(offset(mid, a-math.pi/2, width, -.055), tint, gain*.87)
        faces.extend([(base, l, tip), (base, tip, r)])


def grow():
    root = (0., 0., 0.)
    fork = (.085, 1.44, -.04)
    stem(root, fork, .18, .115, 9)
    for i in range(5):
        stem((.02,.36,-.01), offset(root, i*1.256, .38, .015), .103, .022)
    for i in range(7):
        a = i*2.39996
        joint = offset(fork, a, .5-.055*i, .68+.24*i)
        stem(fork, joint, .065, .046, 7)
        for j in range(4):
            t = a + (j-1.5)*.58
            end = offset(joint, t, rng.uniform(.66,1.22)-i*.061, .42+.20*j)
            stem(joint, end, .034, .016)
            spray(end, t)
            for sign in (-1,1):
                tip = offset(end, t+sign*.99, rng.uniform(.27,.51), rng.uniform(.07,.57))
                stem(end, tip, .016, .005, 4)
                spray(tip, t)


def export():
    blob, views, accessors = bytearray(), [], []

    def attribute(rows, fmt, component, shape, **extra):
        start = len(blob)
        for row in rows:
            blob.extend(struct.pack("<"+fmt, *row))
        views.append(dict(buffer=0, byteOffset=start, byteLength=len(blob)-start))
        accessors.append(dict(bufferView=len(views)-1, componentType=component,
                              type=shape, count=len(rows), **extra))
        blob.extend(bytes(-len(blob)%4))

    attribute(vertices,"3f",5126,"VEC3",min=list(map(min,zip(*vertices))),
              max=list(map(max,zip(*vertices))))
    attribute(colours,"4B",5121,"VEC4",normalized=True)
    attribute([(i,) for tri in faces for i in tri],"H",5123,"SCALAR")
    # Omitted normals intentionally select glTF's flat normals on the folded sprays.
    primitive = dict(attributes={"POSITION":0, "COLOR_0":1}, indices=2, material=0)
    doc = dict(asset={"version":"2.0","generator":"AI Company / build_canopy.py"},
               scene=0, scenes=[dict(nodes=[0])], nodes=[dict(name="OpenAlder", mesh=0)],
               meshes=[dict(primitives=[primitive])],
               materials=[dict(doubleSided=True, pbrMetallicRoughness=dict(
                   metallicFactor=0, roughnessFactor=.91))],
               buffers=[dict(byteLength=len(blob))], bufferViews=views, accessors=accessors)
    header = json.dumps(doc, separators=(",",":")).encode()
    header += b" " * (-len(header)%4)
    assert len(faces)<3500 and len(vertices)<65536
    assert all(math.isfinite(c) for p in vertices for c in p)
    assert all(len(set(tri))==3 for tri in faces)
    assert min(p[1] for p in vertices)>-.03 and 4.5<max(p[1] for p in vertices)<6
    data = (struct.pack("<4sIII4s", b"glTF",2,28+len(header)+len(blob),len(header),b"JSON")
            + header + struct.pack("<I4s",len(blob),b"BIN\0") + blob)
    output.write_bytes(data)
    print(output, len(data), "bytes", len(faces), "triangles", accessors[0])


if __name__ == "__main__":
    grow()
    export()
