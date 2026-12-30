"""Stampa 3D: modella, arreda, cuoce la luce, esporta.

blender -b --factory-startup -P stampa.py -- <ridotti> <uscita> [conta|prova|bozza|finale]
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
ELENCO = json.loads((Path(__file__).parent / "stampa.json").read_text())["modelli"]
LATO, CAMPIONI = {"conta": (0, 1), "prova": (0, 64), "bozza": (1536, 96), "finale": (1536, 512)}[MODO]
random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
cicli(CAMPIONI)

# Pianta: le stesse misure stanno in src/content/rooms/garage-printing.ts.
X, Z, ALTO = 4.1, 5.1, 5.05
PORTA_ALTA = 2.9
# Lungo la parete sud `u` cresce verso ovest, lungo quella ovest verso nord.
VERSO_STUDIO, VERSO_DRONI = 3.0, 1.5
VANI = {
    "nord": [(VERSO_DRONI, 2.0, 0, PORTA_ALTA)], "est": [],
    "sud": [(VERSO_STUDIO, 1.7, 0, PORTA_ALTA)],
    "ovest": [(-0.6, 2.7, 1.55, 4.1), (2.75, 2.7, 1.55, 4.1)],
}

NERO, FERRO, ACCIAIO, QUERCIA, GRAFITE = "#23262b", "#3a3f47", "#a9adb2", "#c08f5c", "#46556b"
ARANCIO, LIME, CHIARO, NOTTE, GIALLO = "#fa9f0b", "#8fdc14", "#8b96a3", "#12263a", "#e3b413"
BLU, CIANO, BIANCO, CALCE = "#1f8bff", "#38d0ff", "#dfe3e6", "#c9ced4"
FILI = (ARANCIO, "#2d7fd1", LIME, "#e9e4d8", "#d64545", "#7b5cd6", "#23b3a6", GIALLO, "#4d5661", "#e88bb0")

k = Cantiere("stampa")
luci = Cantiere("luci")
m = Magazzino(RIDOTTI, ELENCO)
posati = []
posa = lambda *a, **b: posati.extend(m.posa(*a, **b))
stanza = Stanza(k, luci, X, Z, ALTO, VANI)
pezzo = stanza.pezzo

# ---------------------------------------------------------------- guscio
k.lastra([(-X, 0, Z), (X, 0, Z), (X, 0, -Z), (-X, 0, -Z)], "#848c95", "concrete", peso=1.1)
k.lastra([(-X, ALTO, -Z), (X, ALTO, -Z), (X, ALTO, Z), (-X, ALTO, Z)], "#343a42", "plaster", peso=0.3)
for x in (-1.35, 1.35):
    k.scatola((x, 0.0008, 0), (0.014, 0.0016, Z * 2), "#4b4e51", r=0, peso=0.3)
for z in (-2.5, 0, 2.5):
    k.scatola((0, 0.0008, z), (X * 2, 0.0016, 0.014), "#4b4e51", r=0, peso=0.3)
stanza.pareti(GRAFITE, {"nord": (NOTTE, "brick"), "sud": (CHIARO, "concrete"), "est": (NOTTE, "brick"), "ovest": (CALCE, "plaster")})
for u, w, sotto, sopra in VANI["ovest"]:
    stanza.finestra("ovest", u, w, sotto, sopra, 4)
stanza.portale("sud", VERSO_STUDIO, 1.7, PORTA_ALTA)
stanza.portale("nord", VERSO_DRONI, 2.0, PORTA_ALTA)
stanza.soffitto((-3.2, 0.2, 3.4), X)
stanza.sospesa((-2.6, 2.4), (3.0, 2.4), 3.5, 140)
stanza.sospesa((3.0, -3.4), (3.0, 1.4), 3.5, 110)
stanza.sospesa((-2.7, -3.9), (-2.7, 0.9), 3.3, 80)
# Condotto che porta fuori l'aria calda delle stampanti.
k.tubo([(-3.4, 4.35, -Z), (-3.4, 4.35, Z)], 0.16, "#a4abb3", "metal", 18, peso=0.6)
for i in range(6):
    k.cilindro((-3.4, 4.35, -4.4 + i * 1.7), 0.172, 0.172, 0.05, FERRO, "metal", 18, r=0.004, rx=math.pi / 2, peso=0.5)


# ---------------------------------------------------------------- pezzi stampati
def tornito(x, y, z, profilo, tinta, lati=20):
    """Solido di rotazione: coppie (altezza, raggio) dal basso."""
    for (y0, r0), (y1, r1) in zip(profilo, profilo[1:]):
        k.cilindro((x, y + (y0 + y1) / 2, z), r0, r1, y1 - y0, tinta, "paint", lati, r=0)


def ingranaggio(x, y, z, r, tinta, in_piedi=False, denti=10):
    come = {"rx": math.pi / 2} if in_piedi else {}
    k.cilindro((x, y, z), r * 0.8, r * 0.8, r * 0.34, tinta, "paint", 24, r=0.002, **come)
    k.cilindro((x, y, z), r * 0.28, r * 0.28, r * 0.36, NERO, "paint", 14, r=0, **come)
    for i in range(denti):
        a = i / denti * math.tau
        if in_piedi:
            k.scatola((x + r * 0.86 * math.cos(a), y + r * 0.86 * math.sin(a), z), (r * 0.3, r * 0.24, r * 0.32), tinta, r=0, rz=a)
        else:
            k.scatola((x + r * 0.86 * math.cos(a), y, z - r * 0.86 * math.sin(a)), (r * 0.3, r * 0.32, r * 0.24), tinta, r=0, ry=a)


def vaso(x, y, z, h, tinta, lobi=6, lati=24, anelli=7):
    """Vaso a spicchi ritorti: a mano non si farebbe, con una stampante sì."""
    k.solido(
        (x, y, z), h,
        lambda t, a: h * (0.27 + 0.1 * math.sin(t * 5.2 + 0.2) - 0.05 * t) * (1 + 0.13 * math.cos(lobi * (a + t * 1.1))),
        tinta, lati=lati, anelli=anelli,
    )


def torre(x, y, z, h, tinta):
    tornito(x, y, z, [(h * a, h * b) for a, b in ((0, 0.34), (0.1, 0.34), (0.2, 0.24), (0.7, 0.18), (0.78, 0.28), (0.9, 0.28))], tinta)
    for i in range(5):
        a = i / 5 * math.tau
        k.scatola((x + h * 0.22 * math.cos(a), y + h * 0.95, z - h * 0.22 * math.sin(a)), (h * 0.1, h * 0.12, h * 0.14), tinta, r=0, ry=a)


def razzo(x, y, z, h, tinta, punta):
    tornito(x, y + h * 0.12, z, [(0, h * 0.1), (h * 0.1, h * 0.15), (h * 0.5, h * 0.15)], tinta)
    tornito(x, y + h * 0.62, z, [(0, h * 0.15), (h * 0.18, h * 0.1), (h * 0.36, h * 0.012)], punta)
    for i in range(3):
        a = i / 3 * math.tau + 0.5
        k.scatola((x + h * 0.18 * math.cos(a), y + h * 0.14, z - h * 0.18 * math.sin(a)), (h * 0.16, h * 0.28, h * 0.03), punta, r=0, ry=a)


def vite(x, y, z, h, tinta, giro=0.0):
    """Vite grande in piedi sulla testa, con il suo dado avvitato a metà."""
    k.cilindro((x, y + h * 0.1, z), h * 0.32, h * 0.32, h * 0.2, tinta, lati=6, r=0.002, ry=giro)
    k.cilindro((x, y + h * 0.6, z), h * 0.15, h * 0.15, h * 0.8, tinta, lati=16, r=0)
    for i in range(9):
        k.cilindro((x, y + h * (0.26 + i * 0.083), z), h * 0.18, h * 0.16, h * 0.04, tinta, lati=16, r=0)
    k.cilindro((x, y + h * 0.62, z), h * 0.3, h * 0.3, h * 0.2, NERO, lati=6, r=0.002, ry=giro + 0.4)


def bobina(x, y, z, r, tinta, asse="x"):
    """Rocchetto di filo, con l'asse lungo x o z."""
    come = {"rz": math.pi / 2} if asse == "x" else {"rx": math.pi / 2}
    k.cilindro((x, y, z), r * 0.86, r * 0.86, r * 0.52, tinta, "fabric", 22, r=0, **come)
    for s in (-1, 1):
        c = (x + s * r * 0.3, y, z) if asse == "x" else (x, y, z + s * r * 0.3)
        k.cilindro(c, r, r, r * 0.07, NERO, "paint", 22, r=0, **come)
        d = (x + s * r * 0.34, y, z) if asse == "x" else (x, y, z + s * r * 0.34)
        k.cilindro(d, r * 0.3, r * 0.3, r * 0.03, "#6b7785", "paint", 14, r=0, **come)


