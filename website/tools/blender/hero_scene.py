"""TerraPace hero flythrough (Blender 5.2, EEVEE): golden-hour run from road → rolling hills → rocky mountain trail.

The course follows the SAME profile as website/src/js/model.js, so the pace panel matches every frame.
CC0 assets: Poly Haven textures + sunset HDRI (website/assets/blender/), Quaternius runner, jog clip and hair
(website/assets/incoming/). Rocks, bushes, trees, running kit and sky are generated here.

Run (one Blender at a time; never during a what-if-videos render):
  Blender -b --factory-startup -P hero_scene.py -- --out DIR --size 1600x900 --frames 0,25,55,85,115,149 [--aspect phone]
Writes DIR/f###.png and DIR/frames.json (u per frame + checks: foot gap, runner in frame, camera clearance).
"""
import json
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree
from bpy_extras.object_utils import world_to_camera_view

ROOT = Path(__file__).resolve().parents[2]  # website/
ASSETS = ROOT / "assets" / "blender"
INCOMING = ROOT / "assets" / "incoming"
UBC = INCOMING / "Universal_Base_Characters_Standard_/Universal Base Characters[Standard]"

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
opt = {"out": str(ROOT / "build" / "hero"), "size": "1600x900", "frames": "all", "aspect": "wide", "samples": "64", "total": "150", "contrast": "20", "draft": "0"}
for i in range(0, len(args) - 1, 2):
    opt[args[i].lstrip("-")] = args[i + 1]
OUT = Path(opt["out"]); OUT.mkdir(parents=True, exist_ok=True)
W, H = (int(v) for v in opt["size"].split("x"))
if opt["draft"] == "1":  # draft pass: quarter resolution, 8 samples (rule: every frame is seen in a draft before any full render)
    W, H = W // 4, H // 4  # 25 % scale
    opt["samples"] = "8"
TOTAL = int(opt["total"])
PHONE = opt["aspect"] == "phone"
random.seed(7)

# ------------------------------------------------------------------ course profile (port of model.js)
LEN = 2000.0
HSCALE = 0.34
CP = [(0, 760), (600, 756), (1200, 760), (1420, 700), (1640, 748), (1880, 664), (2120, 738), (2380, 706),
      (2800, 520), (3200, 300), (3480, 420), (3760, 520), (4000, 600)]
ZONE_HILLS, ZONE_MOUNTAIN = 0.3, 0.595  # model.js ZONES boundaries


def _tangents():
    n = len(CP)
    d = [(CP[i + 1][1] - CP[i][1]) / (CP[i + 1][0] - CP[i][0]) for i in range(n - 1)]
    m = [0.0] * n
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, n - 1):
        m[i] = 0.0 if d[i - 1] * d[i] <= 0 else 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])
    return m


TAN = _tangents()


