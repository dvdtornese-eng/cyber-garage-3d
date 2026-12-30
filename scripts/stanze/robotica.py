"""Robotica: modella, arreda, cuoce la luce, esporta.

blender -b --factory-startup -P robotica.py -- <ridotti> <uscita> [conta|prova|bozza|finale]
"""
import json
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).parent))
import braccio  # noqa: E402
from officina import *  # noqa: E402,F403

RIDOTTI, USCITA, MODO = sys.argv[sys.argv.index("--") + 1 :]
USCITA = Path(USCITA)
USCITA.mkdir(parents=True, exist_ok=True)
ELENCO = json.loads((Path(__file__).parent / "robotica.json").read_text())["modelli"]
LATO, CAMPIONI = {"conta": (0, 1), "prova": (0, 64), "bozza": (1536, 96), "finale": (1536, 512)}[MODO]
random.seed(9)
bpy.ops.wm.read_factory_settings(use_empty=True)
cicli(CAMPIONI)

# Pianta: le stesse misure stanno in src/content/rooms/garage-robotics.ts.
X, Z, ALTO = 5.1, 4.1, 5.05
PORTA_ALTA = 2.9
VANI = {"nord": [], "ovest": [], "est": [(-0.2, 4.6, 1.3, 4.1)], "sud": [(0.0, 2.2, 0, PORTA_ALTA)]}

NERO, FERRO, ACCIAIO, QUERCIA, GRAFITE = "#23262b", "#3a3f47", "#a9adb2", "#c08f5c", "#4c5869"
ARANCIO, LIME, CHIARO, MARE, GIALLO = "#fa9f0b", "#8fdc14", "#8792a0", "#24466e", "#d9a514"
BLU, CIANO, BIANCO = "#1f8bff", "#38d0ff", "#dfe3e6"
GRIGIO = "#979ea5"

k = Cantiere("robotica")
luci = Cantiere("luci")
m = Magazzino(RIDOTTI, ELENCO)
posati = []
posa = lambda *a, **b: posati.extend(m.posa(*a, **b))
LATI = {
    "nord": (lambda u, y, d=0: (u, y, -Z + d), X),
    "sud": (lambda u, y, d=0: (-u, y, Z - d), X),
    "ovest": (lambda u, y, d=0: (-X + d, y, -u), Z),
    "est": (lambda u, y, d=0: (X - d, y, u), Z),
}


def pezzo(lato, u, y, d, misure, tinta, tipo="metal", dove=k, **come):
    """Scatola appoggiata a una parete: larghezza, altezza, spessore."""
    w, h, s = misure
    dove.scatola(LATI[lato][0](u, y, d), (w, h, s) if lato in ("nord", "sud") else (s, h, w), tinta, tipo, **come)


# ---------------------------------------------------------------- guscio
k.lastra([(-X, 0, Z), (X, 0, Z), (X, 0, -Z), (-X, 0, -Z)], "#7d858e", "concrete", peso=1.1)
k.lastra([(-X, ALTO, -Z), (X, ALTO, -Z), (X, ALTO, Z), (-X, ALTO, Z)], "#343a42", "plaster", peso=0.3)
for lato, (t, meta) in LATI.items():
    da, pieni = -meta, []
    for u, w, sotto, sopra in VANI[lato]:
        a, b = u - w / 2, u + w / 2
        pieni += [(da, a, 0, ALTO), (a, b, sopra, ALTO)] + ([(a, b, 0, sotto)] if sotto else [])
        da = b
    pieni.append((da, meta, 0, ALTO))
    for a, b, sotto, sopra in pieni:
        for giu, su, tinta, tipo in ((0, 1.15, GRAFITE, "paint"), (1.15, ALTO, MARE if lato == "nord" else CHIARO, "paint" if lato == "nord" else "concrete")):
            y0, y1 = max(sotto, giu), min(sopra, su)
            if y0 < y1:
                k.lastra([t(a, y0), t(b, y0), t(b, y1), t(a, y1)], tinta, tipo, peso=0.85)
        if sotto == 0:
            pezzo(lato, (a + b) / 2, 0.07, 0.012, (b - a, 0.14, 0.024), NERO, "paint", r=0.004)
        if sotto < 1.15 < sopra:
            pezzo(lato, (a + b) / 2, 1.15, 0.015, (b - a, 0.035, 0.03), NERO, r=0.004)
            pezzo(lato, (a + b) / 2, 1.178, 0.012, (b - a, 0.012, 0.016), CIANO, dove=luci, r=0)
# Pannelli metallici sul muro nord.
for i in range(9):
    pezzo("nord", -X + 0.57 + i * 1.13, 3.1, 0.012, (1.1, 3.76, 0.024), MARE, "metal", r=0.008, peso=0.8)
