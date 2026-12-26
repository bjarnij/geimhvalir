"""Builds every Geimhvalir model and writes public/models/geimhvalir.glb.

Run with `pnpm models`. Each vertex carries its own look, so the game can draw
any model with one shared material:
  Col    rgb base colour (ambient occlusion baked in); glow colour where _GLOW > 0
  _GLOW  emissive strength     _METAL / _ROUGH  surface
  _FLEX  how far the vertex flaps or sways when animated
Blender +Y is forward for the player; creatures face -Y (towards the player).
"""
import bpy, bmesh, math, os, random, time
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "models", "geimhvalir.glb")
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
V = Vector

# ---------------------------------------------------------------- palette
HULL = (0.62, 0.66, 0.70); HULL_DK = (0.07, 0.085, 0.11); ACCENT = (0.85, 0.12, 0.04)
CYAN = (0.10, 0.75, 1.0); GLASS = (0.02, 0.05, 0.08)
BONE = (0.62, 0.50, 0.36); FLESH = (0.24, 0.045, 0.05); SHELL = (0.13, 0.10, 0.12)
BRONZE = (0.34, 0.17, 0.08); GUNMETAL = (0.09, 0.10, 0.12)
AMBER = (1.0, 0.36, 0.04); LIME = (0.55, 1.0, 0.12); ROCK = (0.13, 0.105, 0.10)

def lerp(a, b, t): return a + (b - a) * t
def mix(a, b, t):
    t = max(0.0, min(1.0, t)); return tuple(lerp(x, y, t) for x, y in zip(a, b))
def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def fbm(p, o=4): return noise.fractal(V(p), 1.0, 2.0, o)

# ---------------------------------------------------------------- shapes
def obj_from(bm, name="part"):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob); return ob

def bake(ob):
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear(); ob.data = me; return ob