# ---------------------------------------------------------------- stampanti da banco
def stampante(cx, cy, cz, lato, quota, filo, tinta=NERO):
    """Telaio aperto con il fronte verso est; `quota` è l'altezza del piatto, da 0 a 1."""
    h, a = lato * 1.12, lato / 2
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.scatola((cx + sx * a, cy + h / 2, cz + sz * a), (0.032, h, 0.032), tinta, "metal", r=0.004)
        for y in (0.045, h - 0.016):
            k.scatola((cx + sx * a, cy + y, cz), (0.032, 0.032, lato), tinta, "metal", r=0.004)
    for y in (0.045, h - 0.016):
        for sz in (-1, 1):
            k.scatola((cx, cy + y, cz + sz * a), (lato, 0.032, 0.032), tinta, "metal", r=0.004)
    k.scatola((cx, cy + 0.045, cz), (lato, 0.07, lato), "#39424e", r=0.008)
    k.scatola((cx - a, cy + h / 2, cz), (0.012, h - 0.05, lato - 0.03), "#39424e", r=0)
    luci.scatola((cx + a - 0.02, cy + h - 0.036, cz), (0.014, 0.008, lato - 0.08), BIANCO, r=0)
    # Schermetto e spia.
    k.scatola((cx + a + 0.012, cy + 0.05, cz + lato * 0.24), (0.02, 0.075, 0.15), NERO, r=0.004)
    luci.scatola((cx + a + 0.0235, cy + 0.05, cz + lato * 0.24), (0.003, 0.05, 0.12), "#1c6fb5", r=0)
    luci.scatola((cx + a + 0.018, cy + 0.05, cz - lato * 0.3), (0.004, 0.016, 0.05), LIME, r=0)
    piatto = cy + 0.13 + quota * (h - 0.42)
    k.scatola((cx, piatto, cz), (lato * 0.76, 0.016, lato * 0.76), "#1a1d22", "metal", r=0.003)
    k.scatola((cx, piatto - 0.02, cz), (lato * 0.5, 0.024, 0.05), ACCIAIO, "metal", r=0)
    for sz in (-1, 1):
        k.cilindro((cx - a * 0.8, cy + h / 2, cz + sz * a * 0.7), 0.008, 0.008, h - 0.1, ACCIAIO, "metal", 8, r=0)
        k.scatola((cx, cy + h - 0.1, cz + sz * a * 0.92), (lato * 0.9, 0.014, 0.014), ACCIAIO, "metal", r=0)
    # Carro e testina.
    tx = cx + lato * 0.06
    k.scatola((tx, cy + h - 0.1, cz), (0.022, 0.022, lato * 0.92), ACCIAIO, "metal", r=0)
    k.scatola((tx + 0.02, cy + h - 0.13, cz), (0.075, 0.11, 0.085), ARANCIO, r=0.008)
    k.cilindro((tx + 0.02, cy + h - 0.2, cz), 0.006, 0.02, 0.03, "#c8a24a", "metal", 10, r=0)
    k.tubo([(tx, cy + h - 0.08, cz), (tx - 0.02, cy + h + 0.12, cz + 0.02), (cx - a, cy + h + 0.1, cz + 0.05), (cx - a - 0.06, cy + h * 0.72, cz)], 0.006, "#e9e4d8", lati=5, curva=0.1)
    return piatto + 0.008, cy + h - 0.215