for u, w, sotto, sopra in VANI["est"]:
    t, alto, fondo = LATI["est"][0], sopra - sotto, 0.3
    for s in (-1, 1):
        a = u + s * w / 2
        q = [t(a, sotto), t(a, sotto, -fondo), t(a, sopra, -fondo), t(a, sopra)]
        k.lastra(q if s < 0 else q[::-1], CHIARO, "plaster")
    k.lastra([t(u - w / 2, sopra), t(u - w / 2, sopra, -fondo), t(u + w / 2, sopra, -fondo), t(u + w / 2, sopra)], CHIARO, "plaster")
    pezzo("est", u, sotto, -0.08, (w + 0.1, 0.05, 0.42), NERO, "metal", r=0.008)
    for y in (sotto + 0.05, sotto + alto * 0.68, sopra - 0.03):
        pezzo("est", u, y, -0.22, (w, 0.055, 0.06), NERO, r=0.006)
    for i in range(6):
        pezzo("est", u - w / 2 + 0.035 + (w - 0.07) * i / 5, sotto + alto / 2, -0.22, (0.05, alto, 0.055), NERO, r=0.006)
for x in (-6.7 + 3.4, 3.3):
    k.scatola((x, 0.0008, 0), (0.014, 0.0016, Z * 2), "#4b4e51", r=0, peso=0.3)
k.scatola((0, 0.0008, 1.7), (X * 2, 0.0016, 0.014), "#4b4e51", r=0, peso=0.3)
# Travi, canalina dei cavi, tubi.
for z in (-2.6, 0.4, 3.2):
    for dy, h, b in ((0.16, 0.028, 0.22), (0, 0.32, 0.026), (-0.16, 0.028, 0.22)):
        k.scatola((0, 4.78 + dy, z), (2 * X, h, b), FERRO, "metal", r=0, peso=0.5)
    luci.scatola((0, 4.602, z), (2 * X - 0.8, 0.012, 0.03), BLU, r=0)
for dz in (-0.16, 0.16):
    k.scatola((0, 4.3, 1.9 + dz), (2 * X, 0.07, 0.02), FERRO, "metal", peso=0.4)
for i in range(17):
    k.scatola((-4.8 + i * 0.6, 4.275, 1.9), (0.03, 0.014, 0.3), FERRO, "metal", r=0, peso=0.4)
for dz, tinta in ((-0.08, NERO), (-0.03, BLU), (0.03, ARANCIO), (0.09, NERO)):
    k.tubo([(-X + i * 1.02, 4.3, 1.9 + dz + 0.012 * math.sin(i * 1.7 + dz * 40)) for i in range(11)], 0.018, tinta, lati=6, peso=0.4)


def sospesa(a, b, y, forza, tinta="#f0f4ff"):
    (x0, z0), (x1, z1) = a, b
    in_x = abs(x1 - x0) > abs(z1 - z0)
    lungo, c = math.dist(a, b), ((x0 + x1) / 2, (z0 + z1) / 2)
    k.scatola((c[0], y, c[1]), (lungo, 0.08, 0.1) if in_x else (0.1, 0.08, lungo), NERO, "metal", r=0.01, peso=0.5)
    luci.scatola((c[0], y - 0.042, c[1]), (lungo - 0.04, 0.012, 0.07) if in_x else (0.07, 0.012, lungo - 0.04), "#eef4ff", r=0)
    for q in (0.12, 0.88):
        x, z = x0 + (x1 - x0) * q, z0 + (z1 - z0) * q
        k.tubo([(x, y + 0.03, z), (x, ALTO, z)], 0.005, NERO, lati=5, peso=0.3)
    luce((c[0], y - 0.06, c[1]), (lungo - 0.05, 0.07) if in_x else (0.07, lungo - 0.05), forza, tinta)


sospesa((-4.6, 0.75), (4.4, 0.75), 3.5, 190)
sospesa((-1.9, -2.7), (2.3, -2.7), 3.6, 110)
sospesa((-4.5, -2.75), (-2.3, -2.75), 3.2, 55)
sospesa((-3.8, 2.9), (3.8, 2.9), 3.5, 100)

# ---------------------------------------------------------------- cella del braccio grande
cx, cz, cw, cd = 0.2, -1.6, 4.2, 3.0
RX, RZ, LATO_CELLA = cx, cz, 1.25
# Fascia gialla e nera attorno alla pedana.
k.scatola((cx, 0.004, cz), (cw + 0.44, 0.008, cd + 0.44), NERO, "paint", r=0, peso=0.8)
for lato, lungo in ((0, cw + 0.44), (1, cd + 0.44)):
    n = round(lungo / 0.3)
    for i in range(n):
        a = -lungo / 2 + (i + 0.5) * lungo / n
        for s in (-1, 1):
            f = s * ((cd if lato == 0 else cw) / 2 + 0.11)
            q = [(a - 0.12, f + 0.09), (a - 0.0, f + 0.09), (a + 0.12, f - 0.09), (a - 0.0, f - 0.09)]
            if lato:
                q = [(v, u) for u, v in q][::-1]
            k.lastra([(cx + u, 0.0095, cz + v) for u, v in q], GIALLO, "paint", peso=0.6)
k.scatola((cx, 0.05, cz), (cw, 0.1, cd), "#525d6b", "metal", r=0.01, peso=1.2)
for s in (-1, 1):
    luci.scatola((cx, 0.05, cz + s * (cd / 2 + 0.002)), (cw - 0.1, 0.016, 0.006), CIANO, r=0)
    luci.scatola((cx + s * (cw / 2 + 0.002), 0.05, cz), (0.006, 0.016, cd - 0.1), CIANO, r=0)
for i in range(1, 7):
    k.scatola((cx - cw / 2 + i * 0.6, 0.1005, cz), (0.008, 0.001, cd - 0.1), NERO, r=0, peso=0.3)