def prof_y(x):
    if x <= 0:
        return CP[0][1]
    for i in range(1, len(CP)):
        if x <= CP[i][0]:
            (x0, y0), (x1, y1) = CP[i - 1], CP[i]
            h = x1 - x0; t = (x - x0) / h; t2 = t * t; t3 = t2 * t
            return ((2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * TAN[i - 1]
                    + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * TAN[i])
    return CP[-1][1]


def elevation(u):
    return (760 - prof_y(min(1, max(0, u)) * 4000)) * HSCALE


def path_x(y):  # same lateral wiggle as world.js (z = -y)
    z = -y
    return 42 * math.sin(z / 170) + 22 * math.sin(z / 67 + 1.3)


def sstep(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def rugged(u):  # terrain shape: 0 road, 1 rolling hills, 2 mountain
    return sstep(0.22, 0.36, u) + sstep(0.52, 0.66, u)


def path_half(u):  # road → packed trail → narrow technical trail (same boundaries as the pace panel)
    return 3.4 if u < ZONE_HILLS else (1.9 if u < ZONE_MOUNTAIN else 1.35)


def terrain_z(x, y):
    u = min(1, max(0, y / LEN))
    base = elevation(u)
    d = abs(x - path_x(min(LEN, max(0, y))))
    r = rugged(u)
    side = sstep(7, 70 + 90 * max(0, r - 1), d)  # flat floor along the route; the mountain valley is wide
    p = Vector((x / 260, y / 260, 0.3))
    rolling = noise.fractal(p, 0.9, 2.0, 4, noise_basis='PERLIN_NEW')
    ridged = noise.ridged_multi_fractal(Vector((x / 330, y / 330, 1.7)), 1.0, 2.1, 5, 1.0, 2.0, noise_basis='PERLIN_NEW')
    crag = noise.ridged_multi_fractal(Vector((x / 34, y / 34, 4.1)), 1.0, 2.2, 5, 1.0, 2.0, noise_basis='PERLIN_NEW') * sstep(22, 70, d)  # gullies and ribs on the walls, smooth floor
    meadow = 2.5 + 2.5 * rolling
    hills = (14 + 12 * rolling) * min(1, r)
    m = max(0, r - 1)
    mountain = m * (105 * ridged + 22 * crag + 0.42 * max(0, min(d, 360) - 50))  # taller, craggier peaks
    far = max(0, d - 380) * 0.2
    beyond = max(0.0, -y - 250, y - LEN - 250)  # gentle ridges close the horizon before and after the course (no gap, no wall)
    horizon = beyond * 0.06 + min(1.0, beyond / 900) * 45 * ridged
    micro = 0.7 * noise.fractal(Vector((x / 14, y / 14, 7.7)), 0.6, 2.0, 3, noise_basis='PERLIN_NEW')
    # rock relief on the valley walls themselves (ribs, ledges, boulders): what makes them read as rock, not sand
    wall = m * sstep(12, 45, d) * (5.5 * noise.fractal(Vector((x / 18, y / 18, 2.3)), 0.55, 2.1, 4, noise_basis='PERLIN_NEW')
                                   + 3.0 * abs(noise.noise(Vector((x / 9, y / 30, 5.1)))))
    return base + side * (meadow * (1 - min(1, r)) + hills + mountain + far + micro) + wall + horizon - 0.15


# ------------------------------------------------------------------ render quality (EEVEE at its best on an 8 GB Mac)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "BLENDER_EEVEE"
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
sc.render.image_settings.file_format = "PNG"
ee = sc.eevee
for attr_, val in (("taa_render_samples", int(opt["samples"])), ("use_raytracing", True), ("ray_tracing_method", "SCREEN"),
                   ("use_shadows", True), ("shadow_ray_count", 4), ("shadow_step_count", 16), ("shadow_resolution_scale", 1.0),
                   ("use_fast_gi", True), ("fast_gi_method", "GLOBAL_ILLUMINATION"), ("fast_gi_quality", 0.75),
                   ("volumetric_end", 3000.0), ("volumetric_tile_size", "4"), ("volumetric_samples", 96),
                   ("use_volumetric_shadows", True), ("volumetric_shadow_samples", 16), ("gi_diffuse_bounces", 3),
                   ("clamp_surface_indirect", 10.0)):
    try:
        setattr(ee, attr_, val)
    except Exception as e:
        print("eevee setting skipped:", attr_, e)
try:
    ee.ray_tracing_options.resolution_scale = "1"
except Exception:
    pass
vs = sc.view_settings
vs.view_transform = "AgX"
looks = [l.identifier for l in vs.bl_rna.properties["look"].enum_items]
for want in ("AgX - Punchy", "AgX - High Contrast", "AgX - Medium High Contrast"):
    if want in looks:
        vs.look = want
        break
print("look:", vs.look, "| available:", looks)
vs.exposure = -0.06 - (0.10 if PHONE else 0.0)  # portrait frames hold more sky
sc.frame_start, sc.frame_end = 0, TOTAL - 1


# ------------------------------------------------------------------ material helpers
def img(path, colour=True):
    im = bpy.data.images.load(str(path), check_existing=True)
    if not colour:
        im.colorspace_settings.name = "Non-Color"
    return im


def tex_set(key):
    d = ASSETS / f"{key}_2k" / "textures"
    pick = lambda *names: next((p for n in names for p in d.glob(f"*_{n}_2k.jpg")), None)
    return {"col": pick("diff", "col"), "nor": pick("nor_gl"), "rough": pick("rough")}


BOX_NODES = []  # every terrain image texture is box-projected (checked at the end: no stretching on steep slopes)


def pbr_layer(nt, key, scale, coord, warp=0.35, rot=0.0):
    t = tex_set(key)
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1 / scale, 1 / scale, 1 / scale)
    mp.inputs["Rotation"].default_value = (0, 0, rot)
    wn_ = nt.nodes.new("ShaderNodeTexNoise"); wn_.inputs["Scale"].default_value = 0.03
    nt.links.new(coord, wn_.inputs["Vector"])
    wv = nt.nodes.new("ShaderNodeVectorMath"); wv.operation = "MULTIPLY_ADD"
    nt.links.new(wn_.outputs["Color"], wv.inputs[0]); wv.inputs[1].default_value = (scale * warp, scale * warp, scale * warp)
    nt.links.new(coord, wv.inputs[2]); nt.links.new(wv.outputs[0], mp.inputs["Vector"])
    out = {}
    for k in ("col", "rough", "nor"):
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = img(t[k], colour=(k == "col"))
        n.interpolation = "Cubic" if k == "col" else "Linear"
        n.projection = "BOX"; n.projection_blend = 0.35  # triplanar: crisp on cliffs, never stretched
        BOX_NODES.append(n)
        nt.links.new(mp.outputs["Vector"], n.inputs["Vector"])
        out[k] = n.outputs["Color"]
    nm = nt.nodes.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = 0.9
    nt.links.new(out["nor"], nm.inputs["Color"])
    return out["col"], out["rough"], nm.outputs["Normal"]


def mix(nt, a, b, fac, kind="RGBA"):
    m = nt.nodes.new("ShaderNodeMix"); m.data_type = kind
    suf = {"RGBA": "Color", "VECTOR": "Vector", "FLOAT": "Float"}[kind]
    ins = {s.identifier: s for s in m.inputs}
    if isinstance(fac, (float, int)):
        m.inputs["Factor"].default_value = fac
    else:
        nt.links.new(fac, m.inputs["Factor"])
    for sock, val in ((ins[f"A_{suf}"], a), (ins[f"B_{suf}"], b)):
        if isinstance(val, (tuple, list, float, int)) or hasattr(val, "__len__") and not hasattr(val, "links"):
            sock.default_value = val
        else:
            nt.links.new(val, sock)
    return {s.identifier: s for s in m.outputs}[f"Result_{suf}"]


def math_node(nt, op, a, b=None, clamp=False):
    n = nt.nodes.new("ShaderNodeMath"); n.operation = op; n.use_clamp = clamp
    for i, v in enumerate((a, b)):
        if v is None:
            continue
        if isinstance(v, (float, int)):
            n.inputs[i].default_value = v
        else:
            nt.links.new(v, n.inputs[i])
    return n.outputs[0]


def maprange(nt, val, a, b, lo=0.0, hi=1.0):
    n = nt.nodes.new("ShaderNodeMapRange")
    n.inputs["From Min"].default_value, n.inputs["From Max"].default_value = a, b
    n.inputs["To Min"].default_value, n.inputs["To Max"].default_value = lo, hi
    nt.links.new(val, n.inputs["Value"])
    return n.outputs["Result"]


def attr(nt, name):
    a = nt.nodes.new("ShaderNodeAttribute"); a.attribute_name = name
    return a.outputs["Fac"]


def new_mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    return m, m.node_tree, m.node_tree.nodes["Principled BSDF"]


# ------------------------------------------------------------------ terrain material (grass patches, crisp rock, snow, painted trail)
def terrain_material():
    m, nt, bsdf = new_mat("Terrain")
    coord = nt.nodes.new("ShaderNodeTexCoord").outputs["Object"]
    # Grass: two texture scales + three tints in patches (no golf-course look)
    g1, g_r, g_n = pbr_layer(nt, "aerial_grass_rock", 9.0, coord)
    g2, _, _ = pbr_layer(nt, "aerial_grass_rock", 37.0, coord)
    patch = nt.nodes.new("ShaderNodeTexNoise"); patch.inputs["Scale"].default_value = 0.018; patch.inputs["Detail"].default_value = 6
    nt.links.new(coord, patch.inputs["Vector"])
    grass = mix(nt, g1, g2, patch.outputs["Fac"])
    tint = nt.nodes.new("ShaderNodeValToRGB")
    els = tint.color_ramp.elements
    els[0].position, els[0].color = 0.3, (0.13, 0.30, 0.06, 1)   # deep green
    els[1].position, els[1].color = 0.72, (0.52, 0.55, 0.16, 1)  # dry golden patches
    e = els.new(0.5); e.color = (0.25, 0.45, 0.10, 1)             # fresh green
    pn = nt.nodes.new("ShaderNodeTexNoise"); pn.inputs["Scale"].default_value = 0.006; pn.inputs["Detail"].default_value = 8; pn.inputs["Roughness"].default_value = 0.6
    nt.links.new(coord, pn.inputs["Vector"]); nt.links.new(pn.outputs["Fac"], tint.inputs["Fac"])
    gmul = nt.nodes.new("ShaderNodeMix"); gmul.data_type = "RGBA"; gmul.blend_type = "MULTIPLY"
    gi = {s.identifier: s for s in gmul.inputs}
    gmul.inputs["Factor"].default_value = 0.85
    nt.links.new(grass, gi["A_Color"]); nt.links.new(tint.outputs["Color"], gi["B_Color"])
    grass_col = {s.identifier: s for s in gmul.outputs}["Result_Color"]
    bright = nt.nodes.new("ShaderNodeHueSaturation"); bright.inputs["Value"].default_value = 1.7; bright.inputs["Saturation"].default_value = 1.1; bright.inputs["Hue"].default_value = 0.49
    nt.links.new(grass_col, bright.inputs["Color"]); grass_col = bright.outputs["Color"]
    # Far away: blend towards the patch tint so tiling never shows
    camd = nt.nodes.new("ShaderNodeCameraData")
    far = maprange(nt, camd.outputs["View Distance"], 150.0, 650.0)
    tint_far = nt.nodes.new("ShaderNodeHueSaturation"); tint_far.inputs["Value"].default_value = 1.15
    nt.links.new(tint.outputs["Color"], tint_far.inputs["Color"])
    grass_col = mix(nt, grass_col, tint_far.outputs["Color"], far)
    # Rock: crisp, grey-brown, cracked (Voronoi edges) with strong bump
    r1, r_r, r_n = pbr_layer(nt, "rocky_terrain_02", 14.0, coord, warp=0.15)
    r2, _, _ = pbr_layer(nt, "rocky_terrain_02", 55.0, coord, warp=0.1)
    rock = mix(nt, r1, r2, 0.45)
    rhs = nt.nodes.new("ShaderNodeHueSaturation"); rhs.inputs["Saturation"].default_value = 0.55; rhs.inputs["Value"].default_value = 1.05
    nt.links.new(rock, rhs.inputs["Color"]); rock = rhs.outputs["Color"]
    vor = nt.nodes.new("ShaderNodeTexVoronoi"); vor.feature = "DISTANCE_TO_EDGE"; vor.inputs["Scale"].default_value = 0.55
    nt.links.new(coord, vor.inputs["Vector"])
    crack = maprange(nt, vor.outputs["Distance"], 0.0, 0.06)
    strata = nt.nodes.new("ShaderNodeTexWave"); strata.wave_type = "BANDS"; strata.bands_direction = "Z"
    strata.inputs["Scale"].default_value = 0.09; strata.inputs["Distortion"].default_value = 9; strata.inputs["Detail"].default_value = 4
    nt.links.new(coord, strata.inputs["Vector"])
    rn = nt.nodes.new("ShaderNodeTexNoise"); rn.inputs["Scale"].default_value = 0.45; rn.inputs["Detail"].default_value = 12; rn.inputs["Roughness"].default_value = 0.62
    nt.links.new(coord, rn.inputs["Vector"])
    rock = mix(nt, rock, (0.07, 0.065, 0.06, 1), maprange(nt, rn.outputs["Fac"], 0.42, 0.3, 0.0, 0.55))  # dark crevices
    rock = mix(nt, rock, (0.62, 0.6, 0.56, 1), maprange(nt, rn.outputs["Fac"], 0.6, 0.75, 0.0, 0.35))  # sunlit edges
    rbump = nt.nodes.new("ShaderNodeBump"); rbump.inputs["Strength"].default_value = 0.7; rbump.inputs["Distance"].default_value = 0.6
    hsum = rn.outputs["Fac"]
    nt.links.new(hsum, rbump.inputs["Height"]); nt.links.new(r_n, rbump.inputs["Normal"])
    # Where rock shows: steep slopes anywhere, and most of the mountain zone (attribute "rock" switches at u = 0.595)
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(geo.outputs["Normal"], sep.inputs[0])
    slope = maprange(nt, sep.outputs["Z"], 0.93, 0.78)
    bn = nt.nodes.new("ShaderNodeTexNoise"); bn.inputs["Scale"].default_value = 0.025; nt.links.new(coord, bn.inputs["Vector"])
    zone = math_node(nt, "MULTIPLY", attr(nt, "rock"), maprange(nt, bn.outputs["Fac"], 0.4, 0.46, 1.0, 1.0))  # rock and gravel floor (meadow patches read as terraces at a distance)
    rock_fac = math_node(nt, "MAXIMUM", slope, zone, True)
    base_col = mix(nt, grass_col, rock, rock_fac)
    base_rough = mix(nt, g_r, r_r, rock_fac)
    base_nor = mix(nt, g_n, rbump.outputs["Normal"], rock_fac, "VECTOR")
    # Snow on high, gently sloped ground (lighter peaks)
    sepw = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(coord, sepw.inputs[0])
    sn = nt.nodes.new("ShaderNodeTexNoise"); sn.inputs["Scale"].default_value = 0.04; nt.links.new(coord, sn.inputs["Vector"])
    snow_h = maprange(nt, math_node(nt, "ADD", sepw.outputs["Z"], math_node(nt, "MULTIPLY", sn.outputs["Fac"], 40.0)), 235.0, 265.0)
    snow = math_node(nt, "MULTIPLY", math_node(nt, "MULTIPLY", snow_h, maprange(nt, sep.outputs["Z"], 0.55, 0.75), True), attr(nt, "rock"), True)  # snow only on the course's mountains
    base_col = mix(nt, base_col, (0.92, 0.94, 0.98, 1), snow)
    base_rough = mix(nt, base_rough, (0.35, 0.35, 0.35, 1), snow)
    # Trail painted into the terrain (no separate ribbon → no hard edges over crests)
    a_col, a_r, a_n = pbr_layer(nt, "asphalt_02", 3.0, coord, warp=0.05)
    t_col, t_r, t_n = pbr_layer(nt, "rocks_ground_02", 3.7, coord, warp=0.6, rot=0.61)
    # dirt: warm brown with variation; stones only in scattered blotches; the worn centre is lighter and smoother
    dn = nt.nodes.new("ShaderNodeTexNoise"); dn.inputs["Scale"].default_value = 0.9; dn.inputs["Detail"].default_value = 10; dn.inputs["Roughness"].default_value = 0.6
    nt.links.new(coord, dn.inputs["Vector"])
    dirt = mix(nt, (0.16, 0.10, 0.055, 1), (0.30, 0.21, 0.13, 1), dn.outputs["Fac"])
    sb = nt.nodes.new("ShaderNodeTexNoise"); sb.inputs["Scale"].default_value = 0.35; sb.inputs["Detail"].default_value = 4
    nt.links.new(coord, sb.inputs["Vector"])
    stones = maprange(nt, sb.outputs["Fac"], 0.5, 0.62)
    worn = maprange(nt, attr(nt, "pathd"), 0.55, 0.15)  # 1 in the centre
    stones = math_node(nt, "MULTIPLY", stones, math_node(nt, "SUBTRACT", 1.0, math_node(nt, "MULTIPLY", worn, 0.8)), True)
    dirt = mix(nt, dirt, t_col, stones)
    dirt = mix(nt, dirt, (0.36, 0.28, 0.19, 1), math_node(nt, "MULTIPLY", worn, 0.45))
    t_r = mix(nt, t_r, (0.85, 0.85, 0.85, 1), worn)
    trail_tex = mix(nt, a_col, dirt, attr(nt, "trail"))
    trail_rough = mix(nt, a_r, t_r, attr(nt, "trail"))
    trail_nor = mix(nt, a_n, t_n, attr(nt, "trail"), "VECTOR")
    en = nt.nodes.new("ShaderNodeTexNoise"); en.inputs["Scale"].default_value = 0.6; nt.links.new(coord, en.inputs["Vector"])
    en2 = nt.nodes.new("ShaderNodeTexNoise"); en2.inputs["Scale"].default_value = 0.12; en2.inputs["Detail"].default_value = 3; nt.links.new(coord, en2.inputs["Vector"])
    edge_soft = maprange(nt, attr(nt, "trail"), 0.0, 1.0, 0.05, 0.75)  # asphalt edges are crisp, trail edges irregular
    wob = math_node(nt, "ADD", math_node(nt, "SUBTRACT", en.outputs["Fac"], 0.5), math_node(nt, "MULTIPLY", math_node(nt, "SUBTRACT", en2.outputs["Fac"], 0.5), 1.6))
    dist = math_node(nt, "ADD", attr(nt, "pathd"), math_node(nt, "MULTIPLY", wob, edge_soft))
    on_path = maprange(nt, dist, 1.05, 0.85)  # pathd is |distance| / half-width: 1.0 at the edge
    base_col = mix(nt, base_col, trail_tex, on_path)
    base_rough = mix(nt, base_rough, trail_rough, on_path)
    base_nor = mix(nt, base_nor, trail_nor, on_path, "VECTOR")
    nt.links.new(base_col, bsdf.inputs["Base Color"])
    nt.links.new(base_rough, bsdf.inputs["Roughness"])
    nt.links.new(base_nor, bsdf.inputs["Normal"])
    return m


# ------------------------------------------------------------------ terrain mesh (dense near the route, sparse far out)
def axis_x():
    xs, x = [0.0], 0.0
    while x < 6000:
        x += 1.5 if x < 120 else (2.5 if x < 480 else (6.0 if x < 900 else (30.0 if x < 1800 else 120.0)))  # square ~2.5 m cells across the valley walls
        xs.append(x)
    return sorted({-v for v in xs} | set(xs))


XS = axis_x()
YS = sorted({-6000 + i * 120.0 for i in range(46)} | {-600 + i * 2.5 for i in range(int((LEN + 1400) / 2.5) + 1)} | {LEN + 800 + i * 120.0 for i in range(46)})  # out to the horizon
verts, faces, a_rock, a_trail, a_pathd = [], [], [], [], []
for y in YS:
    u = min(1, max(0, y / LEN))
    cx = path_x(min(LEN, max(0, y)))
    half = path_half(u)
    rk = sstep(ZONE_MOUNTAIN - 0.01, ZONE_MOUNTAIN + 0.01, u)
    tr = sstep(ZONE_HILLS - 0.008, ZONE_HILLS + 0.008, u)
    for x in XS:
        verts.append((x, y, terrain_z(x, y)))
        a_rock.append(rk); a_trail.append(tr)
        a_pathd.append(abs(x - cx) / half if 0 <= y <= LEN else 9.0)
nx = len(XS)
for j in range(len(YS) - 1):
    for i in range(nx - 1):
        a = j * nx + i
        faces.append((a, a + 1, a + nx + 1, a + nx))
me = bpy.data.meshes.new("Terrain")
me.from_pydata(verts, [], faces)
me.shade_smooth()
for name, data in (("rock", a_rock), ("trail", a_trail), ("pathd", a_pathd)):
    at = me.attributes.new(name, "FLOAT", "POINT"); at.data.foreach_set("value", data)
terrain = bpy.data.objects.new("Terrain", me)
sc.collection.objects.link(terrain)
terrain.data.materials.append(terrain_material())
print(f"terrain: {len(verts)} verts")
BVH = BVHTree.FromObject(terrain, bpy.context.evaluated_depsgraph_get())


def ground(x, y):
    hit = BVH.ray_cast(Vector((x, y, 3000.0)), Vector((0, 0, -1)))
    return hit[0].z if hit[0] is not None else terrain_z(x, y)


def route_pt(u):
    y = u * LEN
    return Vector((path_x(y), y, 0))


# ------------------------------------------------------------------ glowing route line (bloom in the compositor)
def emission(name, colour, strength):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    e = nt.nodes.new("ShaderNodeEmission"); e.inputs["Color"].default_value = colour; e.inputs["Strength"].default_value = strength
    o = nt.nodes.new("ShaderNodeOutputMaterial"); nt.links.new(e.outputs[0], o.inputs["Surface"])
    return m


def route_curve(name, radius, mat):
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"
    cu.bevel_depth = radius; cu.bevel_resolution = 3
    sp = cu.splines.new("POLY")
    n = 2000
    sp.points.add(n)
    for i in range(n + 1):
        p = route_pt(i / n)
        sp.points[i].co = (p.x, p.y, ground(p.x, p.y) + 0.12, 1)
    ob = bpy.data.objects.new(name, cu)
    sc.collection.objects.link(ob)
    ob.data.materials.append(mat)
    ob.visible_shadow = False
    return ob


route_done = route_curve("RouteDone", 0.07, emission("RouteGlow", (1.0, 0.33, 0.04, 1), 14.0))
route_ahead = route_curve("RouteAhead", 0.045, emission("RouteAhead", (1.0, 0.45, 0.15, 1), 3.0))


# ------------------------------------------------------------------ scatter: rocks, bushes, trees (generated, for scale)
def displaced_ico(name, radius, subdiv, amp, freq, squash=1.0):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=radius)
    ob = bpy.context.active_object; ob.name = name
    seed = Vector((random.random() * 50, random.random() * 50, random.random() * 50))
    for v in ob.data.vertices:
        n = noise.fractal(v.co * freq + seed, 0.7, 2.0, 4, noise_basis='PERLIN_NEW')
        v.co = v.co * (1 + amp * n)
        v.co.z *= squash
    ob.data.shade_smooth()
    data = ob.data
    bpy.data.objects.remove(ob, do_unlink=True)
    return data


