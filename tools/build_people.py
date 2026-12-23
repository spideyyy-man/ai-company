# Pose one Rocketbox avatar seated (typing) and standing, bake both to static meshes, export one GLB.
# args: -- <avatar dir> <out.glb> <index> [render.png]
import bpy, sys, os, math
from mathutils import Matrix, Vector
args = sys.argv[sys.argv.index("--") + 1:]
src, out, index = args[0], args[1], args[2]
render = args[3] if len(args) > 3 else None
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
name = os.path.basename(src.rstrip("/\\"))
bpy.ops.import_scene.fbx(filepath=os.path.join(src, "Export", name + ".fbx"))
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
body = next(o for o in bpy.data.objects if o.type == "MESH")
tex = os.path.join(src, "Textures")

# Rebuild materials from the colour maps so nothing depends on FBX texture paths.
for m in body.data.materials:
    kind = m.name.split("_", 1)[1]  # body | head | opacity | glasses...
    files = [f for f in os.listdir(tex) if f.endswith("_color.tga") and ("_" + kind + "_") in f and (kind == "glasses" or "glasses" not in f)]
    if not files: print("no texture for", m.name); continue
    img = bpy.data.images.load(os.path.join(tex, files[0]))
    if img.size[0] > 512: img.scale(512, 512)
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled"); outn = nt.nodes.new("ShaderNodeOutputMaterial")
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = img
    nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs[0], outn.inputs[0])
    bsdf.inputs["Roughness"].default_value = .62 if kind == "head" else .85
    if kind.startswith("opacity") or "glasses" in kind:
        nt.links.new(t.outputs["Alpha"], bsdf.inputs["Alpha"])
    m.name = "Avatar" + index + "_" + ("hair" if kind.startswith("opacity") or kind == "glasses" else kind)

def turn(bone, axis, degrees):
    pb = arm.pose.bones["Bip01 " + bone]
    bpy.context.view_layer.update()
    world = arm.matrix_world @ pb.matrix
    head = world.to_translation()
    r = Matrix.Translation(head) @ Matrix.Rotation(math.radians(degrees), 4, axis) @ Matrix.Translation(-head)
    pb.matrix = arm.matrix_world.inverted() @ r @ world
    bpy.context.view_layer.update()

def rest():
    for pb in arm.pose.bones: pb.matrix_basis = Matrix()
    bpy.context.view_layer.update()

def at(b): return arm.matrix_world @ arm.pose.bones["Bip01 " + b].head
fwd = ((at("LEye") + at("REye")) / 2 - at("Head")); fwd.z = 0; fwd.normalize()
up = Vector((0, 0, 1)); right = fwd.cross(up).normalized()
side_of = {"L": (1 if (at("L UpperArm") - at("Pelvis")).dot(right) > 0 else -1), "R": None}
side_of["R"] = -side_of["L"]
def aim(bone, child, d):
    bpy.context.view_layer.update()
    have = (at(child) - at(bone)).normalized()
    q = have.rotation_difference(d.normalized())
    pb = arm.pose.bones["Bip01 " + bone]
    world = arm.matrix_world @ pb.matrix; head = world.to_translation()
    pb.matrix = arm.matrix_world.inverted() @ Matrix.Translation(head) @ q.to_matrix().to_4x4() @ Matrix.Translation(-head) @ world
    bpy.context.view_layer.update()
def limb(side, out, forward, down): return right * side_of[side] * out + fwd * forward - up * down

def bake(label):
    dg = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(body.evaluated_get(dg), depsgraph=dg)
    mesh.transform(body.matrix_world)
    # Face -Z in glTF (+Y after export) consistently: turn the figure so it looks along -Y in Blender.
    ang = math.atan2(fwd.x, -fwd.y)
    mesh.transform(Matrix.Rotation(ang, 4, "Z"))
    o = bpy.data.objects.new("Avatar" + index + "_" + label, mesh)
    bpy.context.scene.collection.objects.link(o)
    lo = min((v.co.z for v in mesh.vertices))
    mesh.transform(Matrix.Translation((0, 0, -lo)))
    d = o.modifiers.new("d", "DECIMATE"); d.ratio = .5
    return o

# Standing: arms relaxed at the sides, elbows softly bent.
for side in "LR":
    aim(side + " UpperArm", side + " Forearm", limb(side, .16, .02, 1))
    aim(side + " Forearm", side + " Hand", limb(side, .06, .22, 1))
stand = bake("standing")
rest()
# Seated at a desk: hips and knees at right angles, slight lean, forearms reaching to the keyboard.
for side in "LR":
    aim(side + " Thigh", side + " Calf", limb(side, .06, 1, .04))
    aim(side + " Calf", side + " Foot", limb(side, 0, .12, 1))
aim("Spine", "Neck", fwd * .1 + up)
for side in "LR":
    aim(side + " UpperArm", side + " Forearm", limb(side, .12, .42, 1))
    aim(side + " Forearm", side + " Hand", limb(side, -.28, 1, .08))
seat = bake("seated")
for o in list(bpy.data.objects):
    if o not in (stand, seat): bpy.data.objects.remove(o)
bpy.ops.object.select_all(action="SELECT")
bpy.context.view_layer.objects.active = seat
bpy.ops.object.convert(target="MESH")
for o in (stand, seat): print(o.name, len(o.data.polygons), tuple(round(v, 3) for v in o.dimensions))
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_image_format="WEBP", export_apply=True)

if render:
    stand.location.x = -.7; seat.location.x = .7
    sc = bpy.context.scene
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (2.2, -3.2, 1.4); cam.rotation_euler = (math.radians(80), 0, math.radians(34))
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sc.collection.objects.link(sun); sun.rotation_euler = (.7, .2, .5); sun.data.energy = 3
    sc.world = bpy.data.worlds.new("w"); sc.world.color = (.5, .5, .5)
    try: sc.render.engine = "BLENDER_EEVEE"
    except TypeError: sc.render.engine = "BLENDER_EEVEE_NEXT"
    sc.render.resolution_x, sc.render.resolution_y = 640, 480
    sc.render.filepath = render
    bpy.ops.render.render(write_still=True)
