"""Avatar del giocatore (avatar-female, avatar-male) e i sei personaggi del campus, un GLB ciascuno.
Stesso scheletro per tutti; i capelli sono nodi hair-<id> e i colori stanno nei materiali.

Le animazioni "di base" sono quelle di KayKit Adventurers (CC0), riportate sul nostro scheletro;
saluta, parla e lavora sono nostre.

Uso: python persone.py <Rogue.glb di KayKit> <cartella di uscita> [id ...]
"""
import math
import sys

import bpy  # va importato prima di bmesh e mathutils
import bmesh
from mathutils import Matrix, Vector

from comune import (azzera, clip, esporta, giro, materiale, oggetto, pesa, scatola, scheletro,
                    scrivi_clip, sfera, toro, tubo, unisci, vesti, applica, cilindro)

KAYKIT, USCITA, SOLO = sys.argv[1], sys.argv[2], sys.argv[3:]

X = 0.095  # distanza delle gambe dall'asse
OSSA = [
    ("root", (0, 0, 0), (0, 0, 0.3), None),
    ("hips", (0, 0, 0.90), (0, 0, 1.02), "root"),
    ("spine", (0, 0, 1.02), (0, 0, 1.20), "hips"),
    ("chest", (0, 0, 1.20), (0, 0, 1.43), "spine"),
    ("head", (0, 0, 1.46), (0, 0, 1.70), "chest"),
]
for lato, s in (("l", 1), ("r", -1)):
    OSSA += [
        (f"upperarm.{lato}", (s * 0.19, 0, 1.385), (s * 0.44, 0.008, 1.385), "chest"),
        (f"lowerarm.{lato}", (s * 0.44, 0.008, 1.385), (s * 0.66, 0, 1.385), f"upperarm.{lato}"),
        (f"wrist.{lato}", (s * 0.66, 0, 1.385), (s * 0.70, 0, 1.385), f"lowerarm.{lato}"),
        (f"hand.{lato}", (s * 0.70, 0, 1.385), (s * 0.80, 0, 1.385), f"wrist.{lato}"),
        (f"upperleg.{lato}", (s * X, 0, 0.92), (s * X, -0.008, 0.50), "hips"),
        (f"lowerleg.{lato}", (s * X, -0.008, 0.50), (s * X, 0.015, 0.09), f"upperleg.{lato}"),
        (f"foot.{lato}", (s * X, 0.015, 0.09), (s * X, -0.09, 0.035), f"lowerleg.{lato}"),
        (f"toes.{lato}", (s * X, -0.09, 0.035), (s * X, -0.17, 0.035), f"foot.{lato}"),
    ]


def peso(**kw):
    return {k.replace("_l", ".l").replace("_r", ".r"): v for k, v in kw.items()}


def busto(variante):
    """Maglietta: busto + maniche corte. a = spalle larghe, b = vita stretta e fianchi più larghi."""
    a = variante == "a"
    spalle, petto, vita, fianco = (0.182, 0.150, 0.128, 0.137) if a else (0.160, 0.135, 0.108, 0.147)
    m = materiale("shirt", "#2F7FD6", 0.85)
    H, S, C = {"hips": 1}, {"spine": 1}, {"chest": 1}
    parti = [tubo("t", [
        ((0, 0, 0.955), fianco, 0.100, H),
        ((0, 0, 1.03), vita + 0.004, 0.092, {"hips": 0.5, "spine": 0.5}),
        ((0, 0, 1.11), vita, 0.090, S),
        ((0, -0.004, 1.21), petto - 0.006, 0.102 if a else 0.100, {"spine": 0.5, "chest": 0.5}),
        ((0, -0.006, 1.30), petto + 0.010, 0.112 if a else 0.114, C),
        ((0, 0, 1.385), spalle, 0.092, C),
        ((0, 0, 1.445), spalle - 0.055, 0.072, C),
        ((0, 0, 1.475), 0.062, 0.058, C),
    ], m, lati=16, tappo_a=False)]
    for lato, s in (("l", 1), ("r", -1)):
        u = f"upperarm.{lato}"
        parti.append(tubo("manica", [
            ((s * (spalle - 0.055), 0, 1.385), 0.070, 0.062, {"chest": 0.7, u: 0.3}),
            ((s * (spalle + 0.015), 0, 1.385), 0.056, 0.058, {"chest": 0.3, u: 0.7}),
            ((s * 0.33, 0.004, 1.385), 0.050, 0.050, {u: 1}),
        ], m, asse="x", lati=12))
    return unisci("shirt", parti)


