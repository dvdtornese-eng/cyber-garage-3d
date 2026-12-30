"""Attrezzi comuni per costruire i modelli di Cyber Garage con Blender (modulo `bpy`).

Convenzioni: in Blender Z è l'alto e il davanti è -Y; nel GLB diventano +Y e +Z. Misure in metri,
origine ai piedi (personaggi) o al centro della base (oggetti).
"""
import math

import bpy  # va importato prima di bmesh e mathutils
import bmesh
from mathutils import Matrix, Vector

# Tavolozza del campus: chiari e caldi, accenti ciano/blu, poco arancio.
COLORI = {
    "bianco": "#F2F1EC", "avorio": "#E6E0D2", "pietra": "#C9C3B6", "pietra_scura": "#9A958B",
    "asfalto": "#5B5F66", "antracite": "#2B3038", "nero": "#14171C", "metallo": "#8D97A3",
    "blu_notte": "#14263F", "blu": "#1F5FBF", "ciano": "#35C6E8", "vetro": "#7FB8D8",
    "arancio": "#F28C28", "ambra": "#FFC23D", "rosso": "#D9483B", "verde": "#4E9A4A",
    "verde_chiaro": "#76B852", "verde_pcb": "#1E7A4C", "legno": "#B5834F", "legno_scuro": "#7A5334",
    "terra": "#6E5140", "acqua": "#4FB3D9", "pavimento": "#8C8780",
}


def lineare(hexcol):
    """Da #RRGGBB (sRGB) alla tupla lineare che vuole Blender."""
    v = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in v) + (1.0,)


def azzera(fps=30):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = fps


def materiale(nome, colore=None, ruvido=0.75, metallo=0.0, luce=0.0, alfa=1.0):
    """Materiale PBR a tinta unita, riusato per nome. `luce` > 0 lo rende emissivo."""
    m = bpy.data.materials.get(nome)
    if m:
        return m
    colore = colore or COLORI[nome]
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lineare(colore)
    b.inputs["Roughness"].default_value = ruvido
    b.inputs["Metallic"].default_value = metallo
    if luce:
        b.inputs["Emission Color"].default_value = lineare(colore)
        b.inputs["Emission Strength"].default_value = luce
    if alfa < 1:
        b.inputs["Alpha"].default_value = alfa
        m.surface_render_method = "BLENDED"
    m.use_backface_culling = True
    return m