for i in range(1, 5):
    k.scatola((cx, 0.1005, cz - cd / 2 + i * 0.6), (cw - 0.1, 0.001, 0.008), NERO, r=0, peso=0.3)
# Zona di lavoro disegnata a terra: fin dove arriva la pinza.
for i in range(48):
    a, b = i / 48 * math.tau, (i + 0.62) / 48 * math.tau
    p = lambda r, q: (RX + r * math.cos(q), 0.103, RZ - r * math.sin(q))
    luci.lastra([p(1.36, a), p(1.39, a), p(1.39, b), p(1.36, b)], ARANCIO, "paint")
# Barriera su tre lati, davanti i raggi di sicurezza.
for sx in (-1, 1):
    for z in (-1, 0, 1):
        k.scatola((cx + sx * (cw / 2 - 0.05), 1.0, cz + z * (cd / 2 - 0.05)), (0.06, 1.8, 0.06), NERO, "metal", r=0.008)
    k.scatola((cx + sx * (cw / 2 - 0.05), 0.42, cz), (0.03, 0.56, cd - 0.16), GRAFITE, "paint", r=0.006)
    luci.scatola((cx + sx * (cw / 2 - 0.05), 0.715, cz), (0.034, 0.012, cd - 0.2), BLU, r=0)
    for y in (0.74, 1.3, 1.87):
        k.scatola((cx + sx * (cw / 2 - 0.05), y, cz), (0.045, 0.045, cd - 0.1), NERO, "metal", r=0.006)
for x in (-1, 0, 1):
    k.scatola((cx + x * (cw / 2 - 0.05), 1.0, cz - cd / 2 + 0.05), (0.06, 1.8, 0.06), NERO, "metal", r=0.008)
k.scatola((cx, 0.42, cz - cd / 2 + 0.05), (cw - 0.16, 0.56, 0.03), GRAFITE, "paint", r=0.006)
for y in (0.74, 1.3, 1.87):
    k.scatola((cx, y, cz - cd / 2 + 0.05), (cw - 0.1, 0.045, 0.045), NERO, "metal", r=0.006)
for s in (-1, 1):
    x, z = cx + s * (cw / 2 - 0.05), cz + cd / 2 - 0.05
    k.scatola((x - s * 0.05, 0.98, z), (0.05, 1.5, 0.09), GIALLO, "paint", r=0.008)
    for i in range(5):
        luci.scatola((x - s * 0.078, 0.42 + i * 0.29, z), (0.006, 0.05, 0.03), LIME, r=0)
for i in range(5):
    luci.scatola((cx, 0.42 + i * 0.29, cz + cd / 2 - 0.05), (cw - 0.26, 0.005, 0.005), "#3f7a10", r=0)
# Colonnina delle luci di stato.
for i, tinta in enumerate(("#35a02c", "#5a3b08", "#5c1210")):
    (luci if i == 0 else k).cilindro((cx + cw / 2 - 0.05, 1.96 + i * 0.075, cz + cd / 2 - 0.05), 0.035, 0.035, 0.066, LIME if i == 0 else tinta, lati=20, r=0)
k.cilindro((cx + cw / 2 - 0.05, 2.19, cz + cd / 2 - 0.05), 0.037, 0.03, 0.02, NERO, lati=20, r=0)

# Il piedistallo resta fermo; il resto del braccio lo muove il gioco.
segno = k.segna()
braccio.base(k)
k.trasforma(segno, Matrix.Translation(P(RX, 0.1, RZ)))
luci.cilindro((RX, 0.532, RZ), 0.305, 0.305, 0.014, CIANO, lati=40, r=0)
SPALLA = 0.1 + braccio.SPALLA
mobili = []
if MODO != "conta":
    for nome, fai, dove in (
        ("torso", braccio.torso, (0, 0)), ("omero", braccio.omero, (0, 0)), ("avambraccio", braccio.avambraccio, (0, braccio.OMERO)),
        ("mano", braccio.mano, (braccio.AVAMBRACCIO, braccio.OMERO)),
    ):
        c = Cantiere(nome)
        fai(c)
        c.trasforma((0, 0), Matrix.Translation(P(RX + dove[0], SPALLA + dove[1], RZ)))
        mobili.append(c.oggetto(materiale_colori(f"m-{nome}")))
        mobili[-1].name = nome


def collo(c, x, y, z, lato, tinta, ry=0.0):
    """Cassetta da spostare, con coperchio, maniglie ed etichetta."""
    c.scatola((x, y + lato / 2, z), (lato, lato, lato), tinta, r=0.012, giri=2, ry=ry)
    c.scatola((x, y + lato * 0.86, z), (lato + 0.014, 0.03, lato + 0.014), NERO, r=0.006, ry=ry)
    c.scatola((x, y + lato * 0.45, z), (lato * 0.5, lato * 0.36, lato + 0.006), BIANCO, r=0, ry=ry)
    c.scatola((x, y + lato * 0.5, z), (lato * 0.36, 0.014, lato + 0.01), NERO, r=0, ry=ry)
    c.scatola((x, y + lato * 0.4, z), (lato * 0.36, 0.014, lato + 0.01), NERO, r=0, ry=ry)