def gambe(variante):
    a = variante == "a"
    fianco, coscia = (0.133, 0.082) if a else (0.141, 0.086)
    m = materiale("trousers", "#33405A", 0.9)
    parti = [tubo("bacino", [
        ((0, 0, 0.840), fianco - 0.075, 0.055, {"hips": 1}),
        ((0, 0, 0.875), fianco - 0.022, 0.092, {"hips": 1}),
        ((0, 0, 0.920), fianco - 0.003, 0.101, {"hips": 1}),
        ((0, 0, 0.985), fianco - 0.008, 0.093, {"hips": 1}),
    ], m, lati=16)]
    for lato, s in (("l", 1), ("r", -1)):
        u, g = f"upperleg.{lato}", f"lowerleg.{lato}"
        parti.append(tubo("gamba", [
            ((s * X, 0, 0.11), 0.052, 0.056, {g: 1}),
            ((s * X, 0.006, 0.30), 0.054, 0.058, {g: 1}),
            ((s * X, -0.006, 0.46), 0.056, 0.060, {g: 0.75, u: 0.25}),
            ((s * X, -0.008, 0.50), 0.058, 0.062, {g: 0.5, u: 0.5}),
            ((s * X, -0.006, 0.54), 0.060, 0.064, {g: 0.25, u: 0.75}),
            ((s * X, 0, 0.72), coscia - 0.012, coscia - 0.006, {u: 1}),
            ((s * (X - 0.008), 0, 0.82), coscia - 0.006, coscia + 0.002, {u: 0.9, "hips": 0.1}),
            ((s * (fianco - 0.066), 0, 0.91), 0.062, 0.088, {u: 0.45, "hips": 0.55}),
        ], m, lati=12, tappo_b=False))
    return unisci("trousers", parti)


def scarpe():
    m, suola = materiale("shoes", "#E8E8EA", 0.6), materiale("sole", "#C9C3B6", 0.8)
    parti = []
    for lato, s in (("l", 1), ("r", -1)):
        f, t = f"foot.{lato}", f"toes.{lato}"
        sez = [(0.062, 0.042, 0.050, {f: 1}), (0.020, 0.058, 0.068, {f: 1}), (-0.040, 0.060, 0.056, {f: 1}),
               (-0.100, 0.060, 0.040, {f: 0.4, t: 0.6}), (-0.160, 0.052, 0.030, {t: 1}), (-0.185, 0.030, 0.018, {t: 1})]
        parti.append(tubo("tomaia", [((s * X, y, 0.022 + h), rx, h, w) for y, rx, h, w in sez], m, asse="y", lati=12))
        parti.append(tubo("s", [((s * X, y, 0.020), rx + 0.006, 0.020, w) for y, rx, _, w in sez], suola,
                          asse="y", lati=12))
    return unisci("shoes", parti)


def pelle():
    """Collo, avambracci e mani."""
    m = materiale("skin", "#C98F6B", 0.7)
    parti = [tubo("collo", [((0, 0, 1.44), 0.052, 0.052, {"chest": 1}), ((0, 0, 1.49), 0.046, 0.046, {"chest": 0.4, "head": 0.6}),
                            ((0, 0, 1.53), 0.046, 0.046, {"head": 1})], m, lati=12)]
    for lato, s in (("l", 1), ("r", -1)):
        u, a, w, h = f"upperarm.{lato}", f"lowerarm.{lato}", f"wrist.{lato}", f"hand.{lato}"
        parti.append(tubo("braccio", [
            ((s * 0.31, 0.003, 1.385), 0.040, 0.040, {u: 1}),
            ((s * 0.41, 0.007, 1.385), 0.037, 0.037, {u: 0.75, a: 0.25}),
            ((s * 0.44, 0.008, 1.385), 0.037, 0.037, {u: 0.5, a: 0.5}),
            ((s * 0.47, 0.007, 1.385), 0.037, 0.037, {u: 0.25, a: 0.75}),
            ((s * 0.56, 0.003, 1.385), 0.034, 0.034, {a: 1}),
            ((s * 0.66, 0, 1.385), 0.026, 0.024, {a: 0.5, w: 0.5}),
        ], m, asse="x", lati=10))
        parti.append(tubo("mano", [
            ((s * 0.655, 0, 1.385), 0.027, 0.022, {w: 1}),
            ((s * 0.70, 0, 1.385), 0.040, 0.022, {h: 1}),
            ((s * 0.745, 0, 1.385), 0.040, 0.019, {h: 1}),
            ((s * 0.785, 0, 1.385), 0.030, 0.013, {h: 1}),
        ], m, asse="x", lati=10))
        pollice = sfera("pollice", 0.019, (s * 0.71, -0.040, 1.378), m, scala=(1.5, 0.85, 0.8), lati=8, anelli=6,
                        rot=(0, 0, -s * 0.6))
        pesa(pollice, h)
        parti.append(pollice)
    return unisci("skin-body", parti)


CT = Vector((0, -0.004, 1.585))          # centro della testa
RT = Vector((0.115, 0.122, 0.132))       # semiassi


def forma_testa(p):
    """Sfera -> testa: mento più stretto e un filo in avanti."""
    x, y, z = p
    if z < 0:
        k = (-z) ** 1.6
        x *= 1 - 0.30 * k
        y = y * (1 - 0.18 * k) if y > 0 else y * (1 - 0.06 * k)
    return Vector((x * RT.x, y * RT.y, z * RT.z)) + CT


def scala_punti(v, punti):
    """Interpolazione lineare a tratti su una lista di (x, y)."""
    if v <= punti[0][0]:
        return punti[0][1]
    for (a, ya), (b, yb) in zip(punti, punti[1:]):
        if v <= b:
            return ya + (yb - ya) * (v - a) / (b - a)
    return punti[-1][1]


