"""La mappa del campus nel Libretto, disegnata di sbieco: otto quartieri, un edificio per materia.

Scheda: serve a ritrovare i corsi a colpo d'occhio; si guarda a 60 cm, larga circa 1000 px.
Materiali: pietra e cemento dei quartieri, legno e mattone degli edifici, metallo e vetro dei mestieri.
Segni d'uso: casse, panchine, un cantiere dove non c'è ancora niente.

Le finestre non si disegnano qui: le accende il Libretto, sopra l'immagine, nei posti scritti in
src/ui/journal/layout.ts (generato da questo programma).

Si rilancia con Blender come modulo di Python (pip install bpy==5.2.6 pillow):
    python scripts/ui/libretto_mappa.py
"""

import json
import math
import os
import random

import bpy  # va per primo: porta con sé bmesh e mathutils
import bmesh
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
IMAGE = os.path.join(ROOT, 'src/assets/ui/libretto-mappa.webp')
LAYOUT = os.path.join(ROOT, 'src/ui/journal/layout.ts')
WIDTH, HEIGHT = 1200, 640
SAMPLES = int(os.environ.get('SAMPLES', '96'))

SUBJECTS = ['electronics', 'robotics', 'network', 'printing', 'drones', 'ideas', 'workshop', 'nature']
PITCH, PLATE = 10.6, 9.2
random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
materials = {}


def linear(hex_color):
    def channel(value):
        value /= 255
        return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4

    return tuple(channel(int(hex_color[i : i + 2], 16)) for i in (1, 3, 5)) + (1,)


def mat(color, rough=0.7, metal=0.0, glow=0.0, grain=0.0):
    key = (color, rough, metal, glow, grain)
    if key in materials:
        return materials[key]
    material = bpy.data.materials.new(color)
    material.use_nodes = True
    tree = material.node_tree
    surface = tree.nodes['Principled BSDF']
    surface.inputs['Base Color'].default_value = linear(color)
    surface.inputs['Roughness'].default_value = rough
    surface.inputs['Metallic'].default_value = metal
    if glow:
        surface.inputs['Emission Color'].default_value = linear(color)
        surface.inputs['Emission Strength'].default_value = glow
    if grain:
        # Macchie leggere: le superfici grandi non sono mai di un colore solo.
        noise = tree.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 1.4
        noise.inputs['Detail'].default_value = 6
        coords = tree.nodes.new('ShaderNodeTexCoord')
        tree.links.new(coords.outputs['Object'], noise.inputs['Vector'])
        ramp = tree.nodes.new('ShaderNodeValToRGB')
        base = linear(color)
        ramp.color_ramp.elements[0].position = 0.35
        ramp.color_ramp.elements[0].color = tuple(c * (1 - grain) for c in base[:3]) + (1,)
        ramp.color_ramp.elements[1].position = 0.65
        ramp.color_ramp.elements[1].color = tuple(min(1, c * (1 + grain)) for c in base[:3]) + (1,)
        tree.links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
        tree.links.new(ramp.outputs['Color'], surface.inputs['Base Color'])
    materials[key] = material
    return material


def link(name, mesh, material, bevel):
    node = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(node)
    mesh.materials.append(material)
    if bevel:
        modifier = node.modifiers.new('bevel', 'BEVEL')
        modifier.width = bevel
        modifier.segments = 2
        modifier.limit_method = 'ANGLE'
    return node


def box(x, y, z, sx, sy, sz, material, bevel=0.07, turn=0.0, tilt=(0.0, 0.0)):
    """Scatola con la base in z."""
    work = bmesh.new()
    bmesh.ops.create_cube(work, size=1)
    bmesh.ops.scale(work, vec=(sx, sy, sz), verts=work.verts)
    mesh = bpy.data.meshes.new('box')
    work.to_mesh(mesh)
    work.free()
    node = link('box', mesh, material, min(bevel, sx / 3, sy / 3, sz / 3))
    node.location = (x, y, z + sz / 2)
    node.rotation_euler = (tilt[0], tilt[1], turn)
    return node