def oggetto(nome, bm, mat, liscio=False, spigoli=40):
    """Trasforma un bmesh in un oggetto in scena."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(nome)
    bm.to_mesh(me)
    bm.free()
    for m in mat if isinstance(mat, (list, tuple)) else [mat]:
        me.materials.append(m)
    o = bpy.data.objects.new(nome, me)
    bpy.context.scene.collection.objects.link(o)
    if liscio:
        for p in me.polygons:
            p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(spigoli))
    return o


def scatola(nome, dim, pos, mat, smusso=0.0, rot=(0, 0, 0), segmenti=1):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=dim, verts=bm.verts)
    if smusso:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(smusso, min(dim) * 0.45), offset_type="OFFSET",
                        segments=segmenti, profile=0.5, affect="EDGES", clamp_overlap=True)
    o = oggetto(nome, bm, mat, liscio=smusso > 0 and segmenti > 1)
    o.location, o.rotation_euler = pos, rot
    return o


def cilindro(nome, raggio, altezza, pos, mat, lati=16, rot=(0, 0, 0), raggio2=None, tappi=True, liscio=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=tappi, segments=lati, radius1=raggio,
                          radius2=raggio if raggio2 is None else raggio2, depth=altezza)
    o = oggetto(nome, bm, mat, liscio=liscio)
    o.location, o.rotation_euler = pos, rot
    return o


def sfera(nome, raggio, pos, mat, scala=(1, 1, 1), lati=16, anelli=10, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=lati, v_segments=anelli, radius=raggio)
    bmesh.ops.scale(bm, vec=scala, verts=bm.verts)
    o = oggetto(nome, bm, mat, liscio=True, spigoli=80)
    o.location, o.rotation_euler = pos, rot
    return o


def toro(nome, raggio, spessore, pos, mat, rot=(0, 0, 0), lati=32, sezione=6):
    bm = bmesh.new()
    anelli = []
    for i in range(lati):
        a = 2 * math.pi * i / lati
        anelli.append([bm.verts.new(((raggio + spessore * math.cos(b)) * math.cos(a),
                                     (raggio + spessore * math.cos(b)) * math.sin(a),
                                     spessore * math.sin(b)))
                       for b in (2 * math.pi * j / sezione for j in range(sezione))])
    for i in range(lati):
        for j in range(sezione):
            a, b = anelli[i], anelli[(i + 1) % lati]
            bm.faces.new((a[j], b[j], b[(j + 1) % sezione], a[(j + 1) % sezione]))
    o = oggetto(nome, bm, mat, liscio=True)
    o.location, o.rotation_euler = pos, rot
    return o


def testo(nome, scritta, altezza, pos, mat, rot=(math.pi / 2, 0, 0), spessore=0.02):
    """Scritta in rilievo, già convertita in maglia (carattere incluso in Blender, licenza libera)."""
    cu = bpy.data.curves.new(nome, "FONT")
    cu.body, cu.size, cu.align_x, cu.align_y = scritta, altezza, "CENTER", "CENTER"
    cu.extrude, cu.resolution_u = spessore / 2, 2
    tmp = bpy.data.objects.new(nome + "_curva", cu)
    bpy.context.scene.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp)
    me.materials.clear()
    me.materials.append(mat)
    o = bpy.data.objects.new(nome, me)
    bpy.context.scene.collection.objects.link(o)
    o.location, o.rotation_euler = pos, rot
    return o


def applica(o):
    """Porta posizione, rotazione e scala dentro i vertici."""
    bpy.context.view_layer.update()
    o.data.transform(o.matrix_world)
    o.matrix_world = Matrix.Identity(4)


def unisci(nome, parti):
    """Fonde più oggetti in uno solo (un nodo nel GLB; una primitiva per materiale)."""
    bpy.context.view_layer.update()
    for o in parti:
        o.data = o.data.copy()
        applica(o)
    if len(parti) > 1:
        with bpy.context.temp_override(active_object=parti[0], selected_editable_objects=parti):
            bpy.ops.object.join()
    o = parti[0]
    o.name = o.data.name = nome
    return o


def figlio(o, padre):
    """Appende `o` sotto `padre` senza spostarlo nel mondo."""
    bpy.context.view_layer.update()
    o.parent = padre
    o.matrix_parent_inverse = padre.matrix_world.inverted()
    return o


def vuoto(nome, pos=(0, 0, 0)):
    """Nodo senza maglia: punto d'aggancio per il gioco (interazione, ingresso, seduta)."""
    o = bpy.data.objects.new(nome, None)
    bpy.context.scene.collection.objects.link(o)
    o.location = pos
    return o


# ---------------------------------------------------------------- tubi "a sezioni" per i personaggi
def tubo(nome, sezioni, mat, asse="z", lati=12, tappo_a=True, tappo_b=True, gruppi=None, liscio=True):
    """Superficie tesa tra sezioni ellittiche.

    `sezioni` = lista di (centro, r1, r2, pesi): `asse` è la direzione lungo cui corre il tubo;
    r1/r2 sono i semiassi nel piano perpendicolare (z: x,y — x: y,z — y: x,z).
    `pesi` = {osso: peso} per la pelle. Crea UV cilindriche (u attorno, v lungo il tubo).
    """
    bm = bmesh.new()
    anelli, pesi = [], []
    for centro, r1, r2, w in sezioni:
        anello = []
        for i in range(lati):
            a = 2 * math.pi * i / lati - math.pi / 2
            c, s = r1 * math.cos(a), r2 * math.sin(a)
            d = {"z": (c, s, 0), "x": (0, c, s), "y": (c, 0, s)}[asse]
            anello.append(bm.verts.new(Vector(centro) + Vector(d)))
            pesi.append(w)
        anelli.append(anello)
    uv = bm.loops.layers.uv.new("UVMap")
    n = len(anelli) - 1
    for k in range(n):
        for i in range(lati):
            j = (i + 1) % lati
            f = bm.faces.new((anelli[k][i], anelli[k][j], anelli[k + 1][j], anelli[k + 1][i]))
            for loop, (u, v) in zip(f.loops, ((i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1))):
                loop[uv].uv = (u / lati * 2, v / n)
    if tappo_a:
        bm.faces.new(list(reversed(anelli[0])))
    if tappo_b:
        bm.faces.new(anelli[-1])
    bm.verts.index_update()
    o = oggetto(nome, bm, mat, liscio=liscio, spigoli=60)
    for idx, w in enumerate(pesi):
        for osso, p in (w or {}).items():
            (o.vertex_groups.get(osso) or o.vertex_groups.new(name=osso)).add([idx], p, "REPLACE")
    return o