PIANO = 0.88
BX, BZ, BL, BD = -3.55, -1.35, 6.0, 0.9
k.scatola((BX, PIANO - 0.024, BZ), (BD, 0.048, BL), QUERCIA, "wood", r=0.008, peso=1.6)
k.scatola((BX - 0.12, 0.42, BZ), (BD - 0.3, 0.7, BL - 0.2), GRAFITE, "paint", r=0.01, peso=0.9)
k.scatola((BX - 0.12, 0.05, BZ), (BD - 0.34, 0.1, BL - 0.24), NERO, r=0.004)
luci.scatola((BX + BD / 2 - 0.01, PIANO - 0.062, BZ), (0.008, 0.014, BL - 0.2), CIANO, r=0)
for i in range(8):
    z = BZ - BL / 2 + 0.1 + (i + 0.5) * (BL - 0.2) / 8
    k.scatola((BX + 0.2, 0.44, z), (0.02, 0.62, (BL - 0.2) / 8 - 0.03), "#5d6b7c", "paint", r=0.005)
    k.scatola((BX + 0.216, 0.68, z), (0.016, 0.018, 0.2), ACCIAIO, "metal", r=0)
for i, (dz, quota, filo) in enumerate(((-2.3, 0.62, ARANCIO), (-1.15, 0.3, "#2d7fd1"), (0.0, 0.75, LIME), (1.15, 0.45, "#e9e4d8"), (2.3, 0.6, "#d64545"))):
    z = BZ + dz
    sopra, ugello = stampante(BX - 0.02, PIANO, z, 0.56, quota, filo, NERO if i % 2 == 0 else "#4d5661")
    h, px = ugello - sopra, BX + 0.03
    (lambda: torre(px, sopra, z, h * 1.0, filo), lambda: vaso(px, sopra, z, h, filo), lambda: ingranaggio(px, sopra + 0.03, z, 0.12, filo),
     lambda: razzo(px, sopra, z, h * 1.02, filo, ARANCIO), lambda: vite(px, sopra, z, h * 0.96, filo, 0.3))[i]()
    bobina(BX - 0.1, PIANO + 0.73, z, 0.1, filo, "z")
    k.scatola((BX - 0.1, PIANO + 0.66, z), (0.05, 0.08, 0.14), FERRO, "metal", r=0)

