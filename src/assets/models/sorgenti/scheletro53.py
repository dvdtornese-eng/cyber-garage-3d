"""Scheletro unico a 53 ossa (rig game_engine di MakeHuman, dati CC0) e movimenti liberi di Mesh2Motion (CC0).

Le persone si costruiscono con pesi su 21 canali; qui si ripartiscono sulle 53 ossa usando i pesi MakeHuman
del punto del corpo più vicino, e si portano i movimenti dalla libreria.
"""
import json
import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Vector

DITA = {"thumb": 1, "index": 2, "middle": 3, "ring": 4, "pinky": 5}
# osso: (padre, giunto MakeHuman della testa, giunto della coda)
OSSA = [("Root", None, None, None), ("pelvis", "Root", "pelvis", "spine-4"), ("spine_01", "pelvis", "spine-4", "spine-3"),
        ("spine_02", "spine_01", "spine-3", "spine-2"), ("spine_03", "spine_02", "spine-2", "spine-1"),
        ("neck_01", "spine_03", "neck", "head"), ("head", "neck_01", "head", "head-2")]
for _l, _s in (("l", "l"), ("r", "r")):
    OSSA += [(f"clavicle_{_l}", "spine_03", f"{_s}-clavicle", f"{_s}-shoulder"),
             (f"upperarm_{_l}", f"clavicle_{_l}", f"{_s}-shoulder", f"{_s}-elbow"),
             (f"lowerarm_{_l}", f"upperarm_{_l}", f"{_s}-elbow", f"{_s}-hand"),
             (f"hand_{_l}", f"lowerarm_{_l}", f"{_s}-hand", f"{_s}-finger-3-1")]
    for _d, _n in DITA.items():
        _padre = f"hand_{_l}"
        for _k in (1, 2, 3):
            OSSA.append((f"{_d}_0{_k}_{_l}", _padre, f"{_s}-finger-{_n}-{_k}", f"{_s}-finger-{_n}-{_k + 1}"))
            _padre = f"{_d}_0{_k}_{_l}"
    OSSA += [(f"thigh_{_l}", "pelvis", f"{_s}-upper-leg", f"{_s}-knee"), (f"calf_{_l}", f"thigh_{_l}", f"{_s}-knee", f"{_s}-ankle"),
             (f"foot_{_l}", f"calf_{_l}", f"{_s}-ankle", f"{_s}-foot-1"), (f"ball_{_l}", f"foot_{_l}", f"{_s}-foot-1", f"{_s}-toe-2-4")]
NOMI = [o[0] for o in OSSA]
I53 = {n: i for i, n in enumerate(NOMI)}

PRIMARIO = {"root": "Root", "hips": "pelvis", "spine": "spine_02", "chest": "spine_03", "head": "head"}
for _l in "lr":
    for _nostro, _suo in (("upperarm", "upperarm"), ("lowerarm", "lowerarm"), ("wrist", "hand"), ("hand", "hand"),
                          ("upperleg", "thigh"), ("lowerleg", "calf"), ("foot", "foot"), ("toes", "ball")):
        PRIMARIO[f"{_nostro}.{_l}"] = f"{_suo}_{_l}"


def mappa_canali():
    """Osso a 53 -> {canale a 21: quota}."""
    mappa = {"Root": {"root": 1}, "pelvis": {"hips": 1}, "spine_01": {"hips": 0.45, "spine": 0.55},
             "spine_02": {"spine": 0.8, "chest": 0.2}, "spine_03": {"chest": 1}, "neck_01": {"chest": 0.3, "head": 0.7},
             "head": {"head": 1}}
    for s in "lr":
        mappa[f"clavicle_{s}"] = {"chest": 1}
        for n in ("upperarm", "lowerarm", "hand"):
            mappa[f"{n}_{s}"] = {f"{n}.{s}": 1}
        for dito in DITA:
            for k in (1, 2, 3):
                mappa[f"{dito}_0{k}_{s}"] = {f"hand.{s}": 1}
        for suo, nostro in (("thigh", "upperleg"), ("calf", "lowerleg"), ("foot", "foot"), ("ball", "toes")):
            mappa[f"{suo}_{s}"] = {f"{nostro}.{s}": 1}
    return mappa


def pesi_53(percorso_pesi, quanti_vertici):
    with open(percorso_pesi) as f:
        mh = json.load(f)["weights"]
    w = np.zeros((quanti_vertici, len(NOMI)))
    for osso, coppie in mh.items():
        if coppie and osso in I53:
            i = np.array([c[0] for c in coppie])
            np.add.at(w[:, I53[osso]], i, np.array([c[1] for c in coppie]))
    s = w.sum(1, keepdims=True)
    return np.where(s > 0, w / np.maximum(s, 1e-9), 0)


