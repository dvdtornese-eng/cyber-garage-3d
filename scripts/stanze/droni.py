"""Droni: modella, arreda, cuoce la luce, esporta.

blender -b --factory-startup -P droni.py -- <ridotti> <uscita> [conta|prova|bozza|finale]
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
ELENCO = json.loads((Path(__file__).parent / "droni.json").read_text())["modelli"]
LATO, CAMPIONI = {"conta": (0, 1), "prova": (0, 64), "bozza": (1536, 96), "finale": (1536, 512)}[MODO]
random.seed(6)
bpy.ops.wm.read_factory_settings(use_empty=True)
cicli(CAMPIONI)

# Pianta: le stesse misure stanno in src/content/rooms/garage-drones.ts.
X, Z, ALTO = 7.1, 3.6, 5.05
PORTA_ALTA = 2.9
VERSO_STAMPA = 1.5  # lungo la parete sud `u` cresce verso ovest
VANI = {
    "nord": [(2.75, 2.5, 1.3, 4.3), (5.55, 2.5, 1.3, 4.3)], "ovest": [],
    "sud": [(VERSO_STAMPA, 2.0, 0, PORTA_ALTA)],
    "est": [(0.0, 4.6, 1.3, 4.3)],
}

NERO, FERRO, ACCIAIO, QUERCIA, GRAFITE = "#23262b", "#3a3f47", "#a9adb2", "#c08f5c", "#46556b"
ARANCIO, LIME, CHIARO, NOTTE, GIALLO = "#fa9f0b", "#8fdc14", "#8b96a3", "#3f4d64", "#e3b413"
BLU, CIANO, BIANCO, CALCE = "#1f8bff", "#38d0ff", "#dfe3e6", "#c9ced4"

k = Cantiere("droni")
luci = Cantiere("luci")
m = Magazzino(RIDOTTI, ELENCO)
posati = []
posa = lambda *a, **b: posati.extend(m.posa(*a, **b))
stanza = Stanza(k, luci, X, Z, ALTO, VANI)
pezzo = stanza.pezzo

# ---------------------------------------------------------------- guscio
RETE = 0.7  # x della rete: a est si vola, a ovest si costruisce
k.lastra([(-X, 0, Z), (RETE, 0, Z), (RETE, 0, -Z), (-X, 0, -Z)], "#848c95", "concrete", peso=1.1)
k.lastra([(RETE, 0, Z), (X, 0, Z), (X, 0, -Z), (RETE, 0, -Z)], "#39424e", "fabric", peso=1.1)
k.lastra([(-X, ALTO, -Z), (X, ALTO, -Z), (X, ALTO, Z), (-X, ALTO, Z)], "#343a42", "plaster", peso=0.3)
for x in (-4.8, -2.2):
    k.scatola((x, 0.0008, 0), (0.014, 0.0016, Z * 2), "#4b4e51", r=0, peso=0.3)
k.scatola(((RETE - X) / 2, 0.0008, 0), (X + RETE, 0.0016, 0.014), "#4b4e51", r=0, peso=0.3)
stanza.pareti(GRAFITE, {"nord": (NOTTE, "brick"), "sud": (CALCE, "plaster"), "est": (CHIARO, "concrete"), "ovest": (NOTTE, "brick")})
for u, w, sotto, sopra in VANI["nord"]:
    stanza.finestra("nord", u, w, sotto, sopra, 4)
for u, w, sotto, sopra in VANI["est"]:
    stanza.finestra("est", u, w, sotto, sopra, 6)
stanza.portale("sud", VERSO_STAMPA, 2.0, PORTA_ALTA)
stanza.soffitto((-2.2, 0.2, 2.6), X)
stanza.sospesa((-6.2, -2.3), (-1.4, -2.3), 3.5, 140)
stanza.sospesa((-6.2, 1.5), (-0.4, 1.5), 3.5, 120)
for z in (-1.2, 1.6):
    stanza.sospesa((1.6, z), (6.4, z), 4.45, 130)


# ---------------------------------------------------------------- droni
def drone(c, x, y, z, lato, tinta, giro=0.0, bracci=4, eliche=True, luce_di=luci):
    """Drone a bracci; `y` è dove appoggiano le zampe, `lato` la distanza dal centro ai motori."""
    co, si = math.cos(giro), math.sin(giro)
    q = lambda px, py, pz: (x + (px * co + pz * si) * lato, y + py * lato, z + (-px * si + pz * co) * lato)
    d = lambda *v: tuple(n * lato for n in v)
    c.scatola(q(0, 0.42, 0), d(0.5, 0.13, 0.72), tinta, r=0.05 * lato, giri=3, ry=giro)
    c.scatola(q(0, 0.51, 0.06), d(0.3, 0.09, 0.44), NERO, r=0.035 * lato, giri=2, ry=giro)
    # Occhio davanti, spia dietro.
    c.scatola(q(0, 0.35, -0.36), d(0.2, 0.18, 0.12), NERO, r=0.02 * lato, giri=2, ry=giro)
    c.cilindro(q(0, 0.35, -0.44), 0.065 * lato, 0.055 * lato, 0.06 * lato, "#15181c", "paint", 14, r=0, rx=math.pi / 2, ry=giro)
    (luce_di or c).scatola(q(0, 0.43, 0.366), d(0.26, 0.03, 0.01), CIANO, r=0, ry=giro)
    for i in range(bracci):
        a = (i + 0.5) / bracci * math.tau
        px, pz = math.cos(a), math.sin(a)
        c.scatola(q(px * 0.58, 0.44, pz * 0.58), d(0.84, 0.06, 0.09), NERO, "paint", r=0.012 * lato, ry=giro - a)
        c.cilindro(q(px, 0.47, pz), 0.085 * lato, 0.085 * lato, 0.16 * lato, ACCIAIO, "metal", 14, r=0)
        c.cilindro(q(px, 0.57, pz), 0.05 * lato, 0.03 * lato, 0.05 * lato, tinta, "paint", 10, r=0)
        if eliche:
            for s in (-1, 1):
                b = a * 2 + 0.6
                c.scatola(q(px + s * 0.21 * math.cos(b), 0.575, pz + s * 0.21 * math.sin(b)), d(0.4, 0.014, 0.07), tinta if i % 2 else "#e9e4d8", r=0, ry=giro - b, rx=s * 0.12)
    for s in (-1, 1):
        for t in (-1, 1):
            c.tubo([q(s * 0.2, 0.38, t * 0.2), q(s * 0.34, 0.03, t * 0.24)], 0.02 * lato, NERO, lati=6)
        c.tubo([q(s * 0.34, 0.025, -0.42), q(s * 0.34, 0.025, 0.42)], 0.024 * lato, NERO, lati=6)


# ---------------------------------------------------------------- gabbia di volo
MAGLIA = 0.42
for z in (-Z + 0.05, -1.2, 1.2, Z - 0.05):
    k.scatola((RETE, 2.1, z), (0.1, 4.2, 0.1), NERO, "metal", r=0.01, giri=2)
for y in (0.06, 4.2):
    k.scatola((RETE, y, 0), (0.1, 0.1, Z * 2), NERO, "metal", r=0.01, giri=2)
luci.scatola((RETE - 0.053, 0.06, 0), (0.006, 0.02, Z * 2 - 0.2), CIANO, r=0)
luci.scatola((RETE - 0.053, 4.2, 0), (0.006, 0.02, Z * 2 - 0.2), BLU, r=0)
for i in range(1, int(Z * 2 / MAGLIA) + 1):
    k.scatola((RETE, 2.1, -Z + i * MAGLIA), (0.008, 4.1, 0.008), "#75808c", r=0, peso=0.2)
for i in range(1, int(4.2 / MAGLIA)):
    k.scatola((RETE, i * MAGLIA, 0), (0.008, 0.008, Z * 2), "#75808c", r=0, peso=0.2)
# Porticina con la striscia di avviso.
for z in (-0.02, 1.2):
    k.scatola((RETE - 0.03, 1.08, z), (0.08, 2.1, 0.06), ARANCIO, "metal", r=0.006)
k.scatola((RETE - 0.03, 2.14, 0.59), (0.08, 0.06, 1.28), ARANCIO, "metal", r=0.006)
k.scatola((RETE - 0.05, 1.05, 0.12), (0.05, 0.16, 0.07), NERO, r=0.008)
luci.scatola((RETE - 0.078, 1.09, 0.12), (0.004, 0.03, 0.03), LIME, r=0)
for i in range(17):
    k.scatola((RETE - 0.35, 0.0015, -Z + 0.21 + i * 0.42), (0.34, 0.003, 0.21), GIALLO if i % 2 else NERO, r=0, peso=0.5)
# Griglia di luce sul pavimento della gabbia.
for i in range(1, 6):
    luci.scatola((RETE + i * 1.066, 0.003, 0), (0.014, 0.004, Z * 2 - 0.3), BLU, r=0)
for i in range(-2, 3):
    luci.scatola(((RETE + X) / 2, 0.003, i * 1.2), (X - RETE - 0.3, 0.004, 0.014), BLU, r=0)


def piazzola(x, z, r, tinta):
    k.cilindro((x, 0.03, z), r, r * 0.96, 0.06, NERO, "metal", 40, r=0.008)
    luci.cilindro((x, 0.063, z), r * 0.9, r * 0.9, 0.006, tinta, lati=40, r=0)
    k.cilindro((x, 0.067, z), r * 0.8, r * 0.8, 0.008, "#2f3742", "paint", 40, r=0)
    for s in (-1, 1):
        k.scatola((x + s * r * 0.26, 0.0725, z), (r * 0.12, 0.003, r * 0.8), BIANCO, r=0)
    k.scatola((x, 0.0725, z), (r * 0.45, 0.003, r * 0.12), BIANCO, r=0)


# Le piazzole e gli anelli stanno anche nella rotta di drones/flight.ts.
PIAZZOLE = [(1.75, 2.45, LIME), (6.1, -2.55, ARANCIO)]
for x, z, tinta in PIAZZOLE:
    piazzola(x, z, 0.62, tinta)
ANELLI = [(3.0, 1.75, 1.7, 0.35, ARANCIO), (5.5, 2.5, 1.2, 1.35, LIME), (4.9, 1.6, -1.7, 2.75, CIANO), (2.4, 2.75, -1.5, 3.75, GIALLO)]
for x, y, z, giro, tinta in ANELLI:
    # Anello verticale: `giro` è la direzione in cui lo si attraversa, da x verso -z.
    lato = (math.sin(giro), math.cos(giro))
    n, r = 28, 0.62
    punti = [(x + r * math.cos(i / n * math.tau) * lato[0], y + r * math.sin(i / n * math.tau), z + r * math.cos(i / n * math.tau) * lato[1]) for i in range(n + 1)]
    k.tubo(punti, 0.045, tinta, "paint", 8)
    dentro = [(x + (p[0] - x) * 0.92, y + (p[1] - y) * 0.92, z + (p[2] - z) * 0.92) for p in punti]
    luci.tubo(dentro, 0.01, "#fff1dc" if tinta != CIANO else CIANO, lati=4)
    k.cilindro((x, (y - r) / 2, z), 0.025, 0.025, y - r, NERO, "metal", 12, r=0)
    k.cilindro((x, 0.025, z), 0.24, 0.2, 0.05, NERO, "metal", 24, r=0.006)
# Colonne morbide da girare.
for x, z, tinta in ((3.75, -0.1, ARANCIO), (6.35, 0.5, "#2d7fd1")):
    for i in range(5):
        k.cilindro((x, 0.2 + i * 0.4, z), 0.17, 0.17, 0.39, tinta if i % 2 == 0 else "#e9e4d8", "fabric", 24, r=0.02)
    k.cilindro((x, 0.02, z), 0.3, 0.3, 0.04, NERO, "metal", 24, r=0.006)
drone(k, 6.1, 0.074, -2.55, 0.3, "#2d7fd1", 0.7)

# Cuscini di protezione lungo la parete sud.
for i in range(6):
    pezzo("sud", -(RETE + 0.62 + i * 1.045), 1.98, 0.07, (1.0, 1.5, 0.12), (ARANCIO, "#2f6fae", "#dfe3e6")[i % 3], "fabric", r=0.05, giri=3, peso=0.9)

# ---------------------------------------------------------------- banco di montaggio, contro la parete nord
BX, BZ, BL, BD, BH = -4.1, -3.05, 4.2, 0.95, 0.92
k.scatola((BX, BH - 0.022, BZ), (BL, 0.044, BD), QUERCIA, "wood", r=0.008, peso=1.8)
for sx in (-1, 1):
    k.scatola((BX + sx * (BL / 2 - 0.45), 0.43, BZ), (0.72, 0.78, BD - 0.16), GRAFITE, "paint", r=0.01)
    k.scatola((BX + sx * (BL / 2 - 0.45), 0.04, BZ), (0.68, 0.08, BD - 0.2), NERO, r=0.004)
    for j in range(3):
        k.scatola((BX + sx * (BL / 2 - 0.45), 0.2 + j * 0.25, BZ + BD / 2 - 0.075), (0.68, 0.235, 0.02), "#5d6b7c", "paint", r=0.006)
        k.scatola((BX + sx * (BL / 2 - 0.45), 0.27 + j * 0.25, BZ + BD / 2 - 0.058), (0.24, 0.018, 0.018), ACCIAIO, "metal", r=0)
luci.scatola((BX, BH - 0.06, BZ + BD / 2 - 0.01), (BL - 0.2, 0.014, 0.008), LIME, r=0)
k.scatola((BX, 0.006, BZ + 1.05), (2.6, 0.012, 0.85), "#2c3034", "fabric", r=0.004, peso=1.1)
# Sul tappetino il drone dell'attività, smontato a metà: due eliche montate, due a fianco, la batteria fuori.
k.scatola((BX, BH + 0.005, BZ), (1.3, 0.008, 0.72), "#232a33", "fabric", r=0.003, peso=1.5)
for s in (-1, 1):
    luci.scatola((BX + s * 0.66, BH + 0.006, BZ), (0.012, 0.008, 0.72), CIANO, r=0)
drone(k, BX - 1.45, BH, BZ - 0.05, 0.23, ARANCIO, 0.5, eliche=False)
drone(k, BX - 0.02, BH + 0.009, BZ - 0.04, 0.24, "#2d7fd1", 0.25, eliche=False)


def elica(x, y, z, giro, tinta):
    k.cilindro((x, y, z), 0.012, 0.012, 0.012, tinta, lati=12, r=0)
    for s in (-1, 1):
        k.scatola((x + s * 0.055 * math.cos(giro), y, z - s * 0.055 * math.sin(giro)), (0.1, 0.004, 0.02), tinta, r=0, ry=giro, rx=s * 0.15)


for i, tinta in ((0, "#2d7fd1"), (2, "#2d7fd1")):
    a = (i + 0.5) / 4 * math.tau - 0.25
    elica(BX - 0.02 + 0.24 * math.cos(a), BH + 0.154, BZ - 0.04 + 0.24 * math.sin(a), 0.8 + i, tinta)
elica(BX + 0.36, BH + 0.017, BZ + 0.22, 0.5, "#e9e4d8")
elica(BX + 0.5, BH + 0.017, BZ + 0.12, 1.4, "#e9e4d8")
appunti(k, (BX - 0.46, BH + 0.009, BZ + 0.16), ry=0.2)
cacciavite(k, (BX + 0.08, BH + 0.009, BZ + 0.28), ry=1.3)
# Batteria con il suo filo, e la scheda di volo.
k.scatola((BX + 0.45, BH + 0.03, BZ - 0.16), (0.075, 0.042, 0.14), LIME, r=0.006, ry=0.3, peso=2.2)
k.tubo([(BX + 0.42, BH + 0.03, BZ - 0.09), (BX + 0.39, BH + 0.02, BZ - 0.03), (BX + 0.44, BH + 0.016, BZ + 0.02)], 0.005, "#d64545", lati=6, curva=0.02, peso=2.2)
k.scatola((BX - 0.47, BH + 0.014, BZ - 0.2), (0.09, 0.006, 0.09), "#1f7a4d", r=0, ry=0.3, peso=2.2)
for px, pz, w, d in ((0, 0, 0.03, 0.03), (0.028, -0.025, 0.014, 0.01), (-0.028, 0.024, 0.012, 0.016), (-0.026, -0.024, 0.01, 0.01)):
    k.scatola((BX - 0.47 + px, BH + 0.02, BZ - 0.2 + pz), (w, 0.006, d), NERO, r=0, ry=0.3, peso=2.2)
for i in range(4):
    # Motori in fila, pronti da avvitare.
    x = BX + 0.85 + i * 0.13
    k.cilindro((x, BH + 0.03, BZ + 0.2), 0.036, 0.036, 0.06, ACCIAIO, "metal", 18, r=0)
    k.cilindro((x, BH + 0.066, BZ + 0.2), 0.03, 0.036, 0.014, ARANCIO if i % 2 else "#2d7fd1", lati=18, r=0)
    k.cilindro((x, BH + 0.085, BZ + 0.2), 0.008, 0.008, 0.03, ACCIAIO, "metal", 8, r=0)


def radiocomando(x, y, z, giro):
    co, si = math.cos(giro), math.sin(giro)
    q = lambda px, py, pz: (x + px * co + pz * si, y + py, z - px * si + pz * co)
    k.scatola(q(0, 0.03, 0), (0.24, 0.05, 0.15), "#4d5661", r=0.018, giri=3, ry=giro)
    for s in (-1, 1):
        k.scatola(q(s * 0.1, 0.025, 0.07), (0.06, 0.045, 0.1), "#4d5661", r=0.018, giri=3, ry=giro)
        k.cilindro(q(s * 0.065, 0.058, -0.01), 0.026, 0.026, 0.008, NERO, lati=18, r=0)
        k.cilindro(q(s * 0.065, 0.075, -0.01), 0.005, 0.007, 0.034, ACCIAIO, "metal", 8, r=0)
        k.cilindro(q(s * 0.065, 0.095, -0.01), 0.013, 0.011, 0.01, ARANCIO, lati=12, r=0)
        k.tubo([q(s * 0.08, 0.04, -0.07), q(s * 0.11, 0.17, -0.12)], 0.005, NERO, lati=6)
    luci.scatola(q(0, 0.0565, 0.035), (0.07, 0.003, 0.035), CIANO, r=0, ry=giro)


radiocomando(BX + 1.65, BH, BZ + 0.05, -0.3)
for i in range(3):
    k.scatola((BX + 1.05 + i * 0.12, BH + 0.02, BZ - 0.28), (0.09, 0.04, 0.16), (LIME, "#2d7fd1", GIALLO)[i], r=0.006)
    k.scatola((BX + 1.05 + i * 0.12, BH + 0.02, BZ - 0.19), (0.04, 0.02, 0.03), "#d64545", r=0)
posa("metal_stool_02", (BX - 0.95, 0, BZ + 1.05), ry=0.5, peso=1.3)
# Sopra il banco: eliche di tutte le misure, poi lo schermo della rotta.
pezzo("nord", BX, 1.68, 0.03, (4.0, 0.92, 0.03), "#34414f", "paint", r=0.006, peso=1.1)
pezzo("nord", BX, 2.13, 0.075, (3.8, 0.01, 0.03), BIANCO, dove=luci, r=0)
luce((BX, 2.12, -Z + 0.12), (3.8, 0.03), 16, "#f4f6ff", (0, -1, 0.35))
for i in range(9):
    x, y, r = BX - 1.72 + i * 0.43, 1.7, 0.1 + (i % 3) * 0.035
    tinta = (ARANCIO, "#e9e4d8", LIME, "#2d7fd1", GIALLO)[i % 5]
    n = 2 + i % 2
    k.cilindro((x, y, -Z + 0.075), 0.022, 0.022, 0.05, tinta, lati=16, r=0, rx=math.pi / 2)
    for j in range(n):
        a = j / n * math.tau + 0.5 + i * 0.3
        k.scatola((x + r * 0.55 * math.cos(a), y + r * 0.55 * math.sin(a), -Z + 0.075), (r * 1.05, r * 0.24, 0.01), tinta, r=0.004, rz=a)
SY = 3.2
pezzo("nord", BX, SY, 0.06, (3.8, 1.72, 0.1), NERO, r=0.014)
for s in (-1, 1):
    pezzo("nord", BX + s * 1.92, SY, 0.07, (0.02, 1.72, 0.06), BLU, dove=luci, r=0)
luce((BX, SY, -Z + 0.2), (3.5, 1.5), 28, "#5fb4ff", (0, -0.15, 1))

# ---------------------------------------------------------------- parete ovest: ricarica e collezione
RX = -X + 0.36
k.scatola((RX, 1.05, 0.55), (0.6, 2.1, 1.5), "#39424e", "paint", r=0.014, giri=2, peso=1.1)
k.scatola((RX, 0.05, 0.55), (0.62, 0.1, 1.52), NERO, r=0.004)
for riga in range(4):
    y = 0.42 + riga * 0.42
    k.scatola((RX + 0.29, y, 0.55), (0.04, 0.34, 1.36), "#171a1f", r=0.006)
    for i in range(5):
        z = 0.55 - 0.52 + i * 0.26
        piena = (riga * 3 + i * 2) % 5
        k.scatola((RX + 0.33, y, z), (0.06, 0.26, 0.19), "#5d6b7c", "paint", r=0.012, giri=2)
        k.scatola((RX + 0.365, y - 0.06, z), (0.012, 0.03, 0.1), ACCIAIO, "metal", r=0)
        for j in range(4):
            luci.scatola((RX + 0.362, y + 0.075, z - 0.054 + j * 0.036), (0.004, 0.03, 0.022), (LIME if piena > 1 else ARANCIO) if j <= piena else "#22303d", r=0)
pezzo("ovest", -0.55, 2.2, 0.36, (1.5, 0.06, 0.66), NERO, r=0.008)
drone(k, RX, 2.23, 0.55, 0.36, "#e9e4d8", 0.4, bracci=6)
for y in (1.35, 1.95, 2.55):
    pezzo("ovest", 1.75, y, 0.2, (2.1, 0.04, 0.4), QUERCIA, "wood", r=0.005, peso=1.4)
    pezzo("ovest", 1.75, y - 0.026, 0.39, (2.0, 0.008, 0.012), CIANO, dove=luci, r=0)
for y, z, lato, tinta, bracci in ((1.37, -1.25, 0.2, LIME, 4), (1.37, -2.2, 0.17, "#d64545", 4), (1.97, -1.7, 0.24, GIALLO, 6), (2.57, -1.3, 0.17, "#7b5cd6", 4), (2.57, -2.15, 0.2, "#23b3a6", 4)):
    drone(k, -X + 0.22, y, z, lato, tinta, 1.1, bracci)
cassetta(k, (-X + 0.4, 0, -1.55), ry=math.pi / 2, peso=1.2)
cassetta(k, (-X + 0.4, 0, -0.75), ry=math.pi / 2 + 0.08, peso=1.2)
posa("potted_plant_02", (-6.55, 0, 3.05), ry=0.6, scala=1.45, peso=1.3)

# ---------------------------------------------------------------- pulpito del pilota, davanti alla rete
PX, PZ = -0.75, -1.3
k.scatola((PX, 0.45, PZ), (0.4, 0.9, 1.1), GRAFITE, "paint", r=0.02, giri=2, peso=1.3)
k.scatola((PX, 0.04, PZ), (0.46, 0.08, 1.16), NERO, r=0.006)
luci.scatola((PX, 0.1, PZ), (0.41, 0.014, 1.11), CIANO, r=0)
k.scatola((PX, 0.95, PZ), (0.62, 0.06, 1.4), NERO, "metal", r=0.012, giri=2, rz=0.16, peso=1.4)
for s in (-1, 1):
    # Due leve: una alza e gira, l'altra sposta.
    z = PZ + s * 0.4
    k.cilindro((PX - 0.1, 0.985, z), 0.085, 0.075, 0.04, "#4d5661", lati=24, r=0.004)
    k.cilindro((PX - 0.1, 1.05, z), 0.016, 0.022, 0.12, ACCIAIO, "metal", 12, r=0)
    k.cilindro((PX - 0.1, 1.12, z), 0.042, 0.034, 0.05, ARANCIO, lati=20, r=0.006)
for i in range(3):
    luci.cilindro((PX - 0.14, 0.973, PZ - 0.12 + i * 0.12), 0.026, 0.026, 0.02, (LIME, ARANCIO, CIANO)[i], lati=16, r=0)
k.scatola((PX + 0.2, 1.2, PZ), (0.04, 0.42, 0.8), NERO, r=0.01, giri=2, rz=-0.18)
k.scatola((PX + 0.24, 1.0, PZ), (0.04, 0.2, 0.12), FERRO, "metal", r=0)

# ---------------------------------------------------------------- parete sud: casse, manica a vento, tabelloni
for u, tinta in ((4.3, ARANCIO), (5.35, "#2d7fd1")):
    # Valigette dei droni, in piedi contro la parete.
    pezzo("sud", u, 0.36, 0.24, (0.9, 0.7, 0.32), "#2f3640", "paint", r=0.03, giri=3, peso=1.1)
    pezzo("sud", u, 0.36, 0.405, (0.7, 0.46, 0.012), tinta, "paint", r=0.006)
    pezzo("sud", u, 0.74, 0.24, (0.26, 0.05, 0.05), NERO, r=0.01)
    for s in (-1, 1):
        pezzo("sud", u + s * 0.3, 0.62, 0.41, (0.08, 0.1, 0.03), ACCIAIO, "metal", r=0.004)
for i, tinta in enumerate((ARANCIO, "#2d7fd1", LIME)):
    u = 3.7 + i * 1.05
    pezzo("sud", u, 2.3, 0.025, (0.88, 1.2, 0.03), NERO, r=0.006)
    pezzo("sud", u, 2.3, 0.043, (0.8, 1.12, 0.008), "#e4ddcc", "paint", r=0)
    x = -u
    if i == 0:
        for j in range(4):
            a = (j + 0.5) / 4 * math.tau
            k.scatola((x + 0.14 * math.cos(a), 2.4 + 0.14 * math.sin(a), Z - 0.052), (0.26, 0.035, 0.006), NERO, r=0, rz=a)
            k.cilindro((x + 0.25 * math.cos(a), 2.4 + 0.25 * math.sin(a), Z - 0.054), 0.1, 0.1, 0.006, tinta, lati=24, r=0, rx=math.pi / 2)
        k.scatola((x, 2.4, Z - 0.056), (0.16, 0.16, 0.008), NERO, r=0)
    elif i == 1:
        for j in range(4):
            k.scatola((x, 2.02 + j * 0.2, Z - 0.054), (0.56 - j * 0.12, 0.09, 0.006), tinta if j % 2 else NERO, r=0)
    else:
        for j in range(5):
            k.cilindro((x - 0.24 + j * 0.12, 2.1 + 0.3 * math.sin(j * 0.8), Z - 0.054), 0.035, 0.035, 0.006, NERO if j < 4 else tinta, lati=16, r=0, rx=math.pi / 2)
    for j in range(2):
        k.scatola((x, 1.88 - j * 0.05, Z - 0.054), (0.5 - j * 0.16, 0.018, 0.004), "#6b7480", r=0)
luce((-4.75, 3.2, Z - 0.5), (3.0, 0.06), 20, "#fff1dc", (0, -1, 0.5))

# ---------------------------------------------------------------- il drone in volo, mosso dal gioco
mobili = []
if MODO != "conta":
    c = Cantiere("volante")
    drone(c, 0, 0, 0, 0.34, ARANCIO, 0, eliche=False, luce_di=None)
    c.trasforma((0, 0), Matrix.Translation(P(3.0, 1.65, 1.7)))
    mobili.append(c.oggetto(materiale_colori("m-volante")))
    mobili[-1].name = "volante"

# ---------------------------------------------------------------- piste di luce
stanza.pista((-VERSO_STAMPA - 0.35, 3.85), (-VERSO_STAMPA - 0.35, 1.2), (BX + 0.25, -1.35), (BX + 0.25, -1.45))
stanza.pista((-VERSO_STAMPA + 0.3, 3.85), (-VERSO_STAMPA + 0.3, 0.2), (-1.35, 0.05), (-1.35, -0.9))

# ---------------------------------------------------------------- unione
pezzi = unisci(k, luci, posati)
if MODO == "conta":
    sys.exit()
for ob in mobili:
    # Si muove: la sua ombra non può restare sul pavimento.
    ob.visible_shadow = ob.visible_diffuse = False
stanza.cielo((-0.62, -0.62, 0.5))

if MODO == "prova":
    fotografa(USCITA, (
        ("porta", (-1.6, 1.9, 3.3), (1.4, 1.5, -2.2), 15), ("gabbia", (-2.6, 1.9, 2.2), (4.0, 1.6, -0.3), 17),
        ("banco", (-3.4, 1.85, 0.4), (-4.3, 1.4, -3.4), 17), ("ovest", (-2.4, 1.85, 0.6), (-7.0, 1.4, -0.4), 17),
        ("sud", (-2.8, 1.8, -1.6), (-5.0, 1.4, 3.5), 17), ("alto", (-0.4, 4.7, 3.4), (0.6, 0.2, -1.2), 13),
    ))
    sys.exit()

cuoci_stanza(*pezzi, USCITA, LATO, CAMPIONI, mobili)
