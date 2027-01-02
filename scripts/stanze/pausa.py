"""Area pausa: modella, arreda, cuoce la luce, esporta.

python3 pausa.py -- <uscita> [conta|prova|bozza|finale]   (con il modulo bpy, oppure blender -b -P)
conta: solo i triangoli. prova: foto dal Blender. bozza: luce veloce. finale: luce pulita.

Coordinate degli arredi: quelle della stanza nel gioco (x est, z sud, h altezza, origine al centro del
pavimento), le stesse di src/content/rooms/garage-break.ts. Le scritte non stanno qui: le mette il gioco.
"""
import json
import math
import random
import sys
from pathlib import Path

import bpy  # va importato prima di bmesh e mathutils
import bmesh
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
from officina import *  # noqa: E402,F403

USCITA, MODO = sys.argv[sys.argv.index("--") + 1 :]
USCITA = Path(USCITA)
USCITA.mkdir(parents=True, exist_ok=True)
LATO, CAMPIONI = {"conta": (0, 1), "prova": (0, 48), "bozza": (1024, 64), "finale": (2048, 96)}[MODO]
ESPOSIZIONE = 1.4  # la sala di ritrovo è più chiara di quanto dicano le lampade
bpy.ops.wm.read_factory_settings(use_empty=True)
cicli(CAMPIONI)

# Caldi ma non arancioni: legno, crema, antracite, petrolio; lime e ciano solo come accenti.
T = {
    "legno": "#9C6B45", "legno_chiaro": "#C29A6C", "legno_scuro": "#5E4030",
    "antracite": "#2A2F38", "nero": "#15181E", "acciaio": "#8B94A3", "cromo": "#C7CDD8",
    "crema": "#E9E2D2", "pietra": "#BFB8AC", "petrolio": "#24606A", "petrolio_chiaro": "#3A828C",
    "blu": "#2D4A78", "senape": "#C99A2E", "mattone": "#9A4A3A", "salvia": "#7E9471",
    "lime": "#A8E034", "ciano": "#4FD8F0", "rosso": "#C6453A", "viola": "#7A5AA6", "rosa": "#D9768A",
    "foglia": "#3F7D4C", "foglia_chiara": "#62A25C", "terra": "#4A3426", "coccio": "#A7604A",
}
caso = random.Random(31)
k = Cantiere("stanza")
luci = Cantiere("luci")

# Pianta: le stesse misure stanno in src/content/rooms/garage-break.ts.
X, Z, ALTO = 5.1, 6.1, 3.9
PORTA_Z, PORTA, PORTA_ALTA = 3.0, 2.2, 2.9
DAVANZALE, ARCHITRAVE = 1.02, 3.05
FINESTRE = {"sud": [(-2.5, 2.2), (2.5, 2.2)], "est": [(3.9, 1.9)]}  # centro (x a sud, z a est), larghezza
TAVOLI = [(0.2, 0.7), (-2.4, -2.1)]
DIVANO = (2.6, 5.35)
TAVOLINO = (2.6, 3.95)
BALILLA = (2.9, 0.95)


# ------------------------------------------------------------------ pezzi
def _dove(superficie):
    return (luci, "paint") if superficie == "glow" else (k, superficie)


def _tinta(tinta):
    return T.get(tinta, tinta)


def giri_per(r, lati):
    """Quanti lati servono a un tondo di questo raggio: i pezzi piccoli ne chiedono pochi."""
    for fino, quanti in ((0.012, 4), (0.03, 6), (0.07, 8), (0.16, 10), (0.4, 14)):
        if r < fino:
            return min(lati, quanti)
    return min(lati, 24)


def box(superficie, tinta, x, z, h, sx, sz, sh, smusso=0.012, giro=0.0, segmenti=2, incl=(0, 0), **come):
    c, tipo = _dove(superficie)
    # Lo smusso si vede sugli spigoli larghi: sulle parti sottili o minute costa e basta.
    if min(sx, sz, sh) < 0.035 or max(sx, sz, sh) < 0.14 or smusso < 0.008:
        smusso = 0
    segmenti = 1 if smusso < 0.05 else min(segmenti, 2)
    c.scatola((x, h, z), (sx, sh, sz), _tinta(tinta), tipo, r=smusso, giri=segmenti, ry=giro, rx=incl[0],
              rz=-incl[1], **come)


def cil(superficie, tinta, x, z, h, r, alto, lati=16, r2=None, rot=(0, 0, 0), liscio=False):
    """`liscio`: un tondo che si guarda da vicino tiene tutti i lati chiesti."""
    c, tipo = _dove(superficie)
    lati = lati if liscio else giri_per(max(r, r2 or 0), lati)
    c.cilindro((x, h, z), r, r if r2 is None else r2, alto, _tinta(tinta), tipo, lati=lati,
               r=0.003 if r > 0.12 else 0, rx=rot[0], rz=-rot[1], ry=rot[2])


def palla(superficie, tinta, x, z, h, r, scala=(1, 1, 1), lati=12, anelli=8, rot=(0, 0, 0)):
    c, tipo = _dove(superficie)
    grande = r * max(scala)
    lati = min(lati, 6 if grande < 0.04 else 8 if grande < 0.1 else 10)
    anelli = min(anelli, 4 if grande < 0.04 else 5 if grande < 0.1 else 7)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=lati, v_segments=anelli, radius=r)
    bmesh.ops.scale(bm, vec=scala, verts=bm.verts)
    if any(rot):
        bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(rot[2], 3, "Z") @ Matrix.Rotation(rot[1], 3, "Y")
                         @ Matrix.Rotation(rot[0], 3, "X"))
    c._unisci(bm, _tinta(tinta), tipo, (x, h, z))


def anello(superficie, tinta, x, z, h, r, spessore, rot=(0, 0, 0), lati=20, sezione=4, liscio=False):
    c, tipo = _dove(superficie)
    # Un bordo deve avere i lati del disco che cinge, o si vede strappato: `liscio` li tiene tutti.
    lati = lati if liscio else min(lati, 8 if r < 0.06 else 14 if r < 0.2 else 20 if r < 0.6 else 32)
    sezione = 3 if spessore < 0.015 else sezione
    bm = bmesh.new()
    giri = [
        [bm.verts.new(((r + spessore * math.cos(b)) * math.cos(a), (r + spessore * math.cos(b)) * math.sin(a),
                       spessore * math.sin(b))) for b in (j / sezione * math.tau for j in range(sezione))]
        for a in (i / lati * math.tau for i in range(lati))
    ]
    for i in range(lati):
        for j in range(sezione):
            a, b = giri[i], giri[(i + 1) % lati]
            bm.faces.new((a[j], b[j], b[(j + 1) % sezione], a[(j + 1) % sezione]))
    c._unisci(bm, _tinta(tinta), tipo, (x, h, z), rx=rot[0], rz=-rot[1], ry=rot[2])


def barra(superficie, tinta, a, b, r, lati=8):
    """Tondino fra due punti (x, z, h) della stanza."""
    c, tipo = _dove(superficie)
    c.tubo([(a[0], a[2], a[1]), (b[0], b[2], b[1])], r, _tinta(tinta), tipo, lati=giri_per(r, lati))


