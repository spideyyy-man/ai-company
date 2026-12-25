"""Assembles one 1.85 m bench from the Poly Haven "Modular Street Seating" kit and packs it into a small GLB.
blender -b --factory-startup -P tools/build_bench.py -- <modular_street_seating_1k.gltf> <out.glb>
The kit's assembled bench is 2.45 m; the campus benches are 1.85 m, so the left end moves in and the timber is shortened."""
import bpy, sys
from mathutils import Vector
src, out = sys.argv[sys.argv.index("--") + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
shorter = .6
ends = {"arm_rest_01", "legs_single", "back_support_r"}          # the left end: move in
timber = {"seat": -.24, "seat_back": -.32, "crossbar": -.23}       # shorten towards this right edge
keep = ends | set(timber) | {"arm_rest_02", "back_support_l", "legs_double", "suspended_support_01"}
for o in list(bpy.data.objects):
    if o.name not in keep: bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.update()
for o in bpy.data.objects:
    world = o.matrix_world.copy()
    xs = [(world @ v.co).x for v in o.data.vertices]
    for v in o.data.vertices:
        p = world @ v.co
        if o.name in ends: p.x += shorter
        elif o.name == "suspended_support_01": p.x += shorter / 2
        elif o.name in timber:
            edge = timber[o.name]; length = edge - min(xs)
            p.x = edge + (p.x - edge) * (length - shorter) / length
        p.x += .835                                                # centre the bench
        v.co = world.inverted() @ p
for img in bpy.data.images:
    if img.size[0] > 512: img.scale(512, 512)
bpy.ops.object.select_all(action="SELECT")
bpy.context.view_layer.objects.active = bpy.data.objects["seat"]
bpy.ops.object.join()
bench = bpy.context.view_layer.objects.active
bench.name = "Bench"
ws = [bench.matrix_world @ v.co for v in bench.data.vertices]
print("BENCH triangles", sum(len(p.vertices) - 2 for p in bench.data.polygons), "x", round(min(w.x for w in ws), 2), round(max(w.x for w in ws), 2), "height", round(max(w.z for w in ws), 2))
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_image_format="WEBP", export_apply=True)