COLLO, PIANO_CELLA = 0.26, 0.76
c = Cantiere("collo")
collo(c, RX + LATO_CELLA, PIANO_CELLA, RZ, COLLO, "#2d6cb0")
if MODO != "conta":
    mobili.append(c.oggetto(materiale_colori("m-collo")))
    mobili[-1].name = "collo"
# Nastro a rulli a sinistra.
nx = RX - LATO_CELLA
for s in (-1, 1):
    k.scatola((nx + s * 0.24, PIANO_CELLA - 0.05, cz), (0.03, 0.12, 2.6), GRAFITE, "metal", r=0.006)
    luci.scatola((nx + s * 0.257, PIANO_CELLA - 0.05, cz), (0.004, 0.012, 2.5), BLU, r=0)
    for z in (-1.1, 0, 1.1):
        k.scatola((nx + s * 0.22, 0.38, cz + z), (0.05, 0.56, 0.05), NERO, "metal", r=0.006)
for i in range(22):
    k.cilindro((nx, PIANO_CELLA - 0.03, cz - 1.22 + i * 0.116), 0.03, 0.03, 0.45, ACCIAIO, "metal", 10, r=0, rz=math.pi / 2)
collo(k, nx, PIANO_CELLA, cz - 0.62, COLLO, ARANCIO, 0.06)
collo(k, nx, PIANO_CELLA, cz - 1.02, COLLO, "#2d6cb0", -0.05)
collo(k, nx, PIANO_CELLA, cz + 0.72, COLLO, "#6f8f3a", 0.04)
# Tavolo d'arrivo a destra.
ax = RX + LATO_CELLA
k.scatola((ax, PIANO_CELLA - 0.02, cz), (0.72, 0.04, 2.1), "#6d7883", "metal", r=0.006, peso=1.3)
for sx in (-1, 1):
    for z in (-0.95, 0.95):
        k.scatola((ax + sx * 0.3, 0.42, cz + z), (0.05, 0.64, 0.05), NERO, "metal", r=0.006)
    k.scatola((ax + sx * 0.3, 0.3, cz), (0.04, 0.04, 1.9), NERO, "metal", r=0.004)
for z, tinta, a in ((-0.76, "#2d6cb0", 0.0), (-0.44, ARANCIO, 0.05), (0.5, ARANCIO, -0.04), (0.82, "#6f8f3a", 0.03)):
    collo(k, ax, PIANO_CELLA, cz + z, COLLO, tinta, a)
collo(k, ax + 0.01, PIANO_CELLA + COLLO, cz - 0.6, COLLO, "#6f8f3a", 0.1)
for s in (-1, 1):
    for u in (-1, 1):
        luci.scatola((ax + s * 0.17, PIANO_CELLA + 0.001, cz + u * 0.15), (0.03, 0.002, 0.08), LIME, r=0)
        luci.scatola((ax + s * 0.15, PIANO_CELLA + 0.001, cz + u * 0.18), (0.07, 0.002, 0.02), LIME, r=0)

# ---------------------------------------------------------------- schermo e quadro sul muro nord
pezzo("nord", cx, 3.05, 0.06, (4.5, 1.86, 0.1), NERO, r=0.014)
for s in (-1, 1):
    pezzo("nord", cx + s * 2.27, 3.05, 0.07, (0.02, 1.86, 0.06), BLU, dove=luci, r=0)
luce((cx, 3.05, -Z + 0.2), (4.2, 1.6), 38, "#5fb4ff", (0, -0.15, 1))
k.scatola((3.15, 1.0, -3.78), (0.9, 1.9, 0.5), "#5d6b7c", "paint", r=0.014, giri=2, peso=1.2)
k.scatola((3.15, 0.05, -3.78), (0.92, 0.1, 0.52), NERO, r=0.006)
k.scatola((3.15, 1.0, -3.525), (0.8, 1.74, 0.016), "#687789", "paint", r=0.006, peso=1.4)
k.scatola((3.15, 1.52, -3.512), (0.42, 0.3, 0.02), NERO, r=0.006)
luci.scatola((3.15, 1.52, -3.5), (0.38, 0.26, 0.004), "#124a80", r=0)
for i in range(7):
    luci.scatola((3.0 + i * 0.05, 1.42 + 0.02 * ((i * 5) % 7), -3.496), (0.03, 0.04 * ((i * 5) % 7) + 0.03, 0.002), CIANO if i % 3 else LIME, r=0)
for i, tinta in enumerate((LIME, CIANO, ARANCIO)):
    luci.cilindro((2.95 + i * 0.13, 1.24, -3.508), 0.018, 0.018, 0.01, tinta, lati=18, r=0, rx=math.pi / 2)
k.cilindro((3.38, 1.24, -3.505), 0.045, 0.045, 0.02, GIALLO, lati=26, r=0.003, rx=math.pi / 2)
k.cilindro((3.38, 1.24, -3.485), 0.032, 0.036, 0.03, "#c8241c", lati=26, r=0.005, rx=math.pi / 2)
for i in range(6):
    k.scatola((3.15, 0.4 + i * 0.035, -3.514), (0.5, 0.012, 0.006), NERO, r=0)