def tube(x, y, z, radius, height, material, top=None, sides=24, bevel=0.04, turn=(0, 0, 0)):
    work = bmesh.new()
    bmesh.ops.create_cone(
        work, cap_ends=True, segments=sides, radius1=radius, radius2=radius if top is None else top, depth=height
    )
    mesh = bpy.data.meshes.new('tube')
    work.to_mesh(mesh)
    work.free()
    node = link('tube', mesh, material, bevel)
    node.location = (x, y, z + height / 2)
    node.rotation_euler = turn
    return node


def ball(x, y, z, radius, material, squash=1.0):
    work = bmesh.new()
    bmesh.ops.create_icosphere(work, subdivisions=3, radius=radius)
    bmesh.ops.scale(work, vec=(1, 1, squash), verts=work.verts)
    mesh = bpy.data.meshes.new('ball')
    work.to_mesh(mesh)
    work.free()
    for face in mesh.polygons:
        face.use_smooth = True
    node = link('ball', mesh, material, 0)
    node.location = (x, y, z)
    return node


def rod(a, b, radius, material):
    """Un'asta fra due punti."""
    a, b = Vector(a), Vector(b)
    way = b - a
    node = tube(0, 0, 0, radius, way.length, material, sides=12, bevel=0)
    node.location = (a + b) / 2
    node.rotation_mode = 'QUATERNION'
    node.rotation_quaternion = way.to_track_quat('Z', 'Y')
    return node


# ---------------------------------------------------------------- arredi comuni

STONE, CONCRETE, ASPHALT = '#d9cdb4', '#b3a58f', '#4a433c'
WOOD, DARKWOOD, BRICK = '#b8875a', '#77523c', '#b0583c'
NIGHT, GLASS, CYAN = '#12263a', '#5f9fc4', '#38c6e8'
ORANGE, LIME, RED, CREAM = '#fa9f0b', '#8fdc14', '#d8322a', '#ece5d5'
GREEN, TEAL, METAL, BLACK = '#2f5a41', '#3f5a5f', '#aeb2b4', '#24201c'


def tree(x, y, size=1.0):
    tube(x, y, 0, 0.13 * size, 0.9 * size, mat(DARKWOOD), sides=10)
    for dx, dy, dz, r in ((0, 0, 1.35, 0.62), (0.33, 0.1, 1.1, 0.42), (-0.3, -0.12, 1.15, 0.45), (0.05, -0.05, 1.85, 0.4)):
        ball(x + dx * size, y + dy * size, dz * size, r * size, mat('#5c7f3c', 0.9, grain=0.25), squash=0.9)


def lamp(x, y):
    tube(x, y, 0, 0.06, 1.5, mat(BLACK, 0.4, 0.6), sides=8)
    ball(x, y, 1.6, 0.17, mat(CYAN, 0.3, glow=3))


def bench(x, y, turn=0.0):
    box(x, y, 0.28, 1.3, 0.42, 0.12, mat(WOOD, 0.5), turn=turn)
    box(x + 0.22 * -math.sin(turn), y + 0.22 * math.cos(turn), 0.4, 1.3, 0.09, 0.42, mat(WOOD, 0.5), turn=turn)
    box(x, y, 0, 1.1, 0.3, 0.28, mat(BLACK, 0.4, 0.5), turn=turn)


def crate(x, y, size=0.6, turn=0.0, z=0.0):
    box(x, y, z, size, size, size * 0.8, mat('#c59a63', 0.6, grain=0.12), turn=turn)
    box(x, y, z + size * 0.32, size * 1.03, size * 1.03, size * 0.12, mat(DARKWOOD), turn=turn, bevel=0.01)


def windows_side(cx, cy, height, count=2):
    """Finestre scure sul fianco: dicono che l'edificio è abitato."""
    for i in range(count):
        for level in range(2):
            z = 0.7 + level * 1.65
            if z + 0.9 > height:
                continue
            y = cy + 0.85 + i * 1.45
            box(cx + 3.42, y, z, 0.08, 0.85, 0.9, mat(NIGHT, 0.12, 0.3), bevel=0.02)
            box(cx + 3.46, y, z - 0.09, 0.16, 1.0, 0.09, mat(CREAM))