def guscio(nome, mat, gonfia, limite, lati=20, anelli=14):
    """Calotta di capelli o berretto: la testa gonfiata, tenuta sopra la quota `limite(x,y)` (coordinate unitarie)."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=lati, v_segments=anelli, radius=1)
    via = [f for f in bm.faces if f.calc_center_median().z <= limite(f.calc_center_median().x, f.calc_center_median().y)]
    bmesh.ops.delete(bm, geom=via, context="FACES")
    for v in {v for e in bm.edges if e.is_boundary for v in e.verts}:  # bordo liscio sulla linea voluta
        u = v.co.normalized()
        z = max(-0.95, min(0.95, limite(u.x, u.y)))
        k = math.sqrt(1 - z * z) / max(1e-6, math.hypot(u.x, u.y))
        v.co = Vector((u.x * k, u.y * k, z))
    for v in bm.verts:
        u = v.co.normalized()
        g = gonfia(u) if callable(gonfia) else gonfia
        v.co = (forma_testa(u) - CT) * g + CT
    giro_bordo = [e for e in bm.edges if e.is_boundary]
    ret = bmesh.ops.extrude_edge_only(bm, edges=giro_bordo)
    for v in (e for e in ret["geom"] if isinstance(e, bmesh.types.BMVert)):
        v.co = (v.co - CT) * 0.90 + CT
    o = oggetto(nome, bm, mat, liscio=True, spigoli=70)
    pesa(o, "head")
    return o


def testa():
    m = materiale("skin")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=14, radius=1)
    for v in bm.verts:
        v.co = forma_testa(v.co.normalized())
    parti = [oggetto("cranio", bm, m, liscio=True, spigoli=80)]
    for s in (1, -1):
        parti.append(sfera("orecchio", 0.026, (s * 0.113, 0.004, 1.578), m, scala=(0.55, 0.85, 1.15), lati=8, anelli=6))
    parti.append(sfera("naso", 0.017, (0, -0.124, 1.562), m, scala=(0.85, 0.9, 1.0), lati=8, anelli=6))
    for p in parti:
        pesa(p, "head")
    t = unisci("skin-head", parti)

    occhio, bianco = materiale("occhi", "#2A2420", 0.3), materiale("occhi_bianco", "#F4F2EE", 0.3)
    bocca, ciglia = materiale("bocca", "#9C4F47", 0.6), materiale("hair", "#3B2A20", 0.8)
    viso = []
    for s in (1, -1):
        viso.append(sfera("sclera", 0.022, (s * 0.042, -0.109, 1.592), bianco, scala=(1.0, 0.45, 0.95), lati=8, anelli=6,
                          rot=(0, 0, s * 0.30)))
        viso.append(sfera("iride", 0.0125, (s * 0.043, -0.1185, 1.591), occhio, scala=(1, 0.4, 1.05), lati=8, anelli=5,
                          rot=(0, 0, s * 0.30)))
        viso.append(sfera("riflesso", 0.0035, (s * 0.043 + 0.004, -0.1235, 1.596), bianco, lati=6, anelli=4))
        viso.append(scatola("sopracciglio", (0.040, 0.012, 0.008), (s * 0.044, -0.113, 1.625), ciglia, smusso=0.003,
                            rot=(0, -s * 0.06, s * 0.30)))
    viso.append(tubo("labbra", [((x, y, z), 0.0042, 0.0038, None) for x, y, z in
                                ((-0.028, -0.1085, 1.527), (-0.012, -0.1165, 1.520), (0.012, -0.1165, 1.520),
                                 (0.028, -0.1085, 1.527))], bocca, asse="x", lati=6))
    for p in viso:
        pesa(p, "head")
    return t, unisci("face", viso)


def capelli():
    m = materiale("hair")
    def attaccatura(x, y):
        z = scala_punti(y, ((-1, 0.64), (-0.75, 0.60), (-0.45, 0.42), (-0.1, 0.16), (0.35, -0.12), (1, -0.48)))
        return z - 0.30 * max(0, abs(x) - 0.7) * (y > -0.3) * 2
    corti = guscio("hair-short", m, lambda u: 1.085 + 0.09 * max(0, u.z) * max(0, -u.y + 0.3), attaccatura)

    def caschetto(x, y):
        davanti = scala_punti(y, ((-1, 0.58), (-0.6, 0.52), (-0.35, 0.34), (-0.1, -0.72), (1, -0.78)))
        return davanti if abs(x) > 0.45 or y > 0 else max(davanti, 0.45)
    medi = guscio("hair-medium", m, lambda u: 1.10 + 0.14 * max(0, -u.z) + 0.03 * math.sin(u.x * 9) * max(0, u.z),
                  caschetto, lati=24)

    base = guscio("base", m, 1.09, attaccatura)
    chioma = tubo("chioma", [((0, 0.075, 1.63), 0.115, 0.055, None), ((0, 0.090, 1.54), 0.128, 0.052, None),
                             ((0, 0.095, 1.44), 0.125, 0.042, None), ((0, 0.105, 1.36), 0.105, 0.028, None),
                             ((0, 0.108, 1.32), 0.060, 0.014, None)], m, lati=12)
    pesa(chioma, "head")
    lunghi = unisci("hair-long", [base, chioma])

    base2 = guscio("base2", m, 1.085, attaccatura)
    coda = tubo("coda", [((0, 0.115, 1.66), 0.028, 0.028, None), ((0, 0.170, 1.655), 0.050, 0.046, None),
                         ((0, 0.195, 1.58), 0.046, 0.040, None), ((0, 0.185, 1.49), 0.030, 0.026, None),
                         ((0, 0.165, 1.43), 0.008, 0.008, None)], m, lati=10)
    elastico = toro("elastico", 0.030, 0.008, (0, 0.130, 1.662), m,
                    rot=(math.pi / 2, 0, 0), lati=12)
    pesa(coda, "head"), pesa(elastico, "head")
    unisci("hair-ponytail", [base2, coda, elastico])

    ricci = [guscio("base3", m, 1.06, attaccatura)]
    n = 0
    for i in range(1, 38):
        z = 1 - i / 40 * 1.5
        a = i * 2.39996
        r = math.sqrt(max(0, 1 - z * z))
        u = Vector((r * math.cos(a), r * math.sin(a), z))
        if u.z > attaccatura(u.x, u.y) + 0.05 and u.z > -0.3:
            p = (forma_testa(u) - CT) * 1.10 + CT
            ricci.append(pesa(sfera("riccio", 0.036, p, m, lati=6, anelli=4), "head"))
            n += 1
    unisci("hair-curly", ricci)


def accessori():
    nero, lente = materiale("montatura", "#23272F", 0.4), materiale("lente", "#9FD4EA", 0.1, alfa=0.25)
    occhiali = []
    for s in (1, -1):
        occhiali.append(toro("cerchio", 0.029, 0.0035, (s * 0.043, -0.130, 1.592), nero, rot=(math.pi / 2, 0, 0), lati=12, sezione=4))
        occhiali.append(sfera("lente", 0.028, (s * 0.043, -0.130, 1.592), lente, scala=(1, 0.06, 1), lati=10, anelli=4))
        occhiali.append(scatola("asta", (0.005, 0.125, 0.006), (s * 0.108, -0.066, 1.596), nero, rot=(0, 0, -s * 0.22)))
    occhiali.append(scatola("ponte", (0.028, 0.006, 0.006), (0, -0.132, 1.598), nero))
    for p in occhiali:
        pesa(p, "head")
    unisci("glasses", occhiali)

    ber = materiale("berretto", "#D9483B", 0.85)
    cupola = guscio("cupola", ber, 1.17, lambda x, y: scala_punti(y, ((-1, 0.50), (-0.2, 0.46), (0.5, 0.18), (1, 0.12))))
    visiera = tubo("visiera", [((0, -0.085, 1.668), 0.090, 0.012, None), ((0, -0.150, 1.660), 0.085, 0.007, None),
                               ((0, -0.200, 1.650), 0.050, 0.004, None)], ber, asse="y", lati=12)
    pesa(visiera, "head")
    unisci("cap", [cupola, visiera])

    cuffia, spugna = materiale("cuffie", "#2B3038", 0.4), materiale("cuffie_luce", "#35C6E8", 0.3, luce=1.5)
    parti = [toro("arco", 0.142, 0.011, (0, 0.0, 1.585), cuffia, rot=(math.pi / 2, 0, 0), lati=32, sezione=6)]
    applica(parti[0])
    bm = bmesh.new()
    bm.from_mesh(parti[0].data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < 1.57], context="VERTS")
    bm.to_mesh(parti[0].data)
    bm.free()
    for s in (1, -1):
        parti.append(cilindro("padiglione", 0.043, 0.032, (s * 0.135, 0.004, 1.575), cuffia, lati=14, rot=(0, math.pi / 2, 0)))
        parti.append(cilindro("led", 0.022, 0.006, (s * 0.153, 0.004, 1.575), spugna, lati=12, rot=(0, math.pi / 2, 0)))
    for p in parti:
        pesa(p, "head")
    unisci("headphones", parti)


def zaino():
    m, c = materiale("zaino", "#2B3038", 0.8), materiale("zaino_dettaglio", "#35C6E8", 0.4, luce=0.8)
    parti = [scatola("sacco", (0.245, 0.125, 0.31), (0, 0.160, 1.245), m, smusso=0.05, segmenti=2),
             scatola("tasca", (0.185, 0.050, 0.14), (0, 0.232, 1.185), m, smusso=0.022, segmenti=2),
             cilindro("stemma", 0.030, 0.008, (0, 0.226, 1.320), c, lati=6, rot=(math.pi / 2, 0, 0), liscio=False),
             toro("maniglia", 0.030, 0.008, (0, 0.165, 1.402), m, rot=(math.pi / 2, 0, 0), lati=12, sezione=5)]
    for s in (1, -1):
        parti.append(tubo("spallaccio", [((s * 0.085, y, z), 0.024, 0.007, None) for y, z in
                                         ((0.105, 1.370), (0.060, 1.452), (-0.020, 1.462), (-0.098, 1.400),
                                          (-0.122, 1.300), (-0.110, 1.180))], m, asse="z", lati=6))
    for p in parti:
        pesa(p, "chest")
    unisci("backpack", parti)


# ---------------------------------------------------------------- animazioni
NOMI = [o[0] for o in OSSA]


def leggi_kaykit():
    """Campiona le animazioni KayKit: per ogni fotogramma la rotazione in assi del mondo rispetto al riposo."""
    prima = set(bpy.data.objects)
    azioni_prima = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=KAYKIT)
    nuovi = [o for o in bpy.data.objects if o not in prima]
    arm = next(o for o in nuovi if o.type == "ARMATURE")
    for t in list(arm.animation_data.nla_tracks):
        arm.animation_data.nla_tracks.remove(t)
    scelte = {"Idle": "idle", "Walking_A": "walk", "Running_A": "run", "Interact": "interact", "Cheer": "cheer",
              "Sit_Chair_Idle": "sit"}
    fuori = {}
    scala = 0.92 / arm.data.bones["upperleg.l"].head_local.z
    for act in [a for a in bpy.data.actions if a not in azioni_prima]:
        base = act.name.replace("_Rig", "")
        if base not in scelte:
            continue
        arm.animation_data.action = act
        arm.animation_data.action_slot = act.slots[0]
        a, b = (int(round(v)) for v in act.frame_range)
        pose = []
        for f in range(a, b + 1):
            bpy.context.scene.frame_set(f)
            mondo = {}
            for n in NOMI:
                pb, rb = arm.pose.bones[n], arm.data.bones[n]
                mondo[n] = pb.matrix.to_3x3().normalized() @ rb.matrix_local.to_3x3().inverted()
            hips = (arm.pose.bones["hips"].head - arm.data.bones["hips"].head_local) * scala
            pose.append((mondo, hips))
        fuori[scelte[base]] = pose
    for o in nuovi:
        bpy.data.objects.remove(o)
    for act in [a for a in bpy.data.actions if a not in azioni_prima]:
        bpy.data.actions.remove(act)
    mancanti = set(scelte.values()) - set(fuori)
    assert not mancanti, f"animazioni KayKit non trovate: {mancanti}"
    return fuori


def relative(mondo, hips):
    """Da rotazioni assolute (rispetto al riposo) a rotazioni locali-al-padre in assi del mondo."""
    padre = {n: p for n, _, _, p in OSSA}
    posa = {}
    for n in NOMI:
        p = padre[n]
        r = mondo[p].inverted() @ mondo[n] if p else mondo[n]
        pos = mondo[p].inverted() @ hips if n == "hips" else None
        posa[n] = (r, pos)
    return posa


def stringi_braccia(mondo, gradi):
    """I personaggi KayKit sono tozzi e tengono le braccia larghe: le avviciniamo ai fianchi."""
    for lato, s in (("l", 1), ("r", -1)):
        dire = mondo[f"upperarm.{lato}"] @ Vector((s, 0, 0))
        if dire.z < -0.2:  # solo se il braccio pende
            angolo = min(gradi, max(0, math.degrees(math.acos(max(-1, min(1, -dire.z))))))
            r = giro("Y", s * angolo)
            for n in ("upperarm", "lowerarm", "wrist", "hand"):
                mondo[f"{n}.{lato}"] = r @ mondo[f"{n}.{lato}"]


def stringi_gambe(mondo, gradi):
    """Stessa cosa per le gambe quando si sta fermi: la posa KayKit è troppo divaricata."""
    for lato, s in (("l", 1), ("r", -1)):
        for n in ("upperleg", "lowerleg"):
            mondo[f"{n}.{lato}"] = giro("Y", s * gradi) @ mondo[f"{n}.{lato}"]


def animazioni(arm, kk, quali, sz):
    for nome, pose in kk.items():
        if nome not in quali:
            continue
        fotogrammi = []
        for mondo, hips in pose:
            mondo = dict(mondo)
            if nome in ("idle", "interact"):
                stringi_gambe(mondo, 6)
            if nome in ("idle", "walk", "interact"):
                stringi_braccia(mondo, 30)
            elif nome == "run":
                stringi_braccia(mondo, 12)
            if nome == "sit":  # anca a 55 cm: seduta di una sedia da 45
                hips = Vector((hips.x, hips.y, 0.55 - 0.92))
            fotogrammi.append(relative(mondo, hips * sz))
        scrivi_clip(arm, nome, fotogrammi)

    idle = kk["idle"]

    def sopra_idle(t):
        mondo, hips = idle[int(t * (len(idle) - 1))]
        mondo = dict(mondo)
        stringi_gambe(mondo, 6)
        stringi_braccia(mondo, 30)
        return relative(mondo, hips * sz)

    onda = lambda t, n=1, fase=0: math.sin(2 * math.pi * (n * t + fase))

    def saluta(t):
        p = sopra_idle(t)
        # braccio destro alzato di lato, avambraccio in su che oscilla
        p["upperarm.r"] = (giro("Y", 12), None)
        p["lowerarm.r"] = (giro("Y", 72 + 22 * onda(t, 3)), None)
        p["wrist.r"] = (Matrix.Identity(3), None)
        p["hand.r"] = (giro("Y", 8 * onda(t, 3, 0.15)), None)
        p["head"] = (p["head"][0] @ giro("Y", -5), None)
        return p

    def parla(t):
        p = sopra_idle(t)
        for lato, s, fase in (("l", 1, 0.0), ("r", -1, 0.5)):
            alza = 0.5 + 0.5 * onda(t, 2, fase)
            p[f"upperarm.{lato}"] = (giro("Z", -s * 18) @ giro("Y", s * 68), None)
            p[f"lowerarm.{lato}"] = (giro("Z", -s * (48 + 34 * alza)), None)
            p[f"wrist.{lato}"] = (giro("Y", s * 6 * onda(t, 4, fase)), None)
            p[f"hand.{lato}"] = (Matrix.Identity(3), None)
        p["head"] = (giro("X", 4 * onda(t, 2)) @ giro("Z", 6 * onda(t, 1)), None)
        return p

    def lavora(t):
        p = sopra_idle(t)
        for lato, s, fase in (("l", 1, 0.0), ("r", -1, 0.5)):
            p[f"upperarm.{lato}"] = (giro("Z", -s * 30) @ giro("Y", s * 66), None)
            p[f"lowerarm.{lato}"] = (giro("Z", -s * (50 + 6 * onda(t, 3, fase))) @ giro("X", -(22 + 5 * onda(t, 6, fase))), None)
            p[f"wrist.{lato}"] = (Matrix.Identity(3), None)
            p[f"hand.{lato}"] = (giro("X", 10 * onda(t, 6, fase)), None)
        p["chest"] = (giro("X", 7), None)
        p["head"] = (giro("X", 16 + 3 * onda(t, 1)), None)
        return p

    for nome, durata, posa in (("wave", 1.6, saluta), ("talk", 2.4, parla), ("work", 2.0, lavora)):
        if nome in quali:
            clip(arm, nome, durata, posa)




# ---------------------------------------------------------------- capi in più dei personaggi del campus
def strato(nome, mat, sezioni, apertura=0.0, lati=16):
    """Capo sopra la maglietta (gilet, camice, giubbotto, grembiule): tubo sul busto, con l'apertura davanti."""
    o = tubo(nome, sezioni, mat, lati=lati, tappo_a=False, tappo_b=False)
    if apertura:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().y < 0
                                   and abs(f.calc_center_median().x) < apertura], context="FACES")
        bm.to_mesh(o.data)
        bm.free()
    o.data.materials[0].use_backface_culling = False
    return o