def rings(rs, cap=True):
    bm = bmesh.new(); vs = [[bm.verts.new(p) for p in r] for r in rs]; n = len(rs[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if cap: bm.faces.new(vs[0]); bm.faces.new(vs[-1])
    return obj_from(bm)

def loft(secs, n=20, x=0.0):
    """secs: (y, half width, half height, z centre, squareness)"""
    out = []
    for y, w, h, z, e in secs:
        r = []
        for i in range(n):
            a = 2 * math.pi * i / n; c, s = math.cos(a), math.sin(a)
            r.append((x + w * math.copysign(abs(c) ** (2 / e), c), y, z + h * math.copysign(abs(s) ** (2 / e), s)))
        out.append(r)
    return rings(out)

def tube(pts, radii, n=8):
    pts = [V(p) for p in pts]; out = []; up = V((0.13, 0.21, 1)).normalized()
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        s = d.cross(up)
        if s.length < 0.05: s = d.cross(V((1, 0, 0)))
        s.normalize(); up = s.cross(d).normalized()
        out.append([p + (s * math.cos(2 * math.pi * k / n) + up * math.sin(2 * math.pi * k / n)) * radii[i] for k in range(n)])
    return rings(out)

def bez(a, b, c, d, n=10):
    a, b, c, d = map(V, (a, b, c, d))
    return [a * (1 - t) ** 3 + b * 3 * t * (1 - t) ** 2 + c * 3 * t * t * (1 - t) + d * t ** 3 for t in (i / (n - 1) for i in range(n))]

def horn(a, b, c, d, r, n=10, seg=8, tip=0.02):
    return tube(bez(a, b, c, d, n), [lerp(r, tip, (i / (n - 1)) ** 1.3) for i in range(n)], seg)

def plate(poly, z0, th, bevel=0.03):
    """poly: (x, y[, z offset, thickness scale])"""
    bm = bmesh.new(); top = []; bot = []
    for p in poly:
        dz = p[2] if len(p) > 2 else 0; k = p[3] if len(p) > 3 else 1
        top.append(bm.verts.new((p[0], p[1], z0 + dz + th * k / 2))); bot.append(bm.verts.new((p[0], p[1], z0 + dz - th * k / 2)))
    n = len(poly); bm.faces.new(top); bm.faces.new(bot[::-1])
    for i in range(n): bm.faces.new((top[i], bot[i], bot[(i + 1) % n], top[(i + 1) % n]))
    ob = obj_from(bm)
    if bevel:
        m = ob.modifiers.new("b", "BEVEL"); m.width = bevel; m.segments = 2; m.limit_method = "ANGLE"; bake(ob)
    return ob

def ball(p, s, sub=3):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    s = (s, s, s) if isinstance(s, (int, float)) else s
    for v in bm.verts: v.co = V((v.co.x * s[0] + p[0], v.co.y * s[1] + p[1], v.co.z * s[2] + p[2]))
    return obj_from(bm)

def cyl(a, b, ra, rb, n=20): return tube([a, b], [ra, rb], n)
def torus(c, R, r, axis="Y", n=28, m=8):
    bm = bmesh.new(); vs = []
    for i in range(n):
        a = 2 * math.pi * i / n; row = []
        for j in range(m):
            b = 2 * math.pi * j / m; q = R + r * math.cos(b); h = r * math.sin(b)
            p = (q * math.cos(a), h, q * math.sin(a)) if axis == "Y" else (q * math.cos(a), q * math.sin(a), h)
            row.append(bm.verts.new((p[0] + c[0], p[1] + c[1], p[2] + c[2])))
        vs.append(row)
    for i in range(n):
        for j in range(m): bm.faces.new((vs[i][j], vs[(i + 1) % n][j], vs[(i + 1) % n][(j + 1) % m], vs[i][(j + 1) % m]))
    return obj_from(bm)

def join(obs):
    bm = bmesh.new()
    for o in obs: bm.from_mesh(o.data); bpy.data.objects.remove(o)
    return obj_from(bm)

def fuse(obs, voxel, iters=6, disp=0.0, freq=1.0, ridge=0.0, tris=None):
    """Melts overlapping shapes into a single organic skin."""
    ob = join(obs)
    m = ob.modifiers.new("r", "REMESH"); m.mode = "VOXEL"; m.voxel_size = voxel
    m = ob.modifiers.new("s", "SMOOTH"); m.factor = 0.5; m.iterations = iters; bake(ob)
    if disp or ridge:
        ob.data.update(); ns = [v.normal.copy() for v in ob.data.vertices]
        for v, nn in zip(ob.data.vertices, ns):
            d = fbm(v.co * freq) * disp
            if ridge: d -= ridge * (1 - min(1, abs(noise.noise(v.co * freq * 1.7)) * 5)) 
            v.co += nn * d
    if tris:
        n = sum(len(p.vertices) - 2 for p in ob.data.polygons)
        if n > tris: m = ob.modifiers.new("d", "DECIMATE"); m.ratio = tris / n; bake(ob)
    return ob

def mirrored(ob):
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for v in bm.verts: v.co.x *= -1
    bmesh.ops.reverse_faces(bm, faces=bm.faces); return obj_from(bm)

# ---------------------------------------------------------------- models
class Model:
    def __init__(self, name): self.name = name; self.parts = []; print("model", name, flush=True)
    def add(self, ob, col, metal=0.1, rough=0.55, glow=0.0, flex=0.0, sharp=None, both=False):
        """col / glow / flex may be constants or functions of position."""
        for o in ([ob, mirrored(ob)] if both else [ob]):
            me = o.data; n = len(me.vertices)
            f = lambda q, v: q(v.co) if callable(q) else q
            c = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
            at = {k: me.attributes.new(k, "FLOAT", "POINT") for k in ("_GLOW", "_METAL", "_ROUGH", "_FLEX")}
            for i, v in enumerate(me.vertices):
                c.data[i].color = (*f(col, v)[:3], 1)
                for k, q in (("_GLOW", glow), ("_METAL", metal), ("_ROUGH", rough), ("_FLEX", flex)): at[k].data[i].value = f(q, v)
            for p in me.polygons: p.use_smooth = True
            if sharp: me.set_sharp_from_angle(angle=math.radians(sharp))
            self.parts.append(o)
        return self
    def done(self, ao=1.0, rays=28):
        for o in bpy.data.objects: o.select_set(False)
        for o in self.parts: o.select_set(True)
        bpy.context.view_layer.objects.active = self.parts[0]
        bpy.ops.object.join(); ob = bpy.context.view_layer.objects.active
        ob.name = self.name; ob.data.name = self.name; me = ob.data
        bm = bmesh.new(); bm.from_mesh(me); tree = BVHTree.FromBMesh(bm); bm.free()
        size = max(ob.dimensions) or max((v.co.length for v in me.vertices)); reach = size * 0.28
        rnd = random.Random(4); dirs = []
        while len(dirs) < rays:
            d = V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
            if 0.1 < d.length < 1: dirs.append(d.normalized())
        c = me.color_attributes["Col"]; g = me.attributes["_GLOW"]
        for i, v in enumerate(me.vertices):
            if g.data[i].value > 0.4: continue
            occ = 0.0; tot = 0.0; o = v.co + v.normal * size * 0.004
            for d in dirs:
                k = d.dot(v.normal)
                if k < 0: d = -d; k = -k
                tot += k; h = tree.ray_cast(o, d, reach)
                if h[0] is not None: occ += k * (1 - 0.6 * h[3] / reach)
            a = 1 - ao * 0.88 * occ / tot; q = c.data[i].color
            c.data[i].color = (q[0] * a, q[1] * a, q[2] * a, 1)
        me.color_attributes.active_color = me.color_attributes["Col"]
        me.color_attributes.render_color_index = me.color_attributes.find("Col") if hasattr(me.color_attributes, "find") else 0
        print("   tris", sum(len(p.vertices) - 2 for p in me.polygons), flush=True)

def veins(base, glowc, freq, width, amt=1.0, where=None):
    """Glowing cracks: returns matching (colour, glow) functions."""
    def k(p):
        q = 1 - smooth(0, width, abs(noise.noise(V(p) * freq + V((3.1, 7.7, 1.3)))))
        return q * (where(p) if where else 1)
    return (lambda p: mix(base(p) if callable(base) else base, glowc, k(p) * 1.4)), (lambda p: k(p) ** 2 * amt)

def mottled(a, b, f=2.0): return lambda p: mix(a, b, 0.5 + 0.9 * fbm(V(p) * f))

def player():
    m = Model("player")
    hull = lambda p: HULL if abs(p.x) > 0.045 or p.z < 0.1 else HULL_DK
    m.add(loft([(1.95, .015, .012, -.02, 2), (1.6, .07, .05, -.015, 2.2), (1.1, .15, .10, 0, 2.6), (.55, .235, .165, .02, 3), (0, .30, .20, .03, 3.2),
                (-.5, .33, .19, .03, 3.4), (-.95, .27, .155, .03, 3.4), (-1.15, .19, .11, .03, 3)], 28), hull, .75, .32, sharp=40)
    m.add(loft([(.95, .02, .02, .13, 2), (.75, .095, .09, .15, 2), (.4, .135, .15, .165, 2), (.05, .12, .14, .17, 2), (-.28, .03, .04, .19, 2)], 20), GLASS, .3, .06)
    m.add(plate([(.0, -.22), (.05, -.1), (.055, -.85), (0, -.95)], .23, .12, .015), ACCENT, .4, .4, both=True, sharp=30)
    # main wings, swept with a downward crank
    m.add(plate([(.2, .62, 0, 1), (.62, .1, 0, .9), (1.42, -.62, -.13, .4), (1.47, -.98, -.13, .35), (1.12, -.86, -.08, .5), (.62, -.74, 0, .9), (.22, -.82, 0, 1)], .0, .11, .02), HULL, .7, .35, both=True, sharp=30)
    m.add(plate([(.42, .2, .0, 1), (.62, .02, 0, 1), (1.30, -.60, -.105, .7), (1.24, -.70, -.095, .7), (.60, -.18, 0, 1), (.42, -.05, 0, 1)], .055, .05, .01), HULL_DK, .8, .4, both=True, sharp=30)
    m.add(plate([(.72, -.28, -.02), (.83, -.38, -.035), (.83, -.80, -.035), (.72, -.765, -.02)], .055, .04, .006), ACCENT, .4, .4, both=True, sharp=30)
    # canards and tail fins
    m.add(plate([(.13, 1.02), (.46, .72, 0, .5), (.47, .62, 0, .5), (.17, .72)], .0, .05, .01), HULL, .7, .35, both=True, sharp=30)
    fin = plate([(-.95, 0), (-1.28, .42), (-1.42, .42), (-1.2, 0)], 0, .045, .01)
    for v in fin.data.vertices: x, y, z = v.co; v.co = (.40 + z + y * .35, x + .1, .1 + y)
    m.add(fin, lambda p: ACCENT if p.z > .38 else HULL, .6, .35, both=True, sharp=30)
    # engines
    m.add(loft([(.22, .10, .07, 0, 3), (.05, .15, .13, 0, 3.4), (-.75, .165, .15, 0, 3), (-1.12, .13, .125, 0, 2.2)], 24, x=.44), HULL_DK, .85, .35, both=True, sharp=40)
    m.add(loft([(.235, .075, .045, 0, 3), (.215, .08, .05, 0, 3)], 20, x=.44), CYAN, 0, .5, glow=.8, both=True)
    for y in (-.2, -.42, -.64): m.add(torus((.44, y, 0), .168, .014), HULL, .9, .3, both=True)
    m.add(torus((.44, -1.12, 0), .125, .022), CYAN, .2, .5, glow=2.2, both=True)
    m.add(cyl((.44, -1.06, 0), (.44, -1.10, 0), .11, .10), CYAN, .2, .5, glow=3.0, both=True)
    # guns and lights
    m.add(cyl((.20, .35, -.05), (.20, 1.1, -.05), .04, .028, 10), GUNMETAL, .9, .3, both=True)
    m.add(cyl((1.45, -1.0, -.13), (1.45, -.1, -.13), .045, .022, 10), GUNMETAL, .9, .3, both=True)
    m.add(ball((1.47, -.98, -.13), .045, 2), ACCENT, 0, .5, glow=2.5, both=True)
    m.add(plate([(.335, .15), (.36, .1), (.36, -.6), (.335, -.65)], .09, .02, 0), CYAN, 0, .5, glow=1.4, both=True)
    m.done(.8)

def spore():
    m = Model("spore"); rnd = random.Random(2)
    body = fuse([ball((0, 0, 0), .8, 4)] + [ball(V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))).normalized() * .55, rnd.uniform(.28, .42), 3) for _ in range(9)], .07, 5, .10, 2.4, .05, 3600)
    c, g = veins(mottled(FLESH, SHELL, 1.8), AMBER, 1.5, .10, 2.6)
    m.add(body, c, .15, .38, glow=g)
    for i in range(20):
        a = i * 2.39996; z = 1 - 2 * (i + .5) / 20; r = math.sqrt(1 - z * z); d = V((r * math.cos(a), r * math.sin(a), z)); s = d.cross(V((0, 0, 1)) if abs(z) < .9 else V((1, 0, 0))).normalized() * .22
        L = 1.35 + .3 * rnd.random()
        m.add(horn(d * .62, d * .95, d * 1.15 + s * .4, d * L + s, .15, 7, 7), lambda p: mix(FLESH, BONE, (p.length - .75) * 2.2), .15, .42, flex=lambda p: max(0, p.length - .8) * .25)
    m.done()