def converti(w21, p53, canali):
    """w21 [n, canali] e p53 [n, 53] del corpo vicino -> pesi a 53 ossa."""
    mappa = mappa_canali()
    out = np.zeros((len(w21), len(NOMI)))
    for c, nome in enumerate(canali):
        q = w21[:, c]
        if not (q > 0).any():
            continue
        quote = np.zeros(len(NOMI))
        for osso, coppie in mappa.items():
            quote[I53[osso]] = coppie.get(nome, 0)
        parte = p53 * quote
        somma = parte.sum(1)
        # accessori rigidi della testa (capelli, occhi, occhiali): solo l'osso della testa
        rigido = (q > 0.98) if nome == "head" else np.zeros(len(q), bool)
        buono = (somma > 0.02) & ~rigido
        out[buono] += parte[buono] / somma[buono, None] * q[buono, None]
        out[~buono, I53[PRIMARIO[nome]]] += q[~buono]
    soglia = -np.sort(-out, axis=1)[:, 3:4]
    out[(out < soglia) | (out < 0.012)] = 0
    s = out.sum(1, keepdims=True)
    out = out / np.maximum(s, 1e-9)
    out[s[:, 0] < 0.5, I53["spine_03"]] = 1
    return out


def con_palpebre(w53, v, occhi, scelti):
    """Aggiunge due colonne di peso: la palpebra alta di ogni occhio, che scende per battere le ciglia."""
    out = np.hstack([w53, np.zeros((len(w53), 2))])
    for k, s in enumerate("lr"):
        c, r = occhi[s]
        d = v - c
        dist = np.linalg.norm(d, axis=1) / r
        quota = np.clip((1.75 - dist) / 0.6, 0, 1) * np.clip((d[:, 2] / r - 0.05) / 0.2, 0, 1) * (d[:, 1] < 0)
        quota *= np.clip((r * 0.95 - d[:, 2]) / (r * 0.5), 0, 1) * scelti  # verso il sopracciglio non si muove
        out[:, :-2] *= 1 - quota[:, None] if k == 0 else 1 - quota[:, None]
        out[:, len(NOMI) + k] = quota
    return out


def armatura(J, occhi):
    """Crea l'armatura dai giunti MakeHuman (metri, Z su, davanti -Y)."""
    dati = bpy.data.armatures.new("rig")
    arm = bpy.data.objects.new("rig", dati)
    bpy.context.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    fatte = {}
    for nome, padre, testa, coda in OSSA:
        b = dati.edit_bones.new(nome)
        h = Vector((0, 0, 0)) if testa is None else Vector(J[testa])
        t = Vector((0, 0, 0.2)) if coda is None else Vector(J[coda])
        if (t - h).length < 0.008:
            t = h + Vector((0, 0, 0.02))
        b.head, b.tail = h, t
        if padre:
            b.parent = fatte[padre]
        fatte[nome] = b
    for s in "lr":  # palpebre: ruotano attorno al centro dell'occhio
        b = dati.edit_bones.new(f"lid_{s}")
        b.head = Vector(occhi[s][0])
        b.tail = b.head + Vector((0, -0.03, 0))
        b.parent = fatte["head"]
    for s in "lr":  # bulbi: piccoli scatti dello sguardo
        b = dati.edit_bones.new(f"eye_{s}")
        b.head = Vector(occhi[s][0])
        b.tail = b.head + Vector((0, -0.03, 0))
        b.parent = fatte["head"]
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def con_occhi(w, bulbi_sx, bulbi_dx):
    """Altre due colonne di peso: i bulbi, ciascuno col suo osso."""
    out = np.hstack([w, np.zeros((len(w), 2))])
    for k, scelti in enumerate((bulbi_sx, bulbi_dx)):
        out[scelti] = 0
        out[scelti, len(NOMI) + 2 + k] = 1
    return out


def gruppi(oggetto, w53):
    for k, osso in enumerate(NOMI + ["lid_l", "lid_r", "eye_l", "eye_r"]):
        if k >= w53.shape[1]:
            break
        idx = np.nonzero(w53[:, k])[0]
        if not len(idx):
            continue
        g = oggetto.vertex_groups.new(name=osso)
        for i in idx:
            g.add([int(i)], float(w53[i, k]), "REPLACE")