def busto_fuori(extra, fondo=0.955, raggio_fondo=None):
    H, S, C = {"hips": 1}, {"spine": 1}, {"chest": 1}
    e = extra
    return [((0, 0, fondo), raggio_fondo or 0.140 + e, 0.106 + e, H), ((0, 0, 1.03), 0.128 + e, 0.096 + e, {"hips": 0.5, "spine": 0.5}),
            ((0, 0, 1.11), 0.128 + e, 0.094 + e, S), ((0, -0.004, 1.21), 0.145 + e, 0.106 + e, {"spine": 0.5, "chest": 0.5}),
            ((0, -0.006, 1.30), 0.162 + e, 0.118 + e, C), ((0, 0, 1.385), 0.184 + e, 0.096 + e, C),
            ((0, 0, 1.448), 0.130 + e, 0.078 + e, C), ((0, 0, 1.470), 0.070 + e, 0.064 + e, C)]


def maniche_lunghe(nome, mat, spalle=0.165, extra=0.0):
    parti = []
    for lato, s in (("l", 1), ("r", -1)):
        u, a = f"upperarm.{lato}", f"lowerarm.{lato}"
        parti.append(tubo(nome, [
            ((s * (spalle - 0.050), 0, 1.385), 0.072 + extra, 0.064 + extra, {"chest": 0.7, u: 0.3}),
            ((s * (spalle + 0.015), 0, 1.385), 0.058 + extra, 0.060 + extra, {"chest": 0.3, u: 0.7}),
            ((s * 0.33, 0.004, 1.385), 0.050 + extra, 0.050 + extra, {u: 1}),
            ((s * 0.41, 0.007, 1.385), 0.046 + extra, 0.046 + extra, {u: 0.75, a: 0.25}),
            ((s * 0.44, 0.008, 1.385), 0.046 + extra, 0.046 + extra, {u: 0.5, a: 0.5}),
            ((s * 0.47, 0.007, 1.385), 0.046 + extra, 0.046 + extra, {u: 0.25, a: 0.75}),
            ((s * 0.56, 0.003, 1.385), 0.043 + extra, 0.043 + extra, {a: 1}),
            ((s * 0.645, 0, 1.385), 0.035 + extra, 0.033 + extra, {a: 1}),
        ], mat, asse="x", lati=10, tappo_a=False))
    return parti