def wasp():
    m = Model("wasp")
    c, g = veins(mottled(SHELL, BRONZE, 2.5), AMBER, 2.2, .07, 2.2, lambda p: smooth(0, .3, p.y))
    m.add(fuse([ball((0, -.35, 0), (.32, .42, .26), 3), ball((0, .15, .04), (.36, .40, .30), 3), ball((0, .62, 0), (.27, .45, .24), 3), ball((0, 1.05, -.04), (.13, .4, .12), 3)], .05, 3, .03, 3, 0, 2600), c, .55, .32, glow=g)
    for i, y in enumerate((.35, .6, .85, 1.08)): m.add(torus((0, y, 0), .27 - i * .045, .03, n=18, m=6), BRONZE, .8, .3)
    m.add(horn((0, 1.3, -.04), (0, 1.55, 0), (0, 1.75, .15), (0, 1.85, .4), .07), BONE, .2, .4)
    m.add(horn((.14, -.62, -.04), (.42, -.9, -.05), (.36, -1.3, -.05), (.05, -1.42, -.05), .085), BONE, .3, .35, both=True)
    m.add(ball((.2, -.6, .12), (.11, .15, .10), 2), AMBER, 0, .3, glow=2.6, both=True)
    fl = lambda p: max(0, abs(p.x) - .25) * .55
    wing = lambda p: mix((.16, .03, .03), AMBER, smooth(.9, 1.75, abs(p.x)))
    gl = lambda p: smooth(1.0, 1.8, abs(p.x)) * 1.1
    m.add(plate([(.18, .05), (.95, -.42, .12, .6), (1.75, -.38, .22, .3), (1.55, .0, .2, .4), (.9, .22, .1, .7), (.2, .3)], .12, .05, .012), wing, .5, .3, glow=gl, flex=fl, both=True, sharp=30)
    m.add(plate([(.18, .35), (.75, .30, .04, .6), (1.4, .62, .08, .3), (1.15, .85, .06, .4), (.6, .62, .03, .7), (.18, .52)], .06, .045, .012), wing, .5, .3, glow=gl, flex=lambda p: -fl(p), both=True, sharp=30)
    m.done()

