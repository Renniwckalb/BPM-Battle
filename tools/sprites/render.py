# --- SPRITES DU JEU : MODÉLISATION ET RENDU BLENDER ---
# Tout est généré par ce script (aucun .blend à maintenir). Les couleurs sont lues dans css/base.css :
# changer le thème = changer le CSS puis relancer tools/sprites/build.ps1.
#
#   blender -b --factory-startup --python tools/sprites/render.py -- <dossier_sortie> [filtre]
#
# Repère : x vers la droite, y vers le fond, z vers le haut.
#  - cases       : unité = largeur d'une case, caméra inclinée comme VIEW dans js/render/projection.js
#  - personnages : unité = largeur du corps (size), centre du corps en (0, 0, 0)

import json
import math
import os
import random
import re
import sys

import bpy
from mathutils import Vector

ARGS = sys.argv[sys.argv.index("--") + 1:]
OUT = os.path.abspath(ARGS[0])
ONLY = ARGS[1] if len(ARGS) > 1 else ""
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
os.makedirs(OUT, exist_ok=True)

SUPERSAMPLE = 2      # Rendu en double résolution, réduit par pack.py
TILE_PX = 256        # Pixels par case dans l'atlas
CHAR_PX = 192        # Pixels par largeur de corps dans l'atlas

# Doit correspondre à js/render/projection.js et js/render/island/geometry.js
ROW, LEVEL, LIP, SOIL = 0.6, 0.18, 0.05, 0.45 * 0.18
TILT = math.asin(ROW)              # ROW_RATIO = sinus de l'inclinaison
UP = math.cos(TILT)                # Hauteur à l'écran d'une unité verticale
OVERFLOW = 0.2                     # Débord du décor au-dessus de la case
WALL_H, TIP_H = 0.8, 0.7
OUTLINE = 0.022                    # Contour de l'île (OUTLINE dans js/render/island/tileSprites.js)

# ---------------------------------------------------------------- Couleurs

CSS = dict(re.findall(r"(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{6})", open(os.path.join(ROOT, "css", "base.css"), encoding="utf-8").read()))
INK = "#4E3442"
CHEEK = "#F0909E"


def channels(color):
    h = CSS[color] if color.startswith("--") else color
    return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]


def blend(color, other, t):
    """Mélange de deux couleurs CSS"""
    return "#" + "".join(f"{round((a + (b - a) * t) * 255):02X}" for a, b in zip(channels(color), channels(other)))


def shadow_of(color):
    """Ombre cartoon : plus sombre et tirée vers le prune du thème"""
    return "#" + "".join(f"{round(a * k * 255):02X}" for a, k in zip(channels(color), (0.80, 0.74, 0.84)))


def rgb(color):
    """Couleur CSS (#hex ou --variable) en RGBA linéaire"""
    srgb = channels(color)
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb) + (1.0,)


def material(name, build):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(build(nt), out.inputs["Surface"])
    return m


def toon(color, shadow=None, light=None):
    """Aplat cartoon : ombre nette, couleur exacte du thème, éventuel éclat du côté de la lumière.
    Une face plane a donc une couleur parfaitement unie : c'est ce qui rend les cases raccordables."""
    def build(nt):
        d = nt.nodes.new("ShaderNodeBsdfDiffuse")
        d.inputs["Color"].default_value = (1, 1, 1, 1)
        conv = nt.nodes.new("ShaderNodeShaderToRGB")
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        stops = [(0.265, shadow or shadow_of(color)), (0.28, color)]
        if light:
            stops += [(0.545, color), (0.56, light)]
        els = ramp.color_ramp.elements
        while len(els) < len(stops):
            els.new(0.5)
        for el, (pos, col) in zip(els, stops):
            el.position = pos
            el.color = rgb(col)
        half = nt.nodes.new("ShaderNodeVectorMath")      # La rampe s'arrête à 1 : lumière divisée par 2
        half.operation = "SCALE"
        half.inputs["Scale"].default_value = 0.5
        e = nt.nodes.new("ShaderNodeEmission")
        nt.links.new(d.outputs[0], conv.inputs[0])
        nt.links.new(conv.outputs[0], half.inputs[0])
        nt.links.new(half.outputs[0], ramp.inputs[0])
        nt.links.new(ramp.outputs[0], e.inputs["Color"])
        return e.outputs[0]
    return material("toon", build)


def flat(color, alpha=1.0):
    """Couleur unie, sans éclairage"""
    def build(nt):
        e = nt.nodes.new("ShaderNodeEmission")
        e.inputs["Color"].default_value = rgb(color)
        if alpha >= 1:
            return e.outputs[0]
        t = nt.nodes.new("ShaderNodeBsdfTransparent")
        mx = nt.nodes.new("ShaderNodeMixShader")
        mx.inputs[0].default_value = alpha
        nt.links.new(t.outputs[0], mx.inputs[1])
        nt.links.new(e.outputs[0], mx.inputs[2])
        return mx.outputs[0]
    m = material("flat", build)
    if alpha < 1:
        m.surface_render_method = "BLENDED"
    return m


def holdout():
    return material("holdout", lambda nt: nt.nodes.new("ShaderNodeHoldout").outputs[0])