def tasca(x, y, z, w, h, mat, osso="chest"):
    return pesa(scatola("tasca", (w, 0.018, h), (x, y, z), mat, smusso=0.007), osso)


def capelli_raccolti():
    m = materiale("hair")
    base = guscio("base4", m, 1.085, lambda x, y: scala_punti(y, ((-1, 0.62), (-0.5, 0.46), (-0.1, 0.12), (1, -0.45))))
    nodo = pesa(sfera("nodo", 0.062, (0, 0.085, 1.722), m, scala=(1, 1, 0.85), lati=12, anelli=8), "head")
    unisci("hair-bun", [base, nodo])


def cappuccio(mat):
    parti = [pesa(sfera("cappuccio", 1.0, (0, 0.085, 1.43), mat, scala=(0.125, 0.070, 0.075), lati=14, anelli=8), "chest"),
             pesa(toro("collo_felpa", 0.070, 0.022, (0, 0.004, 1.466), mat, lati=14, sezione=6), "chest")]
    return parti


def grembiule():
    m = materiale("apron", "#4F7A3A", 0.9)
    davanti = []
    for z, r, y, w in ((0.62, 0.150, -0.128, {"hips": 1}), (0.80, 0.142, -0.124, {"hips": 1}), (0.99, 0.128, -0.112, {"hips": 1}),
                       (1.10, 0.095, -0.103, {"spine": 1}), (1.23, 0.082, -0.122, {"spine": 0.4, "chest": 0.6}),
                       (1.34, 0.070, -0.126, {"chest": 1})):
        davanti.append(((0, y, z), r * 0.85, 0.008, w))
    parti = [tubo("grembiule_davanti", davanti, m, lati=12)]
    parti.append(tubo("cinta", [((0, 0, 0.985), 0.150, 0.114, {"hips": 1}), ((0, 0, 1.015), 0.138, 0.104, {"hips": 1})], m,
                      lati=16, tappo_a=False, tappo_b=False))
    for s in (1, -1):
        parti.append(tubo("bretella", [((s * x, y, z), 0.011, 0.006, {"chest": 1}) for x, y, z in
                                       ((0.055, -0.128, 1.34), (0.072, -0.100, 1.43), (0.060, -0.030, 1.478), (0.03, 0.055, 1.468))],
                          m, lati=6))
    parti.append(pesa(scatola("tascone", (0.16, 0.020, 0.09), (0, -0.137, 0.84), m, smusso=0.008), "hips"))
    unisci("apron", parti)