def hall(cx, cy, wall, trim, height=4.2, rough=0.75, grain=0.08):
    """Il corpo di un edificio: la facciata (verso chi guarda) resta libera per le finestre."""
    box(cx, cy + 1.8, 0, 6.8, 3.6, height, mat(wall, rough, grain=grain), bevel=0.1)
    box(cx, cy + 1.8, height, 7.1, 3.9, 0.22, mat(trim, 0.6), bevel=0.06)
    box(cx, cy - 0.04, 0, 6.5, 0.1, 0.36, mat(trim, 0.6), bevel=0.02)
    # Porta sul fianco, con pensilina.
    box(cx + 3.43, cy + 3.05, 0, 0.08, 0.9, 1.5, mat(BLACK, 0.35, 0.4), bevel=0.02)
    box(cx + 3.7, cy + 3.05, 1.62, 0.7, 1.15, 0.1, mat(ORANGE, 0.45), bevel=0.02)


# ---------------------------------------------------------------- un edificio per materia


def electronics(cx, cy):
    hall(cx, cy, BRICK, CREAM, grain=0.2)
    top = 4.42
    box(cx, cy + 1.8, top, 6.2, 3.1, 0.12, mat('#2f7a4a', 0.4, grain=0.1))
    for i, x in enumerate((-2.3, -1.45, -0.6)):
        tube(cx + x, cy + 2.6, top, 0.32, 0.9 + i * 0.12, mat(NIGHT, 0.3, 0.7))
        tube(cx + x, cy + 2.6, top + 0.9 + i * 0.12, 0.3, 0.07, mat(METAL, 0.25, 1))
    for i, color in enumerate((ORANGE, RED, CREAM)):
        x = cx - 2.1 + i * 0.95
        tube(x, cy + 1.05, top + 0.08, 0.17, 0.75, mat('#d8b98a', 0.5), turn=(0, math.pi / 2, 0))
        box(x, cy + 1.05, top + 0.3, 0.1, 0.36, 0.4, mat(color, 0.4), bevel=0.01)
    # Il grande LED acceso.
    tube(cx + 1.8, cy + 1.7, top, 0.68, 0.2, mat(METAL, 0.3, 1))
    tube(cx + 1.8, cy + 1.7, top + 0.2, 0.55, 0.75, mat('#ff5a40', 0.25, glow=1.6))
    ball(cx + 1.8, cy + 1.7, top + 0.95, 0.55, mat('#ff5a40', 0.25, glow=1.6))
    box(cx + 0.4, cy + 1.9, top + 0.12, 0.9, 0.9, 0.22, mat(BLACK, 0.35))
    for k in range(5):
        for side in (-0.52, 0.52):
            box(cx + 0.1 + k * 0.15, cy + 1.9 + side, top + 0.14, 0.07, 0.18, 0.08, mat(METAL, 0.25, 1), bevel=0)


def robotics(cx, cy):
    hall(cx, cy, CONCRETE, ORANGE)
    for x in (-2.6, -1.9, -1.2):
        box(cx + x, cy + 2.9, 4.42, 0.45, 0.9, 0.3, mat(METAL, 0.3, 0.9))
    base = (cx - 0.5, cy + 1.8)
    tube(*base, 4.42, 0.85, 0.35, mat(BLACK, 0.35, 0.6))
    shoulder = (base[0], base[1], 5.15)
    elbow = (cx + 0.9, cy + 1.7, 6.8)
    wrist = (cx + 2.45, cy + 1.3, 5.9)
    ball(*shoulder, 0.5, mat(ORANGE, 0.4))
    rod(shoulder, elbow, 0.26, mat(ORANGE, 0.4))
    ball(*elbow, 0.4, mat(BLACK, 0.35, 0.6))
    rod(elbow, wrist, 0.2, mat(ORANGE, 0.4))
    ball(*wrist, 0.27, mat(BLACK, 0.35, 0.6))
    for side in (-0.24, 0.24):
        rod(wrist, (wrist[0] + 0.25, wrist[1] + side, wrist[2] - 0.75), 0.08, mat(METAL, 0.25, 1))
    crate(wrist[0] + 0.3, wrist[1], 0.55, 0.3, 4.42)