# nome nel gioco -> file di Mesh2Motion (CC0); la camminata dipende da chi cammina
MOVIMENTI = {
    "idle": "idle-a", "walk": "walk", "run": "jog", "talk": "idle-talking", "wave": "greeting", "work": "interact",
    "interact": "interact", "cheer": "cheer-two-arms", "sit": "sitting-idle", "sit-talk": "sitting-talking",
    "sit-work": "sitting-writing", "drink": "consume",
    "jump-start": "jump-start", "jump-air": "jump-air", "jump-land": "jump-land",
    "crouch-idle": "crouch-idle", "crouch-walk": "crouch-walk",
    "crouch-down": None, "crouch-up": None,  # passaggi fra idle e crouch-idle, calcolati qui
    "sit-down": "sitting-enter", "stand-up": "sitting-exit", "turn-left": "turn-left-90", "turn-right": "turn-right-90",
    "surprised": "confused",  # quando qualcosa non torna
}
# Passaggi: da quale posa partono e a quale arrivano, così si incatenano senza scatti. Il corpo resta sul posto:
# nelle girate la rotazione la dà il gioco.
ESTREMI = {"sit-down": ("idle", "sit"), "stand-up": ("sit", "idle"), "turn-left": ("idle", "idle"), "turn-right": ("idle", "idle")}
SEDUTI = {"sit", "sit-talk", "sit-work"}
BACINO_INDIETRO, BACINO_ALTO = 0.30, 0.55  # posti a sedere: stessi per tutti
FERMI = {"idle", "talk", "work", "interact", "wave", "cheer", "drink", "surprised"}
PASSO_FERMO = -0.06  # quanto il piede sinistro resta avanti al destro, in metri
GINOCCHIO_FERMO = 14  # gradi di piega da fermi: le gambe di partenza stanno in mezzo affondo
PUNTE = 7  # gradi verso fuori dei piedi da fermi
PIANO = 0.9  # altezza dei banchi delle stanze
MANI_AVANTI = 0.43  # da chi lavora (che sta a 0,38 m dal bordo) ai polsi
TAGLIO = {"wave": (0.12, 0.72), "jump-start": (0.0, 0.18), "jump-land": (0.0, 0.62)}  # parte utile della clip
DURATA = {"jump-start": 0.28, "jump-land": 0.50, "surprised": 2.0, "sit-down": 1.2, "stand-up": 1.0, "turn-left": 0.8, "turn-right": 0.8}  # secondi
PASSO = {"walk": 1.4, "run": 4.3, "crouch-walk": 0.7}  # metri al secondo a timeScale 1
APPOGGIO = {"walk": 0.6, "run": 0.36, "crouch-walk": 0.65}  # parte del ciclo con il piede a terra
# sguardo: (quando nella clip, gradi di lato, gradi in su); parte e torna al centro, a scatti brevi
SGUARDI = {
    "idle": ((0.14, 7, 0), (0.33, 7, 1), (0.45, -6, -1), (0.72, -2, 2), (0.86, 0, 0)),
    "talk": ((0.18, -5, 1), (0.52, 4, -1), (0.80, 0, 0)),
    "work": ((0.20, 3, -6), (0.45, -5, -7), (0.82, 0, 0)),
    "sit": ((0.22, -7, 0), (0.48, 6, 1), (0.78, 0, 0)),
    "sit-talk": ((0.30, 5, 0), (0.66, -4, 1), (0.88, 0, 0)),
}


BATTITO = {"idle": 0.62, "talk": 0.4, "walk": 0.5, "work": 0.7, "sit": 0.55, "sit-talk": 0.3}  # quando, nella clip
DITA_VIVE = {"talk", "wave", "sit-work", "drink", "sit-talk"}  # nelle altre le dita stanno nella posa di riposo della mano


def _rot(m):
    return m.to_3x3().normalized()


def _figlio(n):
    lato = n[-2:]
    for base, c in (("upperarm", "lowerarm"), ("lowerarm", "hand"), ("thigh", "calf"), ("calf", "foot"), ("foot", "ball")):
        if n.startswith(base):
            return c + lato
    for d in DITA:
        if n.startswith(d) and n[-4:-2] in ("01", "02"):
            return f"{d}_0{int(n[-3]) + 1}{lato}"
    return None


def dita_a_riposo(arm, ossa, rest, pose, basi_clip):
    """La mano rilassata va messa prima di misurare dove arrivano le punte."""
    identita = Matrix.Identity(3).to_quaternion()
    dita = [b for b in ossa if b.split("_")[0] in DITA]
    molle = {b: identita.slerp(basi_clip[0][b].to_quaternion(), 0.1 if b.startswith("thumb") else 0.22) for b in dita}
    for M, basi in zip(pose, basi_clip):
        for b in dita:  # dal polso verso la punta
            p = arm.data.bones[b].parent.name
            eredita = M[p] @ rest[p].inverted() @ rest[b]
            basi[b] = Matrix.Translation(basi[b].to_translation()) @ molle[b].to_matrix().to_4x4()
            M[b] = eredita @ basi[b]