def cappello_paglia():
    m, n = materiale("straw", "#D9B56A", 0.95), materiale("hatband", "#B5573C", 0.8)
    parti = [cilindro("tesa", 0.235, 0.012, (0, 0.0, 1.683), m, lati=24, rot=(-0.08, 0, 0)),
             cilindro("cupola_paglia", 0.126, 0.085, (0, 0.004, 1.728), m, lati=20, raggio2=0.100),
             cilindro("fascia", 0.128, 0.022, (0, 0.003, 1.699), n, lati=20, raggio2=0.124)]
    for p in parti:
        pesa(p, "head")
    unisci("hat", parti)


def baffi():
    m = materiale("hair")
    parti = [pesa(tubo("baffo", [((s * x, y, z), r, r * 0.8, None) for x, y, z, r in
                                 ((0.000, -0.128, 1.543, 0.010), (0.022, -0.128, 1.540, 0.013), (0.050, -0.112, 1.528, 0.006))],
                       m, asse="x", lati=8), "head") for s in (1, -1)]
    unisci("mustache", parti)


def elica():
    r, b = materiale("propeller", "#E0563F", 0.6), materiale("propeller_hub", "#FFC23D", 0.5)
    parti = [cilindro("perno", 0.008, 0.045, (0, 0.004, 1.760), b, lati=8),
             sfera("pomello", 0.012, (0, 0.004, 1.784), b, lati=8, anelli=6)]
    for s in (1, -1):
        parti.append(sfera("pala", 1.0, (s * 0.048, 0.004, 1.778), r, scala=(0.045, 0.016, 0.004), lati=10, anelli=6,
                           rot=(s * 0.35, 0, 0)))
    for p in parti:
        pesa(p, "head")
    unisci("propeller", parti)


