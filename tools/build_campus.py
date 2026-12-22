"""Build the original AI Company exterior kit. Run inside Blender in background mode."""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.noise import noise_vector

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "palace" / "campus-kit.glb"
ASSETS = []
random.seed(448)


def linear(channel):
    return channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4


def tint(hex_value):
    return tuple(linear(int(hex_value[offset:offset + 2], 16) / 255)
                 for offset in (0, 2, 4))


def mix(first, second, blend):
    return tuple(a + (b - a) * blend for a, b in zip(first, second))


def material(name, hex_value, roughness=0.85, metallic=0, use_color=False):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*tint(hex_value), 1)
    if not mat.use_nodes:
        mat.use_nodes = True
    shader = next(node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    if use_color:
        color = mat.node_tree.nodes.new("ShaderNodeVertexColor")
        color.layer_name = "CampusColor"
        mat.node_tree.links.new(color.outputs["Color"], shader.inputs["Base Color"])
    return mat


class Mesh:
    def __init__(self):
        self.vertices = []
        self.faces = []
        self.colors = []

    def add_vertices(self, points, colors):
        start = len(self.vertices)
        self.vertices.extend(points)
        self.colors.extend(colors)
        return start

    def rings(self, rings, colors, cap=True):
        width = len(rings[0])
        start = self.add_vertices([point for ring in rings for point in ring],
                                  [color for row in colors for color in row])
        for row in range(len(rings) - 1):
            low = start + row * width
            for i in range(width):
                nxt = (i + 1) % width
                self.faces.append((low + i, low + nxt, low + width + nxt, low + width + i))
        if cap:
            self.faces.extend((start, start + i + 1, start + i) for i in range(1, width - 1))
            high = start + (len(rings) - 1) * width
            self.faces.extend((high, high + i, high + i + 1) for i in range(1, width - 1))

    def finish(self, name, mat):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.vertices, [], self.faces)
        if data.validate():
            raise ValueError(f"{name} had invalid geometry")
        data.update()
        colors = data.color_attributes.new(name="CampusColor", type="FLOAT_COLOR", domain="POINT")
        colors.data.foreach_set("color", [component for rgb in self.colors for component in (*rgb, 1)])
        for face in data.polygons:
            face.use_smooth = True
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        obj.data.materials.append(mat)
        ASSETS.append(obj)
        return obj


def landscape(mat):
    ridge = Mesh()
    # The radius starts well beyond the playable area. Sample multiple octaves
    # along the full horizon so slopes have coherent shoulders and eroded folds.
    angles = 288
    radial_steps = 31
    for row in range(radial_steps):
        fraction = row / (radial_steps - 1)
        radius = 45 + fraction * 111
        for step in range(angles):
            a = step / angles * math.tau
            x, y = math.cos(a) * radius, math.sin(a) * radius
            domain = Vector((x * .032, y * .032, 1.8))
            broad = noise_vector(domain)[0]
            erosion = noise_vector(domain * 2.25)[1] * .7 + noise_vector(domain * 5.4)[2] * .3
            near = math.exp(-((fraction - .34) / .17) ** 2)
            far = math.exp(-((fraction - .73) / .20) ** 2)
            flank = (near * (8 + 9 * math.sin(3 * a + .8) ** 2)
                     + far * (14 + 13 * math.sin(5 * a - .3) ** 2))
            height = -1.15 + fraction * (flank + 7) + (near + far) * (broad * 7 + erosion * 2.8)
            height = max(-1.4, height) * min(1, fraction * 9) - max(0, 1 - fraction * 9)
            rock = mix(tint("63716b"), tint("9a9986"), max(0, min(1, .5 + broad + erosion * .55)))
            grass = mix(tint("45583a"), tint("75815b"), max(0, min(1, .5 + broad * .8 + erosion)))
            snow = max(0, min(1, (height - 17 + erosion * 6) * .20))
            vegetation = max(0, min(1, (12 - height + broad * 8) * .11))
            color = mix(mix(rock, grass, vegetation), tint("d3d8ce"), snow)
            ridge.vertices.append((x, y, height))
            ridge.colors.append(color)
    for row in range(radial_steps - 1):
        for step in range(angles):
            i = row * angles + step
            j = row * angles + (step + 1) % angles
            ridge.faces.extend(((i, i + angles, j + angles), (i, j + angles, j)))
    return ridge.finish("ValleyRidges", mat)


def branch(mesh, start, end, base, tip, color):
    first, last = Vector(start), Vector(end)
    axis = (last - first).normalized()
    u = axis.cross(Vector((0, 1, 0))).normalized()
    v = axis.cross(u)
    rings = []
    shades = []
    for point, size in ((first, base), (last, tip)):
        rings.append([tuple(point + size * (u * math.cos(i * math.tau / 8)
                                            + v * math.sin(i * math.tau / 8))) for i in range(8)])
        shades.append([tuple(c * random.uniform(.75, 1.2) for c in color) for _ in range(8)])
    mesh.rings(rings, shades)