k.tubo([(2.9, 1.95, -3.8), (2.9, 4.3, -3.8), (2.9, 4.3, 1.8)], 0.024, NERO, "fabric", 8, curva=0.2, peso=0.5)
k.tubo([(2.7, 0.06, -3.7), (2.45, 0.02, -3.5), (2.3, 0.02, -3.0), (1.4, 0.13, -2.4), (RX + 0.4, 0.13, RZ - 0.2)], 0.028, NERO, "fabric", 8, curva=0.15, peso=0.6)

# ---------------------------------------------------------------- banco di prova con il braccio piccolo
PIANO = 0.9
bx, bz, bw, bd = -3.45, -3.4, 2.4, 1.0
k.scatola((bx, PIANO - 0.022, bz), (bw, 0.044, bd), QUERCIA, "wood", r=0.008, peso=1.8)
for sx in (-1, 1):
    for sz in (-1, 1):
        k.scatola((bx + sx * (bw / 2 - 0.06), (PIANO - 0.044) / 2, bz + sz * (bd / 2 - 0.06)), (0.06, PIANO - 0.044, 0.06), NERO, "metal", r=0.006)
    k.scatola((bx + sx * (bw / 2 - 0.06), 0.16, bz), (0.05, 0.05, bd - 0.16), NERO, "metal", r=0.004)
    k.scatola((bx + sx * (bw / 2 - 0.03), 1.5, bz - bd / 2 + 0.06), (0.045, 1.2, 0.045), NERO, "metal", r=0.006)
    k.scatola((bx + sx * (bw / 2 - 0.03), 2.08, bz - 0.18), (0.045, 0.045, 0.6), NERO, "metal", r=0.006)
k.scatola((bx, 2.08, bz + 0.12), (bw - 0.02, 0.05, 0.07), NERO, "metal", r=0.008)
luci.scatola((bx, 2.052, bz + 0.12), (bw - 0.12, 0.008, 0.045), "#f3f7ff", r=0)
luce((bx, 2.04, bz + 0.12), (bw - 0.12, 0.05), 12, "#f1f5ff")
k.scatola((bx, PIANO - 0.07, bz + bd / 2 - 0.05), (bw - 0.18, 0.05, 0.03), NERO, "metal", r=0.004)
luci.scatola((bx, PIANO - 0.07, bz + bd / 2 - 0.032), (bw - 0.24, 0.014, 0.006), LIME, r=0)
k.scatola((bx, 0.2, bz - 0.1), (bw - 0.1, 0.03, bd - 0.36), QUERCIA, "wood", r=0.006, peso=1.1)
k.scatola((bx, 0.006, bz + 1.0), (2.1, 0.012, 0.85), "#2c3034", "fabric", r=0.004, peso=1.1)
P0 = PIANO + 0.001
# Piastra millimetrata, braccio, divisorio, vassoio.
k.scatola((bx - 0.15, P0 + 0.006, bz + 0.05), (1.5, 0.012, 0.74), "#2b323a", "metal", r=0.003, peso=1.6)
for i in range(1, 15):
    k.scatola((bx - 0.9 + i * 0.1, P0 + 0.0125, bz + 0.05), (0.003, 0.001, 0.72), "#5d6a78", r=0)
for i in range(1, 8):
    k.scatola((bx - 0.15, P0 + 0.0125, bz - 0.35 + i * 0.1), (1.48, 0.001, 0.003), "#5d6a78", r=0)
braccio.monta(k, (bx - 0.55, P0 + 0.012, bz + 0.05), 0.42, 0.0, math.radians(78), math.radians(-14), 0.02)
collo(k, bx + 0.05, P0 + 0.012, bz + 0.05, 0.1, ARANCIO)
k.scatola((bx + 0.24, P0 + 0.09, bz + 0.05), (0.02, 0.16, 0.36), GIALLO, "paint", r=0.004)
for i in range(3):
    k.scatola((bx + 0.24, P0 + 0.04 + i * 0.05, bz + 0.05), (0.022, 0.018, 0.362), NERO, r=0)
k.scatola((bx + 0.43, P0 + 0.018, bz + 0.05), (0.2, 0.012, 0.24), "#3f8f2f", r=0.003)
for s in (-1, 1):
    k.scatola((bx + 0.43 + s * 0.1, P0 + 0.032, bz + 0.05), (0.01, 0.04, 0.24), "#3f8f2f", r=0.002)
    k.scatola((bx + 0.43, P0 + 0.032, bz + 0.05 + s * 0.12), (0.21, 0.04, 0.01), "#3f8f2f", r=0.002)