def occhiali_in_fronte():
    """Gli stessi occhiali, alzati sulla fronte."""
    o = bpy.data.objects["glasses"]
    applica(o)
    o.data.transform(Matrix.Translation((0, 0.010, 0.066)))


def vesti_personaggio(c):
    """Aggiunge i capi che distinguono un personaggio del campus."""
    nome = c["id"]
    if nome == "npc-nives":
        grembiule(), cappello_paglia()
    elif nome == "npc-tullio":
        m = materiale("vest", "#6B4F3A", 0.9)
        v = strato("v", m, busto_fuori(0.010, 0.975), apertura=0.045)
        bottoni = [pesa(sfera("bottone", 0.009, (0.052, -0.125, z), materiale("button", "#D9C9A3"), lati=6, anelli=4), "spine")
                   for z in (1.06, 1.14, 1.22)]
        unisci("vest", [v] + bottoni)
        baffi()
    elif nome == "npc-miro":
        m = materiale("shirt")
        unisci("hoodie", [strato("felpa", m, busto_fuori(0.006, 0.94))] + maniche_lunghe("m", m, extra=0.004) + cappuccio(m)
               + [tasca(0, -0.128, 1.05, 0.17, 0.09, m, "spine")])
        elica()
    elif nome == "npc-amal":
        m = materiale("trousers")
        davanti = tubo("pettorina", [((0, y, z), r, 0.009, w) for z, r, y, w in (
            (0.97, 0.110, -0.104, {"hips": 1}), (1.11, 0.090, -0.098, {"spine": 1}),
            (1.23, 0.080, -0.112, {"spine": 0.4, "chest": 0.6}), (1.30, 0.075, -0.121, {"chest": 1}))], m, lati=12)
        parti = [davanti, tasca(0, -0.130, 1.20, 0.085, 0.060, m)]
        for s in (1, -1):
            parti.append(tubo("bretella", [((s * x, y, z), 0.015, 0.007, {"chest": 1}) for x, y, z in (
                (0.055, -0.124, 1.30), (0.085, -0.094, 1.43), (0.080, -0.010, 1.474), (0.060, 0.080, 1.43), (0.03, 0.105, 1.30))],
                              m, lati=6))
            parti.append(pesa(sfera("fibbia", 0.012, (s * 0.055, -0.135, 1.29), materiale("button", "#FFC23D", 0.4, 0.5),
                                    lati=8, anelli=6), "chest"))
        unisci("overalls", parti)
    elif nome == "npc-ada":
        m = materiale("coat", "#F1F3F4", 0.8)
        corpo = strato("camice", m, [((0, 0, 0.72), 0.172, 0.132, {"hips": 1})] + busto_fuori(0.004, 0.93, 0.156), apertura=0.040)
        unisci("coat", [corpo] + maniche_lunghe("m", m, spalle=0.160, extra=0.008) + [
            tasca(0.085, -0.116, 1.27, 0.055, 0.055, m), tasca(0.092, -0.128, 0.86, 0.070, 0.070, m, "hips"),
            tasca(-0.092, -0.128, 0.86, 0.070, 0.070, m, "hips"),
            pesa(scatola("penna", (0.010, 0.012, 0.050), (0.072, -0.128, 1.295), materiale("button", "#35C6E8", 0.4), smusso=0.003), "chest")])
        occhiali_in_fronte()
    elif nome == "npc-rocco":
        m = materiale("jacket", "#4C5B45", 0.9)
        corpo = strato("giubbotto", m, busto_fuori(0.016, 0.935), apertura=0.026)
        parti = [corpo] + maniche_lunghe("m", m, spalle=0.182, extra=0.008)
        for s in (1, -1):
            parti += [tasca(s * 0.082, -0.134, 1.28, 0.070, 0.075, m), tasca(s * 0.086, -0.122, 1.06, 0.085, 0.085, m, "spine")]
        parti.append(pesa(toro("colletto", 0.074, 0.016, (0, 0.002, 1.474), m, lati=14, sezione=5), "chest"))
        unisci("jacket", parti)