def pesa(o, osso):
    """Lega tutti i vertici dell'oggetto a un solo osso."""
    g = o.vertex_groups.get(osso) or o.vertex_groups.new(name=osso)
    g.add(list(range(len(o.data.vertices))), 1.0, "REPLACE")
    return o


# ---------------------------------------------------------------- scheletro e animazioni
def scheletro(nome, ossa):
    """`ossa` = lista di (nome, testa, coda, padre)."""
    arm = bpy.data.armatures.new(nome)
    o = bpy.data.objects.new(nome, arm)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode="EDIT")
    for n, testa, coda, padre in ossa:
        b = arm.edit_bones.new(n)
        b.head, b.tail = testa, coda
        if padre:
            b.parent = arm.edit_bones[padre]
    bpy.ops.object.mode_set(mode="OBJECT")
    return o


def vesti(arm, maglia):
    maglia.parent = arm
    mod = maglia.modifiers.new("scheletro", "ARMATURE")
    mod.object = arm
    return maglia


def clip(arm, nome, durata, posa):
    """Crea un'animazione. `posa(t)` con t in [0,1] rende {osso: (rot, pos)} in assi del MONDO
    rispetto alla posa di riposo (rot = Matrix 3x3 o None; pos = Vector o None)."""
    frame = max(2, round(durata * bpy.context.scene.render.fps))
    pose = [posa(i / frame) for i in range(frame + 1)]
    scrivi_clip(arm, nome, pose)


def scrivi_clip(arm, nome, pose):
    ad = arm.animation_data or arm.animation_data_create()
    act = bpy.data.actions.new(nome)
    ad.action = act
    precedenti = {}
    ordine = list(arm.data.bones)  # i padri vengono prima dei figli
    for f, posa in enumerate(pose):
        for b in ordine:
            pb = arm.pose.bones[b.name]
            pb.rotation_mode = "QUATERNION"
            rot, pos = posa.get(b.name, (None, None))
            riposo = b.matrix_local.to_3x3()
            q = (riposo.inverted() @ rot @ riposo).to_quaternion() if rot else Matrix.Identity(3).to_quaternion()
            if b.name in precedenti:
                q.make_compatible(precedenti[b.name])
            precedenti[b.name] = q
            pb.rotation_quaternion = q
            pb.keyframe_insert("rotation_quaternion", frame=f)
            pb.location = riposo.inverted() @ pos if pos else Vector((0, 0, 0))
            pb.keyframe_insert("location", frame=f)
    traccia = ad.nla_tracks.new()
    traccia.name = nome
    striscia = traccia.strips.new(nome, 0, act)
    striscia.name = nome
    ad.action = None
    traccia.mute = True
    for pb in arm.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)


def giro(asse, gradi):
    return Matrix.Rotation(math.radians(gradi), 3, asse)


def esporta(percorso, animato=False):
    bpy.context.view_layer.update()
    if animato:
        for o in bpy.data.objects:
            if o.type == "ARMATURE" and o.animation_data:
                for t in o.animation_data.nla_tracks:
                    t.mute = False
    bpy.ops.export_scene.gltf(
        filepath=percorso, export_format="GLB", export_yup=True, export_apply=False,
        export_animations=animato, export_animation_mode="NLA_TRACKS", export_force_sampling=True,
        export_optimize_animation_size=True, export_def_bones=False, export_extras=False,
        export_cameras=False, export_lights=False,
    )