def tuft(mesh, center, extent, color):
    width = 10
    rings, shades = [], []
    for row, latitude in enumerate((-1.35, -.85, -.25, .31, .88, 1.34)):
        wave = random.uniform(.92, 1.08)
        ring = []
        for i in range(width):
            yaw = i * math.tau / width + .12 * row
            irregular = random.uniform(.84, 1.18)
            radial = math.cos(latitude) * wave * irregular
            ring.append((center[0] + extent[0] * math.cos(yaw) * radial,
                         center[1] + extent[1] * math.sin(yaw) * radial,
                         center[2] + extent[2] * math.sin(latitude) * irregular))
        rings.append(ring)
        shades.append([tuple(c * random.uniform(.76, 1.20) for c in color) for _ in range(width)])
    mesh.rings(rings, shades)


def alder(mat):
    mesh = Mesh()
    bark = tint("746855")
    branch(mesh, (0, 0, 0), (.09, -.05, 4.1), .155, .019, bark)
    for i in range(14):
        angle = i * 2.39996
        level = 1.5 + i * .155
        radius = random.uniform(.7, 1.7) * (1 - .22 * i / 14)
        x, y = radius * math.cos(angle), radius * math.sin(angle)
        peak = (x, y, level + random.uniform(.66, 1.19))
        branch(mesh, (.035, -.04, level), peak, .059 - i * .0027, .008, bark)
        for j in range(3):
            d = random.uniform(.52, 1.1)
            center = (x * d + .19 * j, y * d - j * .10, peak[2] + j * .23)
            green = tint(random.choice(("515f35", "647447", "71864e", "879256", "627651")))
            tuft(mesh, center, (.45 + .16 * d, .57 + .16 * d, .48 + j * .06), green)
    tuft(mesh, (.11, -.03, 4.43), (.60, .55, .83), tint("75874e"))
    return mesh.finish("Alder", mat)


def pine(mat):
    mesh = Mesh()
    bark = tint("66543f")
    branch(mesh, (0, 0, 0), (.13, 0, 5.06), .135, .014, bark)
    for row in range(8):
        level = .95 + row * .49
        size = 1.30 - row * .138
        for i in range(4):
            angle = i * math.tau / 4 + row * .48 + random.uniform(-.13, .13)
            dx, dy = math.cos(angle) * size, math.sin(angle) * size
            branch(mesh, (0, 0, level + .13), (dx, dy, level - .03), .038, .008, bark)
            color = tint(random.choice(("364f38", "49644b", "526b48", "536c57")))
            tuft(mesh, (dx * .72, dy * .72, level + .11),
                 (.53 - row * .039, .48 - row * .036, .44 - row * .029), color)
    tuft(mesh, (.08, -.04, 4.86), (.25, .25, .57), tint("4b694e"))
    return mesh.finish("Pine", mat)


def block(name, location, dimensions, mat, bevel=.025):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mod = obj.modifiers.new("Edge radius", "BEVEL")
    mod.width = bevel
    mod.segments = 2
    obj.modifiers.new("Face normals", "WEIGHTED_NORMAL")
    obj.data.materials.append(mat)
    return obj


def bench_and_bollard():
    bronze = material("M_BronzeSteel", "343c39", .46, .53)
    hardwood = material("M_OiledOak", "946945", .62)
    light = material("M_SatinLamp", "e8debc", .42)
    parts = []
    for x in (-.70, .70):
        parts.append(block("Bench foot", (x, 0, .055), (.44, .61, .11), bronze))
        parts.append(block("Bench support", (x, .014, .25), (.092, .62, .4), bronze))
        post = block("Bench upright", (x, .23, .63), (.075, .066, .52), bronze)
        post.rotation_euler.x = -.13
        parts.append(post)
    for j in range(5):
        parts.append(block("Seat plank", (0, -.25 + j * .108, .457), (1.76, .097, .063), hardwood, .013))
    for j in range(3):
        parts.append(block("Back plank", (0, .228 + j * .014, .61 + j * .109), (1.76, .083, .092), hardwood, .013))
    combine(parts, "Bench")
    parts = [
        block("Bollard base", (0, 0, .055), (.28, .28, .11), bronze),
        block("Bollard stalk", (0, 0, .45), (.125, .125, .84), bronze),
        block("Bollard diffuser", (0, 0, .87), (.113, .113, .19), light),
        block("Bollard hood", (0, 0, .986), (.181, .181, .052), bronze),
    ]
    combine(parts, "Bollard")


def combine(parts, name):
    bpy.ops.object.select_all(action="DESELECT")
    for part in parts:
        part.select_set(True)
        bpy.context.view_layer.objects.active = part
        for mod in list(part.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = name
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    ASSETS.append(obj)


def main():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    bpy.context.scene.unit_settings.system = "METRIC"
    neutral = material("M_Geology", "ffffff", use_color=True)
    vegetation = material("M_Vegetation", "ffffff", .92, use_color=True)
    landscape(neutral)
    alder(vegetation)
    pine(vegetation)
    bench_and_bollard()
    for obj in ASSETS:
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        if obj.data.uv_layers:
            obj.data.uv_layers.active.name = "SourceUV"
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(island_margin=.014)
        bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="DESELECT")
    for obj in ASSETS:
        obj.select_set(True)
        obj.data.calc_loop_triangles()
        print(f"{obj.name}: {len(obj.data.loop_triangles)} triangles")
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", use_selection=True)
    if "--blend-out" in sys.argv:
        blend_path = sys.argv[sys.argv.index("--blend-out") + 1]
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(blend_path).resolve()))


if __name__ == "__main__":
    main()