def mani_sopra(arm, ossa, rest, pose, basi_clip, cosce=(0.094, 0.068)):
    """Da seduti le mani dei movimenti finiscono dentro le cosce: si alza il polso e si piega il gomito."""
    punti = ("hand", "middle_01", "middle_03", "index_03", "pinky_03", "thumb_03", "ring_03")
    for l in ("_l", "_r"):
        alza = []
        for M in pose:
            dz = 0.0
            quali = [M[nome + l].to_translation() for nome in punti]
            # le punte delle dita stanno oltre l'ultimo osso
            quali += [M[d + "_03" + l].to_translation() * 2 - M[d + "_02" + l].to_translation()
                      for d in ("index", "middle", "ring", "pinky", "thumb")]
            for P in quali:
                for g in ("_l", "_r"):
                    a, b = M["thigh" + g].to_translation(), M["calf" + g].to_translation()
                    t = min(max((P - a).dot(b - a) / (b - a).length_squared, 0.0), 1.0)
                    c = a + (b - a) * t
                    r = cosce[0] + (cosce[1] - cosce[0]) * t
                    piano = (P.x - c.x) ** 2 + (P.y - c.y) ** 2
                    if piano < r * r:
                        dz = max(dz, c.z + (r * r - piano) ** 0.5 - P.z)
            alza.append(min(dz, 0.2))
        # niente scatti: il massimo dei fotogrammi vicini, poi la media
        n = len(alza)
        largo = [max(alza[max(0, i - 4):i + 5]) for i in range(n)]
        alza = [sum(largo[max(0, i - 4):i + 5]) / len(largo[max(0, i - 4):i + 5]) for i in range(n)]
        su, giu, mano = "upperarm" + l, "lowerarm" + l, "hand" + l
        dita = [b for b in ossa if b.split("_")[0] in DITA and b.endswith(l)]
        for M, basi, dz in zip(pose, basi_clip, alza):
            if dz < 1e-4:
                continue
            S, E, W = (M[x].to_translation() for x in (su, giu, mano))
            meta = W + Vector((0, 0, dz))
            a, b = (E - S).length, (W - E).length
            c = min(max((meta - S).length, abs(a - b) + 1e-4), a + b - 1e-4)
            u = (meta - S).normalized()
            v = ((E - S) - u * (E - S).dot(u)).normalized()
            coseno = (a * a + c * c - b * b) / (2 * a * c)
            gomito = S + (u * coseno + v * max(1 - coseno * coseno, 0.0) ** 0.5) * a
            polso = S + u * c
            R1 = (E - S).rotation_difference(gomito - S).to_matrix()
            R2 = (R1 @ (W - E)).rotation_difference(polso - gomito).to_matrix()
            M[su] = Matrix.Translation(S) @ R1.to_4x4() @ Matrix.Translation(-S) @ M[su]
            M[giu] = Matrix.Translation(gomito) @ (R2 @ R1).to_4x4() @ Matrix.Translation(-E) @ M[giu]
            for x in [mano, *dita]:
                M[x] = Matrix.Translation(polso - W) @ M[x]
            for x in [su, giu, mano, *dita]:
                p = arm.data.bones[x].parent
                basi[x] = (M[p.name] @ rest[p.name].inverted() @ rest[x]).inverted() @ M[x]


def mani_sul_piano(arm, ossa, rest, pose, basi_clip):
    """Al banco entrambe le mani stanno appena sopra il piano, palmo in giù, e si muovono un poco."""
    n = len(pose)
    for l, lato in (("_l", 1.0), ("_r", -1.0)):
        su, giu, mano = "upperarm" + l, "lowerarm" + l, "hand" + l
        dita = [b for b in ossa if b.split("_")[0] in DITA and b.endswith(l)]
        for i, (M, basi) in enumerate(zip(pose, basi_clip)):
            giro_ = 2 * math.pi * i / max(1, n - 1) + (0 if lato > 0 else 2.1)  # le due mani non vanno insieme
            meta = Vector((lato * 0.14 + 0.025 * math.sin(giro_), -MANI_AVANTI - 0.022 * math.cos(giro_),
                           PIANO + 0.042 + 0.018 * max(0.0, math.sin(2 * giro_))))
            S, E, W = (M[x].to_translation() for x in (su, giu, mano))
            a, b = (E - S).length, (W - E).length
            c = min(max((meta - S).length, abs(a - b) + 1e-4), a + b - 1e-4)
            u = (meta - S).normalized()
            fuori = Vector((lato * 0.8, 0.45, -0.35))  # gomito in fuori e un poco indietro
            v = (fuori - u * fuori.dot(u)).normalized()
            coseno = (a * a + c * c - b * b) / (2 * a * c)
            gomito = S + (u * coseno + v * max(1 - coseno * coseno, 0.0) ** 0.5) * a
            polso = S + u * c
            R1 = (E - S).rotation_difference(gomito - S).to_matrix()
            R2 = (R1 @ (W - E)).rotation_difference(polso - gomito).to_matrix()
            # la mano: dita in avanti e appena in giù, pollice verso l'interno
            pos = lambda nome: M[nome + l].to_translation()
            x = (pos("middle_01") - W).normalized()
            y = pos("index_01") - pos("pinky_01")
            y = (y - x * x.dot(y)).normalized()
            x1 = Vector((-lato * 0.10, -1.0, -0.12)).normalized()
            y1 = Vector((-lato, 0.0, 0.0))
            y1 = (y1 - x1 * x1.dot(y1)).normalized()
            H = Matrix((x1, y1, x1.cross(y1))).transposed() @ Matrix((x, y, x.cross(y)))
            M[su] = Matrix.Translation(S) @ R1.to_4x4() @ Matrix.Translation(-S) @ M[su]
            M[giu] = Matrix.Translation(gomito) @ (R2 @ R1).to_4x4() @ Matrix.Translation(-E) @ M[giu]
            for nome in [mano, *dita]:
                M[nome] = Matrix.Translation(polso) @ H.to_4x4() @ Matrix.Translation(-W) @ M[nome]
            for nome in [su, giu, mano, *dita]:
                p = arm.data.bones[nome].parent
                basi[nome] = (M[p.name] @ rest[p.name].inverted() @ rest[nome]).inverted() @ M[nome]