def ink_shell():
    """Contour : coque retournée, seules ses faces arrière dépassent du modèle"""
    m = flat(INK)
    m.use_backface_culling = True
    m.use_backface_culling_shadow = True
    return m


# ---------------------------------------------------------------- Scène

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "BLENDER_EEVEE"
    s.eevee.taa_render_samples = 16
    s.render.film_transparent = True
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    s.view_settings.view_transform = "Standard"
    s.view_settings.look = "None"

    # Lumière chaude en haut à gauche + ambiance lavande : une face horizontale garde la couleur du CSS
    w = bpy.data.worlds.new("w")
    s.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get("Background") or w.node_tree.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (0.88, 0.86, 1.0, 1)
    bg.inputs["Strength"].default_value = 0.42
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy = 2.5
    sun.color = (1.0, 0.97, 0.9)
    sun.use_shadow = False      # Pas d'ombre portée calculée : elles sont peintes (shade_spot), donc identiques partout
    o = bpy.data.objects.new("sun", sun)
    s.collection.objects.link(o)
    o.rotation_euler = Vector((-0.5, -0.6, 1.0)).to_track_quat("Z", "Y").to_euler()


def shoot(name, x0, x1, bottom, top, px, pitch=0.0):
    """Rend le rectangle [x0, x1] x [bottom, top] du plan de l'image (origine du monde = 0, 0)"""
    s = bpy.context.scene
    w, h = x1 - x0, top - bottom
    pw, ph = round(w * px), round(h * px)
    s.render.resolution_x, s.render.resolution_y = pw * SUPERSAMPLE, ph * SUPERSAMPLE
    s.render.resolution_percentage = 100
    cam = bpy.data.cameras.new("cam")
    cam.type = "ORTHO"
    cam.ortho_scale = max(w, h)
    cam.clip_end = 50
    o = bpy.data.objects.new("cam", cam)
    s.collection.objects.link(o)
    up = Vector((0, math.sin(pitch), math.cos(pitch)))
    view = Vector((0, math.cos(pitch), -math.sin(pitch)))
    o.location = Vector(((x0 + x1) / 2, 0, 0)) + up * (top + bottom) / 2 - view * 10
    o.rotation_euler = (math.pi / 2 - pitch, 0, 0)
    s.camera = o
    s.render.filepath = os.path.join(OUT, name + ".png")
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(o)
    # Un fichier de taille par sprite : plusieurs Blender peuvent travailler en parallèle
    json.dump({"w": pw, "h": ph}, open(os.path.join(OUT, name + ".json"), "w"))


# ---------------------------------------------------------------- Formes

def mesh(verts, faces, mat, smooth=True):
    me = bpy.data.meshes.new("m")
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.validate()
    o = bpy.data.objects.new("m", me)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    for ob in bpy.context.scene.objects:
        ob.select_set(ob == o)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = smooth
    return o


def lathe(profile, mat, depth=1.0, seg=64, wave=None):
    """Révolution d'un profil [(rayon, z)...] du haut vers le bas ; wave(angle, i) décale z"""
    verts, faces = [], []
    n = len(profile)
    for i, (r, z) in enumerate(profile):
        for k in range(seg):
            a = 2 * math.pi * k / seg
            verts.append((r * math.sin(a), -r * math.cos(a) * depth, z + (wave(a, i) if wave else 0)))
    for i in range(n - 1):
        for k in range(seg):
            k2 = (k + 1) % seg
            faces.append((i * seg + k, (i + 1) * seg + k, (i + 1) * seg + k2, i * seg + k2))
    faces += [tuple(range(seg)), tuple((n - 1) * seg + k for k in range(seg))]
    return mesh(verts, faces, mat)


def ball(c, r, mat, rot=(0, 0, 0), seg=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, location=c, rotation=rot)
    o = bpy.context.object
    o.scale = r if isinstance(r, tuple) else (r, r, r)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.shade_smooth()
    o.data.materials.append(mat)
    return o