def network(cx, cy):
    hall(cx, cy, GREEN, TEAL, height=4.6, rough=0.6)
    for k in range(6):
        box(cx + 3.42, cy + 1.6, 3.6 + k * 0.14, 0.06, 2.6, 0.06, mat(BLACK), bevel=0)
    top = 4.82
    box(cx - 2.0, cy + 2.2, top, 1.5, 1.2, 1.1, mat(NIGHT, 0.4, 0.5))
    for k in range(4):
        for i in range(3):
            ball(cx - 2.45 + i * 0.45, cy + 1.56, top + 0.22 + k * 0.23, 0.065, mat(LIME if (k + i) % 3 else ORANGE, glow=4))
    mast = (cx + 1.4, cy + 2.2)
    for dx in (-0.45, 0.45):
        for dy in (-0.45, 0.45):
            rod((mast[0] + dx, mast[1] + dy, top), (mast[0], mast[1], top + 2.9), 0.05, mat(METAL, 0.3, 1))
    for z in (0.9, 1.8):
        box(mast[0], mast[1], top + z, 0.6 - z * 0.18, 0.6 - z * 0.18, 0.06, mat(METAL, 0.3, 1), bevel=0)
    ball(mast[0], mast[1], top + 3.0, 0.17, mat(RED, glow=4))
    tube(cx - 0.3, cy + 1.2, top + 0.25, 0.85, 0.28, mat(CREAM, 0.4), top=0.2, turn=(math.radians(125), 0, math.radians(20)))
    tube(cx - 0.3, cy + 1.35, top, 0.1, 0.55, mat(METAL, 0.3, 1))


def printing(cx, cy):
    hall(cx, cy, '#a39a90', NIGHT)
    top = 4.42
    box(cx, cy + 1.8, top, 5.2, 2.9, 0.18, mat(BLACK, 0.5, 0.3))
    for side in (-2.4, 2.4):
        box(cx + side, cy + 2.2, top, 0.28, 0.28, 2.5, mat(METAL, 0.3, 1))
    box(cx, cy + 2.2, top + 2.25, 5.3, 0.22, 0.28, mat(METAL, 0.3, 1))
    box(cx + 0.55, cy + 2.0, top + 1.95, 0.75, 0.5, 0.65, mat(ORANGE, 0.4))
    tube(cx + 0.55, cy + 1.75, top + 1.65, 0.05, 0.3, mat('#c8a24a', 0.3, 1), top=0.16)
    # Il pezzo a metà, uno strato sopra l'altro.
    for k in range(9):
        radius = 0.72 + math.sin(k * 0.55) * 0.22
        tube(cx + 0.55, cy + 1.75, top + 0.18 + k * 0.16, radius, 0.14, mat(CYAN, 0.35), bevel=0.05)
    tube(cx - 2.0, cy + 1.0, top + 0.18, 0.5, 0.28, mat(ORANGE, 0.5), turn=(math.pi / 2, 0, 0.4))