def manta():
    m = Model("manta"); nx, ny = 44, 22; W = 2.3
    bm = bmesh.new(); top = []; bot = []
    for i in range(nx + 1):
        x = lerp(-1, 1, i / nx); a = abs(x); f = -1.0 + 1.55 * a ** 1.5 + (.22 * math.exp(-(a * 7 - .9) ** 2) * -1); b = .95 - .55 * a + .3 * a * a
        rt, rb = [], []
        for j in range(ny + 1):
            t = j / ny; y = lerp(f, b, t); e = max(0, math.sin(math.pi * t ** .75)); th = (.42 * math.exp(-(a * 3.2) ** 2) + .10 * (1 - a)) * e ** .7
            z = .28 * a * a * 1.2; rt.append(bm.verts.new((x * W, y, z + th + .012 * math.sin(a * 38) * e))); rb.append(bm.verts.new((x * W, y, z - th * .55 - .004)))
        top.append(rt); bot.append(rb)
    for i in range(nx):
        for j in range(ny):
            bm.faces.new((top[i][j], top[i + 1][j], top[i + 1][j + 1], top[i][j + 1])); bm.faces.new((bot[i][j], bot[i][j + 1], bot[i + 1][j + 1], bot[i + 1][j]))
        for j in (0, ny): bm.faces.new((top[i][j], bot[i][j], bot[i + 1][j], top[i + 1][j]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.003)
    def spots(p):
        a = abs(p.x); k = max(0, 1 - abs(((a * 3.2) % 1) - .5) * 5) * max(0, 1 - abs(p.y - (.05 + .12 * a) ) * 7); return k if a > .35 and p.z > .28 * (a / W) ** 2 * 1.2 else 0
    base = lambda p: mix(mottled((.05, .07, .10), (.12, .07, .12), 2)(p), BRONZE, smooth(1.2, 2.3, abs(p.x)))
    m.add(obj_from(bm), lambda p: mix(base(p), LIME, spots(p) * 1.5), .5, .28, glow=lambda p: spots(p) * 2.4, flex=lambda p: (abs(p.x) / W) ** 1.7 * .8)
    m.add(horn((0, .8, 0), (0, 1.5, .05), (.1, 2, .1), (0, 2.6, .05), .11, 12), BRONZE, .6, .35, flex=lambda p: max(0, p.y - .9) * .25)
    m.add(horn((.24, -1.0, 0), (.34, -1.4, 0), (.3, -1.6, -.02), (.12, -1.75, -.02), .10), BONE, .3, .35, both=True)
    m.add(ball((.33, -.78, .2), (.10, .15, .08), 2), LIME, 0, .3, glow=2.6, both=True)
    for i in range(5): y = -.45 + i * .27; m.add(horn((0, y, .36), (0, y + .02, .55), (0, y + .12, .65), (0, y + .28, .68 - i * .04), .07, 6, 6), BONE, .3, .4)
    m.done()

def rockmesh(seed, r=1.0, sub=4, tris=None, sq=(1, 1, 1)):
    ob = ball((0, 0, 0), 1, sub); o = V((seed * 13.7, seed * 5.1, seed * 9.3))
    for v in ob.data.vertices:
        d = v.co.normalized(); k = 1 + .42 * noise.noise(d * 1.1 + o) + .22 * fbm(d * 2.3 + o)
        cr = noise.voronoi(d * 1.7 + o)[0][0]; k -= .24 * (1 - smooth(0, .42, cr)) 
        v.co = V((d.x * sq[0], d.y * sq[1], d.z * sq[2])) * k * r
    return ob

def rocks():
    for i in range(3):
        m = Model(f"rock{i}"); c, g = veins(mottled(ROCK, (.24, .17, .14), 1.4), (1, .16, .03), 1.1, .035, .9, lambda p: smooth(.1, .5, noise.noise(V(p) * .9 + V((i, 0, 4)))))
        m.add(rockmesh(i + 1, 1, 4, sq=((1.1, .9, .85), (.85, 1.2, .8), (1, 1, 1))[i]), c, .15, .85, glow=g); m.done(.9)

def polyp():
    m = Model("polyp"); m.add(rockmesh(7, 1.35, 4, sq=(1.1, 1.05, .55)), mottled(ROCK, (.22, .15, .13), 1.5), .15, .85)
    c, g = veins(mottled(FLESH, (.32, .10, .07), 2), LIME, 1.8, .08, 1.6)
    m.add(fuse([ball((0, 0, .55), (.72, .72, .5), 3), ball((.5, .3, .45), .35), ball((-.5, .25, .45), .33), ball((0, -.45, .5), .4)], .07, 5, .06, 2.5, .04, 2400), c, .15, .35, glow=g)
    for x, y, h, r in ((0, -.35, 1.25, .30), (.55, .3, 1.0, .2), (-.52, .28, 1.05, .22), (.1, .5, .9, .16)):
        t = (x * 1.35, y * 1.35 - .08, h); a = (x, y, .5)
        m.add(tube([a, (x * 1.1, y * 1.1, h * .7), t], [r * .8, r * .72, r * 1.15], 14), mottled(FLESH, BRONZE, 3), .3, .4, flex=lambda p: max(0, p.z - .7) * .25)
        m.add(torus(t, r * 1.08, .05, "Z", 18, 6), BONE, .3, .4, flex=.12)
        m.add(ball((t[0], t[1], t[2] + .02), (r * .9, r * .9, r * .45), 2), LIME, 0, .4, glow=2.2, flex=.12)
    m.done()

def nautilus():
    m = Model("nautilus"); pts, rad = [], []; N = 120
    for i in range(N):
        t = i / (N - 1); th = t * 4.4 * math.pi; R = .16 * math.exp(.152 * th); pts.append((R * math.cos(th + 1.2), R * math.sin(th + 1.2), 0)); rad.append(R * .52 * (1 + .05 * math.sin(i * 1.05)))
    end = V(pts[-1]); prev = V(pts[-2]); d = (end - prev).normalized(); ang = math.atan2(-1, 0) - math.atan2(d.y, d.x); rot = Matrix.Rotation(ang, 3, "Z"); pts = [rot @ V(p) for p in pts]; off = V((-.35, .35, 0)); pts = [p + off for p in pts]
    sh = tube(pts, rad, 22)
    def band(p):
        q = V(p) - off; return .5 + .5 * math.sin(math.atan2(q.y, q.x) * 11 + q.length * 3)
    c0 = lambda p: mix(mix(SHELL, BRONZE, .4), BONE, smooth(.35, .8, band(p)))
    c, g = veins(c0, AMBER, 1.6, .05, 1.8, lambda p: 1 - smooth(.2, .5, band(p)))
    m.add(sh, c, .45, .3, glow=g)
    e = pts[-1]; r = rad[-1]; rnd = random.Random(5)
    m.add(torus(e, r * .98, .09), BRONZE, .8, .3)
    m.add(ball(e + V((0, -.05, 0)), (r * .85, .4, r * .8), 3), FLESH, .1, .3)
    m.add(ball(e + V((0, -.42, .12)), (.26, .16, .26), 3), AMBER, 0, .25, glow=2.8)
    m.add(ball(e + V((0, -.56, .12)), (.07, .06, .19), 2), (.01, 0, 0), 0, .1)
    for i in range(11):
        a = 2 * math.pi * i / 11; o = V((math.cos(a), 0, math.sin(a))); L = rnd.uniform(1.1, 1.8)
        m.add(horn(e + o * r * .6 + V((0, -.1, 0)), e + o * r * 1.1 + V((0, -.6, 0)), e + o * r * .6 + V((0, -L * .8, 0)), e + o * r * rnd.uniform(.3, 1.2) + V((0, -L, 0)), .12, 9, 7), lambda p: mix(FLESH, BONE, (e.y - p.y - .5) * .6), .1, .35, flex=lambda p: max(0, e.y - p.y - .2) * .22)
    m.done()

def centipede():
    m = Model("centiseg"); c, g = veins(mottled(SHELL, GUNMETAL, 2), AMBER, 2, .06, 1.6)
    m.add(fuse([ball((0, 0, 0), (.62, .52, .38), 3), ball((.42, .05, 0), (.34, .36, .28), 3), ball((-.42, .05, 0), (.34, .36, .28), 3)], .06, 4, .03, 3, 0, 1500), c, .6, .3, glow=g)
    m.add(plate([(0, -.55), (.4, -.42, -.08), (.82, .02, -.22), (.62, .5, -.2), (0, .42), (-.62, .5, -.2), (-.82, .02, -.22), (-.4, -.42, -.08)], .40, .1, .03), BRONZE, .75, .3, sharp=30)
    m.add(ball((0, -.02, .46), (.2, .24, .13), 2), AMBER, 0, .3, glow=2.4)
    m.add(horn((.6, .0, -.05), (1.1, -.2, .15), (1.35, .0, 0), (1.45, .35, -.35), .10, 8, 7), BONE, .3, .35, flex=lambda p: max(0, abs(p.x) - .7) * .4, both=True)
    m.done()
    m = Model("centihead"); 
    m.add(fuse([ball((0, .1, 0), (.8, .8, .5), 3), ball((0, -.55, -.03), (.52, .55, .34), 3), ball((.5, -.1, .1), .38), ball((-.5, -.1, .1), .38)], .07, 4, .04, 2.5, .03, 2600), c, .6, .3, glow=g)
    m.add(plate([(0, -.75), (.42, -.5, -.06), (.92, .1, -.18), (1.1, .95, .05, .4), (.5, .62, 0), (0, .8, .1), (-.5, .62, 0), (-1.1, .95, .05, .4), (-.92, .1, -.18), (-.42, -.5, -.06)], .5, .12, .03), BRONZE, .75, .3, sharp=30)
    m.add(horn((.35, -.85, -.05), (.95, -1.2, -.05), (.75, -1.8, -.05), (.12, -1.9, -.05), .15), BONE, .3, .3, both=True)
    for x, y, r in ((.36, -.62, .13), (.56, -.36, .1), (.17, -.82, .08)): m.add(ball((x, y, .3), r, 2), AMBER, 0, .3, glow=3, both=True)
    m.add(horn((.3, -.7, .3), (.6, -1.2, .7), (1, -1.5, .9), (1.4, -1.6, .8), .04, 10, 6), BONE, .2, .4, flex=lambda p: max(0, p.z - .4) * .6, both=True)
    m.done()

def boss():
    # carapace: a skull-crab, about 13 wide
    m = Model("bossbody"); rnd = random.Random(8)
    lumps = [ball((0, 1.2, .3), (3.2, 3.3, 1.7), 4), ball((0, -1.0, .2), (2.1, 1.7, 1.25), 4), ball((0, 4.2, 0), (1.6, 2, 1), 3)]
    for s in (-1, 1): lumps += [ball((s * 2.7, .3, .1), (1.7, 1.8, 1.15), 4), ball((s * 4.3, .9, 0), (1.3, 1.1, .8), 3), ball((s * 1.5, -1.7, .55), (.75, .9, .7), 3), ball((s * 2.6, 2.8, .2), (1.3, 1.6, .9), 3)]
    c, g = veins(mottled(SHELL, (.20, .07, .07), .7), AMBER, .55, .035, 1.6, lambda p: smooth(-.3, .8, p.z))
    socket = lambda p: 1 - smooth(.9, 1.35, (V(p) - V((0, -2.2, .5))).length)
    m.add(fuse(lumps, .13, 5, .20, .9, .10, 20000), lambda p: mix(c(p), (.02, .005, .005), socket(p)), .45, .33, glow=lambda p: g(p) * (1 - socket(p)))
    m.add(torus((0, -2.55, .45), 1.18, .2, n=36, m=10), BRONZE, .85, .28)
    for i in range(12):
        a = 2 * math.pi * i / 12; o = V((math.cos(a), 0, math.sin(a))); b = V((0, -2.5, .45))
        m.add(horn(b + o * 1.2, b + o * 1.6 + V((0, -.4, 0)), b + o * 1.45 + V((0, -1, 0)), b + o * 1.0 + V((0, -1.35, 0)), .17, 8, 7), BONE, .25, .35)
    for i in range(7):
        y = -1.2 + i * .95; w = [1.0, 1.5, 1.8, 1.8, 1.5, 1.1, .8][i]; z = [1.5, 1.85, 2.0, 1.95, 1.7, 1.35, 1.05][i]
        m.add(plate([(0, y - .5, .12), (w * .6, y - .3, 0), (w, y + .2, -.38), (w * .7, y + .75, -.2), (0, y + .55, .1), (-w * .7, y + .75, -.2), (-w, y + .2, -.38), (-w * .6, y - .3, 0)], z, .2, .06), mix(BRONZE, GUNMETAL, i / 9), .8, .3, sharp=30)
        m.add(horn((0, y, z), (0, y + .1, z + .6), (0, y + .5, z + .9), (0, y + 1.0, z + 1.0), .2, 8, 8), BONE, .25, .38)
        m.add(ball((w * .82, y + .1, z - .1), .13, 2), AMBER, 0, .3, glow=2.6, both=True)
    for i in range(5):
        a = lerp(.35, -.95, i / 4); y0 = 2.6 - i * .75; L = 3.2 - abs(i - 2) * .3
        m.add(horn((3.4 - i * .1, y0, 0), (5.2, y0 + a * 2, 1.2), (5.8 + L * .4, y0 + a * 3 + .8, .8), (4.8 + L * .8, y0 + a * 3 + 2.6, -1.4), .36, 14, 10, .04), lambda p: mix(BRONZE, BONE, smooth(5, 7, abs(p.x))), .5, .35, flex=lambda p: max(0, abs(p.x) - 4.4) * .22, both=True)
    for i in range(3): m.add(horn((.5 * (i - 1), 5.4, 0), ((i - 1) * 1, 7, .5), ((i - 1) * 1.8, 8.5, .3), ((i - 1) * 1.2, 10, 0), .45, 16, 9), FLESH, .2, .35, flex=lambda p: max(0, p.y - 5.6) * .2)
    m.done(rays=20)
    m = Model("bosscore")
    m.add(ball((0, 0, 0), .95, 4), lambda p: mix(mix((1, .75, .25), AMBER, smooth(0, .6, math.hypot(p.x, p.z))), (.5, .02, .01), smooth(.55, .95, math.hypot(p.x, p.z))), 0, .15, glow=lambda p: 2.4 - 1.8 * smooth(.3, .9, math.hypot(p.x, p.z)))
    m.add(ball((0, -.86, 0), (.14, .16, .62), 3), (.004, 0, 0), 0, .05); m.done(0)
    # claw, built for the +x side
    m = Model("bossclaw")
    cc, cg = veins(mottled(SHELL, (.20, .07, .07), 1), AMBER, .8, .045, 1.8)
    m.add(fuse([ball((0, 0, 0), (1.15, 1.3, .85), 4), ball((0, 1.1, 0), (.7, .9, .6), 3), ball((.3, -.7, 0), (.9, .8, .6), 3)], .1, 4, .1, 1.2, .06, 6000), cc, .5, .32, glow=cg)
    m.add(plate([(-.7, -.9, -.1), (0, -1.2), (.85, -.8, -.1), (1.15, .2, -.3), (.7, 1.2, -.1), (0, 1.5), (-.7, 1.1, -.15), (-1.1, .1, -.3)], .86, .18, .05), BRONZE, .8, .3, sharp=30)
    for s in (-1, 1): m.add(horn((s * .65, -.9, 0), (s * 1.75, -1.6, 0), (s * 1.4, -3.0, 0), (s * .2, -3.3, 0), .42, 14, 12, .04), lambda p: mix(BRONZE, BONE, smooth(-1.2, -2, p.y)), .5, .3)
    for i in range(4):
        for s in (-1, 1): y = -1.6 - i * .33; m.add(horn((s * 1.05, y, 0), (s * .85, y, 0), (s * .75, y - .05, 0), (s * .55, y - .12, 0), .11, 5, 6), BONE, .3, .35)
    m.add(ball((0, -1.2, .1), (.42, .34, .36), 3), AMBER, 0, .3, glow=2.8)
    m.done()
    m = Model("bossarm"); m.add(fuse([ball((0, 0, 0), (.55, .55, .48), 3), ball((0, .3, 0), (.4, .4, .38), 3)], .08, 3, .04, 2, 0, 900), cc, .5, .35, glow=cg); m.add(torus((0, 0, 0), .55, .1, n=20, m=7), BRONZE, .8, .3); m.done()

def scenery():
    m = Model("rib"); pts = bez((0, 0, 0), (13, 0, 1), (17, 0, 15), (8, 0, 27), 34); rad = [lerp(1.9, .25, (i / 33) ** 1.2) * (1 + .1 * math.sin(i * 1.3)) for i in range(34)]
    ob = tube(pts, rad, 18)
    for v in ob.data.vertices: v.co += V((fbm(v.co * .5), fbm(v.co * .5 + V((9, 0, 0))), fbm(v.co * .5 + V((0, 9, 0))))) * .55
    c, g = veins(mottled(mix(BONE, (.2, .12, .1), .55), (.12, .07, .07), .35), (1, .15, .03), .22, .035, .8, lambda p: 1 - smooth(4, 14, p.z))
    m.add(ob, c, .1, .7, glow=g)
    rnd = random.Random(3)
    for i in range(9):
        k = 4 + i * 2; p = pts[k]; d = V((rnd.uniform(-1, .2), rnd.uniform(-1, 1), rnd.uniform(-.2, 1))).normalized(); L = rnd.uniform(1.5, 3.4)
        m.add(horn(p, p + d * L * .5, p + d * L * .8 + V((0, 0, -.5)), p + d * L + V((0, 0, .4)), .4, 7, 7), mottled(FLESH, BONE, .6), .1, .6)
        if i % 2: m.add(ball(p + d * L + V((0, 0, .4)), .22, 2), LIME, 0, .5, glow=1.6)
    m.done(rays=16)
    m = Model("vertebra")
    m.add(fuse([ball((0, 0, 0), (2.7, 2.3, 2), 3), ball((0, 0, 2), (.8, 1.4, 2.3), 3), ball((2.6, .3, .4), (1.9, .9, .8), 3), ball((-2.6, .3, .4), (1.9, .9, .8), 3)], .28, 4, .35, .7, .1, 3500), mottled(mix(BONE, (.2, .12, .1), .5), (.12, .07, .07), .5), .1, .7); m.done()
    m = Model("coral"); rnd = random.Random(12)
    for i in range(15):
        a = rnd.uniform(0, 6.28); r = rnd.uniform(0, .9); h = rnd.uniform(1.2, 3.9) * (1.2 - r * .6); b = V((math.cos(a) * r, math.sin(a) * r, -.4)); o = V((math.cos(a), math.sin(a), 0)) * rnd.uniform(.3, 1.4); w = rnd.uniform(.12, .26)
        t = b + o + V((0, 0, h)); col = LIME if i % 3 == 0 else AMBER
        m.add(tube(bez(b, b + V((0, 0, h * .4)), t - V((0, 0, h * .4)), t, 7), [w * 1.3, w, w * .8, w * .75, w * .8, w * .95, w * 1.2], 9), mottled((.20, .05, .06), (.10, .05, .09), 1.2), .1, .5, flex=lambda p: max(0, p.z - .5) * .12)
        m.add(ball(t, (w * 1.05, w * 1.05, w * .6), 2), col, 0, .5, glow=1.5, flex=lambda p: max(0, p.z - .5) * .12)
    m.done(rays=16)

t0 = time.time()
player(); spore(); wasp(); manta(); rocks(); polyp(); nautilus(); centipede(); boss(); scenery()
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, export_attributes=True, export_materials="NONE",
                          export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, export_texcoords=False, export_animations=False)
print("wrote", OUT, os.path.getsize(OUT) // 1024, "KB in", round(time.time() - t0), "s")