# ---------------------------------------------------------------- la grande stampante al centro
GX, GZ, GL, GH = 0.7, -0.7, 1.9, 2.35
k.scatola((GX, 0.09, GZ), (GL + 0.5, 0.18, GL + 0.5), NERO, "metal", r=0.02, giri=2, peso=1.2)
luci.scatola((GX, 0.12, GZ), (GL + 0.512, 0.02, GL + 0.512), CIANO, r=0)
k.scatola((GX, 0.27, GZ), (GL + 0.1, 0.18, GL + 0.1), GRAFITE, "paint", r=0.02, giri=2, peso=1.3)
for sx in (-1, 1):
    for sz in (-1, 1):
        k.scatola((GX + sx * GL / 2, 0.36 + GH / 2, GZ + sz * GL / 2), (0.09, GH, 0.09), "#39424e", "metal", r=0.01, giri=2)
        # Filo di luce sullo spigolo esterno.
        luci.scatola((GX + sx * (GL / 2 + 0.047), 0.36 + GH / 2, GZ + sz * (GL / 2)), (0.004, GH - 0.2, 0.016), BLU, r=0)
        k.cilindro((GX + sx * (GL / 2 - 0.09), 0.36 + GH / 2, GZ + sz * (GL / 2 - 0.09)), 0.016, 0.016, GH - 0.1, ACCIAIO, "metal", 10, r=0)
    k.scatola((GX + sx * GL / 2, 0.36 + GH - 0.045, GZ), (0.09, 0.09, GL), "#39424e", "metal", r=0.01, giri=2)
    k.scatola((GX, 0.36 + GH - 0.045, GZ + sx * GL / 2), (GL, 0.09, 0.09), "#39424e", "metal", r=0.01, giri=2)
    luci.scatola((GX + sx * (GL / 2 - 0.05), 0.36 + GH - 0.095, GZ), (0.03, 0.008, GL - 0.2), "#eef4ff", r=0)
luce((GX, 0.36 + GH - 0.12, GZ), (GL - 0.3, GL - 0.3), 30, "#e6f0ff")
PIATTO = 0.42
k.scatola((GX, PIATTO - 0.03, GZ), (GL - 0.35, 0.06, GL - 0.35), "#171a1f", "metal", r=0.008, peso=1.4)
for i in range(1, 8):
    d = -(GL - 0.35) / 2 + i * (GL - 0.35) / 8
    k.scatola((GX + d, PIATTO + 0.0006, GZ), (0.006, 0.0012, GL - 0.4), "#46505c", r=0)
    k.scatola((GX, PIATTO + 0.0006, GZ + d), (GL - 0.4, 0.0012, 0.006), "#46505c", r=0)
# Il pezzo in stampa: un vaso alto a spicchi ritorti, arrivato a metà. L'altra metà la disegna di luce il gioco (printing/index.ts),
# con la stessa formula.
INTERO, FATTO, STRATI = 1.5, 0.56, 30


def sagoma(t, a):
    return (0.36 + 0.13 * math.sin(t * 5.2 + 0.2) - 0.06 * t) * (1 + 0.13 * math.cos(6 * (a + t * 1.1)))


for i in range(STRATI):
    # Ogni strato sporge appena: di lato si vedono le righe della stampa.
    da, passo = i / STRATI * FATTO, FATTO / STRATI
    k.solido(
        (GX, PIATTO + da * INTERO, GZ), passo * INTERO * (0.86 if i % 2 else 1),
        lambda t, a: sagoma(da + t * passo, a) - (0.006 if i % 2 else 0), ARANCIO if i % 2 else "#f0a63a", lati=48, anelli=1, cavo=i == STRATI - 1, liscio=i % 2 == 0,
    )
