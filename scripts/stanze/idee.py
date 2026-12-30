"""Studio idee e codice: modella, arreda, cuoce la luce, esporta.

blender -b --factory-startup -P idee.py -- <ridotti> <uscita> [conta|prova|bozza|finale]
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
ELENCO = json.loads((Path(__file__).parent / "idee.json").read_text())["modelli"]
LATO, CAMPIONI = {"conta": (0, 1), "prova": (0, 64), "bozza": (1536, 96), "finale": (1536, 512)}[MODO]
random.seed(5)
bpy.ops.wm.read_factory_settings(use_empty=True)
cicli(CAMPIONI)

# Pianta: le stesse misure stanno in src/content/rooms/garage-ideas.ts.
X, Z, ALTO = 5.1, 6.1, 5.05
PORTA_ALTA = 2.9
# A nord la porta della Stampa 3D.
VANI = {"nord": [(-4.0, 1.7, 0, PORTA_ALTA)], "ovest": [], "est": [(0.0, 2.6, 0, PORTA_ALTA)], "sud": [(-2.45, 4.0, 1.15, 4.1), (2.45, 4.0, 1.15, 4.1)]}

NERO, FERRO, ACCIAIO, QUERCIA = "#23262b", "#3a3f47", "#a9adb2", "#c08f5c"
ARANCIO, LIME, CALCE, PETROLIO = "#fa9f0b", "#8fdc14", "#ded7ca", "#1f5561"
BLU, CIANO, BIANCO, AMBRA = "#1f8bff", "#38d0ff", "#dfe3e6", "#ffb347"

k = Cantiere("studio")
luci = Cantiere("luci")
m = Magazzino(RIDOTTI, ELENCO)
posati = []
posa = lambda *a, **b: posati.extend(m.posa(*a, **b))

# ---------------------------------------------------------------- guscio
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


k.lastra([(-X, 0, Z), (X, 0, Z), (X, 0, -Z), (-X, 0, -Z)], "#c49a6c", "wood", peso=1.1)
k.lastra([(-X, ALTO, -Z), (X, ALTO, -Z), (X, ALTO, Z), (-X, ALTO, Z)], "#3d434b", "plaster", peso=0.3)
# Fughe fra le tavole.
for i in range(1, 51):
    x = -X + i * 0.2
    k.scatola((x, 0.0006, 0), (0.005, 0.0012, 2 * Z), "#7c5a38", r=0, peso=0.3)
    for z in (-Z + (i * 2.7) % 4.1, -Z + (i * 2.7) % 4.1 + 4.1, -Z + (i * 2.7) % 4.1 + 8.2):
        if z < Z:
            k.scatola((x + 0.1, 0.0006, z), (0.2, 0.0012, 0.005), "#7c5a38", r=0, peso=0.3)
for lato, (t, meta) in LATI.items():
    da, pieni = -meta, []
    for u, w, sotto, sopra in VANI[lato]:
        a, b = u - w / 2, u + w / 2
        pieni += [(da, a, 0, ALTO), (a, b, sopra, ALTO)] + ([(a, b, 0, sotto)] if sotto else [])
        da = b
    pieni.append((da, meta, 0, ALTO))
    for a, b, sotto, sopra in pieni:
        tinta = {"nord": PETROLIO, "ovest": "#56606c"}.get(lato, CALCE)
        k.lastra([t(a, sotto), t(b, sotto), t(b, sopra), t(a, sopra)], tinta, "plaster", peso=0.85)
        if sotto == 0:
            pezzo(lato, (a + b) / 2, 0.06, 0.012, (b - a, 0.12, 0.024), NERO, "paint", r=0.004)
            pezzo(lato, (a + b) / 2, 0.128, 0.018, (b - a, 0.01, 0.012), AMBRA, dove=luci, r=0)
for u, w, sotto, sopra in VANI["sud"]:
    t, alto, fondo = LATI["sud"][0], sopra - sotto, 0.3
    for s in (-1, 1):
        a = u + s * w / 2
        q = [t(a, sotto), t(a, sotto, -fondo), t(a, sopra, -fondo), t(a, sopra)]
        k.lastra(q if s < 0 else q[::-1], CALCE, "plaster")
    k.lastra([t(u - w / 2, sopra), t(u - w / 2, sopra, -fondo), t(u + w / 2, sopra, -fondo), t(u + w / 2, sopra)], CALCE, "plaster")
    pezzo("sud", u, sotto, -0.08, (w + 0.1, 0.05, 0.42), QUERCIA, "wood", r=0.008)
    for y in (sotto + 0.05, sotto + alto * 0.68, sopra - 0.03):
        pezzo("sud", u, y, -0.22, (w, 0.055, 0.06), NERO, r=0.006)
    for i in range(5):
        pezzo("sud", u - w / 2 + 0.035 + (w - 0.07) * i / 4, sotto + alto / 2, -0.22, (0.07 if i % 2 == 0 else 0.032, alto, 0.055), NERO, r=0.006)

Stanza(k, luci, X, Z, ALTO, VANI).portale("nord", -4.0, 1.7, PORTA_ALTA)

# Travi d'acciaio e pannelli fonoassorbenti appesi.
for z in (-4.4, -1.5, 1.5, 4.4):
    for dy, h, b in ((0.13, 0.026, 0.2), (0, 0.26, 0.024), (-0.13, 0.026, 0.2)):
        k.scatola((0, 4.82 + dy, z), (2 * X, h, b), FERRO, "metal", r=0, peso=0.5)
    luci.scatola((0, 4.674, z), (2 * X - 0.8, 0.012, 0.03), BLU, r=0)
for i, z in enumerate((-3.7, -2.95, -2.2, 2.2, 2.95, 3.7)):
    k.scatola((-0.2 + (i % 2) * 0.5, 4.2, z), (5.4, 0.42, 0.06), (PETROLIO, "#6b7785", ARANCIO)[i % 3], "fabric", r=0.02, giri=2, peso=0.5)
    for s in (-1, 1):
        k.tubo([(-0.2 + (i % 2) * 0.5 + s * 2.2, 4.4, z), (-0.2 + (i % 2) * 0.5 + s * 2.2, ALTO, z)], 0.004, NERO, lati=5, peso=0.3)


# ---------------------------------------------------------------- luce a terra e tavolo rotondo
def anello(dentro, fuori, y, c, tinta, tipo="paint", dove=k, n=56, **come):
    for i in range(n):
        a, b = i / n * math.tau, (i + 1) / n * math.tau
        p = lambda r, q: (c[0] + r * math.cos(q), y, c[1] - r * math.sin(q))
        dove.lastra([p(dentro, a), p(fuori, a), p(fuori, b), p(dentro, b)], tinta, tipo, **come)


tx, tz = -0.4, 0.0
k.cilindro((tx, 0.009, tz), 2.3, 2.3, 0.018, "#2b5863", "fabric", 64, r=0.004, peso=1.3)
k.cilindro((tx, 0.011, tz), 1.75, 1.75, 0.018, "#3f7682", "fabric", 64, r=0.002, peso=1.3)
anello(2.38, 2.52, 0.0025, (tx, tz), NERO, "metal", peso=0.5)
anello(2.42, 2.48, 0.004, (tx, tz), CIANO, dove=luci)
for pista in (
    # Le piste dell'officina entrano dalla porta e arrivano alle tre postazioni.
    [(5.35, -0.25), (2.0, -0.25)], [(5.35, 0.45), (2.02, 0.45)],
    [(tx - 2.45, 0.0), (-4.45, 0.0)], [(-1.3, -2.28), (-1.7, -2.68), (-1.7, -3.72)],
    [(-3.05, -0.35), (-4.0, -1.3), (-4.0, -5.3)],
):
    for a, b in zip(pista, pista[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]
        lungo, giro = math.hypot(dx, dz) + 0.045, -math.atan2(dz, dx)
        c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        k.scatola((c[0], 0.0015, c[1]), (lungo + 0.05, 0.003, 0.11), NERO, "metal", r=0, ry=giro, peso=0.5)
        luci.scatola((c[0], 0.004, c[1]), (lungo, 0.003, 0.045), BLU, r=0, ry=giro)
    if pista[-1][0] < 1:
        x, z = pista[-1]
        k.cilindro((x, 0.002, z), 0.15, 0.15, 0.004, NERO, "metal", 28, r=0)
        luci.cilindro((x, 0.004, z), 0.105, 0.105, 0.005, CIANO, lati=28, r=0)
        k.cilindro((x, 0.005, z), 0.06, 0.06, 0.007, NERO, "metal", 24, r=0)

k.cilindro((tx, 0.03, tz), 0.6, 0.56, 0.05, NERO, "metal", 48, r=0.008)
luci.cilindro((tx, 0.058, tz), 0.5, 0.5, 0.012, BLU, lati=48, r=0)
k.cilindro((tx, 0.2, tz), 0.42, 0.26, 0.3, FERRO, "metal", 40, r=0.01)
k.cilindro((tx, 0.52, tz), 0.26, 0.42, 0.4, FERRO, "metal", 40, r=0.01)
k.cilindro((tx, 0.745, tz), 0.86, 0.94, 0.06, NERO, "metal", 56, r=0.006)
luci.cilindro((tx, 0.782, tz), 0.955, 0.955, 0.014, ARANCIO, lati=56, r=0)
k.cilindro((tx, 0.812, tz), 1.0, 1.0, 0.046, QUERCIA, "wood", 64, r=0.01, peso=1.8)
T = 0.836
k.cilindro((tx, T + 0.015, tz), 0.31, 0.28, 0.03, NERO, "metal", 40)
luci.cilindro((tx, T + 0.031, tz), 0.23, 0.23, 0.006, CIANO, lati=40, r=0)
k.cilindro((tx, T + 0.036, tz), 0.13, 0.11, 0.012, NERO, "metal", 32)
luce((tx, T + 0.1, tz), (0.5, 0.5), 5, "#6fd0ff", (0, 1, 0))
# Appunti, forbici e filo: gli attrezzi del second brain.
for i in range(13):
    a = i * 0.483 + 0.2
    r = 0.62 + 0.2 * ((i * 7) % 5) / 5
    k.scatola((tx + r * math.cos(a), T + 0.003 + i * 0.0008, tz - r * math.sin(a)), (0.15, 0.003, 0.1), (ARANCIO, "#e9e4d8", LIME, "#5cb8ea", "#e9e4d8")[i % 5], r=0, ry=a + 1.2 + (i % 3) * 0.3)
    k.scatola((tx + r * math.cos(a), T + 0.0048 + i * 0.0008, tz - r * math.sin(a)), (0.1, 0.001, 0.008), "#4a4e54", r=0, ry=a + 1.2 + (i % 3) * 0.3)
fx, fz = tx + 0.5, tz + 0.62
for s in (-1, 1):
    k.scatola((fx + s * 0.012, T + 0.018, fz - 0.06), (0.014, 0.004, 0.13), ACCIAIO, "metal", r=0, ry=s * 0.16)
    k.tubo([(fx - s * 0.03 + 0.022 * math.cos(q / 9 * math.tau), T + 0.018, fz + 0.04 + 0.03 * math.sin(q / 9 * math.tau)) for q in range(10)], 0.006, ARANCIO, lati=6)
k.cilindro((tx - 0.66, T + 0.05, tz + 0.42), 0.045, 0.045, 0.07, "#d8322a", "fabric", 24, r=0.004)
for dy in (0.01, 0.09):
    k.cilindro((tx - 0.66, T + dy, tz + 0.42), 0.055, 0.055, 0.012, QUERCIA, "wood", 24, r=0.002)
k.tubo([(tx - 0.62, T + 0.04, tz + 0.44), (tx - 0.5, T + 0.006, tz + 0.52), (tx - 0.34, T + 0.006, tz + 0.47), (tx - 0.2, T + 0.006, tz + 0.6), (tx + 0.0, T + 0.006, tz + 0.56)], 0.003, "#d8322a", lati=5, curva=0.04)
posa("office_notepads", (tx - 0.1, T + 0.002, tz - 0.66), solo=["yellow_pad"], centro=(0.15, 0, -0.175), ry=2.9, peso=2.2)
posa("stationery_supplies", (tx + 0.3, T + 0.075, tz - 0.6), solo=["cup"], centro=(0.095, 0, 0), peso=2.2)


def tazza(x, y, z, tinta):
    k.cilindro((x, y + 0.045, z), 0.036, 0.032, 0.09, tinta, lati=20)
    k.cilindro((x, y + 0.082, z), 0.03, 0.03, 0.01, "#4a2c1a", lati=20, r=0)
    k.tubo([(x + 0.032, y + 0.065, z), (x + 0.062, y + 0.062, z), (x + 0.062, y + 0.028, z), (x + 0.032, y + 0.025, z)], 0.005, tinta, lati=6, curva=0.012)


tazza(tx - 0.78, T, tz - 0.3, BIANCO)
tazza(tx + 0.83, T, tz + 0.18, PETROLIO)
# Lampada ad anello sopra il tavolo.
for i in range(48):
    a, b = i / 48 * math.tau, (i + 1) / 48 * math.tau
    c = ((a + b) / 2, 2 * 1.15 * math.sin(math.pi / 48) + 0.012)
    k.scatola((tx + 1.15 * math.cos(c[0]), 3.1, tz - 1.15 * math.sin(c[0])), (0.08, 0.09, c[1]), NERO, "metal", r=0, ry=c[0], peso=0.5)
    luci.scatola((tx + 1.15 * math.cos(c[0]), 3.052, tz - 1.15 * math.sin(c[0])), (0.055, 0.012, c[1]), "#fff1dc", r=0, ry=c[0])
for i in range(3):
    a = i / 3 * math.tau + 0.5
    k.tubo([(tx + 1.15 * math.cos(a), 3.14, tz - 1.15 * math.sin(a)), (tx, ALTO, tz)], 0.004, NERO, lati=5, peso=0.3)
for x, z, w, d in ((0, -1.05, 1.5, 0.08), (0, 1.05, 1.5, 0.08), (-1.05, 0, 0.08, 1.5), (1.05, 0, 0.08, 1.5)):
    luce((tx + x, 3.03, tz + z), (w, d), 34, "#ffeacb")

# ---------------------------------------------------------------- parete delle mappe
wy, ww, wh = 1.75, 5.6, 2.1
k.scatola((-5.03, wy, 0), (0.1, wh + 0.16, ww + 0.16), NERO, "metal", r=0.012)
for s in (-1, 1):
    luci.scatola((-4.977, wy + s * (wh / 2 + 0.045), 0), (0.008, 0.016, ww + 0.1), ARANCIO, r=0)
    luci.scatola((-4.977, wy, s * (ww / 2 + 0.045)), (0.008, wh + 0.1, 0.016), ARANCIO, r=0)
k.scatola((-4.91, wy - wh / 2 - 0.12, 0), (0.17, 0.025, 2.8), QUERCIA, "wood", r=0.006, peso=1.4)
for i in range(6):
    k.cilindro((-4.9 + (i % 2) * 0.03, wy - wh / 2 - 0.098, -0.9 + i * 0.16), 0.009, 0.009, 0.12, (ARANCIO, LIME, "#2fa8e0", NERO, "#d8322a", BIANCO)[i], lati=10, r=0.002, rx=math.pi / 2, ry=0.1 * i)
k.scatola((-4.9, wy - wh / 2 - 0.085, 0.75), (0.06, 0.04, 0.14), PETROLIO, "fabric", r=0.01, giri=2)
k.scatola((-3.75, 3.35, 0), (0.1, 0.08, 5.2), NERO, "metal", r=0.01, peso=0.5)
luci.scatola((-3.775, 3.308, 0), (0.06, 0.012, 5.1), "#eef4ff", r=0)
for z in (-2.2, 2.2):
    k.tubo([(-3.75, 3.38, z), (-3.75, ALTO, z)], 0.005, NERO, lati=5, peso=0.3)
luce((-3.79, 3.29, 0), (0.07, 5.1), 62, "#eef3ff", (-0.75, -1, 0))
# Doghe di rovere ai lati della lavagna.
for s in (-1, 1):
    for i in range(17):
        k.scatola((-5.075, 2.5, s * (3.12 + i * 0.175)), (0.05, 4.74, 0.075), QUERCIA, "wood", r=0, peso=0.8)

# ---------------------------------------------------------------- scrivanie
for i in range(56):
    x = -4.95 + i * 0.18
    sotto = 3.14 if x < -2.95 else 2.22
    k.scatola((x, (sotto + 4.88) / 2, -Z + 0.025), (0.08, 4.88 - sotto, 0.05), QUERCIA, "wood", r=0, peso=0.8)
luci.scatola((1.0, 2.205, -Z + 0.03), (7.9, 0.014, 0.03), CIANO, r=0)
luce((1.0, 2.19, -Z + 0.08), (7.7, 0.04), 13, "#8fd6ff", (0, -1, 0.3))
k.scatola((-0.3, 3.35, -4.35), (7.0, 0.08, 0.1), NERO, "metal", r=0.01, peso=0.5)
luci.scatola((-0.3, 3.308, -4.35), (6.9, 0.012, 0.07), "#fff4e2", r=0)
for x in (-3.4, 2.8):
    k.tubo([(x, 3.38, -4.35), (x, ALTO, -4.35)], 0.005, NERO, lati=5, peso=0.3)
luce((-0.3, 3.29, -4.35), (6.9, 0.07), 88, "#fff0da", (0, -1, -0.12))


def schermo(x, y, z, w, h, ry, piede=True):
    c, s = math.cos(ry), math.sin(ry)
    q = lambda px, py, pz: (x + px * c + pz * s, y + py, z - px * s + pz * c)
    k.scatola(q(0, 0, 0), (w, h, 0.028), NERO, r=0.008, giri=2, ry=ry)
    k.scatola(q(0, 0, -0.03), (w * 0.5, h * 0.5, 0.04), FERRO, r=0.012, ry=ry)
    luci.scatola(q(0, 0, -0.052), (w * 0.4, h * 0.4, 0.004), BLU, r=0, ry=ry)
    if piede:
        k.scatola(q(0, -h / 2 - 0.03, -0.055), (0.05, h * 0.9, 0.018), FERRO, "metal", r=0.004, ry=ry)
        k.scatola(q(0, 0.756 - y, -0.03), (0.28, 0.012, 0.19), FERRO, "metal", r=0.004, ry=ry)
    return q


SX, DX = -1.7, 2.0


def scrivania(x, accento, codice):
    z, w, d = -5.3, 2.2, 0.9
    k.scatola((x, 0.731, z), (w, 0.038, d), QUERCIA, "wood", r=0.008, peso=1.8)
    for sx in (-1, 1):
        k.scatola((x + sx * (w / 2 - 0.12), 0.36, z), (0.07, 0.7, 0.07), NERO, "metal", r=0.008)
        k.scatola((x + sx * (w / 2 - 0.12), 0.02, z), (0.08, 0.04, d - 0.1), NERO, "metal", r=0.01)
        k.scatola((x + sx * (w / 2 - 0.12), 0.7, z), (0.06, 0.03, d - 0.14), NERO, "metal", r=0.004)
    k.scatola((x, 0.66, z - 0.3), (w - 0.3, 0.09, 0.03), NERO, "metal", r=0.004)
    luci.scatola((x, 0.724, z + d / 2 + 0.002), (w - 0.1, 0.012, 0.006), accento, r=0)
    k.scatola((x + 0.02, 0.7525, z + 0.17), (0.94, 0.004, 0.36), "#30373f", "fabric", r=0, peso=2)
    # Tastiera a file, mouse.
    k.scatola((x - 0.08, 0.763, z + 0.18), (0.44, 0.018, 0.15), NERO, r=0.005)
    for fila in range(5):
        n = (15, 14, 13, 12, 7)[fila]
        for i in range(n):
            largo = 0.41 / n
            tasto = accento if (fila, i) in ((0, 0), (2, n - 1), (4, 3)) else "#565f69" if (i + fila) % 7 else "#7b848d"
            k.scatola((x - 0.285 + largo * (i + 0.5), 0.775, z + 0.128 + fila * 0.0265), (largo - 0.005, 0.008, 0.021), tasto, r=0)
    k.scatola((x + 0.28, 0.77, z + 0.19), (0.062, 0.032, 0.105), NERO, r=0.015, giri=3)
    luci.scatola((x + 0.28, 0.787, z + 0.165), (0.006, 0.002, 0.03), accento, r=0)
    # Gli schermi: la figura la mette il gioco (posizioni in ideas/index.ts).
    schermo(x - 0.12, 1.12, z - 0.17, 1.12, 0.5, 0)
    schermo(x + 0.77, 1.1, z - 0.1, 0.36, 0.6, -0.5)
    # Cassettiera sotto.
    if not codice:
        for i, h in enumerate((0.13, 0.13, 0.26)):
            y = 0.62 - sum((0.13, 0.13, 0.26)[:i]) - h / 2
            k.scatola((x + 0.72, y, z + 0.02), (0.4, h - 0.008, 0.6), "#6a7683", "paint", r=0.008)
            k.scatola((x + 0.72, y + h / 2 - 0.03, z + 0.328), (0.16, 0.014, 0.018), ACCIAIO, "metal", r=0.004)
    else:
        # Il computer: vetro scuro, ventole accese.
        k.scatola((x + 0.72, 0.27, z), (0.22, 0.46, 0.48), NERO, r=0.012, giri=2)
        for i in range(3):
            y = 0.13 + i * 0.14
            k.cilindro((x + 0.72, y, z + 0.243), 0.058, 0.058, 0.012, FERRO, lati=28, r=0.002, rx=math.pi / 2)
            luci.cilindro((x + 0.72, y, z + 0.249), 0.05, 0.05, 0.004, (CIANO, BLU, LIME)[i], lati=28, r=0, rx=math.pi / 2)
            k.cilindro((x + 0.72, y, z + 0.252), 0.041, 0.041, 0.005, NERO, lati=28, r=0, rx=math.pi / 2)


def poltroncina(x, z, giro, tinta):
    c, s = math.cos(giro), math.sin(giro)
    q = lambda px, py, pz: (x + px * c + pz * s, py, z - px * s + pz * c)
    for i in range(5):
        a = i / 5 * math.tau + 0.3
        k.scatola(q(0.13 * math.cos(a), 0.085, -0.13 * math.sin(a)), (0.28, 0.024, 0.04), NERO, "metal", r=0.006, ry=giro + a)
        k.cilindro(q(0.27 * math.cos(a), 0.032, -0.27 * math.sin(a)), 0.032, 0.032, 0.03, NERO, lati=14, rx=math.pi / 2, ry=giro + a)
    k.cilindro(q(0, 0.25, 0), 0.03, 0.022, 0.32, ACCIAIO, "metal", 16)
    k.scatola(q(0, 0.42, 0), (0.24, 0.035, 0.22), NERO, r=0.008, ry=giro)
    k.scatola(q(0, 0.485, -0.01), (0.5, 0.09, 0.48), tinta, "fabric", r=0.042, giri=4, ry=giro, peso=1.8)
    k.tubo([q(0, 0.42, 0.1), q(0, 0.43, 0.275), q(0, 0.66, 0.275)], 0.018, NERO, "metal", 10, curva=0.06)
    k.scatola(q(0, 0.86, 0.27), (0.46, 0.56, 0.07), tinta, "fabric", r=0.034, giri=4, ry=giro, rx=-0.12, peso=1.8)
    k.scatola(q(0, 0.72, 0.225), (0.34, 0.16, 0.05), NERO, "fabric", r=0.024, giri=3, ry=giro, rx=-0.12)
    for lato in (-1, 1):
        k.tubo([q(lato * 0.17, 0.42, 0.04), q(lato * 0.29, 0.42, 0.04), q(lato * 0.29, 0.66, 0.04)], 0.013, NERO, "metal", 8, curva=0.04)
        k.scatola(q(lato * 0.29, 0.675, -0.02), (0.065, 0.028, 0.26), NERO, r=0.012, giri=2, ry=giro)


scrivania(SX, CIANO, True)
scrivania(DX, ARANCIO, False)
poltroncina(SX, -4.6, 0.0, "#2b6b78")
poltroncina(DX, -4.35, 0.35, "#c9702a")
D = 0.751
posa("desk_lamp_arm_01", (SX - 0.85, D + 0.075, -5.42), ry=0.7, scala=0.85, peso=1.6)
tazza(SX + 0.65, D, -5.0, ARANCIO)
tazza(DX + 0.85, D, -5.02, LIME)
posa("office_notepads", (SX - 0.78, D + 0.001, -5.05), solo=["note_stack"], centro=(0.45, 0, -0.275), ry=0.2, peso=2.2)
posa("office_notepads", (DX - 0.82, D + 0.001, -5.1), solo=["yellow_pad"], centro=(0.15, 0, -0.175), ry=0.2, peso=2.2)
posa("stationery_supplies", (DX - 0.90, D + 0.075, -5.5), solo=["cup"], centro=(0.095, 0, 0), peso=2.2)
posa("potted_plant_04", (DX + 0.95, D, -5.55), scala=1.1, peso=2)
# Cuffie appoggiate sul supporto.
k.cilindro((SX + 0.92, D + 0.008, -5.45), 0.07, 0.07, 0.016, NERO, "metal", 24)
k.cilindro((SX + 0.92, D + 0.13, -5.45), 0.009, 0.009, 0.24, ACCIAIO, "metal", 10, r=0)
k.tubo([(SX + 0.92 + 0.088 * math.cos(a), D + 0.17 + 0.095 * math.sin(a), -5.45) for a in [i * math.pi / 8 for i in range(9)]], 0.011, NERO, lati=8)
for s in (-1, 1):
    k.cilindro((SX + 0.92 + s * 0.088, D + 0.15, -5.45), 0.04, 0.04, 0.03, FERRO, lati=22, r=0.007, rz=math.pi / 2)
    luci.cilindro((SX + 0.92 + s * 0.105, D + 0.15, -5.45), 0.02, 0.02, 0.003, CIANO, lati=16, r=0, rz=math.pi / 2)
# Pannelli di sughero con foglietti e filo.
for x, seme in ((SX, 1), (DX, 4)):
    k.scatola((x, 1.8, -Z + 0.025), (1.9, 0.66, 0.03), "#b98a58", "fabric", r=0.004, peso=1.3)
    for s in (-1, 1):
        k.scatola((x, 1.8 + s * 0.335, -Z + 0.03), (1.94, 0.025, 0.045), NERO, r=0.004)
        k.scatola((x + s * 0.96, 1.8, -Z + 0.03), (0.025, 0.69, 0.045), NERO, r=0.004)
    centri = []
    for i in range(9):
        px, py = x - 0.78 + i * 0.195, 1.68 + ((i * 5 + seme) % 4) * 0.085
        centri.append((px, py + 0.05, -Z + 0.052))
        k.scatola((px, py, -Z + 0.043), (0.14, 0.14 if i % 3 else 0.19, 0.003), (ARANCIO, "#e9e4d8", "#5cb8ea", LIME, "#e9e4d8")[(i + seme) % 5], r=0, rz=((i * 37) % 11) / 60 - 0.08)
        k.cilindro(centri[-1], 0.008, 0.008, 0.014, "#d8322a", lati=10, r=0, rx=math.pi / 2)
    k.tubo([centri[0], centri[2], centri[3], centri[5], centri[8]], 0.0025, "#d8322a", lati=5)

# ---------------------------------------------------------------- angolo comodo a sud
STOFFA, CUSCINO = "#b8622c", "#cc7436"
sx, sz = -2.0, 5.2
k.scatola((sx, 0.2, sz + 0.05), (2.6, 0.2, 0.86), STOFFA, "fabric", r=0.05, giri=3, peso=1.6)
k.scatola((sx, 0.52, sz + 0.38), (2.6, 0.62, 0.22), STOFFA, "fabric", r=0.09, giri=4, peso=1.6)
for s in (-1, 1):
    k.scatola((sx + s * 1.2, 0.4, sz + 0.02), (0.22, 0.46, 0.92), STOFFA, "fabric", r=0.09, giri=4, peso=1.6)
    k.scatola((sx + s * 0.545, 0.385, sz - 0.06), (1.07, 0.18, 0.72), CUSCINO, "fabric", r=0.07, giri=4, peso=1.8)
    k.scatola((sx + s * 0.545, 0.68, sz + 0.24), (1.04, 0.44, 0.2), CUSCINO, "fabric", r=0.085, giri=4, rx=-0.2, peso=1.8)
    for z in (sz - 0.3, sz + 0.38):
        k.cilindro((sx + s * 1.15, 0.05, z), 0.02, 0.014, 0.1, NERO, "metal", 12)
for x, tinta, a in ((-2.85, PETROLIO, 0.25), (-1.12, "#d9d2c4", -0.3)):
    k.scatola((x, 0.64, sz + 0.06), (0.4, 0.4, 0.13), tinta, "fabric", r=0.06, giri=4, rx=-0.35, ry=a, peso=1.6)
for x, z, tinta in ((0.4, 4.4, "#2b6b78"), (-3.9, 3.9, "#d99a2b")):
    k.cilindro((x, 0.03, z), 0.36, 0.36, 0.04, NERO, lati=36, r=0.004)
    k.cilindro((x, 0.22, z), 0.42, 0.42, 0.34, tinta, "fabric", 40, r=0.05, peso=1.6)
    k.cilindro((x, 0.405, z), 0.39, 0.33, 0.05, tinta, "fabric", 40, r=0.02, peso=1.6)
    k.cilindro((x, 0.43, z), 0.03, 0.025, 0.012, NERO, lati=16)
posa("clipboard", (0.36, 0.432, 4.38), ry=0.6, peso=2)
# Libreria bassa.
bx, bz, bw, bd = 2.9, 5.65, 3.0, 0.46
for y in (0.06, 0.55, 1.04, 1.5):
    k.scatola((bx, y, bz), (bw, 0.036, bd), QUERCIA, "wood", r=0.005, peso=1.3)
for i in range(4):
    k.scatola((bx - bw / 2 + 0.018 + i * (bw - 0.036) / 3, 0.78, bz), (0.036, 1.46, bd), QUERCIA, "wood", r=0.004, peso=1.1)
k.scatola((bx, 0.78, bz + bd / 2 - 0.01), (bw, 1.46, 0.016), "#8a6242", "wood", r=0)
luci.scatola((bx, 1.476, bz - bd / 2 + 0.03), (bw - 0.1, 0.008, 0.016), AMBRA, r=0)
DORSI = (ARANCIO, "#2b6b78", "#d9d2c4", "#2a5d96", "#7a2f28", NERO, "#6f8f3a", "#c9a227")
for riga, y in enumerate((0.078, 0.568, 1.058)):
    for col in range(3):
        x, fine = bx - bw / 2 + 0.06 + col * (bw - 0.036) / 3, bx - bw / 2 + (col + 1) * (bw - 0.036) / 3 - 0.02
        if (riga, col) in ((0, 1), (2, 2)):
            # Un vano con le scatole d'archivio.
            for i in range(3):
                k.scatola((x + 0.14 + i * 0.29, y + 0.13, bz - 0.02), (0.26, 0.26, 0.32), ("#4a5f78", "#d9d2c4", PETROLIO)[i], "fabric", r=0.006)
                k.scatola((x + 0.14 + i * 0.29, y + 0.15, bz - 0.182), (0.1, 0.05, 0.004), BIANCO, r=0)
            continue
        while x < fine - 0.06:
            spesso, alto = random.uniform(0.024, 0.06), random.uniform(0.24, 0.36)
            if random.random() < 0.1:
                x += 0.09
                continue
            k.scatola((x + spesso / 2, y + alto / 2, bz - 0.04), (spesso - 0.003, alto, 0.24), random.choice(DORSI), r=0)
            k.scatola((x + spesso / 2, y + alto * 0.78, bz - 0.1606), (spesso * 0.6, 0.02, 0.001), "#e9e4d8", r=0)
            x += spesso
posa("potted_plant_04", (1.7, 1.518, 5.62), scala=1.3, peso=2)
posa("potted_plant_04", (4.15, 1.518, 5.66), ry=2, scala=1.1, peso=2)
posa("classic_laptop", (3.35, 1.519, 5.62), ry=math.pi + 0.15, scala=0.62, peso=2)
# Un cubo di luce e un mappamondo di fili, fatti con la stampante dell'officina.
luci.scatola((2.35, 1.6, 5.62), (0.15, 0.15, 0.15), "#ff9a3c", r=0.012, ry=0.4)
for x in (-3.3, -0.7):
    k.tubo([(x, 2.55, 4.6), (x, ALTO, 4.6)], 0.004, NERO, lati=5, peso=0.3)
    k.cilindro((x, 2.44, 4.6), 0.2, 0.06, 0.2, NERO, "metal", 32, r=0.003)
    luci.cilindro((x, 2.37, 4.6), 0.12, 0.12, 0.05, "#ffd9a0", lati=24, r=0)
    luce((x, 2.32, 4.6), (0.24, 0.24), 26, "#ffcf94")
for x, z, a, q in ((0.15, -5.55, 0.3, 1.2), (4.5, -5.5, 2.2, 1.5), (-4.5, 5.5, 4.1, 1.5)):
    posa("potted_plant_02", (x, 0, z), ry=a, scala=q, peso=1.3)


# ---------------------------------------------------------------- parete della porta: esagoni di feltro
def esagono(z, y, tinta, acceso=False):
    k.cilindro((X - 0.02, y, z), 0.262, 0.262, 0.04, tinta, "fabric", 6, r=0.008, rz=math.pi / 2, rx=math.pi / 2, peso=0.9)
    if acceso:
        luci.cilindro((X - 0.043, y, z), 0.12, 0.12, 0.006, AMBRA, lati=6, r=0, rz=math.pi / 2, rx=math.pi / 2)


for lato in (-1, 1):
    for i in range(6):
        for j in range(6):
            if (i * 3 + j * 5 + (lato > 0)) % 7 > 4:
                continue
            esagono(lato * (2.05 + i * 0.405), 1.35 + j * 0.468 + (i % 2) * 0.234, (PETROLIO, "#8f98a2", "#c9702a", "#4a5f78", "#d9d2c4")[(i + j * 2) % 5], (i, j) in ((1, 3), (4, 1)))

# ---------------------------------------------------------------- unione
pezzi = unisci(k, luci, posati)
if MODO == "conta":
    sys.exit()

mondo = bpy.data.worlds.new("cielo")
bpy.context.scene.world = mondo
mondo.use_nodes = True
sfondo = next(n for n in mondo.node_tree.nodes if n.type == "BACKGROUND")
sfondo.inputs[0].default_value = (*lineare("#c4d8ee"), 1)
sfondo.inputs[1].default_value = 3.0
sole((0.5, -0.62, -0.72), 8, "#ffe0bc")
for u, w, sotto, sopra in VANI["sud"]:
    ingresso = luce(LATI["sud"][0](u, (sotto + sopra) / 2, -0.32), (w, sopra - sotto), 1, "#ffffff", (0, 0, -1))
    ingresso.data.cycles.is_portal = True
# Dalle porte entra la luce delle stanze accanto.
fuori = Cantiere("vicine")
for lato, u in (("est", 0), ("nord", -4.0)):
    pezzo(lato, u, 1.5, -0.95, (3.8, 3.8, 0.02), "#d5e2f2", "paint", dove=fuori, r=0)
    for s in (-1, 1):
        pezzo(lato, u + s * 1.9, 1.5, -0.65, (0.02, 3.8, 0.6), "#707070", "paint", dove=fuori, r=0)
    pezzo(lato, u, 3.4, -0.65, (3.8, 0.02, 0.6), "#303030", "paint", dove=fuori, r=0)
    pezzo(lato, u, -0.02, -0.65, (3.8, 0.02, 0.6), "#8a8d90", "paint", dove=fuori, r=0)
fuori.oggetto(materiale_luce("vicine", 0.5))

if MODO == "prova":
    fotografa(USCITA, (
        ("porta", (4.6, 1.9, 0.2), (-2, 1.1, -0.6), 17), ("scrivania", (-0.4, 1.8, -1.4), (-2.6, 1.2, -5.4), 17),
        ("salotto", (-1.5, 1.9, 0.9), (1.2, 0.8, 5.8), 17), ("tavolo", (1.7, 1.75, 1.9), (-1.0, 0.8, -0.6), 22),
    ))
    sys.exit()

cuoci_stanza(*pezzi, USCITA, LATO, CAMPIONI)