def box(x0, x1, y0, y1, z0, z1, mat, bevel=0.02, seg=3):
    v = [(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
    o = mesh(v, [(0, 1, 3, 2), (4, 5, 7, 6), (0, 1, 5, 4), (2, 3, 7, 6), (0, 2, 6, 4), (1, 3, 7, 5)], mat)
    if bevel:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments = bevel, seg
        b.harden_normals = True
    return o


def tube(points, radii, mat, seg=12):
    """Tube le long de points, rayon variable (feuilles, cornes, bouches)"""
    cu = bpy.data.curves.new("c", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 1.0
    cu.bevel_resolution = seg // 4
    cu.use_fill_caps = True
    sp = cu.splines.new("POLY")
    sp.points.add(len(points) - 1)
    for p, co, r in zip(sp.points, points, radii):
        p.co, p.radius = (*co, 1), r
    o = bpy.data.objects.new("c", cu)
    bpy.context.scene.collection.objects.link(o)
    for ob in bpy.context.scene.objects:
        ob.select_set(ob == o)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.object
    bpy.ops.object.shade_smooth()
    o.data.materials.clear()
    o.data.materials.append(mat)
    return o


def bezier(p0, p1, p2, n=12):
    return [tuple((1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c for a, b, c in zip(p0, p1, p2)) for t in (i / n for i in range(n + 1))]


def fuse(objects, voxel=0.014):
    """Fond plusieurs volumes en un seul (contour sans traits intérieurs)"""
    for ob in bpy.context.scene.objects:
        ob.select_set(ob in objects)
    o = objects[0]
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.join()
    r = o.modifiers.new("r", "REMESH")
    r.mode, r.voxel_size, r.use_smooth_shade = "VOXEL", voxel, True
    sm = o.modifiers.new("s", "SMOOTH")
    sm.factor, sm.iterations = 0.5, 12
    return o


def outline(o, width):
    o.data.materials.append(ink_shell())
    s = o.modifiers.new("ink", "SOLIDIFY")
    s.thickness, s.offset = width, 1
    s.use_flip_normals = True
    s.use_rim = False
    s.material_offset = 1
    return o


# ---------------------------------------------------------------- Cases

def disc(x, y, rx, ry, mat, z=0.0015):
    """Pastille posée à plat sur le sol"""
    return ball((x, y, z), (rx, ry, 0.001), mat, seg=32)


GROUND = {"shade": "--leaf-dark"}      # Couleur des ombres peintes, choisie par tile()


def shade_spot(x, y, r):
    disc(x + r * 0.25, y - 0.005, r, r * 0.5, flat(GROUND["shade"]), 0.003)


def tuft(x, y, h=0.12):
    """Touffe de trois feuilles rondes"""
    shade_spot(x, y, h * 0.5)
    for lean, k, m in ((-1, 0.75, "--leaf-dark"), (1, 0.75, "--leaf-dark"), (0, 1.0, "--leaf-light")):
        pts = bezier((x + lean * 0.012, y, -0.01), (x + lean * 0.03, y, h * k * 0.6), (x + lean * 0.055, y - 0.01, h * k), 8)
        tube(pts, [0.021 * math.sin(math.pi * (0.25 + 0.72 * i / 8)) + 0.002 for i in range(9)], toon(m), 16)


def clover(x, y, r=0.034):
    for a in (90, 210, 330):
        a = math.radians(a)
        ball((x + math.cos(a) * r, y + math.sin(a) * r * 1.2, 0.012), (r, r * 1.1, 0.012), toon("--leaf-dark"), seg=20)


def daisy(x, y, petal, r=0.036):
    """Grosse fleur ronde à cinq pétales, tournée vers la caméra"""
    z = 0.075
    shade_spot(x, y, r * 1.5)
    tube([(x, y, -0.01), (x, y, z)], [0.01, 0.01], toon("--leaf-dark"), 8)
    parts = []
    for k in range(5):
        a = 2 * math.pi * k / 5 + math.pi / 2
        parts.append(ball((x + math.cos(a) * r, y, z + math.sin(a) * r), (r * 0.72, 0.014, r * 0.72), toon(petal), seg=20))
    for o in parts:
        outline(o, 0.008)
    ball((x, y - 0.02, z), (r * 0.55, 0.012, r * 0.55), toon("--butter" if petal != "--butter" else "--cream-light"), seg=20)


def mushroom(x, y, s=1.0):
    shade_spot(x, y, 0.07 * s)
    outline(ball((x, y, 0.035 * s), (0.032 * s, 0.03 * s, 0.045 * s), toon("--cream-light"), seg=24), 0.009)
    cap = [(0.002 + 0.068 * s * math.sin(a), (0.062 + 0.062 * math.cos(a)) * s) for a in (math.pi / 2 * i / 12 for i in range(13))]
    top = outline(lathe(cap + [(0.05 * s, 0.05 * s), (0.002, 0.05 * s)], toon("--berry", light="--berry-light"), seg=32), 0.009)
    top.location = (x, y, 0)
    for dx, dz, r in ((-0.028, 0.088, 0.013), (0.022, 0.1, 0.011), (0.03, 0.073, 0.009)):
        ball((x + dx * s, y - 0.055 * s, dz * s), (r * s, 0.02, r * s), flat("--cream-light"), seg=16)


# Décors par type et par variante. Tout reste à l'intérieur de la case : les bords sont toujours unis.
GRASS_DECOR = [
    lambda: (tuft(0.24, -0.3), clover(0.74, -0.66)),
    lambda: (clover(0.27, -0.7), clover(0.36, -0.78, 0.026), tuft(0.76, -0.28)),
    lambda: (tuft(0.2, -0.72), daisy(0.77, -0.36, "--cream-light", 0.028)),
]
MEADOW_DECOR = [
    lambda: (daisy(0.23, -0.3, "--berry-light"), daisy(0.78, -0.42, "--cream-light"), tuft(0.27, -0.78, 0.09)),
    lambda: (mushroom(0.78, -0.36), daisy(0.22, -0.36, "--cream-light"), clover(0.7, -0.78)),
    lambda: (daisy(0.77, -0.3, "--butter"), daisy(0.24, -0.72, "--berry-light"), clover(0.25, -0.28)),
]
# Coulures du liseré : même suite pour toutes les cases, elle se prolonge donc d'une case à l'autre
DRIPS = [0.055, 0.085, 0.05, 0.075]


def tile(kind, variant):
    """Dessus d'une case + liseré + bande de terre (tout ce qui est au-dessus de la roche).
    Les volumes du bord dépassent de chaque côté du cadre : aucun raccord visible entre deux cases."""
    reset()
    rnd = random.Random(f"{kind}{variant}")
    lip, soil = LIP / UP, SOIL / UP
    c = lambda part: f"--tile-{kind}-{part}"
    top = c("top") if kind != "meadow" else blend(c("top"), "--tile-grass-top", 0.45)      # Passage doux herbe / prairie
    GROUND["shade"] = blend(top, c("lip"), 0.4)
    x0, x1 = -0.5, 1.5

    box(x0, x1, -0.98, -0.2, -(lip + soil) - 0.3, -lip * 0.5, flat("--island-soil"), 0)
    for x, col in ((rnd.uniform(0.15, 0.4), "--island-soil-dark"), (rnd.uniform(0.6, 0.85), "--wood-light")):
        ball((x, -0.985, -lip - soil * 0.72), (0.022, 0.004, 0.015), flat(col), seg=20)

    if kind in ("grass", "meadow"):
        box(x0, x1, -1, 0, -lip, 0, flat(top), 0)
        patch = flat(blend(top, c("light"), 0.5))
        px, py = ((0.62, -0.3), (0.42, -0.4), (0.5, -0.62))[variant]
        for dx, dy, r in ((-0.1, 0.01, 0.075), (0, 0.03, 0.1), (0.11, 0, 0.07)):
            disc(px + dx, py + dy, r, r * 0.8, patch)
        # Liseré en glaçage
        n = len(DRIPS)

        def icing(y, top_z, base, drop, color):
            """Bande et gouttes arrondies, sous l'arête avant uniquement"""
            m = flat(color)
            mesh([(x0, y, top_z), (x1, y, top_z), (x1, y, base), (x0, y, base)], [(0, 1, 2, 3)], m)
            for k in range(-1, n + 1):
                half = [(math.cos(math.pi * i / 24), math.sin(math.pi * i / 24)) for i in range(25)]
                mesh([((k + 0.5 + a / 2) / n, y, base - b * (DRIPS[k % n] - 0.025) * drop) for a, b in half], [tuple(range(25))], m)
        icing(-1.01, -0.03, -lip - 0.014, 1.0, "--island-soil-dark")
        icing(-1.02, -0.03, -lip + 0.004, 1.0, c("lip"))
        icing(-1.03, 0, -lip + 0.02, 0.9, c("dark"))
        (GRASS_DECOR if kind == "grass" else MEADOW_DECOR)[variant]()
    elif kind == "stone":
        # Pavés ronds au pas de 1/2 case : le joint du bord est partagé avec la case voisine
        box(x0, x1, -0.995, 0, -lip, -0.001, flat(blend(c("dark"), c("lip"), 0.45)), 0)
        box(x0, x1, -1.0, -0.9, -lip, -0.003, flat(c("lip")), 0)
        g = 0.018
        for i in range(2):
            for j in range(2):
                m = toon(blend(c("top"), c("light"), rnd.choice((0, 0.25, 0.5))), c("dark"))
                box(i / 2 + g, (i + 1) / 2 - g, -(j + 1) / 2 + g, -j / 2 - g, -0.05, 0.012, m, 0.045, 6)
        if variant == 1:
            clover(0.5, -0.5, 0.03)
        elif variant == 2:
            i, j = 0.27, -0.74
            for dx, dy, r in ((0, 0, 0.022), (-0.03, 0.035, 0.012), (0, 0.047, 0.012), (0.03, 0.035, 0.012)):      # Empreinte de patte
                disc(i + dx, j + dy, r * 1.15, r, flat(c("dark")), 0.014)
    else:
        # Planches continues d'une case à l'autre, joints au pas de 1/3
        box(x0, x1, -0.995, 0, -lip, -0.001, flat(c("lip")), 0)
        box(x0, x1, -1.0, -0.9, -lip, -0.003, flat(c("dark")), 0)
        for i in range(3):
            y1, y0 = -i / 3 - 0.01, -(i + 1) / 3 + 0.01
            tone = (0, 0.3, 0.12)[i]
            box(x0, x1, y0, y1, -0.05, 0.006, toon(blend(c("top"), c("light"), tone)), 0.014)
            grain = flat(blend(c("top"), c("dark"), 0.6))
            mid = (y0 + y1) / 2
            x = rnd.uniform(0.2, 0.45)
            for dx, dy, w in ((0, 0.05, 0.12), (0.3, -0.05, 0.09)):
                disc(x + dx, mid + dy, w, 0.009, grain, 0.008)
            if i == variant:      # Nœud du bois en forme de cœur
                hx = 0.72 if x < 0.33 else 0.2
                heart = flat(c("dark"))
                verts = [(hx + 0.0031 * 16 * math.sin(t) ** 3, mid + 0.0045 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)), 0.012)
                         for t in (2 * math.pi * k / 40 for k in range(40))]
                mesh(verts, [tuple(range(40))], heart)

    shoot(f"tile_{kind}_{variant}", 0, 1, -(ROW + LIP + SOIL), OVERFLOW, TILE_PX, TILT)


def wall(variant):
    """Paroi rocheuse sous la terre : fond uni, galets ronds à l'intérieur de la case"""
    reset()
    box(-0.5, 1.5, 0, 0.2, -1.2, 0.4, flat("--island-rock"), 0)
    light = blend("--island-rock", "--cream-light", 0.22)
    dark = blend("--island-rock", "--island-rock-dark", 0.35)
    stones = [
        [(0.24, -0.62, 0.11, 0.07, light), (0.72, -0.7, 0.08, 0.05, dark), (0.66, -0.3, 0.12, 0.075, light), (0.25, -0.16, 0.07, 0.045, dark)],
        [(0.7, -0.6, 0.12, 0.075, light), (0.27, -0.7, 0.07, 0.045, dark), (0.3, -0.34, 0.1, 0.065, light), (0.76, -0.14, 0.07, 0.045, dark)],
        [(0.45, -0.64, 0.13, 0.08, light), (0.8, -0.5, 0.06, 0.04, dark), (0.2, -0.42, 0.07, 0.045, dark), (0.6, -0.2, 0.1, 0.06, light)],
    ][variant]
    for x, z, rx, rz, col in stones:
        ball((x, 0, z), (rx, 0.05, rz), toon(col, shadow=blend(col, "--island-rock-dark", 0.5)))
    shoot(f"wall_{variant}", 0, 1, -WALL_H, 0, TILE_PX)


def tip(name, lobes):
    """Dessous de l'île en gouttes rondes ; lobes = [(centre, demi-largeur, profondeur 0..1)...].
    Une goutte JOINT, identique partout, est à cheval sur chaque bord partagé avec une case voisine."""
    reset()
    rock, ink = toon("--island-rock-dark", light=blend("--island-rock-dark", "--island-rock", 0.55)), flat(INK)
    for u, w, d in lobes:
        depth = d * (TIP_H - OUTLINE - 0.01)
        y = 0.25 * d
        ball((u, y, 0), (w, 0.16, depth), rock, seg=48)
        ball((u, 1.2, 0), (w + OUTLINE, 0.05, depth + OUTLINE), ink, seg=48)
    shoot(f"tip_{name}", 0, 1, -TIP_H, 0, TILE_PX)


def pebble(variant):
    """Petit rocher flottant coiffé d'herbe, avec un visage (unité = demi-largeur 0,5)"""
    reset()
    rock = toon("--island-rock", light=blend("--island-rock", "--cream-light", 0.3))
    outline(ball((0, 0, -0.14), (0.36, 0.33, 0.36), rock, seg=48), 0.035)
    turf = toon("--tile-grass-top", "--tile-grass-dark")
    cap = [ball((0, 0, 0.08), (0.42, 0.4, 0.15), turf, seg=48)]
    for k in range(5):
        a = math.pi * (k / 4 - 0.5)
        cap.append(ball((math.sin(a) * 0.35, -math.cos(a) * 0.33, 0.04), (0.1, 0.08, 0.13 if k % 2 else 0.07), turf, seg=24))
    outline(fuse(cap, 0.018), 0.035)
    # Petite bouille endormie ou souriante
    ink = flat(INK)
    for s in (-1, 1):
        if variant:
            ball((s * 0.13, -1, 0.12), (0.032, 0.01, 0.042), ink)
        else:
            pts = [(s * 0.13 + 0.045 * math.cos(t), -1, 0.13 - 0.035 * math.sin(t)) for t in (math.pi * i / 8 for i in range(9))]
            tube(pts, [0.014] * 9, ink)
        ball((s * 0.22, -0.95, 0.05), (0.045, 0.01, 0.028), flat(CHEEK, 0.8))
    shoot(f"pebble_{variant}", -0.5, 0.5, -0.66, 0.34, 128, 0.35)


# ---------------------------------------------------------------- Personnages

RX, RY, LINE = 0.5, 0.44, 0.05
BODY_BOX = (-0.75, 0.75, -0.55, 0.80)       # Même cadre que getBodySprite (js/render/character/index.js)


def two_passes(name, parts, extras, frame, px, pitch=0.0):
    """Passe "tint" (ombrage neutre, multiplié par la couleur du joueur) et passe "ink" (contour et reflets)"""
    outlines = [outline(o, LINE) for o in parts]
    for e in extras:
        e.hide_render = True
    shoot(name + "_tint", *frame, px, pitch)
    h = holdout()
    for o in outlines:
        o.data.materials[0] = h
    for e in extras:
        e.hide_render = False
    shoot(name + "_ink", *frame, px, pitch)


def cubic(p0, p1, p2, p3, n):
    return [tuple((1 - t) ** 3 * a + 3 * t * (1 - t) ** 2 * b + 3 * t * t * (1 - t) * c + t ** 3 * d for a, b, c, d in zip(p0, p1, p2, p3)) for t in (i / n for i in range(n + 1))]


def body(shape):
    reset()
    white = toon("#EFEDF4", "#C9BEDB", "#FFFFFF")      # Multiplié par la couleur du joueur
    shine = flat("#FFFFFF", 0.75)
    glint = [ball((-0.235, -1.2, 0.235), (0.058, 0.004, 0.084), shine, (0, 0.6, 0)), ball((-0.315, -1.2, 0.115), (0.028, 0.004, 0.034), shine)]
    pitch = 0.0

    if shape == "slime":
        side = cubic((0.004, RY), (RX * 0.5, RY), (RX * 1.06, RY * 0.55), (RX, -RY * 0.72), 28)
        base = bezier((RX, -RY * 0.72), (RX * 0.93, -RY * 0.98), (0.004, -RY * 0.98), 10)
        parts = [lathe(side + base[1:], white, 0.85)]
    elif shape == "round":
        parts = [ball((0, 0, 0), (RX, RX * 0.9, RY), white, seg=64)]
    elif shape == "block":
        pitch = 0.24
        d, h = 0.6, (2 * RY - 0.6 * math.sin(0.24)) / math.cos(0.24)
        zc = 0.0
        for g in glint:      # Vue de dessus : on remonte le reflet, placé loin devant le corps
            g.location.z += 1.2 * math.tan(pitch) + 0.03
        parts = [box(-RX, RX, -d / 2, d / 2, zc - h / 2, zc + h / 2, white, 0.13, 8)]
        bpy.ops.object.shade_smooth()
    elif shape == "ghost":
        side = cubic((0.004, RY * 0.87), (RX * 0.62, RY * 0.87), (RX, RY * 0.55), (RX, RY * 0.05), 22)
        skirt = [(RX, RY * 0.05 - (RY * 0.95) * k / 10) for k in range(1, 11)]
        prof = side + skirt + [(RX * 0.8, -RY * 0.55), (0.01, -RY * 0.5)]
        first = len(side)

        def wave(a, i):
            k = (i - first + 1) / 10
            return 0.075 * k * k * (1 - math.cos(6 * a)) / 2 if 0 < k <= 1 else 0
        parts = [lathe(prof, white, 0.85, 96, wave)]
    else:
        # Chat : corps et oreilles fondus en un seul volume
        b = ball((0, 0, -0.03), (RX, RX * 0.85, RY * 0.95), white, seg=48)
        ears = []
        for s in (-1, 1):
            pts = [(s * 0.29, 0, 0.14), (s * 0.36, 0, 0.36), (s * 0.42, 0, 0.55)]
            ears.append(tube(pts, [0.2, 0.125, 0.02], white, 24))
        parts = [fuse([b] + ears)]
        pink = flat("--berry", 0.75)
        for s in (-1, 1):
            glint.append(mesh([(s * 0.265, -1.1, 0.345), (s * 0.43, -1.1, 0.27), (s * 0.408, -1.1, 0.475)], [(0, 1, 2)], pink))
    two_passes(f"body_{shape}", parts, glint, BODY_BOX, CHAR_PX, pitch)


def feet():
    """Petits pieds, superposés à n'importe quelle forme (même cadre que le corps)"""
    reset()
    two_passes("feet_round", [ball((s * 0.2, 0, -0.425), (0.1, 0.08, 0.052), toon("#EFEDF4", "#C9BEDB"), seg=32) for s in (-1, 1)], [], BODY_BOX, CHAR_PX)


def face(kind, blink):
    """Visage centré sur la ligne des yeux (mêmes proportions que faces.js)"""
    reset()
    ink, white = flat(INK), flat("#FFFFFF")
    es, dx, mouth = 0.44, 0.19, -0.105
    disc = lambda x, z, rx, rz, m, y=0.0, rot=0.0: ball((x, y, z), (rx, 0.004, rz), m, (0, rot, 0), 40)
    line = lambda pts, r=0.0235: tube([(x, 0, z) for x, z in pts], [r] * len(pts), ink)
    dots = lambda pts, r=0.0235: [disc(x, z, r, r, ink) for x, z in (pts[0], pts[-1])]

    def stroke(pts, r=0.0235):
        line(pts, r)
        dots(pts, r)

    def arc(cx, cz, r, a0, a1, n=14):
        return [(cx + r * math.cos(a0 + (a1 - a0) * i / n), cz - r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]

    def eyes(rx, rz, glint=0.45):
        for s in (-1, 1):
            if blink:
                stroke([(s * dx - rx, 0), (s * dx + rx, 0)], 0.02)
            else:
                disc(s * dx, 0, rx, rz, ink)
                disc(s * dx - rx * 0.28, rz * 0.38, rx * glint, rx * glint * 1.1, white, -0.05)
                disc(s * dx + rx * 0.35, -rz * 0.42, rx * glint * 0.5, rx * glint * 0.5, white, -0.05)

    def smile(w, z=mouth):
        stroke(arc(0, z + w * 0.6, w, math.pi * 0.2, math.pi * 0.8), 0.021)

    if kind == "happy":
        eyes(es * 0.135, es * 0.19)
        smile(es * 0.12)
    elif kind == "shiny":
        eyes(es * 0.18, es * 0.215, 0.42)
        if not blink:
            for s in (-1, 1):      # Iris clair en bas de l'œil
                disc(s * dx, -es * 0.1, es * 0.11, es * 0.075, flat("--berry-dark"), -0.02)
        w = es * 0.07
        stroke(arc(-w, mouth, w, 0, math.pi), 0.02)
        stroke(arc(w, mouth, w, 0, math.pi), 0.02)
    elif kind == "sleepy":
        for s in (-1, 1):
            stroke(arc(s * dx, es * 0.044, es * 0.12, math.pi * 0.12, math.pi * 0.88), 0.022)
        disc(0, mouth, es * 0.055, es * 0.07, ink)
        disc(0, mouth - es * 0.03, es * 0.03, es * 0.025, flat("--berry"), -0.05)
    elif kind == "angry":
        eyes(es * 0.13, es * 0.155)
        bw, by = es * 0.13, es * 0.25
        for s in (-1, 1):
            stroke([(s * (dx + bw), by + bw * 0.45), (s * (dx - bw), by - bw * 0.25)], 0.027)
        stroke(arc(0, mouth - es * 0.08, es * 0.08, -math.pi * 0.75, -math.pi * 0.25), 0.021)
    else:
        r = es * 0.3
        if blink:
            stroke(arc(0, r * 0.3, r, math.pi * 0.15, math.pi * 0.85), 0.024)
        else:
            disc(0, 0, r + 0.024, r + 0.024, ink)
            disc(0, 0, r, r, white, -0.05)
            disc(r * 0.1, -r * 0.08, r * 0.62, r * 0.62, flat("--berry-dark"), -0.1)
            disc(r * 0.1, -r * 0.08, r * 0.4, r * 0.4, ink, -0.15)
            disc(-r * 0.15, r * 0.2, r * 0.18, r * 0.18, white, -0.2)
        smile(es * 0.09, mouth - es * 0.22)
    shoot(f"face_{kind}" + ("_blink" if blink else ""), -0.4, 0.4, -0.28, 0.2, CHAR_PX)


def cheek():
    """Une joue rose, centrée sur l'origine (placée par js/render/character/sprites.js)"""
    reset()
    ball((0, 0, 0), (0.066, 0.004, 0.042), flat(CHEEK, 0.85), seg=40)
    shoot("cheek", -0.08, 0.08, -0.055, 0.055, CHAR_PX)


def accessory(kind):
    """Accessoire : origine = point d'accroche (haut ou côté de la tête)"""
    reset()
    pitch, L = 0.3, 0.044
    if kind == "sprout":
        stem = tube(bezier((0, 0, -0.06), (0.015, 0, 0.12), (0, 0, 0.27), 8), [0.028] * 9, toon("--leaf-dark"))
        outline(stem, L * 0.8)
        for s in (-1, 1):
            pts = bezier((0, 0, 0.25), (s * 0.14, 0, 0.27), (s * 0.31, 0, 0.42), 14)
            leaf = tube(pts, [0.016 + 0.108 * math.sin(math.pi * (k / 14) ** 0.8) for k in range(15)], toon("--leaf" if s < 0 else "--leaf-light", light="--leaf-light" if s < 0 else blend("--leaf-light", "--cream-light", 0.5)), 24)
            leaf.scale.y = 0.45
            outline(leaf, L)
    elif kind == "crown":
        n, seg, R, verts, faces = 5, 60, 0.27, [], []
        for ring, rad in ((0, R), (1, R - 0.03)):
            for k in range(seg):
                a = 2 * math.pi * k / seg
                p = abs(((k * n / seg + 0.5) % 1) - 0.5) * 2       # 0 = pointe, 1 = creux
                flare = 1 + 0.1 * (1 - p)
                verts.append((rad * math.sin(a), -rad * math.cos(a), -0.04))
                verts.append((rad * flare * math.sin(a), -rad * flare * math.cos(a), 0.08 + 0.15 * (1 - p)))
        at = lambda ring, k, t: (ring * seg + k % seg) * 2 + t
        for k in range(seg):
            faces += [(at(0, k, 0), at(0, k + 1, 0), at(0, k + 1, 1), at(0, k, 1)), (at(1, k, 0), at(1, k, 1), at(1, k + 1, 1), at(1, k + 1, 0)),
                      (at(0, k, 1), at(0, k + 1, 1), at(1, k + 1, 1), at(1, k, 1)), (at(0, k, 0), at(1, k, 0), at(1, k + 1, 0), at(0, k + 1, 0))]
        gold = toon("--butter", "--wood-light", blend("--butter", "#FFFFFF", 0.5))
        outline(mesh(verts, faces, gold), L)
        for k in range(n):
            a = 2 * math.pi * k / n
            if math.cos(a) > -0.5:
                ball((R * 1.1 * math.sin(a), -R * 1.1 * math.cos(a), 0.24), 0.045, toon("--berry-light"), seg=16)
        ball((0, -R - 0.02, 0.05), (0.045, 0.03, 0.05), toon("--berry"), seg=20)
    elif kind == "bow":
        pitch = 0.0
        for s in (-1, 1):
            pts = [(s * 0.02, 0, 0), (s * 0.08, 0, 0.012), (s * 0.15, 0, 0.022), (s * 0.21, 0, 0.026), (s * 0.24, 0, 0.026)]
            lobe = tube(pts, [0.04, 0.085, 0.125, 0.12, 0.06], toon("--berry"), 24)
            lobe.scale.y = 0.6
            sm = lobe.modifiers.new("s", "SUBSURF")
            sm.render_levels = 2
            outline(lobe, L)
        outline(ball((0, -0.09, 0.005), (0.066, 0.05, 0.075), toon("--berry-light")), L)
    elif kind == "horns":
        pitch = 0.0
        for s in (-1, 1):
            pts = bezier((s * 0.19, 0, -0.09), (s * 0.22, 0, 0.1), (s * 0.35, 0, 0.2), 14)
            horn = tube(pts, [0.108 * (1 - (k / 14) ** 1.6) + 0.02 for k in range(15)], toon("--cream-light"), 24)
            outline(horn, L)
            for t in (5, 8):
                x, _, z = pts[t]
                r = 0.108 * (1 - (t / 14) ** 1.6) + 0.018
                tube([(x - r * 0.75, -r * 0.8, z + s * r * 0.35), (x, -r * 1.08, z), (x + r * 0.75, -r * 0.8, z - s * r * 0.35)], [0.009] * 3, toon("--tan"), 8)
    elif kind == "cap":
        dome = [(0.004 + 0.36 * math.sin(a), 0.25 * math.cos(a) - 0.04) for a in (math.pi / 2 * i / 16 for i in range(17))]
        outline(lathe(dome + [(0.34, -0.075), (0.01, -0.075)], toon("#7FA8D6"), 0.95), L)
        brim = ball((0.2, -0.27, -0.045), (0.27, 0.19, 0.026), toon("#5F87B8"), (0, 0.06, 0.45), 40)
        outline(brim, L)
        outline(ball((0, 0, 0.215), (0.05, 0.05, 0.03), toon("#5F87B8")), L * 0.8)
    shoot(f"acc_{kind}", -0.55, 0.55, -0.22, 0.56, CHAR_PX, pitch)


def flag(frame, count):
    """Drapeau du propriétaire, une image par étape de l'ondulation (unité = case)"""
    reset()
    ph = 2 * math.pi * frame / count
    nx, nz = 24, 8
    v = []
    for j in range(nz + 1):
        for i in range(nx + 1):
            u, t = i / nx, j / nz
            half = 0.085 * (1 - u * 0.75)
            w = math.sin(u * 5.5 - ph) * u
            v.append((0.012 + u * 0.25, w * 0.05, 0.42 - 0.085 + (0.5 - t) * 2 * half + w * 0.018))
    f = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(nz) for i in range(nx)]
    cloth = mesh(v, f, toon("#FFFFFF"))
    if sum(p.normal.y for p in cloth.data.polygons) > 0:
        cloth.data.flip_normals()
    s = cloth.modifiers.new("t", "SOLIDIFY")
    s.thickness = 0.012
    global LINE
    keep, LINE = LINE, 0.011
    pole = [outline(tube([(0, 0, 0), (0, 0, 0.44)], [0.013, 0.013], toon("--wood-light")), 0.009), outline(ball((0, 0, 0.45), 0.02, toon("--butter"), seg=16), 0.009)]
    two_passes(f"flag_{frame}", [cloth], pole, (-0.05, 0.31, -0.03, 0.5), 176)
    LINE = keep


# ---------------------------------------------------------------- Lancement

JOBS = {}
for kind in ("grass", "meadow", "stone", "wood"):
    for i in range(3):
        JOBS[f"tile_{kind}_{i}"] = lambda k=kind, i=i: tile(k, i)
for i in range(3):
    JOBS[f"wall_{i}"] = lambda i=i: wall(i)
JOINT = (0.24, 0.42)
in_left, in_right = (0, *JOINT), (1, *JOINT)
TIPS = {
    "mid0": [in_left, (0.5, 0.29, 0.78), in_right],
    "mid1": [in_left, (0.33, 0.2, 0.66), (0.68, 0.22, 0.56), in_right],
    "left": [(0.13, 0.14, 0.2), (0.5, 0.29, 0.58), in_right],
    "right": [in_left, (0.5, 0.29, 0.58), (0.87, 0.14, 0.2)],
    "single": [(0.15, 0.15, 0.26), (0.5, 0.27, 0.66), (0.85, 0.15, 0.26)],
}
for k in TIPS:
    JOBS[f"tip_{k}"] = lambda k=k: tip(k, TIPS[k])
for i in range(2):
    JOBS[f"pebble_{i}"] = lambda i=i: pebble(i)
for s in ("slime", "round", "block", "ghost", "cat"):
    JOBS[f"body_{s}"] = lambda s=s: body(s)
JOBS["feet_round"] = feet
JOBS["cheek"] = cheek
for k in ("happy", "shiny", "sleepy", "angry", "cyclops"):
    JOBS[f"face_{k}"] = lambda k=k: face(k, False)
    if k != "sleepy":
        JOBS[f"face_{k}_blink"] = lambda k=k: face(k, True)
for k in ("sprout", "crown", "bow", "horns", "cap"):
    JOBS[f"acc_{k}"] = lambda k=k: accessory(k)
for i in range(6):
    JOBS[f"flag_{i}"] = lambda i=i: flag(i, 6)

for name, job in JOBS.items():
    if re.search(ONLY, name):
        job()

print("SPRITES OK")