# Binari del carro: la trave e la testina che ci corrono sopra le muove il gioco.
for s in (-1, 1):
    k.scatola((GX + s * (GL / 2 - 0.09), 1.52, GZ), (0.05, 0.05, GL - 0.12), ACCIAIO, "metal", r=0.004)
    for sz in (-1, 1):
        k.scatola((GX + s * (GL / 2 - 0.09), 1.52, GZ + sz * (GL / 2 - 0.09)), (0.09, 0.1, 0.09), ARANCIO, r=0.008)
# Bobine grandi e quadro sul retro.
for i, tinta in enumerate((ARANCIO, "#2d7fd1", "#e9e4d8")):
    bobina(GX - 0.5 + i * 0.5, 0.36 + GH + 0.2, GZ - GL / 2 + 0.02, 0.2, tinta, "z")
k.scatola((GX, 0.36 + GH + 0.06, GZ - GL / 2 + 0.02), (1.5, 0.05, 0.06), FERRO, "metal", r=0)
k.scatola((GX + GL / 2 + 0.1, 1.35, GZ + 0.55), (0.05, 0.3, 0.42), NERO, r=0.012, giri=2)
luci.scatola((GX + GL / 2 + 0.128, 1.35, GZ + 0.55), (0.004, 0.24, 0.36), "#1c6fb5", r=0)
for i in range(4):
    luci.scatola((GX + GL / 2 + 0.131, 1.43 - i * 0.05, GZ + 0.55 + 0.02 * i), (0.002, 0.016, 0.28 - 0.04 * i), (CIANO, LIME, CIANO, ARANCIO)[i], r=0)

# ---------------------------------------------------------------- parete delle bobine a est
UX = X
pezzo("est", -0.9, 2.35, 0.03, (5.0, 2.1, 0.03), "#34414f", "paint", r=0.006, peso=1.1)
for y in (1.3, 3.41):
    pezzo("est", -0.9, y, 0.05, (5.06, 0.05, 0.08), NERO, r=0.006)
pezzo("est", -0.9, 3.375, 0.075, (4.9, 0.01, 0.03), BIANCO, dove=luci, r=0)
luce((UX - 0.12, 3.36, -0.9), (0.03, 4.9), 24, "#f4f6ff", (-0.35, -1, 0))
for riga in range(4):
    y = 1.56 + riga * 0.46
    k.cilindro((UX - 0.16, y, -0.9), 0.012, 0.012, 4.8, ACCIAIO, "metal", 8, r=0, rx=math.pi / 2)
    for i in range(12):
        if (riga * 5 + i * 3) % 11 == 0:
            continue
        bobina(UX - 0.16, y - 0.045, -0.9 - 2.2 + i * 0.4, 0.155, FILI[(i + riga * 3) % len(FILI)], "z")
ml, md, mh = 5.0, 0.55, 0.86
k.scatola((UX - 0.1 - md / 2, mh - 0.02, -0.9), (md, 0.04, ml), QUERCIA, "wood", r=0.008, peso=1.4)
k.scatola((UX - 0.1 - md / 2, 0.06, -0.9), (md - 0.08, 0.12, ml - 0.06), NERO, r=0.006)
for i in range(6):
    z = -0.9 - ml / 2 + (i + 0.5) * ml / 6
    for j in range(3):
        k.scatola((UX - 0.09 - md / 2, 0.235 + j * 0.23, z), (md - 0.02, 0.215, ml / 6 - 0.02), "#5d6b7c", "paint", r=0.006)
        k.scatola((UX - 0.09 - md, 0.28 + j * 0.23, z), (0.02, 0.018, 0.22), ACCIAIO, "metal", r=0)
qx = UX - 0.1 - md / 2
for z, cosa in ((-3.05, lambda z: posa("cardboard_box_01", (qx, mh, z), ry=math.pi / 2 + 0.1, scala=0.8, peso=1.2)),
                (-2.2, lambda z: vaso(qx, mh, z, 0.34, "#23b3a6")), (-1.75, lambda z: ingranaggio(qx, mh + 0.04, z, 0.14, ARANCIO)),
                (-1.35, lambda z: ingranaggio(qx + 0.03, mh + 0.03, z, 0.1, "#2d7fd1")), (-0.8, lambda z: torre(qx, mh, z, 0.26, BIANCO)),
                (0.1, lambda z: razzo(qx, mh, z, 0.42, BIANCO, "#d64545")), (0.75, lambda z: vite(qx, mh, z, 0.26, "#7b5cd6", 0.4))):
    cosa(z)