def drones(cx, cy):
    hall(cx, cy, CREAM, TEAL, height=3.5)
    # Tetto a botte dell'hangar.
    work = bmesh.new()
    steps = 16
    ring = [(math.cos(math.pi * i / steps) * 1.85, math.sin(math.pi * i / steps) * 1.45) for i in range(steps + 1)]
    left = [work.verts.new((-2.2, y, z)) for y, z in ring]
    right = [work.verts.new((1.0, y, z)) for y, z in ring]
    for i in range(steps):
        work.faces.new((left[i], left[i + 1], right[i + 1], right[i]))
    work.faces.new(left)
    work.faces.new(list(reversed(right)))
    bmesh.ops.recalc_face_normals(work, faces=work.faces)
    mesh = bpy.data.meshes.new('vault')
    work.to_mesh(mesh)
    work.free()
    vault = link('vault', mesh, mat(METAL, 0.35, 0.8), 0.03)
    vault.location = (cx - 0.35, cy + 1.8, 3.72)
    for x in (-2.2, -0.6, 1.0):
        for i in range(steps):
            rod(
                (cx - 0.35 + x, cy + 1.8 + ring[i][0] * 1.01, 3.72 + ring[i][1] * 1.01),
                (cx - 0.35 + x, cy + 1.8 + ring[i + 1][0] * 1.01, 3.72 + ring[i + 1][1] * 1.01),
                0.05,
                mat(ORANGE, 0.4),
            )
    # Un drone in volo sopra la piazzola.
    centre = Vector((cx + 2.35, cy + 0.9, 5.4))
    box(centre.x, centre.y, centre.z, 0.85, 0.6, 0.28, mat(ORANGE, 0.4), bevel=0.12)
    ball(centre.x, centre.y - 0.33, centre.z + 0.08, 0.14, mat(NIGHT, 0.1, 0.4))
    for dx in (-0.85, 0.85):
        for dy in (-0.72, 0.72):
            end = (centre.x + dx, centre.y + dy, centre.z + 0.22)
            rod((centre.x, centre.y, centre.z + 0.14), end, 0.07, mat(BLACK, 0.4, 0.5))
            tube(end[0], end[1], end[2], 0.14, 0.2, mat(BLACK, 0.4, 0.5))
            # Due pale incrociate, non un disco pieno.
            for turn in (0.5 + dx, 0.5 + dx + math.pi / 2):
                box(end[0], end[1], end[2] + 0.22, 1.05, 0.12, 0.025, mat(BLACK, 0.35, 0.4), bevel=0, turn=turn)
    tube(cx + 2.35, cy + 0.9, 3.72, 0.95, 0.08, mat(BLACK, 0.6))
    tube(cx + 2.35, cy + 0.9, 3.8, 0.75, 0.02, mat(ORANGE, 0.5), bevel=0)
    tube(cx + 2.35, cy + 0.9, 3.82, 0.6, 0.02, mat(BLACK, 0.6), bevel=0)


def ideas(cx, cy):
    hall(cx, cy, WOOD, DARKWOOD, height=4.2, rough=0.55, grain=0.22)
    for k in range(14):
        box(cx + 3.42, cy + 0.15 + k * 0.255, 3.75, 0.06, 0.06, 0.45, mat(DARKWOOD), bevel=0)
    top = 4.42
    # Tetto a denti di sega, con i vetri verso la luce.
    for i in range(3):
        x = cx - 2.25 + i * 1.75
        box(x, cy + 1.8, top + 0.28, 1.75, 3.2, 0.16, mat(NIGHT, 0.12, 0.6), tilt=(0, -0.42))
        box(x + 0.82, cy + 1.8, top, 0.1, 3.2, 0.68, mat(CREAM))
    for (x, z, color) in ((-2.4, 2.3, ORANGE), (-1.5, 2.0, LIME)):
        box(cx + x, cy + 0.15, top + z - 0.9, 0.62, 0.06, 0.62, mat(color, 0.8), bevel=0.01, turn=0.08)
        rod((cx + x, cy + 0.2, top), (cx + x, cy + 0.2, top + z - 0.9), 0.03, mat(METAL, 0.3, 1))
    # La lampadina.
    tube(cx + 2.4, cy + 2.4, top, 0.14, 1.1, mat(METAL, 0.3, 1))
    tube(cx + 2.4, cy + 2.4, top + 1.1, 0.28, 0.4, mat(METAL, 0.25, 1))
    ball(cx + 2.4, cy + 2.4, top + 2.05, 0.65, mat('#ffd36b', 0.2, glow=1.8))


