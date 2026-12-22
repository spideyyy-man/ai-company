"""AI Company, original atrium kit. Run only in a factory-startup Blender background process.
Runtime axes in metres (X east, Y up, Z towards arrival). UV repeats per metre.
The two sliding leaves have independent pivots. Other parts batch by PBR finish.
"""
from pathlib import Path
import json, struct, sys, tempfile
import bpy, bmesh
from mathutils import Matrix

if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError("Run with blender -b --factory-startup only")
bpy.ops.wm.read_factory_settings(use_empty=True)
root = Path(__file__).resolve().parents[1]
qa = Path.home()/".agents/skills/blender-asset-qa/scripts"
sys.path.insert(0, str(qa))
import qa_check, review_shots

parts = {}
def block(finish, x,y,z, w,h,d, bevel=.009, group="Atrium"):
    if (group,finish) not in parts:
        parts[group,finish]=bmesh.new()
    bm=parts[group,finish]
    matrix=Matrix.Translation((x,-z,y)) @ Matrix.Diagonal((w,d,h,1))
    verts=bmesh.ops.create_cube(bm,size=1,matrix=matrix)["verts"]
    if bevel:
        edges=list({e for v in verts for e in v.link_edges})
        bmesh.ops.bevel(bm,geom=edges,offset=min(bevel,.19*min(w,d,h)),segments=2 if bevel>.02 else 1,affect="EDGES")

# Recessed base and flush stone finish, with full-height clerestory.
block("Plinth",0,.014,7.53,16.08,.088,8.945)
block("Limestone",0,.06,7.53,15.99,.032,8.90,.005)
block("Bronze",0,6.57,6.9,16.8,.36,8.3,.028)
block("Plinth",0,6.80,6.9,16.54,.14,8.1)
block("Rib",0,6.39,6.9,16.41,.07,8.23)
block("Oak",0,6.34,6.9,15.99,.045,7.8)
# South porch, concealed sliding tracks, inlaid guidance strips.
block("Bronze",0,3.31,11.26,8.03,.34,1.98,.035)
block("Oak",0,3.133,11.36,7.92,.038,1.66,.005)
block("Light",0,3.107,11.97,7.60,.022,.044,0)
block("Rib",0,3.04,10.57,6.42,.17,.31)
block("Bronze",0,4.21,10.61,8.42,1.52,.25,.028)
block("Rib",0,4.989,10.67,8.42,.048,.29)
block("Rib",0,.079,10.58,6.33,.014,.19,.002)
block("Bronze",0,3.32,3.32,5.8,.6,.168)
for s in (-1,1):
    block("Rib",s*1.36,.079,7.5,.034,.01,8.85,0)
    block("Bronze",s*3.18,1.6,10.84,.165,3.18,.67)
    block("Plinth",s*7.75,3.22,10.46,.52,6.44,.64,.035)
    block("Plinth",s*7.75,3.22,3.36,.52,6.44,.397,.035)
    # Front glazing, fluted sun screens on shoulders, weather flashing.
    block("Glazing",s*4.58,3.23,10.47,6.13,6.22,.036,0)
    for i in range(5):
        block("Bronze",s*(1.56+i*1.5),3.24,10.50,.085,6.32,.17)
    for i in range(10):
        block("Oak",s*(4.37+i*.319),3.25,10.698,.095,6.22,.29)
    # Floor-to-ceiling sidelights. Leave a view and exit to the lake at z=4.
    block("Glazing",s*7.76,3.23,7.70,.036,6.22,5.48,0)
    for i in range(4):
        block("Bronze",s*7.76,3.24,5+i*1.37,.17,6.32,.085)
    block("Bronze",s*7.76,3.034,6.88,.19,.116,7.18)
    block("Bronze",s*7.76,4.965,6.88,.19,.126,7.18)
    block("Glazing",s*7.76,4.72,4.16,.036,3.21,1.66,0)
    block("Limestone",s*5.13,1.562,3.337,4.963,3.08,.212)
    block("Glazing",s*5.13,4.72,3.31,4.98,3.21,.036,0)
    for i in range(4):
        block("Bronze",s*(2.64+1.65*i),4.72,3.31,.086,3.32,.16)
    block("Bronze",s*2.64,1.546,3.31,.11,3.074,.24)
    block("Bronze",s*4.8,.12,10.48,6.48,.16,.159)
    block("Bronze",s*7.76,.128,7.71,.155,.15,5.45)
    # Pendant fixtures on suspended cables.
    for z in (6.42,8.72):
        for x in (2.68,5.93):
            block("Bronze",s*x,5.44,z,.022,1.86,.022,0)
        block("Bronze",s*4.3,4.5,z,3.75,.09,.129)
        block("Light",s*4.3,4.45,z,3.70,.028,.1,0)
    # Automatic glass doors, bottom rails and manifestation bands.
    leaf="West" if s<0 else "East"
    def door(material,x,y,w,h,d):
        block(material,s*x,y,10.625,w,h,d,0,leaf)
    door("Glazing",.772,1.53,1.497,2.824,.041)
    for x in (.026,1.52):
        door("Bronze",x,1.53,.051,2.86,.084)
    for y in (.16,2.9):
        door("Bronze",.77,y,1.52,.108,.075)
    for y in (1.12,1.21):
        door("Rib",.775,y,1.456,.026,.058)
    # Reception and directory with recessed bronze base, stone worktop, oak battens.
    x=s*4.9
    block("Bronze",x,.535,5.35,3.81,.99,.78,.05)
    for j in range(35):
        block("Oak",x-1.8+j*.106,.587,5.765,.083,.789,.081,.007)
    block("Limestone",x,1.038,5.35,3.99,.107,1.013,.036)
    block("Light",x,.979,5.795,3.78,.018,.063,0)
    block("Bronze",x,1.856,5.26,3.46,1.58,.135,.04)
    block("Rib",x,2.636,5.258,3.4,.031,.171)
