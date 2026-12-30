"""Sicurezza e reti: modella, arreda, cuoce la luce, esporta.

blender -b --factory-startup -P rete.py -- <ridotti> <uscita> [conta|prova|bozza|finale]
"""
import json
import math
import random
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).parent))
from officina import *  # noqa: E402,F403

RIDOTTI, USCITA, MODO = sys.argv[sys.argv.index("--") + 1 :]
USCITA = Path(USCITA)
USCITA.mkdir(parents=True, exist_ok=True)
ELENCO = json.loads((Path(__file__).parent / "rete.json").read_text())["modelli"]
LATO, CAMPIONI = {"conta": (0, 1), "prova": (0, 64), "bozza": (1536, 96), "finale": (1536, 512)}[MODO]
random.seed(12)
bpy.ops.wm.read_factory_settings(use_empty=True)
cicli(CAMPIONI)

# Pianta: le stesse misure stanno in src/content/rooms/garage-network.ts.
X, Z, ALTO = 4.85, 4.1, 5.05
PORTA_ALTA, PORTA = 2.9, 1.6
VANI = {"nord": [], "est": [(-0.4, 3.6, 1.3, 4.1)], "sud": [], "ovest": [(-PORTA, 2.0, 0, PORTA_ALTA)]}

NERO, FERRO, ACCIAIO, QUERCIA, GRAFITE = "#23262b", "#3a3f47", "#a9adb2", "#c08f5c", "#46556b"
ARANCIO, LIME, CHIARO, MARE, OTTONE = "#fa9f0b", "#8fdc14", "#7f8da1", "#1f4270", "#b58a2c"
BLU, CIANO, BIANCO = "#1f8bff", "#38d0ff", "#dfe3e6"
PARETE = "#34689f"

k = Cantiere("rete")
luci = Cantiere("luci")
m = Magazzino(RIDOTTI, ELENCO)
posati = []
posa = lambda *a, **b: posati.extend(m.posa(*a, **b))
stanza = Stanza(k, luci, X, Z, ALTO, VANI)
pezzo = stanza.pezzo


def girato(x, z, giro):
    """Da coordinate del mobile a coordinate della stanza."""
    c, s = math.cos(giro), math.sin(giro)
    return lambda px, py, pz: (x + px * c + pz * s, py, z - px * s + pz * c)


# ---------------------------------------------------------------- guscio
# Pavimento tecnico a quadrotti: sotto passano i cavi.
k.lastra([(-X, 0, Z), (X, 0, Z), (X, 0, -Z), (-X, 0, -Z)], "#6b7683", "concrete", peso=1.1)
k.lastra([(-X, ALTO, -Z), (X, ALTO, -Z), (X, ALTO, Z), (-X, ALTO, Z)], "#343a42", "plaster", peso=0.3)
for i in range(-6, 7):
    k.scatola((i * 0.75, 0.0008, 0), (0.012, 0.0016, Z * 2), "#414951", r=0, peso=0.3)
for i in range(-5, 6):
    k.scatola((0, 0.0008, i * 0.75), (X * 2, 0.0016, 0.012), "#414951", r=0, peso=0.3)
stanza.pareti(GRAFITE, {"nord": (PARETE, "paint"), "sud": (PARETE, "paint"), "est": (CHIARO, "concrete"), "ovest": (CHIARO, "concrete")})
for lato in ("nord", "sud"):
    for i in range(8):
        pezzo(lato, -X + 0.63 + i * 1.2, 3.1, 0.012, (1.17, 3.76, 0.024), PARETE, r=0.008, peso=0.8)
for u, w, sotto, sopra in VANI["est"]:
    stanza.finestra("est", u, w, sotto, sopra, 5)
stanza.portale("ovest", -PORTA, 2.0, PORTA_ALTA)
stanza.soffitto((-2.6, 0.4), X)
stanza.sospesa((-2.0, -2.35), (2.8, -2.35), 3.95, 130)
stanza.sospesa((-3.9, 0.7), (3.7, 0.7), 3.5, 170)
stanza.sospesa((3.7, -2.0), (3.7, 1.2), 3.1, 60)

