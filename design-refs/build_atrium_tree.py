"""Build the indoor ficus used at reception from a deterministic branching canopy."""
import bpy
import math
import random
import sys
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(42)
verts, faces, slots = [], [], []
def face(points, material):
    start = len(verts)
    verts.extend(points)
    faces.append(tuple(range(start,start+len(points))))
    slots.append(material)
def tube(start, end, lower, upper, mat, sides=12):
    axis = (end-start).normalized()
    tangent = axis.cross(Vector((1,0,0))).normalized()
    radial = axis.cross(tangent)
    def ring(center,r):
        return [center+r*(tangent*math.cos(i*math.tau/sides)+radial*math.sin(i*math.tau/sides)) for i in range(sides)]
    a,b = ring(start,lower),ring(end,upper)
    for i in range(sides):
        j=(i+1)%sides
        face([a[i],a[j],b[j],b[i]],mat)
    face(b,mat)
V=Vector
tube(V((0,0,0)),V((0,0,.55)),.29,.36,0,40)
tube(V((0,0,.55)),V((0,0,.57)),.32,.32,1,40)
tube(V((0,0,.57)),V((.04,.02,1.65)),.046,.025,2)
for i in range(32):
    angle=i*2.4
    z=.86+i*.028
    root=V((.02,0,z))
    reach=rng.uniform(.27,.62)
    tip=root+V((math.cos(angle)*reach,math.sin(angle)*reach,rng.uniform(.21,.47)))
    tube(root,tip,.017,.004,2,7)
    for j in range(18):
        pivot=root.lerp(tip,rng.uniform(.38,1))+V((rng.uniform(-.09,.09),rng.uniform(-.09,.09),rng.uniform(-.07,.11)))
        a=angle+rng.uniform(-1.6,1.6)
        length=rng.uniform(.075,.19)
        direction=V((math.cos(a),math.sin(a),rng.uniform(-.55,.5)))*length
        span=V((-math.sin(a),math.cos(a),0))*length*.23
        mid=pivot+direction*.52
        ridge=mid+V((0,0,.015))
        mat=rng.choice([3,4,5])
        for points in [[pivot,mid-span,ridge],[ridge,mid-span,pivot+direction],[ridge,pivot+direction,mid+span],[pivot,ridge,mid+span]]:
            face(points,mat)
mesh=bpy.data.meshes.new("Ficus canopy and stoneware")
mesh.from_pydata(verts,[],faces)
obj=bpy.data.objects.new("Reception ficus",mesh)
bpy.context.collection.objects.link(obj)
for name,color in [("Stoneware",(.40,.31,.22)),("Soil",(.09,.065,.04)),("Bark",(.21,.12,.066)),("Young leaves",(.19,.35,.12)),("Glossy leaves",(.063,.19,.08)),("Leaf shade",(.04,.13,.065))]:
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=(*color,1)
    mesh.materials.append(mat)
for poly,mat in zip(mesh.polygons,slots):
    poly.material_index=mat
bpy.ops.export_scene.gltf(filepath=sys.argv[-1],export_format="GLB")