# ---------------------------------------------------------------- chi è chi
BASE = ["idle", "walk", "talk", "wave"]
AVATAR = ["idle", "walk", "run", "talk", "wave", "work", "sit", "interact", "cheer"]
TUTTI_I_CAPELLI = ["hair-short", "hair-medium", "hair-long", "hair-ponytail", "hair-curly"]
PERSONE = [
    dict(id="avatar-female", corpo="b", tieni=TUTTI_I_CAPELLI + ["backpack"], clip=AVATAR),
    dict(id="avatar-male", corpo="a", tieni=TUTTI_I_CAPELLI + ["backpack"], clip=AVATAR),
    dict(id="npc-nives", corpo="b", tieni=["hair-medium"], clip=BASE + ["work"], scala=(1.02, 0.97),
         colori=dict(skin="#C9916C", hair="#9A928C", shirt="#D98A3D", trousers="#5B5346", shoes="#6E4A32")),
    dict(id="npc-tullio", corpo="a", tieni=["hair-short", "glasses"], clip=BASE + ["sit"], scala=(1.02, 0.95),
         colori=dict(skin="#D3A184", hair="#D9D6D0", shirt="#E9E3D3", trousers="#4E4A46", shoes="#3A2C22")),
    dict(id="npc-miro", corpo="a", tieni=["hair-curly", "cap"], clip=BASE + ["sit"], scala=(0.90, 1.06),
         colori=dict(skin="#E0B08C", hair="#A8612F", shirt="#6E55B5", trousers="#2F3A4C", shoes="#D9483B")),
    dict(id="npc-amal", corpo="b", tieni=[], clip=BASE + ["work"], scala=(0.98, 0.99), raccolti=True,
         colori=dict(skin="#A8704E", hair="#1C1411", shirt="#F2C14E", trousers="#2F6F8F", shoes="#F2F1EC")),
    dict(id="npc-ada", corpo="b", tieni=["hair-ponytail", "glasses"], clip=BASE + ["work"], scala=(1.0, 1.01),
         colori=dict(skin="#7C4E36", hair="#20150F", shirt="#2E9E8F", trousers="#2B3447", shoes="#2B3038")),
    dict(id="npc-rocco", corpo="a", tieni=["hair-short"], clip=BASE + ["work"], scala=(1.17, 1.01),
         colori=dict(skin="#C08058", hair="#3A2618", shirt="#B8BCC2", trousers="#6B5F48", shoes="#4A3526")),
]
FACOLTATIVI = TUTTI_I_CAPELLI + ["backpack", "glasses", "cap", "headphones"]


def costruisci(c):
    azzera()
    for nome, tinta in c.get("colori", {}).items():
        materiale(nome, tinta, 0.8)
    kk = leggi_kaykit()
    sxy, sz = c.get("scala", (1.0, 1.0))
    scala = Matrix.Diagonal((sxy, sxy, sz, 1))
    arm = scheletro("rig", [(n, scala @ Vector(t), scala @ Vector(q), p) for n, t, q, p in OSSA])
    busto(c["corpo"]), gambe(c["corpo"]), scarpe(), pelle(), testa(), capelli(), accessori(), zaino()
    for nome in FACOLTATIVI:
        if nome not in c["tieni"]:
            bpy.data.objects.remove(bpy.data.objects[nome])
    if c.get("raccolti"):
        capelli_raccolti()
    vesti_personaggio(c)
    for o in [o for o in bpy.data.objects if o.type == "MESH"]:
        applica(o)
        o.data.transform(scala)
        vesti(arm, o)
    animazioni(arm, kk, c["clip"], sz)
    bpy.context.scene.frame_set(0)
    esporta(f"{USCITA}/{c['id']}.glb", animato=True)
    print("FATTO", c["id"])


for c in PERSONE:
    if not SOLO or c["id"] in SOLO:
        costruisci(c)
