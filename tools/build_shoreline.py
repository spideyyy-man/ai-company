"""Original shoreline boulders. Build with Blender -b --factory-startup -t 1 --python-exit-code 1 -P tools/build_shoreline.py.
The candidate is docs-only. Add -- --review for separate wire and solid sheets.
"""
from math import cos, sin, exp
from pathlib import Path
import json
import sys
import struct

import bpy
import bmesh
from mathutils import noise, Vector

OUT = Path(__file__).resolve().parents[1] / "docs/campus/shoreline"
QA = Path.home() / ".agents/skills/blender-asset-qa/scripts"
sys.path.insert(0, str(QA))
import qa_check

# Centre, two radii, height, rotation, rake, and level of detail.
PIECES = [
    (-.31,.07,.45,.32,.44,-.18,.22,4),
    (.39,.14,.26,.30,.29,.48,-.13,3),
    (.19,-.25,.22,.11,.135,-.28,-.06,3),
    (-.23,-.357,.14,.09,.08,.17,.08,2),
    (.72,-.085,.088,.06,.084,.75,.16,2),
    (.54,-.246,.105,.063,.07,.5,-.05,2),
]


def sculpt(i, spec, material):
    cx, cy, a, b, height, yaw, rake, lod = spec
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=lod, radius=1)
    origin = Vector((12.1*i, 9.6, 3.31))
    for vert in bm.verts:
        d = vert.co.normalized()
        x,y,z = d
        # Rounded granite fracture planes with asymmetric breaks, slope and pitting.
        broad = noise.noise(d*1.9+origin)
        pitting = noise.noise(d*6.8+origin)
        radius = (abs(x)**3.2+abs(y)**3.2+abs(z)**3.2)**(-1/3.2)
        radius *= 1+.14*broad+.035*pitting
        # Intersect each ray with fracture and contact planes. Keep the angular
        # ordering of all vertices, including those on the flat underside.
        radius=min(radius, (.97+.08*broad)/max(.01,z+.26*x-.17*y),
                   (1.23+.05*pitting)/max(.01,z-.41*x+.36*y),
                   1.07/max(.01,x+.33*y+.18*z),
                   .58/max(.01,-z-rake*x))
        x,y,z = d*radius
        u,v = a*x,b*y
        vert.co = (cx+cos(yaw)*u-sin(yaw)*v,cy+sin(yaw)*u+cos(yaw)*v,
                   max(-.58,z+rake*x))
    low = min(v.co.z for v in bm.verts)
    high = max(v.co.z for v in bm.verts)
    for v in bm.verts:
        v.co.z = height*(v.co.z-low)/(high-low)
    mesh = bpy.data.meshes.new("ShoreStone%02d"%i)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    ob = bpy.data.objects.new(mesh.name,mesh)
    bpy.context.collection.objects.link(ob)
    mesh.materials.append(material)
    color = mesh.color_attributes.new(name="Minerals", type="FLOAT_COLOR", domain="POINT")
    for vert, attr in zip(mesh.vertices,color.data):
        p = vert.co
        grain = noise.noise(p*47+origin)
        stain = noise.noise(p*7+origin)
        seam = sin(30*(p.z+rake*p.x+.14*p.y+.024*stain)+i)
        quartz = exp(-seam*seam*20)
        dry = min(1,p.z/.09)
        lum = (.265+.072*grain+.12*stain+.19*quartz)*(.44+.56*dry)
        attr.color=(lum*1.04,lum*(.95+.055*stain),lum*(.84+.07*i),1)
    for f in mesh.polygons:
        f.use_smooth=True
    return ob


def build():
    if not bpy.app.background or bpy.data.filepath:
        raise RuntimeError("Requires a fresh background instance")
    OUT.mkdir(exist_ok=True,parents=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    material = bpy.data.materials.new("Mineral weathering")
    material.use_nodes = True
    graph=material.node_tree
    base=next(n for n in graph.nodes if n.type=="BSDF_PRINCIPLED")
    base.inputs["Roughness"].default_value=.79
    col=graph.nodes.new("ShaderNodeVertexColor")
    col.layer_name="Minerals"
    graph.links.new(col.outputs["Color"],base.inputs["Base Color"])
    parts=[sculpt(i,spec,material) for i,spec in enumerate(PIECES)]
    report={}
    for ob in parts:
        ob.select_set(True)
        bpy.context.view_layer.objects.active=ob
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(island_margin=.013)
        bpy.ops.object.mode_set(mode="OBJECT")
        ob.select_set(False)
        report[ob.name]=qa_check.run(objects=[ob.name],profile="game")
    (OUT/"qa.json").write_text(json.dumps(report,indent=2))
    assert all(r["pass"] and r["ground_z"]==0 for r in report.values()), report
    for ob in parts:
        ob.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.join()
    obj=parts[0]
    obj.name="ShorelineGranite"
    target=OUT/"shoreline.glb"
    bpy.ops.export_scene.gltf(filepath=str(target),export_format="GLB", use_selection=True)
    binary=target.read_bytes()
    length=struct.unpack_from("<I",binary,12)[0]
    doc=json.loads(binary[20:20+length])
    primitive,=doc["meshes"][0]["primitives"]
    assert "COLOR_0" in primitive["attributes"] and "NORMAL" in primitive["attributes"]
    tris=doc["accessors"][primitive["indices"]]["count"]//3
    assert tris<=2300 and len(binary)<170000
    print("Shoreline validation:",tris,"triangles",len(binary),"bytes",tuple(obj.dimensions))
    if "--review" in sys.argv:
        import review_shots
        for mode in ["random","wire","solid"]:
            review_shots.run(objects=[obj.name], mode=mode, views=["front","top","three_quarter"],
                             res=240, out=str(OUT/(mode+".png")))


if __name__=="__main__":
    build()