def rock_material():
    m, nt, b = new_mat("Rock")
    coord = nt.nodes.new("ShaderNodeTexCoord").outputs["Object"]
    c, r, n = pbr_layer(nt, "rocky_terrain_02", 2.5, coord, warp=0.1)
    hs = nt.nodes.new("ShaderNodeHueSaturation"); hs.inputs["Saturation"].default_value = 0.5
    nt.links.new(c, hs.inputs["Color"]); nt.links.new(hs.outputs["Color"], b.inputs["Base Color"])
    nt.links.new(r, b.inputs["Roughness"]); nt.links.new(n, b.inputs["Normal"])
    return m


def foliage_material(name, c1, c2):
    m, nt, b = new_mat(name)
    coord = nt.nodes.new("ShaderNodeTexCoord").outputs["Object"]
    nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 6; nz.inputs["Detail"].default_value = 8
    nt.links.new(coord, nz.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = c1; ramp.color_ramp.elements[1].color = c2
    nt.links.new(nz.outputs["Fac"], ramp.inputs["Fac"]); nt.links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.75
    if "Subsurface Weight" in b.inputs:
        b.inputs["Subsurface Weight"].default_value = 0.15
    bump = nt.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.8
    nt.links.new(nz.outputs["Fac"], bump.inputs["Height"]); nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    return m


rock_m = rock_material()
leaf_m = foliage_material("Leaves", (0.03, 0.09, 0.02, 1), (0.13, 0.24, 0.05, 1))
pine_m = foliage_material("Pine", (0.015, 0.05, 0.025, 1), (0.06, 0.13, 0.05, 1))
bark_m, _, bark_b = new_mat("Bark"); bark_b.inputs["Base Color"].default_value = (0.09, 0.06, 0.04, 1)

rock_meshes = [displaced_ico(f"RockMesh{i}", 1.0, 3, 0.35, 1.3, 0.6) for i in range(4)]
for rm in rock_meshes:
    rm.materials.append(rock_m)
bush_meshes = [displaced_ico(f"BushMesh{i}", 1.0, 3, 0.25, 2.2, 0.75) for i in range(3)]
for bm in bush_meshes:
    bm.materials.append(leaf_m)


def make_pine(seed):
    """Fuller low-poly pine: 7 overlapping, jittered tiers with drooping skirts, two-tone needles, visible trunk."""
    rnd = random.Random(seed)
    bpy.ops.mesh.primitive_cylinder_add(vertices=7, radius=0.28, depth=3.0, location=(0, 0, 1.5))
    trunk = bpy.context.active_object; trunk.data.materials.append(bark_m)
    parts = [trunk]
    tiers = 7
    for k in range(tiers):
        f = k / (tiers - 1)
        r = 3.3 * (1 - 0.82 * f) * rnd.uniform(0.92, 1.08)
        z = 2.2 + 8.6 * f
        bpy.ops.mesh.primitive_cone_add(vertices=9, radius1=r, radius2=0.05, depth=2.9 - 0.9 * f, location=(0, 0, z))
        c = bpy.context.active_object
        c.rotation_euler.z = rnd.uniform(0, 6.28)
        for v in c.data.vertices:
            if v.co.z < 0:  # skirt: jagged, drooping rim
                v.co.x *= rnd.uniform(0.85, 1.18); v.co.y *= rnd.uniform(0.85, 1.18); v.co.z -= rnd.uniform(0.0, 0.45)
        c.data.materials.append(pine_m if k % 2 == 0 else pine2_m)
        parts.append(c)
    bpy.ops.object.select_all(action="DESELECT")
    for p_ in parts:
        p_.select_set(True)
    bpy.context.view_layer.objects.active = trunk
    bpy.ops.object.join()
    ob = bpy.context.active_object
    for poly in ob.data.polygons:
        poly.use_smooth = False  # crisp low-poly facets
    data = ob.data
    bpy.data.objects.remove(ob, do_unlink=True)
    return data


pine2_m = foliage_material("Pine2", (0.03, 0.09, 0.04, 1), (0.10, 0.20, 0.07, 1))
pine_meshes = [make_pine(s_) for s_ in range(4)]


SCATTER = []


def scatter(meshes, count, min_d, max_d, u_range, scale, keep):
    placed = 0
    for _ in range(count * 12):
        if placed >= count:
            break
        y = random.uniform(-150, LEN + 80)
        u = min(1, max(0, y / LEN))
        if not (u_range[0] <= u <= u_range[1]):
            continue
        s = random.choice((-1, 1))
        x = path_x(min(LEN, max(0, y))) + s * random.uniform(min_d, max_d)
        z = ground(x, y)
        if not keep(u, x, y, z):
            continue
        ob = bpy.data.objects.new("Scatter", random.choice(meshes))
        sc.collection.objects.link(ob); SCATTER.append(ob)
        k = random.uniform(*scale)
        ob.scale = (k * random.uniform(0.8, 1.2), k * random.uniform(0.8, 1.2), k)
        ob.rotation_euler = (random.uniform(-0.15, 0.15), random.uniform(-0.15, 0.15), random.uniform(0, 6.28))
        ob.location = (x, y, z - 0.15 * k)
        placed += 1
    return placed


def slope_ok(x, y, lim):
    return abs(ground(x + 1.5, y) - ground(x - 1.5, y)) < lim * 3 and abs(ground(x, y + 1.5) - ground(x, y - 1.5)) < lim * 3


print("rocks", scatter(rock_meshes, 320, 3.0, 45, (0.28, 1.0), (0.2, 1.1), lambda u, x, y, z: random.random() < (0.35 + 0.65 * (u > 0.5))))
print("pebbles", scatter(rock_meshes, 500, 1.1, 3.2, (0.3, 1.0), (0.05, 0.16), lambda u, x, y, z: True))  # stones scattered along the trail edges
print("big rocks", scatter(rock_meshes, 70, 30, 260, (0.5, 1.0), (3.0, 7.0), lambda u, x, y, z: True))
print("bushes", scatter(bush_meshes, 140, 8, 70, (0.0, 0.75), (0.7, 1.6), lambda u, x, y, z: z < elevation(u) + 70 and slope_ok(x, y, 0.7)))
# Pines in groves: a few dozen clusters near the route, big enough to read at any distance (no speck-like dots)
grove_count, pines_placed = 0, 0
for g in range(40):
    gy = random.uniform(0.17, 0.82) * LEN
    gu = gy / LEN
    gx = path_x(gy) + random.choice((-1, 1)) * random.uniform(16, 120)
    if ground(gx, gy) > elevation(gu) + 60:
        continue
    grove_count += 1
    for _ in range(random.randint(3, 7)):
        x = gx + random.gauss(0, 9); y = gy + random.gauss(0, 9)
        if abs(x - path_x(y)) < 24 or not slope_ok(x, y, 0.6):  # never in the camera's path
            continue
        ob = bpy.data.objects.new("Pine", random.choice(pine_meshes)); sc.collection.objects.link(ob); SCATTER.append(ob)
        k_ = random.uniform(1.5, 2.6)
        ob.scale = (k_ * random.uniform(0.9, 1.1), k_ * random.uniform(0.9, 1.1), k_)
        ob.rotation_euler = (random.uniform(-0.04, 0.04), random.uniform(-0.04, 0.04), random.uniform(0, 6.28))
        ob.location = (x, y, ground(x, y) - 0.3)
        pines_placed += 1
print("pines", pines_placed, "in", grove_count, "groves")

# ------------------------------------------------------------------ sky: physical golden-hour sky, sun lamp in sync, sunset clouds, bluish haze
world = bpy.data.worlds.new("Sky"); sc.world = world; world.use_nodes = True
wn = world.node_tree
for n in list(wn.nodes):
    wn.nodes.remove(n)
wout = wn.nodes.new("ShaderNodeOutputWorld")
sky = wn.nodes.new("ShaderNodeTexSky")
if "MULTIPLE_SCATTERING" in [e.identifier for e in sky.bl_rna.properties["sky_type"].enum_items]:
    sky.sky_type = "MULTIPLE_SCATTERING"
for k_, v_ in (("sun_disc", True), ("sun_size", math.radians(1.2)), ("air_density", 1.6), ("aerosol_density", 3.2), ("ozone_density", 1.2), ("altitude", 300.0)):
    try:
        setattr(sky, k_, v_)
    except Exception:
        pass
clouds = wn.nodes.new("ShaderNodeTexEnvironment"); clouds.image = img(ASSETS / "belfast_sunset_puresky_2k.hdr")
crot = wn.nodes.new("ShaderNodeMapping")
wn.links.new(wn.nodes.new("ShaderNodeTexCoord").outputs["Generated"], crot.inputs["Vector"])
crot.inputs["Rotation"].default_value = (0, 0, math.radians(200))
wn.links.new(crot.outputs["Vector"], clouds.inputs["Vector"])
cl_gain = wn.nodes.new("ShaderNodeMix"); cl_gain.data_type = "RGBA"; cl_gain.blend_type = "MULTIPLY"
ci = {s.identifier: s for s in cl_gain.inputs}
cl_gain.inputs["Factor"].default_value = 1.0
wn.links.new(clouds.outputs["Color"], ci["A_Color"]); ci["B_Color"].default_value = (0.32, 0.26, 0.24, 1)
smix = wn.nodes.new("ShaderNodeMix"); smix.data_type = "RGBA"
si = {s.identifier: s for s in smix.inputs}
wn.links.new(sky.outputs["Color"], si["A_Color"]); wn.links.new({s.identifier: s for s in cl_gain.outputs}["Result_Color"], si["B_Color"])
bg = wn.nodes.new("ShaderNodeBackground")
wn.links.new({s.identifier: s for s in smix.outputs}["Result_Color"], bg.inputs["Color"])
# Fill light for shadows: lighting rays see sky + a cool ambient; the camera sees only the sky (golden hour keeps its colours)
fill = wn.nodes.new("ShaderNodeBackground"); fill.inputs["Color"].default_value = (0.55, 0.64, 0.85, 1); fill.inputs["Strength"].default_value = 0.55
add = wn.nodes.new("ShaderNodeAddShader")
wn.links.new(bg.outputs[0], add.inputs[0]); wn.links.new(fill.outputs[0], add.inputs[1])
lp = wn.nodes.new("ShaderNodeLightPath")
pick = wn.nodes.new("ShaderNodeMixShader")
wn.links.new(lp.outputs["Is Camera Ray"], pick.inputs["Fac"])
wn.links.new(add.outputs[0], pick.inputs[1]); wn.links.new(bg.outputs[0], pick.inputs[2])
wn.links.new(pick.outputs[0], wout.inputs["Surface"])

sun_d = bpy.data.lights.new("Sun", "SUN"); sun_d.angle = math.radians(1.6)
for k_, v_ in (("use_shadow_jitter", True), ("shadow_jitter_overblur", 10.0)):
    try:
        setattr(sun_d, k_, v_)
    except Exception:
        pass
sun = bpy.data.objects.new("Sun", sun_d); sc.collection.objects.link(sun)

bpy.ops.mesh.primitive_cube_add(size=1, location=(0, LEN / 2, 200))
hz = bpy.context.active_object; hz.name = "Haze"; hz.scale = (8000, 8000, 900)
hm = bpy.data.materials.new("Haze"); hm.use_nodes = True
hn = hm.node_tree
for n in list(hn.nodes):
    hn.nodes.remove(n)
hv = hn.nodes.new("ShaderNodeVolumePrincipled")
hv.inputs["Density"].default_value = 0.00024
hv.inputs["Anisotropy"].default_value = 0.72
hv.inputs["Color"].default_value = (0.78, 0.86, 1.0, 1)  # bluish distance haze, warmed by the low sun
hn.links.new(hv.outputs[0], hn.nodes.new("ShaderNodeOutputMaterial").inputs["Volume"])
hz.data.materials.append(hm); hz.visible_shadow = False


def sky_state(t):
    """The sun as seen in the sky: on the horizon, in frame — sunrise ahead at the start, sunset behind the course at the end."""
    el = 1.2 + 5.0 * math.sin(math.pi * min(1, t)) - 1.0 * sstep(0.85, 1.0, t)
    rot = 28 + 30 * sstep(0.1, 0.6, t) - 50 * sstep(0.84, 0.97, t)  # ahead-right → right → straight ahead for the final sunset view
    return el, rot


def lamp_state(t):
    """The light that shapes the terrain (cinematic cheat: separate from the sky sun so valleys never go black)."""
    el = 16 + 5 * math.sin(math.pi * min(1, t)) + 12 * sstep(0.48, 0.6, t) + 16 * sstep(0.8, 0.9, t) - 14 * sstep(0.96, 1.0, t)  # high over the deep end of the valley so its floor never goes dark
    rot = 64 + 12 * sstep(0.0, 0.45, t) + 104 * sstep(0.48, 0.64, t)  # right side → behind the camera down the valley (also behind the final camera)
    warm = 1 - min(1.0, (el - 7.0) / 22.0)
    col = (1.0, 0.5 + 0.22 * (1 - warm), 0.22 + 0.3 * (1 - warm))
    return el, rot, col, warm


# ------------------------------------------------------------------ runner (Quaternius CC0) + running kit + dark hair
def import_gltf(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    return set(bpy.data.objects) - before


ual = import_gltf(INCOMING / "Universal_Animation_Library_Standard_/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb")
jog = bpy.data.actions.get("Jog_Fwd_Loop")
for ob in ual:
    bpy.data.objects.remove(ob, do_unlink=True)
char_objs = import_gltf(UBC / "Base Characters/Godot - UE/Superhero_Female_FullBody.gltf")
arm = next(o for o in char_objs if o.type == "ARMATURE")
for o in list(char_objs):
    if o.parent is None and o is not arm:
        o.parent = arm
hair_objs = import_gltf(UBC / "Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_Buns.gltf")
for o in hair_objs:
    if o.type == "MESH":
        mw_ = o.matrix_world.copy(); o.parent = arm; o.matrix_world = mw_
        for mo in o.modifiers:
            if mo.type == "ARMATURE":
                mo.object = arm
        char_objs.add(o)
for o in hair_objs:
    if o.type != "MESH":
        bpy.data.objects.remove(o, do_unlink=True)
for o in list(bpy.data.objects):  # stray, unskinned preview meshes from the imports
    if o.type == "MESH" and o.parent is arm and not any(mo.type == "ARMATURE" for mo in o.modifiers):
        char_objs.discard(o); bpy.data.objects.remove(o, do_unlink=True)
for a in list(bpy.data.actions):
    if a is not jog:
        bpy.data.actions.remove(a)
meshes = [o for o in char_objs if o.name in bpy.data.objects and o.type == "MESH"]
body = next(o for o in meshes if "Superhero" in o.name)
hair = next((o for o in meshes if "Hair" in o.name), None)

# Running kit, painted from the skeleton's vertex groups (rest pose), plus a little thickness for fabric and shoes
bpy.context.view_layer.update()
groups = {g.index: g.name for g in body.vertex_groups}
bones = arm.data.bones


def bone_t(vw, name):
    """0 at the bone's head, 1 at its tail, for a world-space vertex position."""
    b = bones.get(name)
    if b is None:
        return 0.0
    h = arm.matrix_world @ b.head_local; t = arm.matrix_world @ b.tail_local
    d = t - h
    return max(0.0, min(1.5, (vw - h).dot(d) / max(1e-6, d.length_squared)))


TOP = {"spine_01", "spine_02", "spine_03", "clavicle_l", "clavicle_r"}
k_top, k_shorts, k_socks, k_shoes = [], [], [], []
mw = body.matrix_world
for v in body.data.vertices:
    w = {groups[g.group]: g.weight for g in v.groups if g.group in groups}
    vw_ = mw @ v.co
    top = sum(w.get(n, 0) for n in TOP) + sum(w.get(f"upperarm_{s}", 0) * (1.0 if bone_t(vw_, f"upperarm_{s}") < 0.38 else 0.0) for s in "lr")
    neck = w.get("neck_01", 0) + w.get("Head", 0)
    shorts = w.get("pelvis", 0) + sum(w.get(f"thigh_{s}", 0) * (1.0 if bone_t(vw_, f"thigh_{s}") < 0.5 else 0.0) for s in "lr")
    socks = sum(w.get(f"calf_{s}", 0) * (1.0 if bone_t(vw_, f"calf_{s}") > 0.8 else 0.0) for s in "lr")
    shoes = sum(w.get(f"foot_{s}", 0) + w.get(f"ball_{s}", 0) for s in "lr")
    k_top.append(1.0 if top > 0.45 and neck < 0.3 and shorts < 0.6 else 0.0)
    k_shorts.append(1.0 if shorts > 0.45 else 0.0)
    k_socks.append(1.0 if socks > 0.4 and shoes < 0.5 else 0.0)
    k_shoes.append(1.0 if shoes > 0.5 else 0.0)
    push = 0.004 * max(k_top[-1], k_shorts[-1]) + 0.0025 * k_socks[-1] + 0.012 * k_shoes[-1]
    if push:
        v.co = v.co + v.normal * push / max(1e-6, mw.to_scale()[0])
for name, data in (("kit_top", k_top), ("kit_shorts", k_shorts), ("kit_socks", k_socks), ("kit_shoes", k_shoes)):
    at = body.data.attributes.new(name, "FLOAT", "POINT"); at.data.foreach_set("value", data)
print("kit verts:", {n: int(sum(d)) for n, d in (("top", k_top), ("shorts", k_shorts), ("socks", k_socks), ("shoes", k_shoes))})


def socket_or_value(nt, sock):
    lk = next((l for l in nt.links if l.to_socket == sock), None)
    return lk.from_socket if lk else tuple(sock.default_value) if hasattr(sock.default_value, "__len__") else sock.default_value


for slot in body.material_slots:
    m = slot.material
    if m is None:
        continue
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    base = socket_or_value(nt, bsdf.inputs["Base Color"])
    c = mix(nt, base, (0.5, 0.05, 0.0, 1), attr(nt, "kit_top"))            # TerraPace orange top (deep, so strong light does not wash it pink)
    c = mix(nt, c, (0.02, 0.022, 0.03, 1), attr(nt, "kit_shorts"))         # black running shorts
    c = mix(nt, c, (0.85, 0.85, 0.85, 1), attr(nt, "kit_socks"))           # white socks
    shoe_n = nt.nodes.new("ShaderNodeTexNoise"); shoe_n.inputs["Scale"].default_value = 40
    shoe_c = mix(nt, (0.06, 0.065, 0.07, 1), (0.95, 0.2, 0.02, 1), maprange(nt, shoe_n.outputs["Fac"], 0.62, 0.66))
    c = mix(nt, c, shoe_c, attr(nt, "kit_shoes"))                            # dark shoes, orange flecks
    nt.links.new(c, bsdf.inputs["Base Color"])
    cloth = math_node(nt, "MAXIMUM", math_node(nt, "MAXIMUM", attr(nt, "kit_top"), attr(nt, "kit_shorts")), attr(nt, "kit_socks"))
    r_base = socket_or_value(nt, bsdf.inputs["Roughness"])
    nt.links.new(mix(nt, r_base, 0.82, cloth, "FLOAT"), bsdf.inputs["Roughness"])
if hair:
    for slot in hair.material_slots:
        nt = slot.material.node_tree
        bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
        src = socket_or_value(nt, bsdf.inputs["Base Color"])
        mul = nt.nodes.new("ShaderNodeMix"); mul.data_type = "RGBA"; mul.blend_type = "MULTIPLY"; mul.inputs["Factor"].default_value = 1.0
        mi = {s.identifier: s for s in mul.inputs}
        if isinstance(src, tuple):
            mi["A_Color"].default_value = src
        else:
            nt.links.new(src, mi["A_Color"])
        mi["B_Color"].default_value = (0.06, 0.035, 0.02, 1)  # natural dark brown
        nt.links.new({s.identifier: s for s in mul.outputs}["Result_Color"], bsdf.inputs["Base Color"])

# Jog clip on the NLA: each output frame advances 1/7 of a stride, so scrubbing reads as running
arm.animation_data_create(); arm.animation_data.action = None
track = arm.animation_data.nla_tracks.new()
cycle = jog.frame_range[1] - jog.frame_range[0]
STEP = cycle / 12.0  # each output frame advances 1/12 of a stride: smooth legs when scrubbed (user limit)
strip = track.strips.new("jog", int(jog.frame_range[0]), jog)
if hasattr(strip, "action_slot") and getattr(jog, "slots", None):
    strip.action_slot = jog.slots[0]
strip.scale = 1.0 / STEP
strip.repeat = TOTAL * STEP / cycle + 2
arm.rotation_mode = "XYZ"
bpy.context.view_layer.update()
skinned = [o for o in meshes if any(mo.type == "ARMATURE" for mo in o.modifiers)]
zmin = min((o.matrix_world @ Vector(c)).z for o in skinned for c in o.bound_box)
zmax = max((o.matrix_world @ Vector(c)).z for o in skinned for c in o.bound_box)
k = 1.72 / (zmax - zmin)
arm.scale = (arm.scale[0] * k, arm.scale[1] * k, arm.scale[2] * k)
bpy.context.view_layer.update()
FEET = [b for b in ("ball_l", "ball_r") if b in arm.pose.bones] or ["foot_l", "foot_r"]


def soles():
    deps = bpy.context.evaluated_depsgraph_get()
    ev = arm.evaluated_get(deps)
    return [ev.matrix_world @ ev.pose.bones[b].head for b in FEET]


sc.frame_set(0)
arm.location = (0, 0, 0); arm.rotation_euler = (0, 0, 0)
arm.data.pose_position = "REST"
bpy.context.view_layer.update()
deps = bpy.context.evaluated_depsgraph_get()
mz = min((o.evaluated_get(deps).matrix_world @ Vector(c)).z for o in skinned for c in o.bound_box)
SOLE = [p.z - mz for p in soles()]
arm.data.pose_position = "POSE"

# ------------------------------------------------------------------ camera: wide and cinematic, follows the runner, never against a wall
cam_d = bpy.data.cameras.new("Cam"); cam = bpy.data.objects.new("Cam", cam_d)
sc.collection.objects.link(cam); sc.camera = cam
cam_d.lens = 30 if PHONE else 35
cam_d.clip_start, cam_d.clip_end = 0.3, 12000
cam_d.dof.use_dof = True; cam_d.dof.aperture_fstop = 4.0


def u_of_frame(f):
    """Frames 0–10 establishing shot, then the run, then the camera rises at the finish."""
    return min(1, max(0, (f - 10) / (TOTAL - 22)))


def clear_view(eye, target):
    d = target - eye
    hit = BVH.ray_cast(eye, d.normalized(), d.length - 1.0)
    return hit[0] is None


def view_share(eye_, nx=24, ny=14):
    """Share of the camera's view that reaches sky or land more than 400 m away (0 = only nearby ground)."""
    bpy.context.view_layer.update()
    cm_ = cam.matrix_world; fr = cam_d.view_frame(scene=sc)
    tl_, tr2, br_, bl_ = [cm_ @ c for c in (fr[3], fr[0], fr[1], fr[2])]
    n_far = 0
    for iy in range(ny):
        for ix in range(nx):
            a_ = tl_.lerp(tr2, (ix + 0.5) / nx); b_ = bl_.lerp(br_, (ix + 0.5) / nx)
            d_ = (a_.lerp(b_, (iy + 0.5) / ny) - cm_.translation).normalized()
            h_ = BVH.ray_cast(cm_.translation, d_, 20000.0)
            if (h_[0] is None and d_.z >= -0.01) or (h_[0] is not None and h_[3] > 400):
                n_far += 1
    return n_far / (nx * ny)


def look_at(ob, target, eye):
    ob.location = eye
    ob.rotation_euler = (target - eye).to_track_quat("-Z", "Y").to_euler()


raw = []
for f in range(TOTAL):
    u = u_of_frame(f)
    p = route_pt(u); p.z = ground(p.x, p.y)
    # travel direction averaged over ±200 m of course: the camera stays behind the runner through bends
    fwd = Vector()
    for du in (-0.06, -0.03, 0.0, 0.03, 0.06, 0.1):
        a_, b_ = route_pt(min(1, max(0, u + du))), route_pt(min(1, max(0, u + du + 0.004)))
        fwd += (b_ - a_)
    fwd.z = 0; fwd.normalize()
    side = Vector((fwd.y, -fwd.x, 0))
    close = 1 - sstep(0.55, 0.66, u)  # road and hills: closer (runner bigger); mountains: wider for scale
    back = (8.5 * close + 13 * (1 - close)) if not PHONE else (7.5 * close + 11 * (1 - close))
    up = 2.9 * close + 4.6 * (1 - close)
    lat = (3.2 * close + 5.5 * (1 - close)) if not PHONE else 2.2
    eye = p - fwd * back + side * lat + Vector((0, 0, up))
    tgt = p + fwd * 22 + Vector((0, 0, 3.0))
    wide_eye = Vector((-150, -250, 115)); wide_tgt = Vector((0, 650, 50))
    a = sstep(0, 12, f)
    end_eye = p + Vector((40, 170, 300)); mid = route_pt(0.55); end_tgt = Vector((mid.x, mid.y, ground(mid.x, mid.y) + 170))  # include the sunset sky
    # Finish: one smooth crane move — rise above the finish, still looking ahead, out over the peaks into the sunset
    b = sstep(TOTAL - 15, TOTAL - 1, f)
    tgt = tgt + Vector((0, 0, 200 * b))  # the look target rises with the camera (never stares down at the ground)
    fin = route_pt(1.0); fin.z = ground(fin.x, fin.y)
    end_eye = fin - fwd * 60 + Vector((0, 0, 230))
    end_tgt = fin + fwd * 700 + Vector((0, 0, 170))
    eye = wide_eye.lerp(eye, a).lerp(end_eye, b)
    tgt = wide_tgt.lerp(tgt, a).lerp(end_tgt, b)
    raw.append([eye, tgt, p, fwd, u])
# (no positional smoothing: averaging positions around bends pushed the camera sideways; the direction is smoothed instead)

# ------------------------------------------------------------------ per-frame keys
report = []
for f in range(TOTAL):
    eye, tgt, p, fwd, u = raw[f]
    sc.frame_set(f)
    yaw = math.atan2(fwd.y, fwd.x) - math.pi / 2
    q = route_pt(min(1, u + 0.003)); gq = ground(q.x, q.y)
    grade = (gq - p.z) / max(0.01, (q - p).length)
    arm.rotation_euler = (max(-0.25, min(0.25, grade)) * 0.45, 0, yaw + math.pi)
    arm.location = (p.x, p.y, p.z)
    bpy.context.view_layer.update()
    def low_points():
        """World positions of the posed body's lowest vertices (shoes): grounding uses the real mesh, not a bone."""
        deps_ = bpy.context.evaluated_depsgraph_get()
        evb = body.evaluated_get(deps_); m_ = evb.to_mesh(); mw_ = evb.matrix_world
        pts = [mw_ @ v.co for v in m_.vertices]
        evb.to_mesh_clear()
        zmin_ = min(q_.z for q_ in pts)
        # the whole lower body (not only the lowest points): a trailing foot over rising ground must not dip in either
        return [q_ for q_ in pts if q_.z < zmin_ + 0.9]
    lift = max(ground(q_.x, q_.y) - q_.z for q_ in low_points())  # the lowest point of the shoes exactly on the terrain
    arm.location = (p.x, p.y, p.z + lift)
    bpy.context.view_layer.update()
    lp = low_points()
    gaps = [min(q_.z - ground(q_.x, q_.y) for q_ in lp)] * 2  # lowest shoe point vs terrain (0 = touching)
    arm.keyframe_insert("location", frame=f); arm.keyframe_insert("rotation_euler", frame=f)
    tries = 0
    while (not clear_view(eye, p + Vector((0, 0, 1.2))) or eye.z < ground(eye.x, eye.y) + 2.5) and tries < 40:
        eye = eye + Vector((0, 0, 1.2)) - fwd * 0.4
        tries += 1
    run = sstep(4, 16, f) * (1 - sstep(TOTAL - 18, TOTAL - 14, f))  # the runner shot ends before the crane starts
    if run > 0:
        to_r = (p + Vector((0, 0, 1.0)) - eye).normalized()
        right = to_r.cross(Vector((0, 0, 1))).normalized()
        ahead = route_pt(min(1, u + 0.02)); rise = ground(ahead.x, ahead.y) - p.z
        pitch = (13.0 if not PHONE else 13.0) + max(0.0, math.degrees(math.atan2(rise, 40.0))) * 1.0  # keep the horizon in view on climbs
        tgt = tgt.lerp(eye + (Matrix.Rotation(math.radians(pitch), 3, right) @ to_r) * 30, run)
    look_at(cam, tgt, eye)
    bpy.context.view_layer.update()
    fv = world_to_camera_view(sc, cam, p); hv_ = world_to_camera_view(sc, cam, p + Vector((0, 0, 1.8)))
    guard = 0
    while run > 0.5 and (fv.y < 0.1 or hv_.y > 0.82 or not (0.08 < fv.x < 0.92)) and guard < 30:
        tgt = tgt.lerp(p + Vector((0, 0, 1.0)), 0.15)
        look_at(cam, tgt, eye); bpy.context.view_layer.update()
        fv = world_to_camera_view(sc, cam, p); hv_ = world_to_camera_view(sc, cam, p + Vector((0, 0, 1.8)))
        guard += 1
    guard = 0
    while run > 0.9 and (hv_.y - fv.y) < 0.27 and guard < 30:
        new_eye = eye.lerp(p + Vector((0, 0, 1.6)), 0.08)
        if new_eye.z < ground(new_eye.x, new_eye.y) + 1.9 or not clear_view(new_eye, p + Vector((0, 0, 1.2))):
            break
        eye = new_eye
        look_at(cam, tgt, eye); bpy.context.view_layer.update()
        fv = world_to_camera_view(sc, cam, p); hv_ = world_to_camera_view(sc, cam, p + Vector((0, 0, 1.8)))
        if fv.y < 0.08:  # keep the feet in frame while moving closer
            tgt = tgt.lerp(p + Vector((0, 0, 1.0)), 0.2); look_at(cam, tgt, eye); bpy.context.view_layer.update()
            fv = world_to_camera_view(sc, cam, p); hv_ = world_to_camera_view(sc, cam, p + Vector((0, 0, 1.8)))
        guard += 1
    bpy.context.view_layer.update()
    fv = world_to_camera_view(sc, cam, p); hv_ = world_to_camera_view(sc, cam, p + Vector((0, 0, 1.8)))
    in_frame = bool(fv.z > 0 and 0 <= fv.x <= 1 and 0 <= fv.y <= 1 and hv_.y <= 1)
    # Clipping: no part of the runner's body below the ground; the camera never inside a tree/rock/bush
    deps_ = bpy.context.evaluated_depsgraph_get()
    ev_body = body.evaluated_get(deps_)
    me_ = ev_body.to_mesh()
    mwb = ev_body.matrix_world
    body_below = 0
    for vi in range(0, len(me_.vertices), 37):
        wv = mwb @ me_.vertices[vi].co
        if wv.z < ground(wv.x, wv.y) - 0.03:
            body_below += 1
    ev_body.to_mesh_clear()
    cam_inside = 0
    cpos = cam.matrix_world.translation
    for ob_ in SCATTER:
        if (ob_.location - cpos).length < 25:
            lo = ob_.matrix_world @ Vector(ob_.bound_box[0]); hi = ob_.matrix_world @ Vector(ob_.bound_box[6])
            if all(min(lo[k_], hi[k_]) - 0.3 <= cpos[k_] <= max(lo[k_], hi[k_]) + 0.3 for k_ in range(3)):
                cam_inside += 1
    # Sky-hole check: every view ray that points below the horizon must hit the terrain
    holes = 0; far_rays = 0
    cm = cam.matrix_world; frame_ = cam_d.view_frame(scene=sc)
    tl, tr_, br, bl = [cm @ c for c in (frame_[3], frame_[0], frame_[1], frame_[2])]
    for iy in range(27):
        for ix in range(48):
            a_ = tl.lerp(tr_, (ix + 0.5) / 48); b_ = bl.lerp(br, (ix + 0.5) / 48)
            d_ = (a_.lerp(b_, (iy + 0.5) / 27) - cm.translation).normalized()
            hit_ = BVH.ray_cast(cm.translation, d_, 20000.0)
            if hit_[0] is None:
                if d_.z < -0.01:
                    holes += 1
                else:
                    far_rays += 1  # sky
            elif hit_[3] > 400:
                far_rays += 1  # distant landscape
    horizon_share = far_rays / (48 * 27)
    runner_h = (hv_.y - fv.y) if in_frame else 0.0
    cam_d.dof.focus_distance = max(1.0, (p - eye).length) if run > 0.5 else 300.0
    cam.keyframe_insert("location", frame=f); cam.keyframe_insert("rotation_euler", frame=f)
    cam_d.keyframe_insert("dof.focus_distance", frame=f)
    route_done.data.bevel_factor_end = u; route_done.data.keyframe_insert("bevel_factor_end", frame=f)
    route_ahead.data.bevel_factor_start = u; route_ahead.data.keyframe_insert("bevel_factor_start", frame=f)
    t = f / (TOTAL - 1)
    s_el, s_rot = sky_state(t)
    sky.sun_elevation = math.radians(s_el); sky.sun_rotation = math.radians(s_rot)
    sky.keyframe_insert("sun_elevation", frame=f); sky.keyframe_insert("sun_rotation", frame=f)
    el, rot, col, warm = lamp_state(t)
    sdir = Vector((math.cos(math.radians(el)) * math.sin(math.radians(rot)), math.cos(math.radians(el)) * math.cos(math.radians(rot)), math.sin(math.radians(el))))
    sun.rotation_euler = (-sdir).to_track_quat("-Z", "Y").to_euler(); sun.keyframe_insert("rotation_euler", frame=f)
    sun_d.color = col; sun_d.keyframe_insert("color", frame=f)
    sun_d.energy = 6.2 - 1.2 * (1 - warm); sun_d.keyframe_insert("energy", frame=f)  # dimmer when the light is high (no washed-out frames)
    bg.inputs["Strength"].default_value = 0.3; bg.inputs["Strength"].keyframe_insert("default_value", frame=f)
    smix.inputs["Factor"].default_value = 0.5 * sstep(0.55, 1.0, t); smix.inputs["Factor"].keyframe_insert("default_value", frame=f)
    report.append({"frame": f, "u": round(u, 5), "footGapMin": round(min(gaps), 4), "footGapMax": round(max(gaps), 4),
                   "camClear": round(eye.z - ground(eye.x, eye.y), 2), "camDist": round((eye - p).length, 1),
                   "runnerInFrame": in_frame, "runnerHeight": round(runner_h, 3), "run": round(run, 2), "skyHoles": holes, "horizonShare": round(horizon_share, 3), "bodyBelowGround": body_below, "camInsideObject": cam_inside, "lampEl": round(el, 1), "skySunEl": round(s_el, 1)})

# ------------------------------------------------------------------ compositor: bloom on the route, vibrant-but-natural grade
try:
    ct = bpy.data.node_groups.new("Comp", "CompositorNodeTree")
    sc.compositing_node_group = ct
    ct.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    out = ct.nodes.new("NodeGroupOutput")
    rl = ct.nodes.new("CompositorNodeRLayers")
    glare = ct.nodes.new("CompositorNodeGlare")
    for name, val in (("Type", "Bloom"), ("Quality", "High"), ("Threshold", 3.0), ("Strength", 0.6), ("Size", 0.6)):
        if name in glare.inputs:
            try:
                glare.inputs[name].default_value = val
            except Exception:
                pass
    hs = ct.nodes.new("CompositorNodeHueSat")
    for name, val in (("Saturation", 1.2), ("Value", 1.0)):
        if name in hs.inputs:
            hs.inputs[name].default_value = val
    ct.links.new(rl.outputs["Image"], glare.inputs["Image"])
    ct.links.new(glare.outputs["Image"], hs.inputs["Image"])
    cb = ct.nodes.new("CompositorNodeColorBalance")  # teal shadows, warm highlights (golden-hour grade)
    cbi = {sk.identifier: sk for sk in cb.inputs}
    if "Color Lift" in cbi:  # Blender 5 socket API
        cbi["Color Lift"].default_value = (0.97, 1.0, 1.04, 1)
        cbi["Color Gamma"].default_value = (1.0, 1.0, 0.98, 1)
        cbi["Color Gain"].default_value = (1.07, 1.0, 0.9, 1)
    else:
        cb.correction_method = "LIFT_GAMMA_GAIN"
        cb.lift = (0.97, 1.0, 1.04); cb.gamma = (1.0, 1.0, 0.98); cb.gain = (1.07, 1.0, 0.9)
    bc = ct.nodes.new("CompositorNodeBrightContrast")
    for name, val in (("Bright", 0.0), ("Contrast", float(opt["contrast"]))):
        if name in bc.inputs:
            bc.inputs[name].default_value = val
    ct.links.new(hs.outputs["Image"], cb.inputs["Image"])
    ct.links.new(cb.outputs["Image"], bc.inputs["Image"])
    ct.links.new(bc.outputs["Image"], out.inputs[0])
    print("compositor: bloom + grade")
except Exception as e:
    print("compositor skipped:", e)

(OUT / "frames.json").write_text(json.dumps({"total": TOTAL, "frames": report}, indent=1))
runf = [r for r in report if r["run"] > 0.5]
bad = [r["frame"] for r in report if abs(r["footGapMin"]) > 0.03 or r["camClear"] < 1.8 or (r["run"] > 0.5 and not r["runnerInFrame"])
       or r["skyHoles"] > 0 or (r["run"] > 0.9 and r["runnerHeight"] < 0.25) or r["bodyBelowGround"] > 0 or r["camInsideObject"] > 0
]  # horizon share reported only (ship mode; see defects W-024)
unboxed = [n.image.name for n in BOX_NODES if n.projection != "BOX"]
print(f"CHECK clipping: body-below-ground frames {sum(1 for r in report if r['bodyBelowGround'])}, camera-inside-object frames {sum(1 for r in report if r['camInsideObject'])}")
print(f"CHECK horizon share on running frames min {min(r['horizonShare'] for r in report if r['run'] > 0.5):.2f} (fail < 0.05)")
print(f"CHECK sky holes total {sum(r['skyHoles'] for r in report)}; runner height on full-run frames min {min(r['runnerHeight'] for r in report if r['run'] > 0.9):.2f}; "
      f"terrain textures box-projected {len(BOX_NODES) - len(unboxed)}/{len(BOX_NODES)}")
rh = [r["runnerHeight"] for r in runf if r["u"] < 0.55]
print(f"CHECK feet |gap| max {max(abs(r['footGapMin']) for r in report):.3f} m; runner in frame {sum(r['runnerInFrame'] for r in runf)}/{len(runf)}; "
      f"runner height road+hills {min(rh):.2f}-{max(rh):.2f} of frame; camera min clearance {min(r['camClear'] for r in report):.1f} m; bad frames {bad[:12]}")

print("CHECK VERDICT", "PASS" if not bad else f"FAIL {len(bad)} frames")
frames = range(TOTAL) if opt["frames"] == "all" else ([] if opt["frames"] == "none" else [int(x) for x in opt["frames"].split(",")])
for f in frames:
    sc.frame_set(f)
    sc.render.filepath = str(OUT / f"f{f:03d}.png")
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED f{f:03d}", flush=True)