# ---------------------------------------------------------------- schermo grande a nord
SX = 0.4
pezzo("nord", SX, 3.0, 0.06, (5.36, 2.1, 0.1), NERO, r=0.014)
for s in (-1, 1):
    pezzo("nord", SX + s * 2.7, 3.0, 0.07, (0.02, 2.1, 0.06), BLU, dove=luci, r=0)
    # Due colonne di metallo con un filo di luce chiudono la parete.
    pezzo("nord", SX + s * 3.05, 2.5, 0.09, (0.34, 4.9, 0.18), GRAFITE, "paint", r=0.02, giri=2)
    pezzo("nord", SX + s * 3.05, 2.6, 0.184, (0.03, 3.6, 0.008), CIANO, dove=luci, r=0)
luce((SX, 3.0, -Z + 0.2), (5.1, 1.8), 46, "#5fb4ff", (0, -0.15, 1))

# ---------------------------------------------------------------- plancia di controllo
PIANO = 0.78
CX, CZ, ALA = SX, -1.95, 0.42
PEZZI_PLANCIA = [(CX, CZ, 0.0, 1.5)]
for s in (-1, 1):
    largo = 1.25
    x = CX + s * (0.75 + math.cos(ALA) * largo / 2 + 0.02)
    PEZZI_PLANCIA.append((x, CZ + math.sin(ALA) * largo / 2 + 0.02, s * -ALA, largo))
for x, z, giro, largo in PEZZI_PLANCIA:
    q = girato(x, z, giro)
    k.scatola(q(0, PIANO - 0.025, 0), (largo, 0.05, 0.86), QUERCIA, "wood", r=0.01, giri=2, ry=giro, peso=1.7)
    k.scatola(q(0, 0.4, -0.3), (largo - 0.04, 0.68, 0.1), GRAFITE, "paint", r=0.012, ry=giro)
    k.scatola(q(0, 0.05, -0.3), (largo - 0.02, 0.1, 0.14), NERO, r=0.006, ry=giro)
    luci.scatola(q(0, 0.7, -0.352), (largo - 0.1, 0.014, 0.004), CIANO, r=0, ry=giro)
    luci.scatola(q(0, PIANO - 0.062, 0.4), (largo - 0.12, 0.012, 0.008), BLU, r=0, ry=giro)
    k.scatola(q(0, PIANO - 0.075, 0.4), (largo - 0.06, 0.03, 0.03), NERO, "metal", r=0.004, ry=giro)
    for sx in (-1, 1):
        k.scatola(q(sx * (largo / 2 - 0.05), 0.36, 0.05), (0.04, 0.7, 0.62), NERO, "metal", r=0.006, ry=giro)
    # Schermo: la figura la mette il gioco (network/index.ts).
    k.scatola(q(0, PIANO + 0.36, -0.2), (1.02, 0.46, 0.03), NERO, r=0.008, giri=2, ry=giro)
    k.scatola(q(0, PIANO + 0.34, -0.23), (0.4, 0.2, 0.03), FERRO, r=0.01, ry=giro)
    k.scatola(q(0, PIANO + 0.15, -0.25), (0.05, 0.3, 0.02), FERRO, "metal", r=0.004, ry=giro)
    k.scatola(q(0, PIANO + 0.008, -0.23), (0.28, 0.014, 0.18), FERRO, "metal", r=0.004, ry=giro)
    # Tastiera e mouse.
    k.scatola(q(-0.04, PIANO + 0.012, 0.17), (0.46, 0.018, 0.16), NERO, r=0.006, giri=2, ry=giro)
    for riga in range(4):
        k.scatola(q(-0.04, PIANO + 0.023, 0.115 + riga * 0.036), (0.42, 0.008, 0.026), "#4c5563", r=0, ry=giro)
    k.scatola(q(0.32, PIANO + 0.015, 0.18), (0.06, 0.03, 0.1), NERO, r=0.014, giri=3, ry=giro)
for x, z, a in ((CX - 0.35, -1.12, 0.3), (CX + 1.5, -0.86, 1.1)):
    posa("metal_stool_02", (x, 0, z), ry=a, peso=1.4)
# Tazza e taccuino.
k.cilindro((CX + 0.6, PIANO + 0.05, CZ + 0.25), 0.036, 0.04, 0.1, ARANCIO, lati=24, r=0.004)
k.cilindro((CX + 0.6, PIANO + 0.098, CZ + 0.25), 0.034, 0.034, 0.004, "#3b2415", lati=20, r=0)
k.scatola((CX - 0.62, PIANO + 0.01, CZ + 0.2), (0.17, 0.018, 0.24), "#2c5f9a", "fabric", r=0.004, ry=0.2)