def piedi_fermi(arm, testa):
    """Dove stanno le caviglie da fermi: sotto i fianchi, il sinistro un poco avanti."""
    dove = {}
    for lato, avanti in (("_l", 0.5), ("_r", -0.5)):
        anca, caviglia = arm.data.bones["thigh" + lato].head_local, arm.data.bones["foot" + lato].head_local
        dove[lato] = Vector((anca.x * 1.15, caviglia.y + PASSO_FERMO * avanti, caviglia.z))
    return dove


def ginocchio(anca, caviglia, coscia, gamba):
    """Il ginocchio fra anca e caviglia, piegato in avanti."""
    verso = caviglia - anca
    lontano = min(max(verso.length, abs(coscia - gamba) + 1e-4), coscia + gamba - 1e-5)
    u = verso.normalized()
    avanti = Vector((0, -1, 0))
    v = (avanti - u * avanti.dot(u)).normalized()
    coseno = (coscia ** 2 + lontano ** 2 - gamba ** 2) / (2 * coscia * lontano)
    return anca + u * (coscia * coseno) + v * (coscia * (1 - coseno ** 2) ** 0.5)


def cucire(basi_clip, parte, arriva, quota=0.25):
    """Il primo e l'ultimo quarto del passaggio sfumano nella posa di partenza e in quella di arrivo."""
    liscio = lambda t: t * t * (3 - 2 * t)
    da = basi_clip[0]["pelvis"].to_translation()
    a = basi_clip[-1]["pelvis"].to_translation()
    scarto0, scarto1 = parte["pelvis"][1] - da, arriva["pelvis"][1] - a
    for i, basi in enumerate(basi_clip):
        t = i / (len(basi_clip) - 1)
        for b, M in basi.items():
            if b not in parte:
                continue
            q, dove = M.to_quaternion(), M.to_translation()
            if t < quota:
                q = parte[b][0].slerp(q, liscio(t / quota))
            elif t > 1 - quota:
                q = q.slerp(arriva[b][0], liscio((t - 1 + quota) / quota))
            if b == "pelvis":
                dove += scarto0.lerp(scarto1, liscio(t))
            basi[b] = Matrix.Translation(dove) @ q.to_matrix().to_4x4()