# ---------------------------------------------------------------- scenari: tutto in colori di vertice
def _materiale_vertice(nome, ruvido=0.85, luce=0.0, alfa=1.0):
    """Materiale unico che prende il colore dai vertici: una sola chiamata di disegno per tutto lo scenario."""
    m = bpy.data.materials.get(nome)
    if m:
        return m
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    att = nt.nodes.new("ShaderNodeVertexColor")
    att.layer_name = "Color"
    nt.links.new(att.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = ruvido
    if luce:
        nt.links.new(att.outputs["Color"], b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = luce
    if alfa < 1:
        b.inputs["Alpha"].default_value = alfa
        m.surface_render_method = "BLENDED"
    m.use_backface_culling = True
    return m


def _pixel(img, cache):
    if img.name not in cache:
        import numpy as np
        w, h = img.size
        a = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(a)
        cache[img.name] = (w, h, a.reshape(h, w, 4))
    return cache[img.name]


def colora_vertici(o, cache=None):
    """Trasforma i materiali di `o` (tinta unita o atlante KayKit) in colori di vertice.

    Le facce finiscono in uno di tre materiali condivisi: `palette`, `glow` (emissivi), `glass` (trasparenti).
    """
    cache = {} if cache is None else cache
    me = o.data
    uv = me.uv_layers.active.data if me.uv_layers else None
    sorgenti = []
    for m in me.materials:
        b = m.node_tree.nodes.get("Principled BSDF") or next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        base = b.inputs["Base Color"]
        img = next((l.from_node.image for l in base.links if l.from_node.type == "TEX_IMAGE"), None)
        tipo = "glow" if b.inputs["Emission Strength"].default_value > 0 and any(
            c > 0 for c in b.inputs["Emission Color"].default_value[:3]) else (
            "glass" if b.inputs["Alpha"].default_value < 1 else "palette")
        if tipo == "glow":  # glTF non colora la luce dai vertici: un materiale emissivo per ogni colore di luce
            e = b.inputs["Emission Color"].default_value
            tipo = "glow-%02x%02x%02x" % tuple(round(255 * (c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055)) for c in e[:3])
        sorgenti.append((tuple(base.default_value), img, tipo))
    colori, tipi = [None] * len(me.loops), []
    for p in me.polygons:
        tinta, img, tipo = sorgenti[p.material_index]
        if img and uv:  # KayKit: la faccia sta dentro una sola casella della tavolozza
            w, h, px = _pixel(img, cache)
            for li in p.loop_indices:
                u, v = uv[li].uv
                c = px[int((v % 1) * (h - 1)), int((u % 1) * (w - 1))]  # pixel in sRGB
                colori[li] = tuple(float(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c[:3]) + (1.0,)
        else:
            for li in p.loop_indices:
                colori[li] = (tinta[0], tinta[1], tinta[2], 1.0)
        tipi.append(tipo)
    while me.color_attributes:
        me.color_attributes.remove(me.color_attributes[0])
    att = me.color_attributes.new("Color", "BYTE_COLOR", "CORNER")
    for i, c in enumerate(colori):
        att.data[i].color = c  # `color` è in spazio lineare
    me.color_attributes.active_color = att
    nomi = sorted(set(tipi))
    nuovi = {"palette": lambda: _materiale_vertice("palette"), "glass": lambda: _materiale_vertice("glass", ruvido=0.1, alfa=0.35)}
    me.materials.clear()
    for n in nomi:
        me.materials.append(nuovi[n]() if n in nuovi else materiale(n, "#" + n[5:], 0.6, luce=1.6))
    for p, t in zip(me.polygons, tipi):
        p.material_index = nomi.index(t)
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    return o


def fondi_statico(nome, parti):
    """Unisce lo scenario fermo in un solo nodo colorato per vertici."""
    cache = {}
    bpy.context.view_layer.update()
    for o in parti:
        o.data = o.data.copy()
        applica(o)
        colora_vertici(o, cache)
    if len(parti) > 1:
        with bpy.context.temp_override(active_object=parti[0], selected_editable_objects=parti):
            bpy.ops.object.join()
    o = parti[0]
    o.name = o.data.name = nome
    return o


def kaykit(percorso, scala=1.0):
    """Importa un pezzo KayKit (.gltf/.glb) e lo rende come oggetto unico, con origine a terra al centro."""
    prima = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=percorso)
    nuovi = [o for o in bpy.data.objects if o not in prima]
    bpy.context.view_layer.update()
    maglie = [o for o in nuovi if o.type == "MESH"]
    for o in maglie:
        mondo = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mondo
        o.data = o.data.copy()
        applica(o)
    for o in nuovi:
        if o.type != "MESH":
            bpy.data.objects.remove(o)
    if len(maglie) > 1:
        with bpy.context.temp_override(active_object=maglie[0], selected_editable_objects=maglie):
            bpy.ops.object.join()
    o = maglie[0]
    xs, ys, zs = zip(*(v.co for v in o.data.vertices))
    o.data.transform(Matrix.Translation((-(min(xs) + max(xs)) / 2, -(min(ys) + max(ys)) / 2, -min(zs))))
    o.data.transform(Matrix.Scale(scala, 4))
    return o


def copia(o, pos, gira=0.0, scala=1.0):
    """Copia di un oggetto modello in posizione (gira in gradi attorno all'alto)."""
    c = o.copy()
    c.data = o.data.copy()
    bpy.context.scene.collection.objects.link(c)
    c.location, c.rotation_euler, c.scale = pos, (0, 0, math.radians(gira)), (scala, scala, scala)
    return c