def workshop(cx, cy):
    """Non c'è ancora: un cantiere."""
    brick = mat(BRICK, 0.8, grain=0.2)
    box(cx - 3.2, cy + 1.8, 0, 0.35, 3.6, 2.2, brick)
    box(cx - 1.1, cy + 3.45, 0, 4.2, 0.35, 1.5, brick)
    box(cx - 2.1, cy + 0.15, 0, 2.2, 0.35, 0.8, brick)
    box(cx + 3.2, cy + 3.1, 0, 0.35, 1.0, 2.8, brick)
    yellow = mat(ORANGE, 0.45)
    box(cx + 2.2, cy + 2.4, 0, 0.32, 0.32, 5.4, yellow)
    box(cx + 0.6, cy + 2.4, 5.25, 5.2, 0.24, 0.24, yellow)
    box(cx + 3.0, cy + 2.4, 5.0, 0.7, 0.55, 0.55, mat(CONCRETE))
    rod((cx - 1.4, cy + 2.4, 5.3), (cx - 1.4, cy + 2.4, 2.9), 0.03, mat(BLACK))
    box(cx - 1.4, cy + 2.4, 2.35, 0.9, 0.7, 0.5, mat(WOOD, 0.6, grain=0.2))
    for i in range(3):
        crate(cx - 0.2 + i * 0.75, cy + 0.9, 0.65, random.uniform(-0.3, 0.3))
    for i in range(4):
        box(cx + 0.9, cy - 0.5, i * 0.14, 2.2, 0.35, 0.12, mat(WOOD, 0.6), turn=0.12 + i * 0.02)
    for x in (-3.6, -2.2, -0.8):
        box(cx + x, cy - 2.2, 0, 1.2, 0.12, 0.55, mat(ORANGE if x == -2.2 else CREAM, 0.6))


def nature(cx, cy):
    """La serra, con le aiuole."""
    frame = mat(CREAM, 0.5)
    box(cx, cy + 1.8, 0, 6.6, 3.4, 0.6, mat(CONCRETE, grain=0.1))
    glass = bpy.data.materials.new('vetro')
    glass.use_nodes = True
    surface = glass.node_tree.nodes['Principled BSDF']
    surface.inputs['Base Color'].default_value = linear('#bfe0e4')
    surface.inputs['Roughness'].default_value = 0.08
    surface.inputs['Alpha'].default_value = 0.22
    for x in (-3.2, -1.6, 0, 1.6, 3.2):
        for y in (0.2, 3.4):
            box(cx + x, cy + y, 0.6, 0.1, 0.1, 2.0, frame, bevel=0.01)
        rod((cx + x, cy + 0.2, 2.6), (cx + x, cy + 1.8, 3.8), 0.06, frame)
        rod((cx + x, cy + 3.4, 2.6), (cx + x, cy + 1.8, 3.8), 0.06, frame)
    for y, z in ((0.2, 2.55), (1.8, 3.77), (3.4, 2.55)):
        rod((cx - 3.25, cy + y, z), (cx + 3.25, cy + y, z), 0.07, frame)
    box(cx, cy + 0.2, 0.6, 6.4, 0.04, 1.95, glass, bevel=0)
    box(cx, cy + 1.0, 3.18, 6.4, 2.0, 0.03, glass, bevel=0, tilt=(0.645, 0))
    for _ in range(26):
        x, y = random.uniform(-2.8, 2.8), random.uniform(0.7, 2.9)
        ball(cx + x, cy + y, random.uniform(0.75, 1.15), random.uniform(0.25, 0.5), mat(random.choice(('#5c7f3c', '#74953f', '#3f6b3a')), 0.9, grain=0.2))


BUILDERS = [electronics, robotics, network, printing, drones, ideas, workshop, nature]
GROUND = [STONE, '#c3b49b', '#a9b39a', '#c7bfb2', STONE, '#c7a57c', '#b9a68a', '#9fae6e']


def centre(index):
    column, row = index % 4, index // 4
    return (column - 1.5) * PITCH, (0.5 - row) * PITCH


def district(index):
    cx, cy = centre(index)
    plate_node = box(cx, cy, -0.05, PLATE, PLATE, 0.3, mat(GROUND[index], 0.85, grain=0.07), bevel=0.14)
    before = set(scene.collection.objects)
    BUILDERS[index](cx, cy)
    # Il vialetto davanti alla porta e qualche segno di chi ci vive.
    for k in range(5):
        box(cx - 0.6 + (k % 2) * 0.12, cy - 0.9 - k * 0.8, 0, 1.1, 0.6, 0.05, mat(CREAM, 0.8), bevel=0.01)
    for node in set(scene.collection.objects) - before:
        node.location.z += 0.25
    decor = set(scene.collection.objects)
    tree(cx - 3.7, cy - 3.4, 1.05)
    lamp(cx + 1.0, cy - 3.9)
    if index % 2:
        bench(cx + 2.6, cy - 2.6, 0.1)
        tree(cx - 3.8, cy - 1.2, 0.75)
    else:
        tree(cx + 3.8, cy - 3.3, 0.8)
        crate(cx + 2.8, cy - 1.6, 0.7, 0.4)
        crate(cx + 3.5, cy - 1.5, 0.5, -0.2)
    for node in set(scene.collection.objects) - decor:
        node.location.z += 0.25
    # Ciò che appartiene al quartiere: serve a metterlo in ombra senza toccare gli altri.
    for node in set(scene.collection.objects) - before:
        node['lot'] = index
    plate_node['lot'] = index