block("Glazing",0,4.76,10.47,3.1,3.16,.036,0)
block("Glazing",0,4.91,3.31,5.27,2.76,.036,0)
for z in (3.31,10.48):
    for y in (3.055,4.96):
        block("Bronze",0,y,z,15.41,.11,.178)
# Floor level power strip and apron lighting.
block("Bronze",0,.078,11.74,5.92,.013,.13,0)
for x in (-1,1):
    block("Light",x*2.8,6.29,6.88,.08,.076,6.83,0)

def linear(hexcolor):
    return tuple((c/255)**2.2 for c in bytes.fromhex(hexcolor))+(1,)
materials={}
for name,color,roughness,metal in [
    ("Bronze","414843",.32,.52),("Limestone","e2daca",.45,.01),
    ("Plinth","b5afa0",.68,0),("Glazing","87bed0",.16,.19),
    ("Rib","cea56a",.29,.55),("Oak","c28b58",.53,0),("Light","ffe3bb",.32,0)]:
    m=bpy.data.materials.new(name)
    bsdf=next(n for n in m.node_tree.nodes if n.type=="BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value=linear(color)
    bsdf.inputs["Roughness"].default_value=roughness
    bsdf.inputs["Metallic"].default_value=metal
    if name=="Light":
        bsdf.inputs["Emission Color"].default_value=linear(color)
        bsdf.inputs["Emission Strength"].default_value=2.2
    materials[name]=m

objects=[]
for (group,finish),bm in parts.items():
    bm.normal_update()
    uv=bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        dominant=max(range(3),key=lambda i:abs(face.normal[i]))
        i,j=[n for n in range(3) if n!=dominant]
        for loop in face.loops:
            loop[uv].uv=(loop.vert.co[i],loop.vert.co[j])
    mesh=bpy.data.meshes.new(group+finish)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(materials[finish])
    ob=bpy.data.objects.new(mesh.name,mesh)
    bpy.context.scene.collection.objects.link(ob)
    objects.append(ob.name)
bpy.context.view_layer.update()
result=qa_check.run(objects=objects,profile="game")
print("Geometry", {k:v["tris"] for k,v in result["objects"].items()})
print("QA", result["pass"], result["errors"][:6], result["warnings"][:12],str(result.get("zfighting"))[:1500])
assert result["pass"]
out=root/"public/palace/headquarters.glb"
assert bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", export_yup=True, export_animations=False)=={"FINISHED"}
data=out.read_bytes()
doc=json.loads(data[20:20+struct.unpack_from("<I",data,12)[0]])
tris=sum(doc["accessors"][p["indices"]]["count"]//3 for mesh in doc["meshes"] for p in mesh["primitives"])
assert len(doc["meshes"])==len(objects) and len(doc["materials"])==7 and 0<tris<30000
assert all("NORMAL" in p["attributes"] and "TEXCOORD_0" in p["attributes"] for mesh in doc["meshes"] for p in mesh["primitives"])
print("Export",out,len(data),tris)
if "--shots" in sys.argv:
    for mode in ["random","wire"]:
        print(review_shots.run(objects=objects,mode=mode,res=320,out=str(Path(tempfile.gettempdir())/("hq-"+mode+".png"))))