# ---------------------------------------------------------------- parete nord: schermo degli strati e mobile delle rifiniture
SX = -1.95
pezzo("nord", SX, 2.95, 0.06, (3.4, 1.9, 0.1), NERO, r=0.014)
for s in (-1, 1):
    pezzo("nord", SX + s * 1.72, 2.95, 0.07, (0.02, 1.9, 0.06), BLU, dove=luci, r=0)
luce((SX, 2.95, -Z + 0.2), (3.1, 1.6), 26, "#5fb4ff", (0, -0.15, 1))
for y in (1.45, 1.8):
    pezzo("nord", SX, y, 0.17, (3.2, 0.035, 0.3), QUERCIA, "wood", r=0.005, peso=1.4)
    pezzo("nord", SX, y - 0.024, 0.31, (3.1, 0.008, 0.012), CIANO, dove=luci, r=0)
OGGETTI = [("vaso", ARANCIO), ("vite", LIME), ("torre", "#2d7fd1"), ("razzo", BIANCO), ("ruota", GIALLO), ("vaso", "#7b5cd6"), ("torre", "#d64545"), ("vite", "#23b3a6")]
for i, (cosa, tinta) in enumerate(OGGETTI):
    x, y, z = SX - 1.35 + i * 0.385, 1.468, -Z + 0.17
    if cosa == "vaso":
        vaso(x, y, z, 0.24, tinta)
    elif cosa == "vite":
        vite(x, y, z, 0.2, tinta, 0.5)
    elif cosa == "torre":
        torre(x, y, z, 0.22, tinta)
    elif cosa == "razzo":
        razzo(x, y, z, 0.27, tinta, ARANCIO)
    else:
        ingranaggio(x, y + 0.115, z, 0.115, tinta, True)
# Camera di indurimento: una vetrina con luce viola, dove i pezzi in resina finiscono di asciugare.
CX, CZ = 3.35, -4.45
k.scatola((CX, 0.45, CZ), (1.2, 0.9, 0.95), "#5d6b7c", "paint", r=0.014, giri=2, peso=1.1)
k.scatola((CX, 0.04, CZ), (1.22, 0.08, 0.97), NERO, r=0.004)
for s in (-1, 1):
    k.scatola((CX + s * 0.29, 0.47, CZ + 0.48), (0.55, 0.74, 0.02), "#687789", "paint", r=0.006)
    k.scatola((CX + s * 0.06, 0.6, CZ + 0.497), (0.016, 0.2, 0.016), ACCIAIO, "metal", r=0)
    for dz in (-1, 1):
        k.scatola((CX + s * 0.56, 1.28, CZ + dz * 0.43), (0.05, 0.74, 0.05), NERO, "metal", r=0.005)
k.scatola((CX, 1.7, CZ), (1.2, 0.12, 0.95), NERO, "metal", r=0.012, giri=2)
k.scatola((CX, 0.915, CZ), (1.18, 0.03, 0.93), NERO, "metal", r=0.004)
k.scatola((CX, 1.28, CZ - 0.44), (1.1, 0.72, 0.02), "#39424e", r=0)
luci.scatola((CX, 1.635, CZ), (0.95, 0.012, 0.6), "#8a5cff", r=0)
luce((CX, 1.62, CZ), (0.9, 0.6), 16, "#9a70ff")
k.cilindro((CX, 0.945, CZ), 0.3, 0.3, 0.03, ACCIAIO, "metal", 30, r=0.004)
torre(CX - 0.1, 0.96, CZ + 0.02, 0.34, "#cfd6e6")
ingranaggio(CX + 0.17, 0.99, CZ + 0.12, 0.09, "#cfd6e6")

# ---------------------------------------------------------------- banco delle prove a sud
TX, TZ, TL, TD, TH = 1.75, 4.35, 3.0, 0.95, 0.92
k.scatola((TX, TH - 0.022, TZ), (TL, 0.044, TD), QUERCIA, "wood", r=0.008, peso=1.8)
for sx in (-1, 1):
    for sz in (-1, 1):
        k.scatola((TX + sx * (TL / 2 - 0.06), (TH - 0.044) / 2, TZ + sz * (TD / 2 - 0.06)), (0.06, TH - 0.044, 0.06), NERO, "metal", r=0.006)
    k.scatola((TX + sx * (TL / 2 - 0.06), 0.16, TZ), (0.05, 0.05, TD - 0.16), NERO, "metal", r=0.004)