# ---------------------------------------------------------------- armadi dei server a sud
AX, AZ, PASSO = 0.7, 3.62, 0.94
VERSO = -1


def armadio(cx, indice):
    fronte = AZ + VERSO * 0.37
    f = lambda dz: fronte - VERSO * dz
    k.scatola((cx, 0.05, AZ), (0.86, 0.1, 0.66), NERO, r=0.004)
    k.scatola((cx, 1.13, AZ - VERSO * 0.02), (0.9, 2.06, 0.68), NERO, "paint", r=0.012, giri=2)
    for dx in (-0.425, 0.425):
        k.scatola((cx + dx, 1.13, f(0.03)), (0.05, 2.02, 0.05), FERRO, "metal", r=0.006)
    luci.scatola((cx, 2.1, f(0)), (0.7, 0.02, 0.006), CIANO, r=0)
    for j in range(15):
        y = 0.24 + j * 0.122
        k.scatola((cx, y, f(0.045)), (0.78, 0.108, 0.05), ("#4d5661", "#5b6572", "#454d57")[(indice + j) % 3], "metal", r=0)
        if (indice * 3 + j) % 4 == 0:
            for n in range(4):
                k.scatola((cx - 0.26 + n * 0.175, y, f(0.018)), (0.155, 0.075, 0.008), "#87919d", "metal", r=0)
        elif (indice * 3 + j) % 4 == 2:
            # Pannello delle prese, con i cavi che scendono di lato.
            for n in range(8):
                k.scatola((cx - 0.3 + n * 0.062, y, f(0.0185)), (0.034, 0.034, 0.004), "#15171a", r=0)
            for n in range(0, 8, 3):
                a = cx - 0.3 + n * 0.062
                k.tubo(
                    [(a, y, f(0.01)), (a, y - 0.03, f(-0.05)), (cx + 0.3, y - 0.09, f(-0.06)), (cx + 0.37, y - 0.2, f(-0.03)), (cx + 0.37, y - 0.42 if y > 0.7 else 0.12, f(-0.02))],
                    0.0075, (BLU, ARANCIO, LIME)[n // 3], lati=4,
                )
        else:
            for n in range(9):
                k.scatola((cx - 0.31 + n * 0.054, y, f(0.0185)), (0.03, 0.06, 0.004), "#15171a", r=0)


for i in range(5):
    armadio(AX + (i - 2) * PASSO, i)
luce((AX, 2.7, 2.3), (4.4, 0.1), 62, "#a9d4ff", (0, -0.9, 1))
# Passerella dei cavi sopra gli armadi, con le calate.
for dz in (-0.17, 0.17):
    k.scatola((0, 2.75, 3.6 + dz), (2 * X, 0.08, 0.02), FERRO, "metal", peso=0.6)
for i in range(16):
    k.scatola((-4.6 + i * 0.61, 2.72, 3.6), (0.03, 0.016, 0.32), FERRO, "metal", r=0, peso=0.5)
for x in (-3.6, -0.6, 2.4, 4.4):
    for dz in (-0.17, 0.17):
        k.tubo([(x, 2.78, 3.6 + dz), (x, ALTO, 3.6 + dz)], 0.006, NERO, lati=5, peso=0.3)
for n, (dz, tinta) in enumerate(((-0.11, BLU), (-0.06, NERO), (-0.01, ARANCIO), (0.04, BLU), (0.09, NERO), (0.13, LIME))):
    k.tubo([(-X + i * 0.97, 2.755 + 0.008 * (n % 2), 3.6 + dz + 0.012 * math.sin(i * 1.9 + n)) for i in range(11)], 0.017, tinta, lati=6, peso=0.5)
for i in range(5):
    x = AX + (i - 2) * PASSO
    for n, tinta in enumerate((BLU, NERO, ARANCIO if i % 2 else LIME)):
        k.tubo([(x - 0.2 + n * 0.05, 2.74, 3.6), (x - 0.2 + n * 0.05, 2.5, 3.62), (x - 0.1 + n * 0.05, 2.32, 3.68), (x - 0.1 + n * 0.05, 2.14, 3.68)], 0.015, tinta, lati=6, curva=0.06)
# Unità di raffreddamento nell'angolo.
k.scatola((4.05, 1.1, 3.6), (1.0, 2.2, 0.76), "#5d6b7c", "paint", r=0.02, giri=2, peso=1.2)
k.scatola((4.05, 0.05, 3.6), (1.02, 0.1, 0.78), NERO, r=0.006)
for i in range(12):
    k.scatola((4.05, 0.3 + i * 0.075, 3.212), (0.82, 0.03, 0.02), NERO, r=0, rx=0.5)
for s in (-1, 1):
    k.cilindro((4.05 + s * 0.22, 1.62, 3.215), 0.18, 0.18, 0.03, NERO, lati=30, r=0.004, rx=math.pi / 2)
    for i in range(6):
        k.scatola((4.05 + s * 0.22, 1.62, 3.196), (0.3, 0.045, 0.006), "#4c5563", "metal", r=0, rz=i * math.pi / 6)
    k.cilindro((4.05 + s * 0.22, 1.62, 3.19), 0.045, 0.045, 0.02, ACCIAIO, "metal", 20, r=0.003, rx=math.pi / 2)
luci.scatola((4.05, 1.96, 3.216), (0.3, 0.09, 0.006), "#124a80", r=0)
for i in range(5):
    luci.scatola((3.95 + i * 0.05, 1.96, 3.212), (0.03, 0.05, 0.002), CIANO if i < 3 else LIME, r=0)

# ---------------------------------------------------------------- piedistallo del lucchetto di luce
PX, PZ = 0.4, 1.0
for y, h, r, tinta in ((0.03, 0.06, 0.72, NERO), (0.36, 0.6, 0.42, GRAFITE), (0.7, 0.1, 0.52, NERO)):
    k.cilindro((PX, y, PZ), r, r * (0.86 if h == 0.6 else 1), h, tinta, "paint", 40, r=0.014, peso=1.3)
luci.cilindro((PX, 0.066, PZ), 0.62, 0.62, 0.008, BLU, lati=40, r=0)
k.cilindro((PX, 0.068, PZ), 0.56, 0.56, 0.012, NERO, "metal", 40, r=0)
luci.cilindro((PX, 0.7, PZ), 0.526, 0.526, 0.022, CIANO, lati=40, r=0)
k.cilindro((PX, 0.757, PZ), 0.46, 0.44, 0.016, "#141a22", "metal", 40, r=0.004)
luci.cilindro((PX, 0.767, PZ), 0.36, 0.36, 0.006, CIANO, lati=40, r=0)
k.cilindro((PX, 0.768, PZ), 0.335, 0.335, 0.008, "#0e1218", "metal", 40, r=0)
for i in range(8):
    a = i / 8 * math.tau
    k.scatola((PX + 0.4 * math.cos(a), 0.36, PZ - 0.4 * math.sin(a)), (0.03, 0.5, 0.07), FERRO, "metal", r=0.006, ry=a)
luce((PX, 1.45, PZ), (0.5, 0.5), 9, "#57c4ff", (0, -1, 0))

# ---------------------------------------------------------------- tavolo delle reti sotto la finestra
BX, BZ, BL, BD, ALTEZZA = 4.2, -0.4, 3.0, 0.95, 0.9
P0 = ALTEZZA + 0.001
k.scatola((BX, ALTEZZA - 0.022, BZ), (BD, 0.044, BL), QUERCIA, "wood", r=0.008, peso=1.8)
for sz in (-1, 1):
    for sx in (-1, 1):
        k.scatola((BX + sx * (BD / 2 - 0.06), (ALTEZZA - 0.044) / 2, BZ + sz * (BL / 2 - 0.06)), (0.06, ALTEZZA - 0.044, 0.06), NERO, "metal", r=0.006)
    k.scatola((BX, 0.16, BZ + sz * (BL / 2 - 0.06)), (BD - 0.16, 0.05, 0.05), NERO, "metal", r=0.004)
k.scatola((BX - BD / 2 + 0.05, ALTEZZA - 0.07, BZ), (0.03, 0.05, BL - 0.18), NERO, "metal", r=0.004)
luci.scatola((BX - BD / 2 + 0.032, ALTEZZA - 0.07, BZ), (0.006, 0.014, BL - 0.24), LIME, r=0)
k.scatola((BX + 0.1, 0.2, BZ), (BD - 0.36, 0.03, BL - 0.1), QUERCIA, "wood", r=0.006, peso=1.1)
k.scatola((BX - 1.0, 0.006, BZ), (0.85, 0.012, 2.4), "#2c3034", "fabric", r=0.004, peso=1.1)
k.scatola((BX - 0.02, P0 + 0.004, BZ), (0.72, 0.008, BL - 0.3), "#232a33", "fabric", r=0.003, peso=1.5)
# Computer, router, armadio di strada e server: il viaggio di un messaggio, da sinistra a destra di chi guarda.
posa("classic_laptop", (BX + 0.02, P0 + 0.008, BZ - 1.05), ry=-math.pi / 2, scala=0.72, peso=2)
rz = BZ - 0.3
k.scatola((BX + 0.05, P0 + 0.04, rz), (0.2, 0.05, 0.32), "#39424e", r=0.016, giri=3)
for i in range(4):
    luci.scatola((BX - 0.052, P0 + 0.045, rz - 0.09 + i * 0.045), (0.004, 0.01, 0.018), (LIME, LIME, CIANO, ARANCIO)[i], r=0)
for i, a in ((-1, -0.22), (0, 0.0), (1, 0.22)):
    k.cilindro((BX + 0.13, P0 + 0.17, rz + i * 0.13 + a * 0.12), 0.011, 0.008, 0.24, NERO, lati=12, r=0.002, rx=a)
gz = BZ + 0.38
k.scatola((BX + 0.05, P0 + 0.025, gz), (0.26, 0.04, 0.36), "#7b8087", "concrete", r=0.006)
k.scatola((BX + 0.07, P0 + 0.2, gz), (0.2, 0.32, 0.3), "#6f8f3a", "paint", r=0.01, giri=2)
k.scatola((BX + 0.07, P0 + 0.37, gz), (0.24, 0.024, 0.34), "#5c7730", "paint", r=0.008)
k.scatola((BX - 0.034, P0 + 0.2, gz), (0.008, 0.28, 0.26), "#1b2027", r=0)
for i in range(3):
    luci.scatola((BX - 0.04, P0 + 0.12 + i * 0.07, gz), (0.004, 0.008, 0.2), (CIANO, LIME, CIANO)[i], r=0)
    k.scatola((BX - 0.041, P0 + 0.145 + i * 0.07, gz), (0.004, 0.02, 0.2), "#4c5563", r=0)
sz = BZ + 1.05
k.scatola((BX + 0.05, P0 + 0.16, sz), (0.3, 0.3, 0.4), NERO, "metal", r=0.012, giri=2)
for i in range(4):
    k.scatola((BX - 0.103, P0 + 0.055 + i * 0.07, sz), (0.012, 0.056, 0.36), "#5b6572", "metal", r=0.002)
    for n in range(5):
        k.scatola((BX - 0.11, P0 + 0.055 + i * 0.07, sz + 0.02 + n * 0.028), (0.003, 0.032, 0.014), "#15171a", r=0)
    luci.scatola((BX - 0.111, P0 + 0.055 + i * 0.07, sz - 0.14), (0.003, 0.014, 0.014), LIME if i % 2 else CIANO, r=0)
# Il cavo che li unisce e i punti di luce del messaggio.
tappe = [BZ - 0.88, rz - 0.18, rz + 0.18, gz - 0.2, gz + 0.2, sz - 0.22]
for a, b in zip(tappe[::2], tappe[1::2]):
    k.tubo([(BX - 0.02, P0 + 0.022, a), (BX - 0.12, P0 + 0.016, a + (b - a) * 0.3), (BX - 0.12, P0 + 0.016, a + (b - a) * 0.7), (BX - 0.02, P0 + 0.022, b)], 0.008, BLU, "fabric", 8, curva=0.03)
    luci.cilindro((BX - 0.12, P0 + 0.018, (a + b) / 2), 0.015, 0.015, 0.016, CIANO, lati=16, r=0)


def lucchetto(cx, cy, cz, lato, tinta, giro=0.0, aperto=False):
    """Lucchetto in piedi con il fronte verso +z del mobile."""
    q = girato(cx, cz, giro)
    k.scatola(q(0, cy + lato * 0.42, 0), (lato, lato * 0.84, lato * 0.42), tinta, "metal", r=lato * 0.1, giri=3, ry=giro)
    k.cilindro(q(0, cy + lato * 0.48, lato * 0.215), lato * 0.13, lato * 0.13, lato * 0.03, NERO, lati=18, r=0, rx=math.pi / 2, ry=giro)
    k.scatola(q(0, cy + lato * 0.32, lato * 0.215), (lato * 0.08, lato * 0.22, lato * 0.03), NERO, r=0, ry=giro)
    alza = lato * 0.22 if aperto else 0
    arco = [q(-lato * 0.3, cy + lato * (1.0 if aperto else 0.8), 0)] + [
        q(-lato * 0.3 * math.cos(a), cy + lato * 1.1 + alza + lato * 0.3 * math.sin(a), 0) for a in [i / 8 * math.pi for i in range(9)]
    ] + [q(lato * 0.3, cy + lato * 0.8, 0)]
    k.tubo(arco, lato * 0.075, ACCIAIO, "metal", 10)


def chiave(cx, cy, cz, lungo, tinta, giro):
    """Chiave appoggiata sul piano."""
    q = girato(cx, cz, giro)
    k.cilindro(q(0, cy, 0), lungo * 0.2, lungo * 0.2, 0.008, tinta, "metal", 22, r=0.001)
    k.cilindro(q(0, cy + 0.001, 0), lungo * 0.08, lungo * 0.08, 0.009, NERO, lati=14, r=0)
    k.scatola(q(lungo * 0.5, cy, 0), (lungo * 0.66, 0.007, lungo * 0.09), tinta, "metal", r=0, ry=giro)
    for i in range(3):
        k.scatola(q(lungo * (0.6 + i * 0.1), cy, lungo * 0.08), (lungo * 0.05, 0.007, lungo * (0.1 + 0.04 * (i % 2))), tinta, "metal", r=0, ry=giro)


lucchetto(BX - 0.26, P0 + 0.008, BZ + 0.05, 0.1, OTTONE, -math.pi / 2 + 0.3)
chiave(BX - 0.33, P0 + 0.013, BZ + 0.25, 0.12, ACCIAIO, 0.9)
posa("plastic_crate_02", (BX + 0.1, 0.216, BZ - 0.85), ry=math.pi / 2, scala=0.95, peso=1.1)
posa("cardboard_box_01", (BX + 0.12, 0.216, BZ + 0.1), ry=0.12, scala=0.9, peso=1.1)
posa("cardboard_box_01", (BX + 0.1, 0.216, BZ + 0.8), ry=-0.1, scala=0.9, peso=1.1)

# ---------------------------------------------------------------- parete dei lucchetti e mobile basso a ovest
UX, OZ = -X, -1.75
pezzo("ovest", -OZ, 2.2, 0.03, (2.7, 1.45, 0.03), "#3f4c5e", "paint", r=0.006, peso=1.2)
for y in (1.46, 2.94):
    pezzo("ovest", -OZ, y, 0.05, (2.76, 0.05, 0.08), NERO, r=0.006)
pezzo("ovest", -OZ, 2.905, 0.075, (2.6, 0.01, 0.03), BIANCO, dove=luci, r=0)
luce((UX + 0.11, 2.89, OZ), (0.03, 2.6), 14, "#f4f6ff", (0.35, -1, 0))
grandi = [(-1.0, 2.05, 0.34, OTTONE), (-0.42, 2.2, 0.24, "#2d6cb0"), (0.02, 2.02, 0.28, ARANCIO), (0.5, 2.2, 0.22, ACCIAIO), (0.98, 2.04, 0.32, "#6f8f3a")]
for i, (dz, y, lato, tinta) in enumerate(grandi):
    lucchetto(UX + 0.055 + lato * 0.22, y, OZ + dz, lato, tinta, math.pi / 2, aperto=i == 3)
    pezzo("ovest", -(OZ + dz), y - 0.07, 0.05, (0.26, 0.05, 0.008), BIANCO, r=0)
    pezzo("ovest", -(OZ + dz) + 0.03, y - 0.07, 0.055, (0.15, 0.012, 0.004), NERO, r=0)
# Una fila di chiavi appese sotto.
for i in range(9):
    z, tinta, lungo = OZ - 1.08 + i * 0.27, (OTTONE, ACCIAIO, "#2d6cb0")[i % 3], 0.17 + 0.03 * (i % 2)
    pezzo("ovest", -z, 1.8, 0.06, (0.02, 0.02, 0.05), NERO, r=0)
    k.cilindro((UX + 0.075, 1.77, z), lungo * 0.2, lungo * 0.2, 0.012, tinta, "metal", 22, r=0.001, rz=math.pi / 2)
    k.scatola((UX + 0.075, 1.77 - lungo * 0.5, z), (0.01, lungo * 0.66, lungo * 0.1), tinta, "metal", r=0)
    for n in range(3):
        k.scatola((UX + 0.075, 1.77 - lungo * (0.6 + n * 0.1), z + lungo * 0.09), (0.01, lungo * 0.05, lungo * (0.1 + 0.04 * (n % 2))), tinta, "metal", r=0)
mz, ml, md, mh = OZ, 2.8, 0.55, 0.82
k.scatola((UX + 0.12 + md / 2, mh - 0.02, mz), (md, 0.04, ml), QUERCIA, "wood", r=0.008, peso=1.5)
k.scatola((UX + 0.12 + md / 2, 0.06, mz), (md - 0.08, 0.12, ml - 0.06), NERO, r=0.006)
for i in range(4):
    z = mz - ml / 2 + (i + 0.5) * ml / 4
    k.scatola((UX + 0.1 + md / 2, 0.46, z), (md - 0.04, 0.68, ml / 4 - 0.01), "#5d6b7c", "paint", r=0.008)
    k.scatola((UX + 0.09 + md, 0.46, z), (0.02, 0.64, ml / 4 - 0.04), "#687789", "paint", r=0.005)
    k.scatola((UX + 0.108 + md, 0.62, z + (0.24 if i % 2 == 0 else -0.24)), (0.016, 0.18, 0.018), ACCIAIO, "metal", r=0.004)
qx = UX + 0.12 + md / 2
posa("cardboard_box_01", (qx, mh, mz + 1.05), ry=math.pi / 2 + 0.1, scala=0.8, peso=1.2)
# Apparecchi di scorta impilati.
for i, (tinta, giro) in enumerate((("#39424e", 0.05), ("#4d5661", -0.06), ("#39424e", 0.1))):
    k.scatola((qx, mh + 0.032 + i * 0.062, mz + 0.35), (0.3, 0.05, 0.44), tinta, "metal", r=0.008, giri=2, ry=giro)
    for n in range(6):
        k.scatola(girato(qx, mz + 0.35, giro)(0.151, mh + 0.03 + i * 0.062, -0.15 + n * 0.05), (0.004, 0.022, 0.03), "#15171a", r=0, ry=giro)
# Rotolo di cavo.
for i in range(5):
    r = 0.13 - 0.006 * (i % 2)
    k.tubo([(qx + r * math.cos(t / 20 * math.tau), mh + 0.014 + i * 0.02, mz - 0.35 + r * math.sin(t / 20 * math.tau)) for t in range(21)], 0.011, BLU, "fabric", 6)
posa("potted_plant_02", (qx, mh, mz - 1.0), ry=1.1, scala=0.8, peso=1.4)
posa("potted_plant_02", (-4.4, 0, 3.55), ry=0.4, scala=1.45, peso=1.3)
posa("potted_plant_02", (4.35, 0, -3.55), ry=2.2, scala=1.45, peso=1.3)

# ---------------------------------------------------------------- piste di luce dalla porta
stanza.pista((-5.05, PORTA - 0.35), (-1.3, PORTA - 0.35), (-0.9, 1.0), (-0.55, 1.0))
stanza.pista((-5.05, PORTA + 0.35), (-1.0, PORTA + 0.35), (-0.45, 2.45), (2.2, 2.45), (2.95, 1.7), (2.95, -0.4))
stanza.pista((PX, 0.1), (PX, -0.7))

# ---------------------------------------------------------------- unione
pezzi = unisci(k, luci, posati)
if MODO == "conta":
    sys.exit()
stanza.cielo((-0.75, -0.6, 0.34))

if MODO == "prova":
    fotografa(USCITA, (
        ("porta", (-4.5, 1.9, 1.7), (1.5, 1.1, -0.6), 17), ("plancia", (0.9, 1.9, 1.9), (0.3, 1.3, -3), 18),
        ("armadi", (-1.6, 1.8, -0.4), (1.6, 1.2, 3.6), 18), ("tavolo", (2.6, 1.75, -0.7), (4.4, 0.95, -0.4), 20),
        ("lucchetti", (-1.6, 1.8, -0.3), (-4.8, 1.5, -1.9), 20), ("alto", (0.2, 4.4, 3.4), (0.2, 0.2, -0.8), 14),
    ))
    sys.exit()

cuoci_stanza(*pezzi, USCITA, LATO, CAMPIONI)