# La tavola del campus: strade scure fra i quartieri.
box(0, 0, -0.65, PITCH * 4 + 0.6, PITCH * 2 + 0.6, 0.6, mat(ASPHALT, 0.9, grain=0.12), bevel=0.25)
for column in (-1, 0, 1):
    for k in range(14):
        box(column * PITCH, -PITCH + 0.8 + k * 1.5, -0.05, 0.14, 0.75, 0.03, mat('#e9dfc6'), bevel=0)
for k in range(28):
    box(-PITCH * 2 + 0.8 + k * 1.5, 0, -0.05, 0.75, 0.14, 0.03, mat('#e9dfc6'), bevel=0)
for index in range(8):
    district(index)

catcher = box(0, 0, -0.8, 90, 70, 0.1, mat(CREAM), bevel=0)
catcher.is_shadow_catcher = True

# ---------------------------------------------------------------- camera e luce

camera_data = bpy.data.cameras.new('camera')
camera_data.type = 'ORTHO'
camera = bpy.data.objects.new('camera', camera_data)
scene.collection.objects.link(camera)
scene.camera = camera
camera.rotation_euler = (math.radians(46), 0, math.radians(13))

scene.render.resolution_x, scene.render.resolution_y = WIDTH, HEIGHT
bpy.context.view_layer.update()

# Inquadratura stretta attorno alla tavola e ai tetti.
turn = camera.rotation_euler.to_matrix()
right, up, back = turn @ Vector((1, 0, 0)), turn @ Vector((0, 1, 0)), turn @ Vector((0, 0, 1))
points = []
for node in scene.collection.objects:
    if node.type == 'MESH' and not node.is_shadow_catcher:
        points += [node.matrix_world @ Vector(corner) for corner in node.bound_box]
xs = [p.dot(right) for p in points]
ys = [p.dot(up) for p in points]
span_x, span_y = max(xs) - min(xs), max(ys) - min(ys)
camera_data.ortho_scale = max(span_x, span_y * WIDTH / HEIGHT) * 1.035
camera.location = right * (max(xs) + min(xs)) / 2 + up * (max(ys) + min(ys)) / 2 + back * 120
bpy.context.view_layer.update()

sun_data = bpy.data.lights.new('sole', 'SUN')
sun_data.energy = 3.4
sun_data.color = (1.0, 0.86, 0.68)
sun_data.angle = math.radians(12)
sun = bpy.data.objects.new('sole', sun_data)
scene.collection.objects.link(sun)
sun.rotation_euler = (math.radians(44), 0, math.radians(-28))

world = bpy.data.worlds.new('cielo')
scene.world = world
world.use_nodes = True
background = world.node_tree.nodes['Background']
background.inputs['Color'].default_value = (0.55, 0.65, 0.82, 1)
background.inputs['Strength'].default_value = 0.75

scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'


def project(point):
    at = world_to_camera_view(scene, camera, Vector(point))
    return [round(at.x, 4), round(1 - at.y, 4)]