def busto(tinta, x, z, h, giro, anelli, lati=12):
    """Solido per anelli ellittici (quota, raggio x, raggio y): il corpo di una giacca."""
    bm = bmesh.new()
    cerchi = [[bm.verts.new((rx * math.cos(a), ry * math.sin(a), su)) for a in (i / lati * math.tau for i in range(lati))]
              for su, rx, ry in anelli]
    for a, b in zip(cerchi, cerchi[1:]):
        for i in range(lati):
            bm.faces.new((a[i], b[i], b[(i + 1) % lati], a[(i + 1) % lati]))
    bm.faces.new(cerchi[0])
    bm.faces.new(cerchi[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    k._unisci(bm, _tinta(tinta), "fabric", (x, h, z), ry=giro)


def tazza(x, z, h, tinta):
    cil("paint", tinta, x, z, h + 0.05, 0.042, 0.1, 20, 0.036, liscio=True)
    cil("paint", "nero", x, z, h + 0.101, 0.033, 0.004, 20, liscio=True)
    anello("paint", tinta, x + 0.048, z, h + 0.052, 0.026, 0.008, (math.pi / 2, 0, 0), 12, liscio=True)


def cornetto(x, z, h, giro):
    """Una mezzaluna che si assottiglia alle punte, con le pieghe della sfoglia."""
    passi, lati = 14, 10
    bm = bmesh.new()
    cerchi = []
    for i in range(passi + 1):
        t = i / passi * 2 - 1  # da una punta all'altra
        a = t * 1.15
        grosso = 0.027 * (1 - 0.78 * abs(t) ** 1.6) * (1 + 0.13 * math.cos(t * 17))
        centro = Vector((math.sin(a) * 0.065, (math.cos(a) - 0.7) * 0.065, grosso * 0.8))
        fuori = Vector((math.sin(a), math.cos(a), 0))
        cerchi.append([bm.verts.new(centro + fuori * (math.cos(b) * grosso) + Vector((0, 0, math.sin(b) * grosso * 0.8)))
                       for b in (j / lati * math.tau for j in range(lati))])
    for a, b in zip(cerchi, cerchi[1:]):
        for j in range(lati):
            bm.faces.new((a[j], b[j], b[(j + 1) % lati], a[(j + 1) % lati]))
    bm.faces.new(cerchi[0])
    bm.faces.new(cerchi[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    k._unisci(bm, _tinta("#C9822F"), "paint", (x, h, z), ry=giro)


# ------------------------------------------------------------------ distributori
def distributore(x, z, bevande):
    w, d, alto = 1.3, 0.8, 2.0
    fronte = z + d / 2
    guscio = "petrolio" if bevande else "antracite"
    # Guscio a cassa aperta: fianchi, cielo, base, schiena.
    for lato in (-1, 1):
        box("paint", guscio, x + lato * (w / 2 - 0.035), z, alto / 2, 0.07, d, alto, 0.025)
    box("paint", guscio, x, z, alto - 0.14, w - 0.1, d, 0.28, 0.025)
    box("paint", guscio, x, z, 0.24, w - 0.1, d, 0.48, 0.025)
    box("paint", "nero", x, z - d / 2 + 0.05, 1.1, w - 0.1, 0.05, 1.32, 0)
    # Colonna dei comandi a destra, vetrina a sinistra.
    cx = x - 0.16
    box("paint", guscio, x + w / 2 - 0.19, fronte - 0.06, 1.1, 0.3, 0.12, 1.26, 0.02)
    box("glow", "ciano" if bevande else "lime", x + w / 2 - 0.19, fronte + 0.003, 1.5, 0.2, 0.008, 0.09, 0)
    for riga in range(4):
        for col in range(3):
            box("metal", "cromo", x + w / 2 - 0.26 + col * 0.07, fronte + 0.004, 1.33 - riga * 0.065,
                0.045, 0.012, 0.04, 0.006)
    box("metal", "acciaio", x + w / 2 - 0.19, fronte + 0.004, 0.99, 0.12, 0.012, 0.16, 0.008)
    box("paint", "nero", x + w / 2 - 0.19, fronte + 0.012, 1.01, 0.012, 0.006, 0.08, 0)
    # Cornice della vetrina e luce interna.
    for dx in (-0.415, 0.415):
        box("metal", "cromo", cx + dx, fronte - 0.015, 1.11, 0.03, 0.03, 1.3, 0.008)
    for h in (0.47, 1.75):
        box("metal", "cromo", cx, fronte - 0.015, h, 0.86, 0.03, 0.03, 0.008)
    box("glow", "#DCF4FF", cx, fronte - 0.08, 1.71, 0.76, 0.05, 0.02, 0)
    tinte = ["rosso", "senape", "lime", "ciano", "viola", "rosa", "salvia", "crema"]
    for ripiano in range(4):
        h = 0.55 + ripiano * 0.3
        box("metal", "acciaio", cx, z + 0.08, h, 0.8, d - 0.32, 0.014, 0)
        box("paint", "crema", cx, fronte - 0.1, h - 0.028, 0.8, 0.012, 0.035, 0)
        n = 6 if bevande else 4
        for i in range(n):
            px = cx - 0.33 + i * (0.66 / (n - 1))
            t = tinte[(ripiano * 3 + i + (0 if bevande else 2)) % len(tinte)]
            for fondo in (0, 1):  # due file, quella dietro si intravede
                pz = fronte - 0.17 - fondo * 0.16
                if bevande and ripiano < 2:  # bottiglie
                    cil("paint", t, px, pz, h + 0.09, 0.038, 0.16, 8)
                    cil("paint", t, px, pz, h + 0.19, 0.038, 0.04, 8, 0.017)
                    cil("paint", "crema", px, pz, h + 0.09, 0.039, 0.05, 8)
                    cil("paint", "nero", px, pz, h + 0.22, 0.018, 0.018, 8)
                elif bevande:  # lattine
                    cil("metal", t, px, pz, h + 0.072, 0.04, 0.125, 8)
                    cil("metal", "cromo", px, pz, h + 0.138, 0.034, 0.008, 8)
                else:  # buste e barrette nella spirale
                    alto = 0.085 - 0.012 * (ripiano % 2)
                    palla("paint", t, px, pz, h + 0.03 + alto, alto, (0.72, 0.36, 1.0), 10, 7,
                          (0, 0, caso.uniform(-0.12, 0.12)))
                    for dy in (-1, 1):  # le saldature del sacchetto
                        box("paint", t, px, pz, h + 0.03 + alto + dy * alto, 0.085, 0.008, 0.016, 0)
                    box("paint", "crema", px, pz + alto * 0.36, h + 0.03 + alto, 0.06, 0.004, 0.045, 0)
                    anello("metal", "cromo", px, pz, h + 0.045, 0.04, 0.004, (math.pi / 2, 0, 0), 10, 3)
    # Sportello di ritiro e zoccolo.
    box("paint", "nero", cx, fronte + 0.004, 0.3, 0.62, 0.012, 0.16, 0.01)
    box("metal", "acciaio", cx, fronte + 0.012, 0.375, 0.6, 0.02, 0.02, 0.004)
    box("paint", "nero", x, z, 0.03, w - 0.06, d - 0.06, 0.06, 0)
    luce((cx, 1.15, fronte + 0.06), (0.7, 1.1), 7, "#DDF6FF" if bevande else "#F2FFD8", (0, -0.45, 1))


# ------------------------------------------------------------------ bancone del caffè
def bancone():
    x, z, w, d = 4.55, -2.2, 0.8, 2.8
    ovest = x - w / 2
    box("paint", "antracite", x + 0.02, z, 0.47, w - 0.06, d, 0.92, 0.01)
    for i in range(18):  # doghe sul fronte
        box("wood", "legno" if i % 3 else "legno_chiaro", ovest + 0.012, z - d / 2 + 0.08 + i * 0.155, 0.5,
            0.03, 0.12, 0.82, 0.01)
    box("glow", "ciano", ovest + 0.03, z, 0.93, 0.012, d - 0.1, 0.018, 0)  # striscia sotto il piano
    box("stone", "pietra", x - 0.04, z, 0.975, w + 0.14, d + 0.1, 0.055, 0.012)
    box("metal", "nero", ovest - 0.07, z, 0.14, 0.025, d - 0.2, 0.025, 0.008)  # poggiapiedi
    for dz in (-1.2, 0, 1.2):
        barra("metal", "nero", (ovest - 0.07, z + dz, 0.14), (ovest + 0.01, z + dz, 0.14), 0.012)
    top = 1.005
    # Macchina del caffè: corpo cromato, due beccucci, manometro, tazzine sopra.
    mz = z - 0.85
    box("metal", "cromo", x + 0.06, mz, top + 0.21, 0.42, 0.6, 0.3, 0.05)
    box("metal", "nero", x + 0.06, mz, top + 0.035, 0.46, 0.64, 0.07, 0.012)
    box("metal", "petrolio_chiaro", x - 0.16, mz, top + 0.27, 0.03, 0.56, 0.14, 0.012)
    for dz in (-0.16, 0.16):
        cil("metal", "nero", x - 0.19, mz + dz, top + 0.15, 0.045, 0.05)
        barra("metal", "nero", (x - 0.21, mz + dz, top + 0.14), (x - 0.34, mz + dz, top + 0.13), 0.016)
        tazza(x - 0.17, mz + dz, top + 0.07, "crema")
        for i in range(2):
            cil("paint", "crema", x + 0.04 + i * 0.13, mz + dz, top + 0.39, 0.035, 0.06, 12, 0.042)
    cil("metal", "cromo", x - 0.185, mz, top + 0.29, 0.038, 0.02, 16, rot=(0, math.pi / 2, 0))
    cil("paint", "crema", x - 0.197, mz, top + 0.29, 0.028, 0.004, 16, rot=(0, math.pi / 2, 0))
    box("glow", "lime", x - 0.182, mz + 0.24, top + 0.27, 0.006, 0.02, 0.02, 0)
    # Macinacaffè.
    box("metal", "nero", x + 0.05, z - 0.36, top + 0.12, 0.2, 0.18, 0.24, 0.04)
    cil("paint", "legno_scuro", x + 0.05, z - 0.36, top + 0.32, 0.055, 0.16, 16, 0.085)
    cil("metal", "cromo", x + 0.05, z - 0.36, top + 0.41, 0.09, 0.02)
    # Vassoio di cornetti sotto la campana (solo il bordo, il vetro lo mette il gioco).
    cz = z + 0.55
    cil("wood", "legno_chiaro", x - 0.03, cz, top + 0.015, 0.25, 0.028, 36, liscio=True)
    anello("metal", "cromo", x - 0.03, cz, top + 0.031, 0.242, 0.008, lati=36, liscio=True)
    for i in range(5):
        a = i * 1.257
        cornetto(x - 0.03 + math.cos(a) * 0.13, cz + math.sin(a) * 0.13, top + 0.029, a + 1.57)
    # Bollitore, barattoli, pila di tovaglioli.
    cil("metal", "cromo", x + 0.1, z + 1.05, top + 0.1, 0.09, 0.19, 24, 0.07, liscio=True)
    cil("paint", "nero", x + 0.1, z + 1.05, top + 0.21, 0.035, 0.03)
    anello("paint", "nero", x + 0.2, z + 1.05, top + 0.12, 0.055, 0.012, (math.pi / 2, 0, 0), 16)
    for i, (dz, t) in enumerate(((0.88, "salvia"), (1.28, "mattone"))):
        cil("paint", t, x + 0.2, z + dz - 0.1 * i, top + 0.08, 0.06, 0.15, 24, liscio=True)
        cil("wood", "legno", x + 0.2, z + dz - 0.1 * i, top + 0.165, 0.062, 0.02, 24, liscio=True)
    for i, t in enumerate(("rosso", "petrolio_chiaro", "senape")):
        tazza(x - 0.16, z - 0.12 + i * 0.13, top, t)
    # Mensole sul muro est, con tazze e barattoli.
    for h in (1.62, 1.98):
        box("wood", "legno_scuro", X - 0.13, z, h, 0.22, 2.3, 0.04, 0.008)
        for dz in (-1.0, 1.0):
            box("metal", "nero", X - 0.1, z + dz, h - 0.07, 0.16, 0.02, 0.1, 0)
    for i, t in enumerate(("crema", "petrolio_chiaro", "senape", "crema", "rosso", "salvia", "blu", "crema")):
        tazza(X - 0.13, z - 1.0 + i * 0.2 + (0.1 if i > 4 else 0), 1.64, t)
    for i, (t, alto) in enumerate((("crema", 0.2), ("mattone", 0.16), ("salvia", 0.23), ("pietra", 0.14))):
        cil("paint", t, X - 0.13, z - 0.8 + i * 0.3, 2.0 + alto / 2, 0.065, alto, 20, liscio=True)
        cil("wood", "legno", X - 0.13, z - 0.8 + i * 0.3, 2.01 + alto, 0.068, 0.02, 20, liscio=True)
    for i in range(7):  # libri di ricette e manuali
        box("paint", ["petrolio", "mattone", "crema", "blu", "senape"][i % 5], X - 0.13,
            z + 0.55 + i * 0.055, 2.12 + (i % 3) * 0.01, 0.17, 0.045, 0.22 + (i % 3) * 0.02, 0.004)


def sgabello(x, z):
    cil("wood", "legno", x, z, 0.73, 0.19, 0.05, 24, liscio=True)
    cil("fabric", "petrolio", x, z, 0.765, 0.165, 0.035, 24, 0.14, liscio=True)
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        barra("metal", "nero", (x + math.cos(a) * 0.1, z + math.sin(a) * 0.1, 0.71),
              (x + math.cos(a) * 0.21, z + math.sin(a) * 0.21, 0.01), 0.016)
    anello("metal", "cromo", x, z, 0.26, 0.17, 0.012, lati=28)


# ------------------------------------------------------------------ tavolini e sedie
def tavolino(x, z):
    cil("wood", "legno_chiaro", x, z, 0.74, 0.55, 0.045, 40, liscio=True)
    anello("wood", "legno", x, z, 0.74, 0.55, 0.022, lati=40, sezione=6, liscio=True)
    cil("metal", "nero", x, z, 0.38, 0.045, 0.68, 14)
    cil("metal", "nero", x, z, 0.02, 0.31, 0.035, 32, 0.29, liscio=True)
    cil("metal", "nero", x, z, 0.07, 0.09, 0.07, 14, 0.05)
    cil("metal", "nero", x, z, 0.71, 0.14, 0.02, 14)


def sedia(x, z, verso, tinta):
    """`verso`: +1 se lo schienale sta a est, -1 a ovest."""
    box("fabric", tinta, x, z, 0.455, 0.42, 0.44, 0.06, 0.028)
    box("wood", "legno", x, z, 0.415, 0.44, 0.46, 0.028, 0.01)
    for dx in (-1, 1):
        for dz in (-1, 1):
            barra("wood", "legno", (x + dx * 0.16, z + dz * 0.17, 0.41),
                  (x + dx * 0.2, z + dz * 0.21, 0.0), 0.02)
    for dz in (-0.17, 0.17):
        barra("wood", "legno", (x + verso * 0.19, z + dz, 0.42), (x + verso * 0.25, z + dz, 0.82), 0.018)
    # Schienale curvo: tre doghe disposte ad arco.
    for dz, arretra, giro in ((-0.13, 0.0, 0.22), (0.0, 0.018, 0.0), (0.13, 0.0, -0.22)):
        box("fabric", tinta, x + verso * (0.235 + arretra), z + dz, 0.74, 0.035, 0.15, 0.17, 0.016,
            giro * verso)


def seduta(x, z, tinta):
    """Sgabello basso, da tavolo."""
    cil("wood", "legno", x, z, 0.46, 0.22, 0.035, 24, liscio=True)
    cil("fabric", tinta, x, z, 0.495, 0.2, 0.04, 24, 0.17, liscio=True)
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        barra("wood", "legno", (x + math.cos(a) * 0.12, z + math.sin(a) * 0.12, 0.45),
              (x + math.cos(a) * 0.21, z + math.sin(a) * 0.21, 0.0), 0.022)


def sul_primo_tavolo(x, z):
    """Due tazze, un portatile senza marchio con il codice a metà, il cavo."""
    tazza(x - 0.3, z + 0.12, 0.765, "crema")
    tazza(x + 0.32, z - 0.14, 0.765, "petrolio_chiaro")
    box("metal", "acciaio", x + 0.02, z + 0.14, 0.773, 0.34, 0.23, 0.014, 0.008, 0.25)
    box("metal", "acciaio", x + 0.05, z + 0.02, 0.885, 0.34, 0.012, 0.22, 0.006, 0.25, incl=(0.28, 0))
    box("glow", "#1C3B52", x + 0.048, z + 0.029, 0.885, 0.3, 0.004, 0.19, 0, 0.25, incl=(0.28, 0))
    for i in range(5):
        box("glow", ["ciano", "lime", "crema"][i % 3], x - 0.03 + (i % 3) * 0.015, z + 0.036 - i * 0.001,
            0.945 - i * 0.03, 0.1 + (i * 37 % 7) * 0.012, 0.003, 0.008, 0, 0.25, incl=(0.28, 0))
    # Cavo del caricatore: un filo intero, dal portatile al bordo del tavolo e giù.
    punti = [(x + 0.19 + t * 0.33, 0.768, z + 0.16 + math.sin(t * 6) * 0.05) for t in (i / 24 for i in range(25))]
    punti += [(x + 0.548, 0.75, z + 0.142), (x + 0.565, 0.68, z + 0.143), (x + 0.565, 0.45, z + 0.15)]
    k.tubo(punti, 0.006, _tinta("nero"), "paint", lati=6)


def sul_secondo_tavolo(x, z):
    """Una partita lasciata a metà: scacchiera, pedine, dado, carte."""
    box("wood", "legno_scuro", x, z, 0.775, 0.46, 0.46, 0.022, 0.006, 0.18)
    g = Matrix.Rotation(0.18, 2)
    for i in range(8):
        for j in range(8):
            if (i + j) % 2:
                continue
            p = g @ Vector(((i - 3.5) * 0.05, (j - 3.5) * 0.05))
            box("paint", "crema", x + p.x, z - p.y, 0.787, 0.049, 0.049, 0.003, 0, 0.18)
    for i, j, t in ((0, 1, "petrolio"), (1, 3, "petrolio"), (2, 0, "petrolio"), (3, 4, "petrolio"),
                    (4, 3, "mattone"), (5, 6, "mattone"), (6, 5, "mattone"), (7, 2, "mattone")):
        p = g @ Vector(((i - 3.5) * 0.05, (j - 3.5) * 0.05))
        cil("paint", t, x + p.x, z - p.y, 0.801, 0.019, 0.024, 14)
    for k, t in enumerate(("petrolio", "petrolio", "mattone")):  # pedine mangiate
        cil("paint", t, x + 0.3 + (k % 2) * 0.03, z + 0.08 + k * 0.045, 0.776, 0.019, 0.024, 14)
    box("paint", "crema", x - 0.31, z - 0.1, 0.787, 0.045, 0.045, 0.045, 0.008, 0.6)
    for k in range(4):
        box("paint", "crema", x - 0.3 + k * 0.022, z + 0.17 + k * 0.012, 0.764 + k * 0.002, 0.075, 0.11,
            0.002, 0, 0.5 - k * 0.2)
    tazza(x - 0.18, z - 0.3, 0.765, "senape")


def giacca(x, z, h, tinta, giro=0.0):
    """Giacca appoggiata a uno schienale o appesa: spalle, busto che scende, maniche."""
    c, s = math.cos(giro), math.sin(giro)
    lato = lambda a, avanti=0.0: (x + c * a + s * avanti, z - s * a + c * avanti)
    busto(tinta, x, z, h, giro, [(0.02, 0.2, 0.04), (-0.04, 0.23, 0.055), (-0.3, 0.19, 0.05), (-0.52, 0.21, 0.042)])
    for a in (-1, 1):
        x0, z0 = lato(a * 0.2)
        x1, z1 = lato(a * 0.25, 0.03)
        barra("fabric", tinta, (x0, z0, h - 0.04), (x1, z1, h - 0.44), 0.045)
    anello("fabric", tinta, x, z, h + 0.02, 0.07, 0.025, lati=16)


# ------------------------------------------------------------------ divano e tavolino basso
def divano():
    (x, z), w, d = DIVANO, 2.8, 0.9
    box("fabric", "petrolio", x, z + 0.02, 0.23, w - 0.1, d - 0.04, 0.22, 0.07, segmenti=3)
    box("fabric", "petrolio", x, z + d / 2 - 0.1, 0.6, w - 0.1, 0.2, 0.56, 0.09, segmenti=3, incl=(-0.09, 0))
    for lato in (-1, 1):
        box("fabric", "petrolio", x + lato * (w / 2 - 0.12), z, 0.4, 0.24, d, 0.42, 0.11, segmenti=3)
        box("fabric", "petrolio_chiaro", x + lato * 0.58, z - 0.07, 0.42, 1.13, 0.7, 0.17, 0.07, segmenti=3)
        box("fabric", "petrolio_chiaro", x + lato * 0.58, z + 0.2, 0.68, 1.1, 0.2, 0.38, 0.09, segmenti=3,
            incl=(-0.16, 0))
    for dx in (-1.25, 1.25):
        for dz in (-0.34, 0.34):
            cil("wood", "legno_scuro", x + dx, z + dz, 0.06, 0.035, 0.12, 10, 0.025)
    # Cuscini buttati e una coperta sul bracciolo.
    box("fabric", "senape", x - 1.0, z + 0.04, 0.68, 0.4, 0.13, 0.36, 0.06, 0.35, 3, incl=(-0.25, 0.1))
    box("fabric", "crema", x + 1.02, z + 0.08, 0.66, 0.36, 0.12, 0.32, 0.055, -0.3, 3, incl=(-0.3, -0.08))
    box("fabric", "mattone", x + w / 2 - 0.12, z - 0.05, 0.625, 0.3, 0.55, 0.05, 0.022)
    box("fabric", "mattone", x + w / 2 + 0.012, z - 0.05, 0.47, 0.035, 0.52, 0.3, 0.014)
    for i in range(5):
        box("fabric", "crema", x + w / 2 + 0.031, z - 0.24 + i * 0.095, 0.34, 0.008, 0.03, 0.05, 0)


def tavolo_basso():
    (x, z), r = TAVOLINO, 0.45
    cil("wood", "legno", x, z, 0.37, r, 0.05, 36, liscio=True)
    anello("wood", "legno_scuro", x, z, 0.37, r, 0.022, lati=36, sezione=6, liscio=True)
    for i in range(3):
        a = i * 2.094 + 0.5
        barra("wood", "legno_scuro", (x + math.cos(a) * 0.2, z + math.sin(a) * 0.2, 0.35),
              (x + math.cos(a) * 0.34, z + math.sin(a) * 0.34, 0.0), 0.028)
    for i, t in enumerate(("blu", "crema", "rosa")):  # riviste
        box("paint", t, x + 0.08, z - 0.05, 0.401 + i * 0.008, 0.21, 0.28, 0.008, 0.002, 0.2 + i * 0.25)
    tazza(x - 0.2, z + 0.12, 0.395, "rosso")
    cil("paint", "crema", x - 0.14, z - 0.2, 0.405, 0.11, 0.012, 24, liscio=True)  # piattino con biscotti
    for i in range(3):
        cil("paint", "#C8904C", x - 0.17 + i * 0.035, z - 0.2 + (i % 2) * 0.03, 0.418 + i * 0.006, 0.034, 0.012, 12)


# ------------------------------------------------------------------ pareti, piante, lampade
def pianta(x, z, alta):
    cil("stone", "coccio" if alta else "pietra", x, z, 0.24, 0.2, 0.46, 24, 0.28)
    anello("stone", "coccio" if alta else "pietra", x, z, 0.47, 0.28, 0.022, lati=24)
    cil("bark", "terra", x, z, 0.455, 0.265, 0.02, 24)
    for i in range(18 if alta else 12):
        a = i * 2.39996
        su = 0.55 + (i / 18) * (1.05 if alta else 0.45) + caso.uniform(-0.05, 0.05)
        fuori = 0.12 + 0.2 * math.sin(math.pi * min(1, i / 14)) + caso.uniform(-0.03, 0.05)
        punta = (x + math.cos(a) * fuori, z + math.sin(a) * fuori, su)
        barra("bark", "foglia", (x + math.cos(a) * 0.04, z + math.sin(a) * 0.04, 0.45), punta, 0.008, 5)
        palla("grass", "foglia" if i % 3 else "foglia_chiara",
              punta[0] + math.cos(a) * 0.08, punta[1] + math.sin(a) * 0.08, su, 0.13, (1.0, 0.62, 0.1), 8, 4,
              rot=(caso.uniform(-0.3, 0.3), caso.uniform(0.25, 0.6), -a))


def lampada(x, z, tinta="crema"):
    """Piccola e alta: non deve coprire la vista di chi cammina."""
    barra("metal", "nero", (x, z, ALTO), (x, z, 3.16), 0.006, 6)
    cil("paint", tinta, x, z, 3.08, 0.2, 0.15, 24, 0.06)
    cil("metal", "cromo", x, z, 3.17, 0.035, 0.035)
    cil("glow", "#FFF0D4", x, z, 3.0, 0.16, 0.008, 24)
    luce((x, 2.95, z), (0.3, 0.3), 14, "#FFC98C").data.spread = math.radians(80)


def attaccapanni():
    """Parete ovest, lato nord: mensola con ganci, due giacche, uno zaino, uno skateboard."""
    x = -X + 0.07
    box("wood", "legno", x, -3.0, 1.72, 0.06, 1.5, 0.12, 0.01)
    for i in range(5):
        dz = -3.6 + i * 0.3
        barra("metal", "nero", (x + 0.03, dz, 1.71), (x + 0.11, dz, 1.74), 0.012)
    giacca(x + 0.11, -3.45, 1.66, "blu", math.pi / 2)
    giacca(x + 0.11, -2.72, 1.66, "senape", math.pi / 2)
    box("fabric", "mattone", x + 0.11, -3.08, 1.36, 0.17, 0.3, 0.42, 0.07, segmenti=3)
    box("fabric", "antracite", x + 0.2, -3.08, 1.29, 0.04, 0.2, 0.18, 0.018)
    barra("fabric", "antracite", (x + 0.07, -3.08, 1.72), (x + 0.11, -3.08, 1.55), 0.014)
    # Panchetta con le scarpe.
    box("wood", "legno_chiaro", x + 0.13, -3.0, 0.4, 0.34, 1.4, 0.05, 0.012)
    for dz in (-3.6, -2.4):
        box("metal", "nero", x + 0.13, dz, 0.19, 0.3, 0.04, 0.38, 0.006)
    for dz, t in ((-3.35, "crema"), (-3.2, "crema"), (-2.75, "antracite"), (-2.6, "antracite")):
        box("fabric", t, x + 0.15, dz, 0.055, 0.24, 0.1, 0.09, 0.035, caso.uniform(-0.2, 0.2), 3)
    # Skateboard appoggiato al muro.
    box("wood", "petrolio_chiaro", x + 0.12, -2.05, 0.4, 0.022, 0.2, 0.78, 0.01, incl=(0, -0.2))
    for h in (0.16, 0.62):
        for dz in (-0.08, 0.08):
            cil("paint", "lime", x + 0.19 - h * 0.2, -2.05 + dz, h, 0.028, 0.03, 12, rot=(math.pi / 2, 0, 0))


def quadri():
    """Bacheca con foglietti e due stampe astratte: niente scritte, quelle stanno nel gioco."""
    n = -Z + 0.03
    box("wood", "legno", 2.9, n, 1.65, 1.5, 0.04, 1.0, 0.01)
    box("fabric", "#B98F5E", 2.9, n + 0.022, 1.65, 1.38, 0.008, 0.88, 0)
    for i in range(11):
        box("paint", ["crema", "lime", "ciano", "rosa", "senape"][i % 5], 2.35 + (i % 4) * 0.36 + caso.uniform(-0.05, 0.05),
            n + 0.031, 1.93 - (i // 4) * 0.29 + caso.uniform(-0.04, 0.04), 0.17, 0.004,
            0.17 if i % 3 else 0.22, 0, 0, incl=(0, caso.uniform(-0.12, 0.12)))
    for x, t1, t2 in ((-3.4, "petrolio", "senape"), (-2.55, "mattone", "crema")):
        box("metal", "nero", x, n, 1.7, 0.66, 0.035, 0.86, 0.006)
        box("paint", "crema", x, n + 0.02, 1.7, 0.6, 0.004, 0.8, 0)
        cil("paint", t1, x, n + 0.023, 1.82, 0.19, 0.004, 32, rot=(math.pi / 2, 0, 0))
        box("paint", t2, x, n + 0.026, 1.5, 0.42, 0.004, 0.17, 0, 0)


# ------------------------------------------------------------------ guscio
LATI = {
    "nord": lambda u, y, d=0: (u, y, -Z + d),
    "sud": lambda u, y, d=0: (-u, y, Z - d),
    "ovest": lambda u, y, d=0: (-X + d, y, -u),
    "est": lambda u, y, d=0: (X - d, y, u),
}
MURO, ZOCCOLO, ACCIAIO_SCURO = "#d9d3c8", "#8a5a43", "#323844"


def fascia(lato, da, a, sotto, sopra, tinta, tipo, d=0):
    t = LATI[lato]
    k.lastra([t(da, sotto, d), t(a, sotto, d), t(a, sopra, d), t(da, sopra, d)], tinta, tipo)


def su_muro(lato, superficie, tinta, u, y, larga, alta, spessa, d=0.0, smusso=0.008):
    """Scatola appoggiata a una parete: `u` lungo il muro, `d` quanto ne sporge il centro."""
    x, h, z = LATI[lato](u, y, d or spessa / 2)
    sx, sz = (larga, spessa) if lato in ("nord", "sud") else (spessa, larga)
    box(superficie, tinta, x, z, h, sx, sz, alta, smusso)


vetri = []


def guscio():
    k.lastra([(-X, 0, Z), (X, 0, Z), (X, 0, -Z), (-X, 0, -Z)], "#a08266", "wood", peso=1.4)
    k.lastra([(-X, ALTO, -Z), (X, ALTO, -Z), (X, ALTO, Z), (-X, ALTO, Z)], "#565760", "plaster", peso=0.3)
    vani = {
        "nord": [],
        "sud": [(-x - w / 2, -x + w / 2, DAVANZALE, ARCHITRAVE) for x, w in FINESTRE["sud"]],
        "est": [(z - w / 2, z + w / 2, DAVANZALE, ARCHITRAVE) for z, w in FINESTRE["est"]],
        "ovest": [(-PORTA_Z - PORTA / 2, -PORTA_Z + PORTA / 2, 0, PORTA_ALTA)],
    }
    for lato, aperture in vani.items():
        meta = X if lato in ("nord", "sud") else Z
        pieni, da = [], -meta
        for a, b, sotto, sopra in sorted(aperture):
            pieni += [(da, a, 0, ALTO), (a, b, sopra, ALTO)] + ([(a, b, 0, sotto)] if sotto else [])
            da = b
        pieni.append((da, meta, 0, ALTO))
        for a, b, sotto, sopra in pieni:
            if sotto < 1.25:
                fascia(lato, a, b, sotto, min(sopra, 1.25), ZOCCOLO, "brick")
            if sopra > 1.25:
                fascia(lato, a, b, max(sotto, 1.25), sopra, MURO, "plaster")
            if sotto == 0:
                su_muro(lato, "paint", "nero", (a + b) / 2, 0.07, b - a, 0.14, 0.03)
                if sopra > 1.25:  # filetto di luce sopra i mattoni
                    su_muro(lato, "paint", ACCIAIO_SCURO, (a + b) / 2, 1.27, b - a, 0.06, 0.035)
                    su_muro(lato, "glow", "ciano", (a + b) / 2, 1.308, b - a - 0.02, 0.018, 0.02, 0.028, 0)
    # Telai delle finestre, con il vano, il davanzale in legno e il vetro a parte.
    for lato, aperture in (("sud", vani["sud"]), ("est", vani["est"])):
        t = LATI[lato]

        def pezzo(u, y, d, misure, tinta, tipo="metal", lato=lato, t=t, **come):
            larga, alta, spessa = misure
            if min(misure) < 0.03:
                come["r"] = 0
            k.scatola(t(u, y, d), (larga, alta, spessa) if lato in ("nord", "sud") else (spessa, alta, larga), _tinta(tinta), tipo, **come)

        for a, b, sotto, sopra in aperture:
            u, w = (a + b) / 2, b - a
            sguancio(k, t, u, w, sotto, sopra, MURO)
            serramento(pezzo, u, w, sotto, sopra, 4, ACCIAIO_SCURO, (T["legno_chiaro"], "wood"))
            a, b, giu, su = a + 0.04, b - 0.04, sotto + 0.08, sopra - 0.06
            vetri.append([t(a, giu, -0.255), t(b, giu, -0.255), t(b, su, -0.255), t(a, su, -0.255)])
    # Stipiti, architrave e soglia del varco.
    for z in (PORTA_Z - PORTA / 2 - 0.03, PORTA_Z + PORTA / 2 + 0.03):
        box("metal", ACCIAIO_SCURO, -X - 0.1, z, PORTA_ALTA / 2, 0.4, 0.14, PORTA_ALTA, 0.01)
        box("glow", "ciano", -X + 0.105, z, PORTA_ALTA / 2, 0.012, 0.03, PORTA_ALTA - 0.3, 0)
    box("metal", ACCIAIO_SCURO, -X - 0.1, PORTA_Z, PORTA_ALTA + 0.08, 0.4, PORTA + 0.2, 0.16, 0.01)
    box("metal", "acciaio", -X - 0.1, PORTA_Z, 0.008, 0.4, PORTA, 0.016, 0)
    # Colonne negli angoli.
    for sx in (-1, 1):
        for sz in (-1, 1):
            box("metal", ACCIAIO_SCURO, sx * (X - 0.08), sz * (Z - 0.08), ALTO / 2, 0.16, 0.16, ALTO, 0.01)


def soffitto():
    for z in (-4.5, -1.5, 1.5, 4.5):
        box("metal", ACCIAIO_SCURO, 0, z, ALTO - 0.09, 2 * X, 0.14, 0.18, 0.01)
    for x in (-3.7, 3.7):  # passerelle dei cavi
        for dx in (-0.16, 0.16):
            box("metal", "acciaio", x + dx, 0, ALTO - 0.26, 0.03, 2 * Z, 0.06, 0)
        for i in range(24):
            box("metal", "acciaio", x, -Z + 0.3 + i * 0.5, ALTO - 0.28, 0.32, 0.03, 0.015, 0)
        for i, t in enumerate(("nero", "lime", "petrolio_chiaro")):
            dx = -0.08 + i * 0.07
            punti = [(x + dx + 0.02 * math.sin(j * 1.7 + i), -Z + 0.05 + j * (2 * Z - 0.1) / 8, ALTO - 0.255 + 0.01 * (j % 2))
                     for j in range(9)]
            for a, b in zip(punti, punti[1:]):
                barra("paint", t, a, b, 0.016, 6)
    for x in (-1.8, 1.8):
        for z in (-3.0, 3.0):
            box("metal", "nero", x, z, ALTO - 0.03, 1.5, 0.5, 0.06, 0.01)
            box("glow", "#FFF3E0", x, z, ALTO - 0.065, 1.38, 0.38, 0.008, 0)
            luce((x, ALTO - 0.1, z), (1.38, 0.38), 13, "#FFE8D0")


def esagono(lato, u, y, tinta, spesso=0.06):
    x, h, z = LATI[lato](u, y, spesso / 2)
    cil("fabric", tinta, x, z, h, 0.27, spesso, 6, rot=(math.pi / 2, 0, 0))


def pannelli():
    """Pannelli fonoassorbenti a nido d'ape, uno sì e uno no con un filo di luce."""
    for lato, centro, file in (("nord", -0.3, ((0, 6), (1, 5))), ("sud", 0.0, ((0, 3), (1, 2)))):
        for riga, quanti in file:
            for i in range(quanti):
                if caso.random() < 0.12:
                    continue
                u = centro + (i - (quanti - 1) / 2) * 0.51
                y = 2.45 + riga * 0.45
                esagono(lato, u, y, ["petrolio", "antracite", "petrolio_chiaro", "antracite", "salvia"][(i * 2 + riga) % 5],
                        0.05 + 0.03 * ((i + riga) % 2))


def schermo():
    """Il grande schermo sulla parete est: una rete di nodi e un grafico, senza parole."""
    z0, y0 = 1.1, 2.15
    su_muro("est", "metal", "nero", z0, y0, 2.36, 1.36, 0.07)
    su_muro("est", "paint", "#101B2A", z0, y0, 2.24, 1.24, 0.008, 0.074, 0)

    def punto(dz, dy, d=0.082):
        return (X - d, z0 + dz, y0 + dy)

    nodi = [(-0.92, 0.3), (-0.62, -0.05), (-0.34, 0.36), (-0.18, 0.04), (-0.74, -0.38), (-0.3, -0.3), (0.04, 0.3)]
    for a, b in ((0, 1), (1, 2), (1, 3), (2, 3), (1, 4), (3, 5), (4, 5), (2, 6), (3, 6)):
        barra("glow", "#2C7F99", punto(*nodi[a]), punto(*nodi[b]), 0.008, 4)
    for i, (dz, dy) in enumerate(nodi):
        cil("glow", "lime" if i == 3 else "ciano", X - 0.085, z0 + dz, y0 + dy, 0.045 if i == 3 else 0.032, 0.008, 12,
            rot=(0, math.pi / 2, 0))
    for i, alto in enumerate((0.22, 0.34, 0.27, 0.48, 0.4, 0.62)):
        su_muro("est", "glow", "lime" if i == 5 else "#3AA9C4", z0 + 0.28 + i * 0.13, y0 - 0.45 + alto / 2, 0.08, alto, 0.006, 0.082, 0)
    for i, largo in enumerate((0.7, 0.45, 0.58)):
        su_muro("est", "glow", "#6FCDE0", z0 + 0.28 + largo / 2, y0 + 0.45 - i * 0.09, largo, 0.022, 0.006, 0.082, 0)
    su_muro("est", "glow", "ciano", z0, y0 - 0.57, 2.1, 0.012, 0.006, 0.082, 0)
    luce((X - 0.3, y0, z0), (2.0, 1.0), 7, "#5FD0F0", (-1, -0.2, 0))


def supporti_neon():
    """Una tavola scura dietro ogni insegna: i tubi con le lettere li mette il gioco, dai testi."""
    for z0, y0, larga, alta, tinta, forza in ((1.1, 3.33, 2.2, 0.6, "#4FD8F0", 4), (-2.2, 2.5, 3.35, 0.4, "#B8F050", 3)):
        su_muro("est", "paint", "nero", z0, y0, larga, alta, 0.03, 0.02, 0.012)
        barra("paint", "nero", (X - 0.02, z0 + larga / 2 - 0.1, y0 - alta / 2),
              (X - 0.02, z0 + larga / 2 + 0.04, y0 - alta / 2 - 0.22), 0.009, 5)
        luce((X - 0.3, y0 - alta / 2 - 0.05, z0), (larga - 0.3, 0.1), forza, tinta, (1, 0, 0))


def tappeti():
    for r, h, t in ((1.75, 0.004, "petrolio"), (1.55, 0.006, "crema"), (1.47, 0.008, "petrolio")):
        cil("fabric", t, TAVOLI[0][0], TAVOLI[0][1], h, r, 0.004, 48, liscio=True)
    anello("fabric", "crema", TAVOLI[0][0], TAVOLI[0][1], 0.011, 1.12, 0.008, lati=48, sezione=4, liscio=True)
    # Il tappeto del salotto: spesso, con la bordura, le losanghe e le frange.
    x, z = TAVOLINO[0], TAVOLINO[1] + 0.3
    for sx, sz, h, t in ((3.8, 2.7, 0.01, "mattone"), (3.5, 2.4, 0.016, "crema"), (3.3, 2.2, 0.02, "petrolio")):
        box("fabric", t, x, z, h, sx, sz, 0.012, 0.004)
    for i in range(7):
        for j in range(4):
            px, pz = x - 1.38 + i * 0.46, z - 0.78 + j * 0.52
            tinta = ["petrolio_chiaro", "senape", "petrolio_chiaro", "crema"][(i + j * 2) % 4]
            box("fabric", tinta, px, pz, 0.028, 0.2, 0.2, 0.004, 0, math.pi / 4)
            box("fabric", "antracite", px, pz, 0.031, 0.08, 0.08, 0.003, 0, math.pi / 4)
    for lato in (-1, 1):
        for i in range(34):
            box("fabric", "crema", x + lato * 1.96, z - 1.3 + i * 0.079, 0.008, 0.12, 0.022, 0.008, 0)


def piste():
    """Due cavi luminosi in un profilo di metallo: da una presa a muro al piede di un tavolo."""
    for presa, punti in (
        ((-2.0, -Z + 0.02, 0.0), ((-2.0, -6.05), (-2.0, -3.4), (-2.4, -3.0), (-2.4, -2.42))),
        ((X - 0.02, -0.2, math.pi / 2), ((5.05, -0.2), (0.7, -0.2), (0.2, 0.3), (0.2, 0.38))),
    ):
        px, pz, giro = presa
        box("metal", "nero", px, pz, 0.22, 0.16, 0.04, 0.12, 0.008, giro)
        for (xa, za), (xb, zb) in zip(punti, punti[1:]):
            lungo, rot = math.hypot(xb - xa, zb - za), -math.atan2(zb - za, xb - xa)
            box("metal", "acciaio", (xa + xb) / 2, (za + zb) / 2, 0.005, lungo + 0.03, 0.07, 0.01, 0, rot)
            box("glow", "ciano", (xa + xb) / 2, (za + zb) / 2, 0.012, lungo, 0.018, 0.004, 0, rot)


def zaino_a_terra(x, z):
    box("fabric", "mattone", x, z, 0.21, 0.19, 0.3, 0.42, 0.08, 0.5, 3)
    box("fabric", "antracite", x + 0.09, z - 0.05, 0.16, 0.05, 0.22, 0.22, 0.022, 0.5)
    anello("fabric", "antracite", x, z, 0.43, 0.055, 0.012, (math.pi / 2, 0, 0.5), 14)


def calcio_balilla():
    """Una partita ferma sul tre a due."""
    (x, z), w, d = BALILLA, 1.3, 0.72
    for sx in (-1, 1):
        for sz in (-1, 1):
            barra("metal", "nero", (x + sx * 0.52, z + sz * 0.27, 0.62), (x + sx * 0.6, z + sz * 0.33, 0.0), 0.032)
    box("wood", "legno_scuro", x, z, 0.64, w, d, 0.06)
    box("fabric", "#2F7A4B", x, z, 0.675, w - 0.12, d - 0.12, 0.012, 0)
    box("paint", "crema", x, z, 0.682, 0.016, d - 0.12, 0.003, 0)
    anello("paint", "crema", x, z, 0.682, 0.11, 0.006, lati=28)
    for sz in (-1, 1):
        box("wood", "legno", x, z + sz * (d / 2 - 0.03), 0.77, w, 0.06, 0.22, 0.012)
    for sx in (-1, 1):
        box("wood", "legno", x + sx * (w / 2 - 0.03), z, 0.77, 0.06, d, 0.22, 0.012)
        box("paint", "nero", x + sx * (w / 2 + 0.002), z, 0.73, 0.012, 0.2, 0.09, 0)
    for n, (dx, squadra, quanti) in enumerate((
        (-0.46, "petrolio_chiaro", 1), (-0.31, "petrolio_chiaro", 2), (-0.16, "mattone", 3), (-0.02, "petrolio_chiaro", 5),
        (0.12, "mattone", 5), (0.26, "petrolio_chiaro", 3), (0.37, "mattone", 2), (0.48, "mattone", 1),
    )):
        barra("metal", "cromo", (x + dx, z - d / 2 - 0.16, 0.83), (x + dx, z + d / 2 + 0.16, 0.83), 0.01, 6)
        fuori = 1 if squadra == "petrolio_chiaro" else -1
        barra("paint", "nero", (x + dx, z + fuori * (d / 2 + 0.14), 0.83), (x + dx, z + fuori * (d / 2 + 0.25), 0.83), 0.024, 8)
        maglia = "#1F9C9C" if squadra == "petrolio_chiaro" else "#C2412D"
        for i in range(quanti):
            pz = z + (i - (quanti - 1) / 2) * min(0.19, 0.46 / max(1, quanti - 1))
            # Calciatore: piede, gambe scure, maglia con le spalle, testa e capelli.
            box("paint", "nero", x + dx, pz, 0.71, 0.05, 0.05, 0.022, 0.008)
            box("paint", "antracite", x + dx, pz, 0.748, 0.032, 0.044, 0.062, 0.008)
            box("paint", maglia, x + dx, pz, 0.815, 0.042, 0.056, 0.075, 0.012)
            box("paint", maglia, x + dx, pz, 0.842, 0.036, 0.088, 0.024, 0.008)
            cil("paint", "#B97F5C", x + dx, pz, 0.876, 0.019, 0.036, 12, liscio=True)
            cil("paint", "#2A1C14", x + dx, pz, 0.897, 0.021, 0.012, 12, liscio=True)
    palla("paint", "#F2EFE6", x + 0.075, z + 0.12, 0.71, 0.028, lati=10, anelli=7)
    for sx, punti, tinta in ((-1, 3, "petrolio_chiaro"), (1, 2, "mattone")):  # il segnapunti
        barra("metal", "cromo", (x + sx * 0.6, z - 0.22, 0.92), (x + sx * 0.6, z + 0.22, 0.92), 0.006, 5)
        for i in range(punti):
            cil("paint", tinta, x + sx * 0.6, z - 0.2 + i * 0.03, 0.92, 0.018, 0.02, 10, rot=(math.pi / 2, 0, 0))
        for sz in (-0.22, 0.22):
            barra("metal", "cromo", (x + sx * 0.6, z + sz, 0.88), (x + sx * 0.6, z + sz, 0.93), 0.008, 5)


def costruisci():
    guscio()
    soffitto()
    pannelli()
    schermo()
    supporti_neon()
    tappeti()
    piste()
    calcio_balilla()
    distributore(-1.1, -5.5, True)
    distributore(0.5, -5.5, False)
    bancone()
    luce((X - 0.45, 1.56, -2.2), (0.2, 2.0), 18, "#FFCF96")
    for x, z in ((3.7, -3), (3.7, -1.4)):
        sgabello(x, z)
    for n, (x, z) in enumerate(TAVOLI):
        tavolino(x, z)
        for verso, tinta in ((-1, "petrolio" if n == 0 else "senape"), (1, "senape" if n == 0 else "petrolio")):
            if n == 0:  # al tavolo del portatile ci si siede con lo zaino in spalla: niente schienale
                seduta(x + verso * 1.1, z, tinta)
            else:
                sedia(x + verso * 1.1, z, verso, tinta)
    sul_primo_tavolo(*TAVOLI[0])
    sul_secondo_tavolo(*TAVOLI[1])
    zaino_a_terra(TAVOLI[0][0] - 1.55, TAVOLI[0][1] + 0.32)
    giacca(TAVOLI[1][0] + 1.37, TAVOLI[1][1], 0.86, "blu", math.pi / 2)
    divano()
    tavolo_basso()
    for x, z, alta in ((-4.5, -5.5, True), (4.5, -5.5, True), (4.5, 5.5, True), (-4.5, 5.5, False)):
        pianta(x, z, alta)
    for (x, z), tinta in zip((*TAVOLI, TAVOLINO), ("petrolio_chiaro", "crema", "crema")):
        lampada(x, z, tinta)
    attaccapanni()
    quadri()


costruisci()
accese = luci.oggetto(materiale_luce("luci", 3))
grande, minuti = k.oggetti(materiale_colori())
accese.name = accese.data.name = "luci"
grande.name = grande.data.name = "foglio-colori"
minuti.name = minuti.data.name = "vertici-colori"
conto = {ob.name: sum(len(p.vertices) - 2 for p in ob.data.polygons) for ob in (grande, minuti, accese)}
print("## triangoli", sum(conto.values()), conto)
if MODO == "conta":
    sys.exit()

# Cielo e sole basso da sud; di là dalla porta c'è la luce dell'hangar.
mondo = bpy.data.worlds.new("cielo")
bpy.context.scene.world = mondo
mondo.use_nodes = True
fondo = next(n for n in mondo.node_tree.nodes if n.type == "BACKGROUND")
fondo.inputs[0].default_value = (*lineare("#bcd4ee"), 1)
fondo.inputs[1].default_value = 3.6
sole((-0.3, -0.62, -0.72), 4, "#ffe6cc")
for centri, lato, verso in ((FINESTRE["sud"], "sud", (0, 0, -1)), (FINESTRE["est"], "est", (-1, 0, 0))):
    for c, w in centri:
        u = -c if lato == "sud" else c
        porta = luce(LATI[lato](u, (DAVANZALE + ARCHITRAVE) / 2, -0.33), (w, ARCHITRAVE - DAVANZALE), 1, "#ffffff", verso)
        porta.data.cycles.is_portal = True
fuori = Cantiere("hangar")
fuori.scatola((-X - 0.8, 1.5, PORTA_Z), (0.02, 3.6, 3.4), "#ffe9d0", r=0)
fuori.scatola((-X - 0.45, 3.2, PORTA_Z), (0.8, 0.02, 3.4), "#202020", r=0)
fuori.scatola((-X - 0.45, -0.02, PORTA_Z), (0.8, 0.02, 3.4), "#807a70", r=0)
for s in (-1, 1):
    fuori.scatola((-X - 0.45, 1.5, PORTA_Z + s * 1.7), (0.8, 3.6, 0.02), "#707070", r=0)
fuori.oggetto(materiale_luce("hangar", 0.7))

stendi(grande, [], 0.0012 if LATO > 1024 else 0.002)
senza_metallo(grande)
senza_metallo(minuti)
grezza = cuoci(grande, LATO, USCITA / "grezza.exr")
bpy.context.scene.cycles.samples = CAMPIONI * 4
sparsa = cuoci_vertici(minuti)
massimo = salva_luce(pulisci(grezza, USCITA / "pulita.exr"), USCITA / "luce.png")
strato = minuti.data.attributes.new("_LUCE", "FLOAT_VECTOR", "POINT")
strato.data.foreach_set("vector", curva(sparsa, massimo).ravel())

# Restano solo i dati che il gioco legge.
for ob, tieni in ((grande, ("Color", "_SURFACE")), (minuti, ("Color", "_SURFACE", "_LUCE")), (accese, ("Color",))):
    for nome in [a.name for a in ob.data.attributes]:
        if nome in ("peso", "Color", "_SURFACE", "_LUCE") and nome not in tieni:
            ob.data.attributes.remove(ob.data.attributes[nome])
    ob.data.color_attributes.active_color_name = "Color"
    ob.data.color_attributes.render_color_index = ob.data.color_attributes.active_color_index
for n in [n for n in grande.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE"]:
    grande.data.materials[0].node_tree.nodes.remove(n)
grande.data.uv_layers.active = grande.data.uv_layers["UVMap"]
attiva(grande, minuti, accese, lastre_di_vetro("vetro", vetri))
esporta(USCITA / "stanza.glb")
(USCITA / "luce.json").write_text(json.dumps({"scala": round(massimo * math.pi * ESPOSIZIONE, 3)}))
print("## fatto")
