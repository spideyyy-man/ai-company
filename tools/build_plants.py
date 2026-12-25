"""Packs a Poly Haven 1k glTF plant into one small GLB.
blender -b --factory-startup -P tools/build_plants.py -- <in.gltf> <out.glb> [max triangles]
Textures are scaled to 512 px and stored as WebP; meshes over the limit are decimated."""
import bpy, sys
src, out = sys.argv[sys.argv.index("--") + 1:][:2]
limit = int(sys.argv[sys.argv.index("--") + 3]) if len(sys.argv) > sys.argv.index("--") + 3 else 12000
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for img in bpy.data.images:
    if img.size[0] > 512: img.scale(512, 512)
meshes = [o for o in bpy.data.objects if o.type == "MESH"]
count = lambda: sum(len(p.vertices) - 2 for o in meshes for p in o.data.polygons)
before = count()
if before > limit:
    for o in meshes:
        d = o.modifiers.new("d", "DECIMATE"); d.ratio = limit / before
lo = [min((o.matrix_world @ v.co)[i] for o in meshes for v in o.data.vertices) for i in range(3)]
hi = [max((o.matrix_world @ v.co)[i] for o in meshes for v in o.data.vertices) for i in range(3)]
print("PLANT", src, "triangles", before, "size", [round(h - l, 3) for l, h in zip(lo, hi)], "materials", [m.name for m in bpy.data.materials])
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_image_format="WEBP", export_apply=True)