def porta(arm, cartella, quali, femmina=False, braccia=0.0, gambe=0.0, scelte=None, passo=None):
    """Porta le clip sull'armatura. `braccia`: gradi per avvicinare (>0) le braccia ai fianchi nelle pose in piedi.
    Nelle clip da fermi le gambe tornano quasi affiancate: quelle di origine stanno in mezzo affondo."""
    ossa = []

    def visita(b):
        ossa.append(b.name)
        for c in b.children:
            visita(c)

    for b in arm.data.bones:
        if not b.parent:
            visita(b)
    rest = {n: arm.data.bones[n].matrix_local.copy() for n in ossa}
    testa = lambda a, n: a.matrix_world @ a.data.bones[n].head_local
    fatte = []
    prime = {}  # primo fotogramma delle clip da cui nascono i passaggi
    for mio in sorted(dict.fromkeys(quali), key=lambda n: MOVIMENTI[n] is None or n in ESTREMI):  # i passaggi per ultimi
        if MOVIMENTI[mio] is None:
            a, b = ("idle", "crouch-idle") if mio == "crouch-down" else ("crouch-idle", "idle")
            fps = bpy.context.scene.render.fps
            quanti = round(0.3 * fps)
            nuova = bpy.data.actions.new("T_" + mio)
            ad = arm.animation_data or arm.animation_data_create()
            ad.action = nuova
            for f in range(quanti + 1):
                t = f / quanti
                t = t * t * (3 - 2 * t)
                for n, (qa, la) in prime[a].items():
                    qb, lb = prime[b][n]
                    pb = arm.pose.bones[n]
                    pb.rotation_mode = "QUATERNION"
                    pb.rotation_quaternion = qa.slerp(qb, t)
                    pb.keyframe_insert("rotation_quaternion", frame=f)
                    if la is not None:
                        pb.location = la.lerp(lb, t)
                        pb.keyframe_insert("location", frame=f)
            ad.action = None
            fatte.append((mio, nuova))
            continue
        file = (scelte or {}).get(mio) or ("walk-female" if (mio == "walk" and femmina) else MOVIMENTI[mio])
        prima_o, prima_a = set(bpy.data.objects), set(bpy.data.actions)
        bpy.ops.import_scene.gltf(filepath=os.path.join(cartella, file + ".glb"))
        nuovi = [o for o in bpy.data.objects if o not in prima_o]
        src = next(o for o in nuovi if o.type == "ARMATURE")
        for t in list(src.animation_data.nla_tracks):
            src.animation_data.nla_tracks.remove(t)
        bpy.context.view_layer.update()
        low = {b.name.lower(): b.name for b in src.data.bones}
        S = lambda n: low.get(n.lower())

        def telaio(a, h, m, i, p):
            x = (testa(a, m) - testa(a, h)).normalized()
            y = testa(a, i) - testa(a, p)
            y = (y - x * x.dot(y)).normalized()
            return Matrix((x, y, x.cross(y))).transposed()

        A = {}
        for b in ossa:
            A[b] = Matrix.Identity(3)
            if b.startswith("hand"):
                l = b[-2:]
                args = (b, "middle_01" + l, "index_01" + l, "pinky_01" + l)
                A[b] = telaio(src, *map(S, args)) @ telaio(arm, *args).inverted()
                continue
            c = _figlio(b)
            if c is None and b.split("_")[0] in DITA:
                b0 = f"{b[:-4]}{int(b[-3]) - 1:02d}{b[-2:]}"
                A[b] = (testa(arm, b) - testa(arm, b0)).rotation_difference(testa(src, S(b)) - testa(src, S(b0))).to_matrix()
            elif c:
                A[b] = (testa(arm, c) - testa(arm, b)).rotation_difference(testa(src, S(c)) - testa(src, S(b))).to_matrix()
        rs = {b: _rot(src.matrix_world @ src.data.bones[S(b)].matrix_local) for b in ossa if S(b) and b != "Root"}
        ps0, pt0 = testa(src, S("pelvis")), testa(arm, "pelvis")
        scala = pt0.z / ps0.z
        act = next(a for a in bpy.data.actions if a not in prima_a)
        src.animation_data.action = act
        src.animation_data.action_slot = act.slots[0]
        a0, a1 = (int(round(v)) for v in act.frame_range)
        if mio in TAGLIO:
            q0, q1 = TAGLIO[mio]
            a0, a1 = a0 + int((a1 - a0) * q0), a0 + int((a1 - a0) * q1)
        campioni = []
        for f in range(a0, a1 + 1):
            bpy.context.scene.frame_set(f)
            D = {b: _rot(src.matrix_world @ src.pose.bones[S(b)].matrix) @ rs[b].inverted() for b in rs}
            P = src.matrix_world @ src.pose.bones[S("pelvis")].head
            campioni.append((D, pt0 + (P - ps0) * scala))
        if mio.startswith("turn-"):  # si toglie la girata, un poco a ogni fotogramma
            davanti = [D["pelvis"] @ Vector((0, -1, 0)) for D, _ in campioni]
            totale = math.atan2(davanti[-1].x, -davanti[-1].y) - math.atan2(davanti[0].x, -davanti[0].y)
            totale = math.atan2(math.sin(totale), math.cos(totale))
            perno = campioni[0][1].copy()
            for i, (D, p) in enumerate(campioni):
                G = Matrix.Rotation(-totale * i / (len(campioni) - 1), 3, "Z")
                campioni[i] = ({b: G @ R for b, R in D.items()}, perno + G @ (p - perno))
        if mio in SEDUTI:
            media = sum((p for _, p in campioni), Vector()) / len(campioni)
            sposta = Vector((-media.x, BACINO_INDIETRO - media.y, BACINO_ALTO - media.z))
            campioni = [(D, p + sposta) for D, p in campioni]
        def posa(D, pel, piedi=None, chino=0.0):
            M, basi = {}, {}
            for b in ossa:
                p = arm.data.bones[b].parent
                rl = (rest[p.name].inverted() @ rest[b]) if p else rest[b]
                eredita = (M[p.name] @ rl) if p else rl
                dito = b.split("_")[0] in DITA
                if piedi and b.split("_")[0] in ("thigh", "calf", "foot"):
                    lato = b[-2:]
                    qui, meta = eredita.to_translation(), piedi[lato]
                    R = _rot(rest[b])
                    if b.startswith("foot"):  # piatto a terra, punta un poco in fuori
                        R = Matrix.Rotation((1 if lato == "_l" else -1) * np.radians(PUNTE), 3, "Z") @ R
                    else:
                        figlio = _figlio(b)
                        di_qui = (testa(arm, figlio) - testa(arm, b)).normalized()
                        if b.startswith("thigh"):
                            lunghe = [(testa(arm, y + lato) - testa(arm, x + lato)).length
                                      for x, y in (("thigh", "calf"), ("calf", "foot"))]
                            meta = ginocchio(qui, meta, *lunghe)
                        R = di_qui.rotation_difference((meta - qui).normalized()).to_matrix() @ R
                elif piedi and b.startswith("ball"):
                    R = _rot(eredita)  # la punta segue il piede, che sta piatto
                elif b in D and (not dito or mio in DITA_VIVE or True):
                    R = D[b] @ A[b] @ _rot(rest[b])
                    verso = 1 if b.endswith("_l") else -1  # sinistra a +X
                    if piedi and b == "pelvis":  # bacino quasi in piano: storto, una gamba si piega e l'altra si tira
                        lato_ = R @ _rot(rest[b]).inverted() @ Vector((1, 0, 0))
                        R = Matrix.Rotation(0.75 * math.atan2(lato_.z, lato_.x), 3, "Y") @ R
                    if b.startswith("clavicle") and mio not in SEDUTI:  # spalle meno rigide
                        R = R.to_quaternion().slerp(_rot(eredita).to_quaternion(), 0.5).to_matrix()
                    if braccia and mio not in SEDUTI and mio not in ("wave", "cheer", "drink", "talk") and \
                            b.split("_")[0] in ("upperarm", "lowerarm", "hand", *DITA):
                        R = Matrix.Rotation(verso * braccia * np.pi / 180, 3, "Y") @ R
                    if gambe and mio not in SEDUTI and mio not in ("walk", "run") and b.split("_")[0] in ("thigh", "calf"):
                        R = Matrix.Rotation(verso * gambe * np.pi / 180, 3, "Y") @ R  # piedi più vicini, meno posa da manichino
                    if chino and b.split("_")[0] not in ("pelvis", "thigh", "calf", "foot", "ball", "Root"):
                        R = Matrix.Rotation(chino * (0.4 if b.split("_")[0] in ("neck", "head") else 1.0), 3, "X") @ R
                else:
                    R = _rot(eredita)
                pos = eredita.to_translation() if b != "pelvis" else pel
                M[b] = Matrix.Translation(pos) @ R.to_4x4()
                basi[b] = eredita.inverted() @ M[b]
            return M, basi

        basi_clip, piede, pose = [], [], []
        piedi, alza = None, Vector()
        if mio in FERMI:
            piedi = piedi_fermi(arm, testa)
            lunghe = [(testa(arm, b + "_l") - testa(arm, a + "_l")).length for a, b in (("thigh", "calf"), ("calf", "foot"))]
            tesa = (lunghe[0] ** 2 + lunghe[1] ** 2 + 2 * lunghe[0] * lunghe[1] * math.cos(math.radians(GINOCCHIO_FERMO))) ** 0.5
            manca = []
            for D, pel in campioni:
                M = posa(D, pel)[0]
                for lato, meta in piedi.items():
                    anca = M["thigh" + lato].to_translation()
                    manca.append(meta.z + max(tesa ** 2 - (anca.x - meta.x) ** 2 - (anca.y - meta.y) ** 2, 0) ** 0.5 - anca.z)
            alza = Vector((0, 0, sum(manca) / len(manca)))  # uguale in tutti i fotogrammi: il respiro resta
        chino = 0.0
        if mio == "work":  # ci si china quanto basta perché le braccia arrivino al piano
            braccio = (testa(arm, "upperarm_l") - testa(arm, "lowerarm_l")).length + \
                (testa(arm, "lowerarm_l") - testa(arm, "hand_l")).length
            mete = {"upperarm_l": Vector((0.14, -MANI_AVANTI, PIANO + 0.05)),
                    "upperarm_r": Vector((-0.14, -MANI_AVANTI, PIANO + 0.05))}
            while chino < 0.40:
                M = posa(campioni[0][0], campioni[0][1] + alza, piedi, chino)[0]
                if all((M[o].to_translation() - meta).length < braccio * 0.93 for o, meta in mete.items()):
                    break
                chino += 0.02
        for D, pel in campioni:
            M, basi = posa(D, pel + alza, piedi, chino)
            basi_clip.append(basi)
            pose.append(M)
            piede.append(M["foot_l"].to_translation())
        if mio in SEDUTI:
            if mio not in DITA_VIVE:
                dita_a_riposo(arm, ossa, rest, pose, basi_clip)
            mani_sopra(arm, ossa, rest, pose, basi_clip)
        if mio == "work":
            mani_sul_piano(arm, ossa, rest, pose, basi_clip)
        if mio in ESTREMI:
            cucire(basi_clip, *(prime[n] for n in ESTREMI[mio]))
        ritmo = 1.0
        fps = bpy.context.scene.render.fps
        if mio in PASSO:
            corsa = max(p.y for p in piede) - min(p.y for p in piede)  # quanto va indietro il piede a terra
            naturale = corsa / (APPOGGIO[mio] * (len(basi_clip) - 1) / fps)
            ritmo = naturale / (passo or {}).get(mio, PASSO[mio])
        elif mio in DURATA:
            ritmo = DURATA[mio] * fps / (len(basi_clip) - 1)
        if mio in PASSO or mio in DURATA:
            print("  ritmo", mio, "x%.2f" % (1 / ritmo), "durata %.2f s" % ((len(basi_clip) - 1) * ritmo / fps), flush=True)
        nuova = bpy.data.actions.new("T_" + mio)
        ad = arm.animation_data or arm.animation_data_create()
        ad.action = nuova
        prec = {}
        for f, basi in enumerate(basi_clip):
            for b in ossa:
                if b == "Root":
                    continue
                pb = arm.pose.bones[b]
                pb.rotation_mode = "QUATERNION"
                q = basi[b].to_quaternion()
                if b.split("_")[0] in DITA and mio not in DITA_VIVE and mio not in SEDUTI:
                    q = Matrix.Identity(3).to_quaternion().slerp(basi_clip[0][b].to_quaternion(), 0.1 if b.startswith("thumb") else 0.22)  # mano rilassata
                if b in prec:
                    q.make_compatible(prec[b])
                prec[b] = q
                pb.rotation_quaternion = q
                pb.keyframe_insert("rotation_quaternion", frame=f * ritmo)
                if b == "pelvis":
                    pb.location = basi[b].to_translation()
                    pb.keyframe_insert("location", frame=f * ritmo)
                if f == 0 and mio in ("idle", "crouch-idle", "sit"):
                    prime.setdefault(mio, {})[b] = (q.copy(), basi[b].to_translation() if b == "pelvis" else None)
        quanti = (len(basi_clip) - 1) * ritmo
        if mio in BATTITO and quanti > fps:
            istante = round(quanti * BATTITO[mio])
            for lato in "lr":
                pb = arm.pose.bones[f"lid_{lato}"]
                pb.rotation_mode = "QUATERNION"
                riposo = arm.data.bones[f"lid_{lato}"].matrix_local.to_3x3()
                for scarto, gradi in ((-fps, 0), (-2, 0), (0, 34), (1, 34), (4, 0), (fps, 0)):
                    f = min(max(istante + scarto, 0), quanti)
                    R = Matrix.Rotation(np.radians(gradi), 3, "X")
                    pb.rotation_quaternion = (riposo.inverted() @ R @ riposo).to_quaternion()
                    pb.keyframe_insert("rotation_quaternion", frame=f)
        if mio in SGUARDI and quanti > fps:
            for lato in "lr":
                pb = arm.pose.bones[f"eye_{lato}"]
                pb.rotation_mode = "QUATERNION"
                riposo = arm.data.bones[f"eye_{lato}"].matrix_local.to_3x3()
                prima_ = (0, 0)
                chiavi = [(0, prima_)]
                for quando, lato_, su in SGUARDI[mio]:
                    f = round(quanti * quando)
                    chiavi += [(f - 2, prima_), (f, (lato_, su))]
                    prima_ = (lato_, su)
                chiavi.append((quanti, (0, 0)))
                for f, (a, b_) in chiavi:
                    R = Matrix.Rotation(np.radians(a), 3, "Z") @ Matrix.Rotation(np.radians(-b_), 3, "X")
                    pb.rotation_quaternion = (riposo.inverted() @ R @ riposo).to_quaternion()
                    pb.keyframe_insert("rotation_quaternion", frame=min(max(f, 0), quanti))
        ad.action = None
        fatte.append((mio, nuova))
        for o in nuovi:
            bpy.data.objects.remove(o)
        for a in [a for a in bpy.data.actions if a not in prima_a and a != nuova and not a.name.startswith("T_")]:
            bpy.data.actions.remove(a)
    for mio, az in fatte:
        az.name = mio
        t = arm.animation_data.nla_tracks.new()
        t.name = mio
        s = t.strips.new(mio, 0, az)
        s.name = mio
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    return [n for n, _ in fatte]