k.scatola((TX, TH - 0.07, TZ - TD / 2 + 0.05), (TL - 0.18, 0.05, 0.03), NERO, "metal", r=0.004)
luci.scatola((TX, TH - 0.07, TZ - TD / 2 + 0.032), (TL - 0.24, 0.014, 0.006), LIME, r=0)
k.scatola((TX, 0.2, TZ + 0.1), (TL - 0.1, 0.03, TD - 0.36), QUERCIA, "wood", r=0.006, peso=1.1)
k.scatola((TX, 0.006, TZ - 1.0), (2.4, 0.012, 0.85), "#2c3034", "fabric", r=0.004, peso=1.1)
# Sul tappetino il gancio per le cuffie dell'attività: finito, e fermo a metà con il suo sostegno.
k.scatola((TX, TH + 0.005, TZ), (1.3, 0.008, 0.72), "#232a33", "fabric", r=0.003, peso=1.5)
for s in (-1, 1):
    luci.scatola((TX + s * 0.66, TH + 0.006, TZ), (0.012, 0.008, 0.72), CIANO, r=0)


def gancio(x, z, giro, tinta, fino=1.0):
    """Lo stesso pezzo di src/activities/printing/piece.ts, quattro volte più grande. `fino`: a che altezza è arrivata la stampa."""
    segno, alto, largo = k.segna(), 0.2, 0.264
    colonna, punta = [(-0.12, 0.028), (-0.12, alto)], [(0.128, alto), (0.128, 0.17)]
    arco = [(-0.056 + 0.184 * (1 - math.sqrt(1 - t * t)), 0.11 + 0.06 * t) for t in (1, 0.95, 0.85, 0.7, 0.5, 0.25, 0)]
    k.scatola((0, 0.015, 0), (0.16, 0.03, largo), tinta, r=0.006, giri=2, peso=2.4)
    if fino == 1:
        k.prisma([(-0.056, 0.028), *reversed(arco[1:]), *punta[::-1], colonna[1], colonna[0]], 0.056, tinta, "paint", (0, 0, 0), peso=2.4)
    else:
        k.scatola((0, alto * fino / 2 + 0.014, -0.088), (0.056, alto * fino, 0.064), tinta, r=0, peso=2.4)
        for i in range(4):
            k.scatola((0, alto * fino / 2 + 0.014, 0.075 + i * 0.012), (0.05, alto * fino, 0.003), "#f2d7a8", r=0, peso=2.4)
    k.trasforma(segno, Matrix.Translation(P(x, TH + 0.009, z)) @ Matrix.Rotation(giro, 4, "Z"))


gancio(TX + 0.12, TZ + 0.06, 2.0, ARANCIO)
gancio(TX - 0.24, TZ + 0.14, 1.2, "#2d7fd1", 0.45)
appunti(k, (TX - 0.42, TH + 0.009, TZ - 0.17), ry=math.pi + 0.18)
cacciavite(k, (TX + 0.46, TH + 0.009, TZ - 0.12), ry=0.5)
# Calibro.
k.scatola((TX + 0.02, TH + 0.013, TZ - 0.25), (0.26, 0.008, 0.02), ACCIAIO, "metal", r=0, ry=0.12, peso=2.2)
k.scatola((TX + 0.13, TH + 0.013, TZ - 0.24), (0.012, 0.008, 0.09), ACCIAIO, "metal", r=0, ry=0.12, peso=2.2)
k.scatola((TX + 0.06, TH + 0.015, TZ - 0.24), (0.06, 0.014, 0.05), NERO, r=0.004, ry=0.12, peso=2.2)
# Raschietto, pinza e pezzi di prova.
k.scatola((TX - 1.0, TH + 0.012, TZ + 0.1), (0.07, 0.022, 0.16), ARANCIO, r=0.006, ry=0.4)
k.scatola((TX - 1.045, TH + 0.008, TZ - 0.02), (0.075, 0.004, 0.12), ACCIAIO, "metal", r=0, ry=0.4)
for i, tinta in enumerate((LIME, "#2d7fd1", "#e9e4d8", "#d64545")):
    k.scatola((TX - 1.3 + i * 0.09, TH + 0.012 + 0.001 * i, TZ - 0.28 + 0.02 * i), (0.07, 0.02, 0.12), tinta, r=0.002, ry=0.2 * i)
