"""Renders the home screen icons from the ship in public/models/geimhvalir.glb.

Run with `pnpm icon`. The ship stays inside the middle 80%, so Android can cut the picture into any shape.
"""
import bpy, math, os
from mathutils import Vector

PUBLIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public")
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.join(PUBLIC, "models", "geimhvalir.glb"))
ship = bpy.data.objects["player"]
for o in scene.objects: o.hide_render = o is not ship
ship.parent = None; ship.location = (0, 0, 0)

def material(name, build):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    build(t, lambda kind, **k: node(t, kind, k), t.links.new); return m
def node(t, kind, props):
    n = t.nodes.new(kind)
    for k, v in props.items(): setattr(n, k, v)
    return n

def hull(t, new, link):
    s, out = new("ShaderNodeBsdfPrincipled"), new("ShaderNodeOutputMaterial")
    col = new("ShaderNodeAttribute", attribute_name=ship.data.color_attributes[0].name)
    link(col.outputs["Color"], s.inputs["Base Color"]); link(col.outputs["Color"], s.inputs["Emission Color"])
    for name, to in (("_GLOW", "Emission Strength"), ("_METAL", "Metallic"), ("_ROUGH", "Roughness")):
        link(new("ShaderNodeAttribute", attribute_name=name).outputs["Fac"], s.inputs[to])
    link(s.outputs[0], out.inputs[0])
ship.data.materials.clear(); ship.data.materials.append(material("hull", hull))

box = [ship.matrix_world @ Vector(c) for c in ship.bound_box]
mid = sum(box, Vector()) / 8; size = max(max(c[i] for c in box) - min(c[i] for c in box) for i in (0, 1))
print("ship", mid, size)

def sky(t, new, link):  # an ember glow behind the ship, fading to the game's near-black
    co, dist, ramp, e, out = new("ShaderNodeTexCoord"), new("ShaderNodeVectorMath", operation="LENGTH"), new("ShaderNodeValToRGB"), new("ShaderNodeEmission"), new("ShaderNodeOutputMaterial")
    r = ramp.color_ramp; r.elements[0].color = (.95, .16, .03, 1); r.elements[1].position = .95; r.elements[1].color = (.012, .003, .006, 1)
    r.elements.new(.45).color = (.20, .02, .025, 1)
    link(co.outputs["Object"], dist.inputs[0]); link(dist.outputs["Value"], ramp.inputs[0]); link(ramp.outputs[0], e.inputs[0]); link(e.outputs[0], out.inputs[0])
bpy.ops.mesh.primitive_plane_add(size=2, location=(mid.x, mid.y, mid.z - size)); back = bpy.context.object
back.scale = (size * .85,) * 3; back.data.materials.append(material("sky", sky))

cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); scene.collection.objects.link(cam); scene.camera = cam
cam.data.type = "ORTHO"; cam.data.ortho_scale = size * 1.55; cam.location = (mid.x, mid.y, mid.z + size * 2)
for at, power, colour in (((-3, 4, 5), 5, (1, .86, .74)), ((4, -3, 2), 3, (1, .35, .15)), ((3, 4, 3), 1.5, (.5, .8, 1))):
    l = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); l.data.energy = power; l.data.color = colour
    l.rotation_euler = Vector(at).to_track_quat("Z", "Y").to_euler(); scene.collection.objects.link(l)

scene.render.engine = "CYCLES"; scene.cycles.samples = 128; scene.cycles.use_denoising = True
scene.view_settings.view_transform = "Standard"; scene.render.image_settings.file_format = "PNG"; scene.render.image_settings.color_mode = "RGB"
for px in (512, 192, 180):
    scene.render.resolution_x = scene.render.resolution_y = px; scene.render.filepath = os.path.join(PUBLIC, f"icon-{px}.png"); bpy.ops.render.render(write_still=True)