def shades():
    """Per ogni quartiere, le strisce di immagine che gli appartengono: il tracciato SVG della sua ombra."""
    from PIL import Image

    scene.view_settings.view_transform = 'Raw'
    scene.cycles.samples = 1
    scene.cycles.use_denoising = False
    scene.cycles.filter_width = 0.01
    catcher.hide_render = True
    flat = {}
    for node in scene.collection.objects:
        if node.type != 'MESH':
            continue
        level = (node.get('lot', -1) + 1) * 25
        if level not in flat:
            paint = bpy.data.materials.new(f'maschera-{level}')
            paint.use_nodes = True
            tree = paint.node_tree
            tree.nodes.remove(tree.nodes['Principled BSDF'])
            glow = tree.nodes.new('ShaderNodeEmission')
            glow.inputs['Color'].default_value = (level / 255, level / 255, level / 255, 1)
            tree.links.new(glow.outputs['Emission'], tree.nodes['Material Output'].inputs['Surface'])
            flat[level] = paint
        node.data.materials.clear()
        node.data.materials.append(flat[level])
    scene.render.filepath = os.path.join('/tmp', 'libretto-maschera.png')
    bpy.ops.render.render(write_still=True)
    mask = Image.open(scene.render.filepath).convert('RGBA')
    pixels, step = mask.load(), 2
    paths = []
    for index in range(len(SUBJECTS)):
        wanted, parts = (index + 1) * 25, []
        for y in range(0, HEIGHT, step):
            runs = []
            for x in range(WIDTH):
                value, _, _, alpha = pixels[x, min(HEIGHT - 1, y + step // 2)]
                if alpha > 128 and abs(value - wanted) < 8:
                    if runs and x - runs[-1][1] <= 3:
                        runs[-1][1] = x + 1
                    else:
                        runs.append([x, x + 1])
            parts += [f'M{a} {y}h{b - a}v{step}h{a - b}z' for a, b in runs if b - a > 2]
        paths.append(''.join(parts))
    return paths


layout = {}
for index, subject in enumerate(SUBJECTS):
    cx, cy = centre(index)
    half = PLATE / 2
    slots = []
    if index < 6:
        for level in range(2):
            z = 0.25 + 0.6 + level * 1.65
            for x in (-2.15, 0, 2.15):
                slots.append(
                    [
                        project((cx + x + dx, cy - 0.01, z + dz))
                        for dx, dz in ((-0.72, 1.3), (0.72, 1.3), (0.72, 0), (-0.72, 0))
                    ]
                )
    layout[subject] = {'slots': slots, 'label': project((cx - 2.2, cy + 1.8, 7.0 if index < 6 else 3.4))}

png = os.path.join('/tmp', 'libretto-mappa.png')
scene.render.filepath = png
bpy.ops.render.render(write_still=True)
from PIL import Image, ImageChops

picture = Image.open(png).convert('RGBA')
# L'alone appena percettibile del piano d'appoggio sulla carta sembra una macchia: si toglie.
alpha = picture.getchannel('A').point(lambda value: 0 if value < 40 else min(255, int((value - 40) * 255 / 215)))
# Verso il bordo l'ombra sfuma: non finisce mai con un taglio netto.
fade = Image.new('L', picture.size)
fade.putdata(
    [round(255 * min(1, min(x, y, WIDTH - 1 - x, HEIGHT - 1 - y) / 28)) for y in range(HEIGHT) for x in range(WIDTH)]
)
alpha = ImageChops.multiply(alpha, fade)
picture.putalpha(alpha)
picture.save(IMAGE, 'WEBP', quality=int(os.environ.get('QUALITY', '72')), method=6, alpha_quality=70)
print('immagine', os.path.getsize(IMAGE), 'byte')

for subject, path in zip(SUBJECTS, shades()):
    layout[subject]['shade'] = path

with open(LAYOUT, 'w', encoding='utf-8') as out:
    out.write('// Generato da scripts/ui/libretto_mappa.py: non si modifica a mano.\n')
    out.write('// Punti in frazioni dell’immagine (0..1): posti delle finestre e nomi.\n')
    out.write("import type { Subject } from '../../contracts';\n\n")
    out.write('export type Point = readonly [number, number];\n')
    out.write('export interface Lot {\n  slots: readonly (readonly Point[])[];\n  label: Point;\n')
    out.write('  /** Tracciato SVG, nelle misure dell’immagine, di ciò che appartiene al quartiere. */\n  shade: string;\n}\n\n')
    out.write(f'export const MAP_SIZE = {{ width: {WIDTH}, height: {HEIGHT} }};\n\n')
    out.write('export const LOTS: Readonly<Partial<Record<Subject, Lot>>> = ')
    out.write(json.dumps(layout, separators=(',', ':')))
    out.write(';\n')