bobina(TX + 1.05, TH + 0.1, TZ + 0.2, 0.1, GIALLO, "z")
vite(TX + 0.92, TH, TZ - 0.24, 0.15, ARANCIO, 0.6)
ingranaggio(TX + 1.2, TH + 0.02, TZ - 0.2, 0.08, "#23b3a6")
posa("cardboard_box_01", (TX - 0.85, 0.216, TZ + 0.12), ry=0.12, scala=0.9, peso=1.1)
posa("cardboard_box_01", (TX - 0.2, 0.216, TZ + 0.1), ry=-0.1, scala=0.9, peso=1.1)
for i in range(4):
    bobina(TX + 0.55 + i * 0.17, 0.34, TZ + 0.1, 0.13, FILI[(i * 3 + 1) % len(FILI)], "x")
posa("metal_stool_02", (TX - 0.95, 0, TZ - 0.95), ry=0.5, peso=1.3)
# Pannello con gli attrezzi sopra il banco.
pezzo("sud", -TX, 2.15, 0.03, (2.9, 1.3, 0.03), "#34414f", "paint", r=0.006, peso=1.1)
pezzo("sud", -TX, 2.79, 0.075, (2.7, 0.01, 0.03), BIANCO, dove=luci, r=0)
luce((TX, 2.77, Z - 0.12), (2.7, 0.03), 14, "#f4f6ff", (0, -1, -0.35))
for i in range(9):
    x, tinta = TX - 1.2 + i * 0.3, (ARANCIO, "#2d7fd1", LIME)[i % 3]
    if i % 3 == 0:
        k.scatola((x, 2.3, Z - 0.075), (0.05, 0.2, 0.03), tinta, r=0.008)
        k.scatola((x, 2.12, Z - 0.075), (0.1, 0.16, 0.006), ACCIAIO, "metal", r=0)
    elif i % 3 == 1:
        k.cilindro((x, 2.34, Z - 0.08), 0.018, 0.022, 0.18, tinta, lati=12, r=0.003)
        k.cilindro((x, 2.15, Z - 0.08), 0.006, 0.006, 0.2, ACCIAIO, "metal", 8, r=0)
    else:
        for s in (-1, 1):
            k.scatola((x + s * 0.022, 2.17, Z - 0.075), (0.02, 0.24, 0.02), tinta, r=0.004, rz=s * 0.12)
        k.scatola((x, 2.36, Z - 0.075), (0.03, 0.14, 0.018), ACCIAIO, "metal", r=0.003)
for i in range(4):
    c = (TX - 1.05 + i * 0.7, 1.68, Z - 0.13)
    k.scatola(c, (0.5, 0.13, 0.17), FILI[(i * 2) % len(FILI)], r=0.01, giri=2)
    k.scatola((c[0], c[1] + 0.05, c[2]), (0.45, 0.04, 0.13), NERO, r=0)

posa("potted_plant_02", (-1.35, 0, 4.55), ry=0.4, scala=1.4, peso=1.3)
posa("potted_plant_02", (-3.6, 0, -4.7), ry=2.2, scala=1.15, peso=1.3)

# ---------------------------------------------------------------- piste di luce fra le due porte
stanza.pista((-VERSO_STUDIO + 0.35, 5.35), (-VERSO_STUDIO + 0.35, 2.4), (-1.0, 0.75), (-0.75, 0.75))
stanza.pista((-VERSO_STUDIO - 0.3, 5.35), (-VERSO_STUDIO - 0.3, 2.2), (-2.1, 1.0), (-2.1, -2.7), (-1.2, -3.6), (VERSO_DRONI - 0.35, -3.6), (VERSO_DRONI - 0.35, -4.4))
stanza.pista((TX, 1.0), (TX, 2.7))

# ---------------------------------------------------------------- unione
pezzi = unisci(k, luci, posati)
if MODO == "conta":
    sys.exit()
stanza.cielo((0.75, -0.62, -0.3))

if MODO == "prova":
    fotografa(USCITA, (
        ("porta", (-3.0, 1.9, 4.5), (0.6, 1.2, -1.4), 17), ("stampanti", (-0.9, 1.8, 1.0), (-3.8, 1.2, -1.6), 18),
        ("grande", (-1.6, 1.7, 1.6), (0.9, 1.3, -0.9), 20), ("bobine", (1.9, 1.8, -2.6), (4.0, 1.6, 0.0), 17),
        ("banco", (1.2, 1.9, 1.9), (1.8, 1.1, 4.8), 18), ("alto", (0.2, 4.4, 4.4), (0.2, 0.2, -0.8), 14),
    ))
    sys.exit()

cuoci_stanza(*pezzi, USCITA, LATO, CAMPIONI)