# Arresto di emergenza e pulsantiera.
k.scatola((bx + 0.78, P0 + 0.035, bz + 0.3), (0.13, 0.07, 0.13), GIALLO, r=0.01, giri=2)
k.cilindro((bx + 0.78, P0 + 0.082, bz + 0.3), 0.026, 0.026, 0.03, ACCIAIO, "metal", 20, r=0)
k.cilindro((bx + 0.78, P0 + 0.108, bz + 0.3), 0.046, 0.05, 0.03, "#c8241c", lati=30, r=0.008)
k.scatola((bx + 0.98, P0 + 0.018, bz + 0.27), (0.17, 0.03, 0.26), NERO, r=0.01, giri=2, ry=-0.15)
luci.scatola((bx + 0.985, P0 + 0.035, bz + 0.22), (0.13, 0.003, 0.11), "#1b5f9e", r=0, ry=-0.15)
for i in range(6):
    k.cilindro((bx + 0.93 + (i % 3) * 0.045, P0 + 0.037, bz + 0.31 + (i // 3) * 0.045), 0.013, 0.013, 0.012, (LIME, ARANCIO, BIANCO)[i % 3], lati=14, r=0)
k.tubo([(bx + 0.98, P0 + 0.02, bz + 0.14), (bx + 0.95, P0 + 0.01, bz - 0.1), (bx + 0.6, P0 + 0.01, bz - 0.36), (bx - 0.3, P0 + 0.01, bz - 0.36), (bx - 0.62, P0 + 0.03, bz - 0.06)], 0.008, NERO, "fabric", 6, curva=0.06)
# Schermo del programma: la figura la mette il gioco (robotics/index.ts).
mx, mz, mg = bx + 0.72, bz - 0.24, -0.3
q = lambda px, py, pz: (mx + px * math.cos(mg) + pz * math.sin(mg), 1.32 + py, mz - px * math.sin(mg) + pz * math.cos(mg))
k.scatola(q(0, 0, 0), (0.62, 0.38, 0.026), NERO, r=0.008, giri=2, ry=mg)
k.scatola(q(0, 0, -0.026), (0.3, 0.18, 0.03), FERRO, r=0.01, ry=mg)
k.scatola(q(0, -0.24, -0.045), (0.045, 0.36, 0.016), FERRO, "metal", r=0.004, ry=mg)
k.scatola(q(0, P0 + 0.006 - 1.32, -0.02), (0.24, 0.012, 0.17), FERRO, "metal", r=0.004, ry=mg)
posa("metal_stool_02", (-1.95, 0, -3.35), ry=0.4, peso=1.4)

# ---------------------------------------------------------------- pinze appese accanto alla porta
px = -3.1
pezzo("sud", -px, 2.05, 0.03, (2.7, 1.35, 0.03), "#59626e", "paint", r=0.006, peso=1.2)
for y in (1.36, 2.74):
    pezzo("sud", -px, y, 0.05, (2.76, 0.05, 0.08), NERO, r=0.006)
pezzo("sud", -px, 2.705, 0.075, (2.6, 0.01, 0.03), BIANCO, dove=luci, r=0)
luce((px, 2.69, Z - 0.11), (2.6, 0.03), 13, "#f4f6ff", (0, -1, -0.35))
for i in range(4):
    segno = k.segna()
    braccio.mano(k, (0, 0.03, -0.03, 0.05)[i])
    k.trasforma(segno, Matrix.Translation(P(px - 0.98 + i * 0.6, 2.42, Z - 0.13)) @ Matrix.Scale(1.15, 4))
    k.scatola((px - 0.98 + i * 0.6, 2.44, Z - 0.06), (0.16, 0.06, 0.06), NERO, "metal", r=0.006)
    k.scatola((px - 0.98 + i * 0.6, 1.72, Z - 0.05), (0.26, 0.07, 0.008), BIANCO, r=0)
    k.scatola((px - 1.02 + i * 0.6, 1.72, Z - 0.055), (0.14, 0.014, 0.004), NERO, r=0)
for i, x in enumerate((1.05, 1.15, 1.25)):
    posa("screwdrivers_02", (px + x, 2.35, Z - 0.05), solo=["screwdrivers_02_a" if i % 2 else "screwdrivers_02_b"], centro=(0, 0, 0) if i % 2 else (-0.075, 0, 0), rx=math.pi / 2, scala=1.25, peso=2)


# ---------------------------------------------------------------- ricarica dei robottini
def robottino(x, z, giro, tinta, occhi):
    c, s = math.cos(giro), math.sin(giro)
    q = lambda px, py, pz: (x + px * c + pz * s, py, z - px * s + pz * c)
    k.scatola(q(0, 0.36, 0), (0.44, 0.36, 0.56), GRIGIO, r=0.07, giri=4, ry=giro, peso=1.5)
    k.scatola(q(0, 0.175, 0), (0.38, 0.09, 0.5), NERO, r=0.02, giri=2, ry=giro)
    k.scatola(q(0, 0.555, -0.03), (0.4, 0.05, 0.46), tinta, r=0.022, giri=3, ry=giro)
    k.scatola(q(0, 0.4, 0.262), (0.33, 0.2, 0.05), NERO, r=0.022, giri=3, ry=giro)
    for sx in (-1, 1):
        luci.scatola(q(sx * 0.07, 0.42, 0.289), (0.045, 0.07, 0.004), occhi, r=0, ry=giro)
        for pz in (-0.19, 0.0, 0.19):
            k.cilindro(q(sx * 0.225, 0.1, pz), 0.1, 0.1, 0.07, "#2b2f34", "fabric", 22, r=0.014, rz=math.pi / 2, ry=giro)
            k.cilindro(q(sx * 0.262, 0.1, pz), 0.05, 0.046, 0.01, ACCIAIO, "metal", 18, rz=math.pi / 2, ry=giro)
        k.scatola(q(sx * 0.222, 0.4, -0.05), (0.012, 0.05, 0.3), tinta, r=0.004, ry=giro)
    luci.scatola(q(0, 0.33, 0.289), (0.09, 0.012, 0.004), occhi, r=0, ry=giro)
    k.tubo([q(0.14, 0.57, -0.2), q(0.14, 0.86, -0.22)], 0.006, NERO, lati=6)
    luci.cilindro(q(0.14, 0.87, -0.22), 0.016, 0.016, 0.02, tinta, lati=12, r=0)


for x, tinta, giro in ((2.35, ARANCIO, math.pi + 0.12), (3.4, BLU, math.pi - 0.1)):
    k.scatola((x, 0.012, 3.4), (0.8, 0.024, 1.0), NERO, "metal", r=0.006)
    for s in (-1, 1):
        luci.scatola((x + s * 0.385, 0.026, 3.4), (0.014, 0.004, 0.94), LIME, r=0)
    k.scatola((x, 0.62, Z - 0.09), (0.62, 1.1, 0.16), "#5d6b7c", "paint", r=0.02, giri=2)
    luci.scatola((x, 0.95, Z - 0.173), (0.3, 0.24, 0.004), "#17406b", r=0)
    # Batteria che si riempie.
    for i in range(4):
        luci.scatola((x - 0.09 + i * 0.06, 0.95, Z - 0.177), (0.04, 0.12, 0.002), LIME if i < (3 if x < 3 else 2) else "#2b5a86", r=0)
    k.tubo([(x + 0.2, 0.7, Z - 0.17), (x + 0.24, 0.6, Z - 0.26), (x + 0.2, 0.3, Z - 0.28), (x + 0.1, 0.35, Z - 0.42)], 0.012, NERO, "fabric", 8, curva=0.05)
    robottino(x, 3.36, giro, tinta, CIANO)

# ---------------------------------------------------------------- piano dei pezzi sotto la finestra
wx, wz, wl, wd = 4.66, -0.2, 4.4, 0.75
k.scatola((wx, PIANO - 0.022, wz), (wd, 0.044, wl), QUERCIA, "wood", r=0.008, peso=1.6)
for i in range(4):
    z = wz - wl / 2 + 0.55 + i * 1.1
    if i == 2:
        k.scatola((wx + 0.1, 0.4, z), (0.5, 0.03, 1.06), QUERCIA, "wood", r=0.004)
        continue
    k.scatola((wx + 0.02, 0.46, z), (wd - 0.12, 0.8, 1.08), "#5d6b7c", "paint", r=0.008)
    for j, h in enumerate((0.16, 0.16, 0.2, 0.2)):
        y = 0.84 - sum((0.16, 0.16, 0.2, 0.2)[:j]) - h / 2
        k.scatola((wx - 0.318, y, z), (0.02, h - 0.012, 1.04), "#687789", "paint", r=0.005)
        k.scatola((wx - 0.335, y + h / 2 - 0.04, z), (0.018, 0.016, 0.4), ACCIAIO, "metal", r=0.004)
k.scatola((wx + 0.02, 0.04, wz), (wd - 0.16, 0.08, wl - 0.04), NERO, r=0.004)


def ruota(x, y, z, r, denti, spesso, tinta):
    k.cilindro((x, y + spesso / 2, z), r, r, spesso, tinta, "metal", 28, r=0.002)
    for i in range(denti):
        a = i / denti * math.tau
        k.scatola((x + (r + 0.008) * math.cos(a), y + spesso / 2, z - (r + 0.008) * math.sin(a)), (0.022, spesso, 0.016), tinta, "metal", r=0, ry=a)
    k.cilindro((x, y + spesso + 0.002, z), r * 0.36, r * 0.36, 0.012, NERO, "metal", 20, r=0.002)


ruota(4.5, P0, -0.35, 0.09, 18, 0.03, ACCIAIO)
ruota(4.6, P0, -0.17, 0.06, 13, 0.03, "#b58a2c")
ruota(4.72, P0, -0.42, 0.045, 10, 0.05, ACCIAIO)
for i in range(3):
    z = 0.12 + i * 0.2
    k.cilindro((4.62, P0 + 0.055, z), 0.055, 0.055, 0.15, (NERO, "#1f5fae", ARANCIO)[i], "metal", 26, r=0.006, rz=math.pi / 2)
    k.cilindro((4.52, P0 + 0.055, z), 0.04, 0.04, 0.05, ACCIAIO, "metal", 22, r=0.003, rz=math.pi / 2)
    k.cilindro((4.47, P0 + 0.055, z), 0.009, 0.009, 0.07, ACCIAIO, "metal", 12, r=0, rz=math.pi / 2)
# Avambraccio smontato sul suo cavalletto.
for z in (0.98, 1.5):
    k.scatola((4.62, P0 + 0.07, z), (0.2, 0.14, 0.03), NERO, "metal", r=0.004)
segno = k.segna()
braccio.avambraccio(k)
k.trasforma(segno, Matrix.Translation(P(4.62, P0 + 0.23, 0.9)) @ Matrix.Rotation(-math.pi / 2, 4, "Z") @ Matrix.Scale(0.75, 4))
posa("classic_laptop", (4.6, P0, -1.05), ry=-math.pi / 2 + 0.15, scala=0.72, peso=2)
posa("metal_tool_chest", (4.68, P0, -1.9), ry=-math.pi / 2, scala=0.9, peso=1.5)
posa("pliers", (4.42, P0 + 0.012, -0.68), ry=0.5, scala=1.1, peso=2)
posa("plastic_crate_02", (4.72, 0.42, 0.75), ry=math.pi / 2, scala=0.9, peso=1.1)

# ---------------------------------------------------------------- scaffale a ovest
for dz in (-0.7, 0.7):
    posa("steel_frame_shelves_01", (-4.7, 0, 1.1 + dz), ry=math.pi / 2, scala=0.115, peso=1.0)
for j, y in enumerate((0.153, 0.734, 1.317, 1.899, 2.449)):
    z = -0.05
    while z < 2.2:
        scelta = random.random()
        if j in (2, 3) and scelta < 0.45:
            collo(k, -4.68, y, z, 0.24, (ARANCIO, "#2d6cb0", "#6f8f3a")[random.randrange(3)], random.uniform(-0.1, 0.1))
            z += 0.33
        elif scelta < 0.55 and j < 4:
            posa("plastic_crate_02", (-4.7, y, z + 0.1), ry=math.pi / 2, scala=0.95, peso=1.1)
            z += 0.56
        elif scelta < 0.85:
            posa("cardboard_box_01", (-4.7, y, z + 0.08), ry=random.uniform(-0.12, 0.12), scala=0.85, peso=1.1)
            z += 0.5
        else:
            z += 0.3
for x, z, a in ((-4.5, 3.5, 0.6), (4.55, -3.45, 2.4)):
    posa("potted_plant_02", (x, 0, z), ry=a, scala=1.45, peso=1.3)

# ---------------------------------------------------------------- piste di luce dalla porta
for pista in ([(-0.35, 4.3), (-0.35, 1.7), (-1.4, 0.65), (-2.85, 0.65), (-3.45, 0.05), (-3.45, -1.85)], [(0.35, 4.3), (0.35, 0.35)]):
    for a, b in zip(pista, pista[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]
        lungo, giro = math.hypot(dx, dz) + 0.045, -math.atan2(dz, dx)
        c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        k.scatola((c[0], 0.0015, c[1]), (lungo + 0.05, 0.003, 0.11), NERO, "metal", r=0, ry=giro, peso=0.5)
        luci.scatola((c[0], 0.004, c[1]), (lungo, 0.003, 0.045), BLU, r=0, ry=giro)
    x, z = pista[-1]
    k.cilindro((x, 0.002, z), 0.15, 0.15, 0.004, NERO, "metal", 28, r=0)
    luci.cilindro((x, 0.004, z), 0.105, 0.105, 0.005, CIANO, lati=28, r=0)
    k.cilindro((x, 0.005, z), 0.06, 0.06, 0.007, NERO, "metal", 24, r=0)

# ---------------------------------------------------------------- unione
pezzi = unisci(k, luci, posati)
if MODO == "conta":
    sys.exit()
for ob in mobili:
    # Si muovono: la loro ombra non può restare sul pavimento.
    ob.visible_shadow = ob.visible_diffuse = False

mondo = bpy.data.worlds.new("cielo")
bpy.context.scene.world = mondo
mondo.use_nodes = True
sfondo = next(n for n in mondo.node_tree.nodes if n.type == "BACKGROUND")
sfondo.inputs[0].default_value = (*lineare("#c4d8ee"), 1)
sfondo.inputs[1].default_value = 2.6
sole((-0.75, -0.6, 0.34), 7, "#ffe0bc")
for u, w, sotto, sopra in VANI["est"]:
    ingresso = luce(LATI["est"][0](u, (sotto + sopra) / 2, -0.32), (w, sopra - sotto), 1, "#ffffff", (-1, 0, 0))
    ingresso.data.cycles.is_portal = True
fuori = Cantiere("vicine")
pezzo("sud", 0, 1.5, -0.95, (3.4, 3.8, 0.02), "#d5e2f2", "paint", dove=fuori, r=0)
for s in (-1, 1):
    pezzo("sud", s * 1.7, 1.5, -0.65, (0.02, 3.8, 0.6), "#707070", "paint", dove=fuori, r=0)
pezzo("sud", 0, 3.4, -0.65, (3.4, 0.02, 0.6), "#303030", "paint", dove=fuori, r=0)
pezzo("sud", 0, -0.02, -0.65, (3.4, 0.02, 0.6), "#8a8d90", "paint", dove=fuori, r=0)
fuori.oggetto(materiale_luce("vicine", 0.5))

if MODO == "prova":
    fotografa(USCITA, (
        ("porta", (0.3, 1.9, 3.9), (0.1, 1.2, -2), 17), ("banco", (-2.5, 1.75, -1.2), (-3.5, 1.05, -3.5), 24),
        ("robottini", (0.2, 1.8, 0.6), (3.6, 0.6, 3.4), 18), ("finestra", (-2.6, 2.0, 2.4), (4.4, 1.0, -0.8), 18),
        ("ovest", (2.6, 1.9, 0.9), (-4.2, 1.2, 2.4), 18), ("cella", (-1.2, 1.7, 1.0), (0.6, 1.2, -1.6), 22),
    ))
    sys.exit()

cuoci_stanza(*pezzi, USCITA, LATO, CAMPIONI, mobili)
