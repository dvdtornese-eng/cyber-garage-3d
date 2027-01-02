"""Officina centrale: modella, arreda, cuoce la luce, esporta.

blender -b --factory-startup -P centrale.py -- <ridotti> <uscita> [conta|prova|bozza|finale]
"""
import json
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import ascensore  # noqa: E402
from officina import *  # noqa: E402,F403

RIDOTTI, USCITA, MODO = sys.argv[sys.argv.index("--") + 1 :]
USCITA = Path(USCITA)
USCITA.mkdir(parents=True, exist_ok=True)
ELENCO = json.loads((Path(__file__).parent / "centrale.json").read_text())["modelli"]
LATO, CAMPIONI = {"conta": (0, 1), "prova": (0, 64), "bozza": (2048, 96), "finale": (2048, 512), "porta": (0, 512)}[MODO]
random.seed(11)
bpy.ops.wm.read_factory_settings(use_empty=True)
cicli(CAMPIONI)

# Pianta: le stesse misure stanno in src/content/rooms/garage-hangar.ts.
X, Z, ALTO = 10.1, 8.1, 5.05
PORTA_ALTA = 2.9
PIANO = 0.95
VANI = {  # u lungo la parete, larghezza, sotto, sopra
    "nord": [(-4.9, 2.2, 0, PORTA_ALTA), (5.5, 2.2, 0, PORTA_ALTA)],
    "ovest": [(0.0, 2.6, 0, PORTA_ALTA)],
    "est": [(3.0, 2.2, 0, PORTA_ALTA)],
    "sud": [(-5.75, 6.6, 1.15, 4.1), (5.75, 6.6, 1.15, 4.1)],
}

NERO, FERRO, ACCIAIO, QUERCIA = "#23262b", "#3a3f47", "#a9adb2", "#b98f62"
ARANCIO, LIME, CALCE, GRAFITE = "#fa9f0b", "#8fdc14", "#dcd8cf", "#4c5869"
BLU, CIANO, BIANCO = "#1f8bff", "#38d0ff", "#dfe3e6"

k = Cantiere("officina")
luci = Cantiere("luci")
m = Magazzino(RIDOTTI, ELENCO)
posati = []
# La stanza sta nel conto di ogni vista che la inquadra: questi arredi perdono ancora triangoli senza cambiare sagoma.
QUOTA = {
    "drill_press_01": 0.45, "cardboard_box_01": 0.55, "steel_frame_shelves_01": 0.6, "pliers": 0.5, "screwdrivers_02": 0.5,
    "circuit_board": 0.5, "metal_tool_chest": 0.65, "bench_vice_01": 0.65, "metal_stool_02": 0.6, "modern_arm_chair_01": 0.7,
    "tool_cart": 0.75,
}


def posa(nome, *a, **b):
    nuovi = m.posa(nome, *a, **b)
    if nome in QUOTA:
        for ob in nuovi:
            if len(ob.data.polygons) > 60:
                ob.modifiers.new("snello", "DECIMATE").ratio = QUOTA[nome]
                bpy.context.view_layer.objects.active = ob
                bpy.ops.object.modifier_apply(modifier="snello")
    posati.extend(nuovi)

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
    if min(misure) < 0.03:
        # Su una striscia sottile lo smusso non si vede e costa il quadruplo.
        come["r"] = 0
    dove.scatola(LATI[lato][0](u, y, d), (w, h, s) if lato in ("nord", "sud") else (s, h, w), tinta, tipo, **come)


k.lastra([(-X, 0, Z), (X, 0, Z), (X, 0, -Z), (-X, 0, -Z)], "#8a8178", "concrete", peso=1.0)
k.lastra([(-X, ALTO, -Z), (X, ALTO, -Z), (X, ALTO, Z), (-X, ALTO, Z)], "#3d4249", "plaster", peso=0.3)
for lato, (t, meta) in LATI.items():
    da, pieni = -meta, []
    for u, w, sotto, sopra in VANI[lato]:
        a, b = u - w / 2, u + w / 2
        pieni += [(da, a, 0, ALTO), (a, b, sopra, ALTO)] + ([(a, b, 0, sotto)] if sotto else [])
        da = b
    pieni.append((da, meta, 0, ALTO))
    for a, b, sotto, sopra in pieni:
        for giu, su, tinta, tipo in ((0, 1.15, GRAFITE, "paint"), (1.15, ALTO, "#65707f" if lato == "nord" else CALCE, "brick" if lato == "nord" else "concrete")):
            basso, cima = max(sotto, giu), min(sopra, su)
            if cima - basso > 0.01:
                k.lastra([t(a, basso), t(b, basso), t(b, cima), t(a, cima)], tinta, tipo, peso=0.62 if giu else 0.8)
        if sotto == 0:
            lungo, mezzo = b - a, (a + b) / 2
            pezzo(lato, mezzo, 0.07, 0.014, (lungo, 0.14, 0.028), NERO, "paint", r=0.005)
        # Fascia e filo di luce corrono solo dove il muro sale: sotto le finestre si fermano ai lati.
        if sotto == 0 and sopra > 1.2:
            pezzo(lato, mezzo, 1.15, 0.022, (lungo, 0.05, 0.044), NERO, r=0.004)
            # Filo di luce sopra lo zoccolo alto.
            pezzo(lato, mezzo, 1.18, 0.03, (lungo, 0.012, 0.014), BLU, dove=luci, r=0)
            # Giunti dei pannelli dello zoccolo.
            for i in range(1, int(lungo / 1.25)):
                pezzo(lato, a + lungo * i / int(lungo / 1.25), 0.64, 0.004, (0.012, 0.98, 0.008), NERO, "paint", r=0)

# Finestre grandi verso la piazza: ferro nero, imbotte profonda, davanzale. Le minuterie stanno in una mesh a sé:
# l'Officina è al limite dei triangoli e, quando le finestre sono alle spalle, non si disegnano.
serramenti = Cantiere("serramenti")
vetri = []
for u, w, sotto, sopra in VANI["sud"]:
    t = LATI["sud"][0]
    sguancio(k, t, u, w, sotto, sopra, CALCE)
    serramento(
        lambda *q, **c: pezzo("sud", *q, **c), u, w, sotto, sopra, 7, NERO, (QUERCIA, "wood"),
        minuterie=lambda *q, **c: pezzo("sud", *q, dove=serramenti, **c),
    )
    a, b, giu, su = u - w / 2 + 0.06, u + w / 2 - 0.06, sotto + 0.08, sopra - 0.06
    vetri.append([t(a, giu, -0.255), t(b, giu, -0.255), t(b, su, -0.255), t(a, su, -0.255)])


# Portali in acciaio: colonne sui lati, travi in alto, un filo blu sotto ogni trave.
def trave_h(a, b, y, h, b_ali, tinta):
    (x0, z0), (x1, z1) = a, b
    lungo, lungo_x = math.dist(a, b), abs(x1 - x0) > abs(z1 - z0)
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    for dy, alto, largo in ((h / 2, 0.028, b_ali), (0, h, 0.026), (-h / 2, 0.028, b_ali)):
        k.scatola((cx, y + dy, cz), (lungo, alto, largo) if lungo_x else (largo, alto, lungo), tinta, "metal", r=0, peso=0.5)


for z in (-5.6, -2.0, 1.6, 5.2):
    trave_h((-X, z), (X, z), 4.74, 0.42, 0.22, FERRO)
    for s in (-1, 1):
        if s < 0 and z == 5.2:
            continue  # lì c'è l'ascensore: la trave si appoggia al muro
        for dx, w, d in ((0.012, 0.024, 0.24), (0.11, 0.17, 0.022), (0.208, 0.024, 0.24)):
            k.scatola((s * (X - dx), 2.3, z), (w, 4.6, d), FERRO, "metal", r=0.004, peso=0.8)
        k.prisma([(-0.6, 0), (0, 0), (0, -0.75)], 0.03, FERRO, "metal", (s * (X - 0.22), 4.53, z), ry=-s * math.pi / 2, r=0.004)
        k.scatola((s * (X - 0.12), 0.02, z), (0.3, 0.04, 0.34), NERO, "metal", r=0.006)
        luci.scatola((s * (X - 0.224), 2.75, z), (0.006, 2.6, 0.022), CIANO, r=0)
    luci.scatola((0, 4.51, z), (17.4, 0.012, 0.03), BLU, r=0)
for x in (-3.4, 3.4):
    trave_h((x, -Z), (x, Z), 4.86, 0.2, 0.12, FERRO)

# Impianti: due canali tondi, passerelle dei cavi, tubi.
for x in (-7.6, 8.3):
    k.tubo([(x, 4.12, -Z), (x, 4.12, Z)], 0.23, "#a4a9ae", "metal", 16, peso=0.5)
    for i in range(6):
        k.cilindro((x, 4.12, -7.6 + i * 2.76), 0.243, 0.243, 0.04, "#82878d", "metal", 16, rx=math.pi / 2, peso=0.4)
    for z in (-6.4, -0.2, 5.9):
        verso = 1 if x < 0 else -1
        k.scatola((x + verso * 0.24, 4.05, z), (0.05, 0.2, 0.5), "#82878d", "metal", peso=0.5)
        for j in range(5):
            k.scatola((x + verso * 0.27, 3.98 + j * 0.036, z), (0.02, 0.012, 0.44), NERO, r=0, peso=0.4)
for x in (-1.6, 5.2):
    for dx in (-0.16, 0.16):
        k.scatola((x + dx, 4.3, 0), (0.02, 0.07, Z * 2), FERRO, "metal", peso=0.4)
    for i in range(27):
        k.scatola((x, 4.275, -7.8 + i * 0.6), (0.3, 0.014, 0.03), FERRO, "metal", r=0, peso=0.4)
    for dx, tinta in ((-0.09, NERO), (-0.05, BLU), (0.0, "#c9ced3"), (0.05, NERO), (0.1, ARANCIO)):
        k.tubo([(x + dx + 0.012 * math.sin(i * 1.7 + dx * 40), 4.3, -Z + i * 1.62) for i in range(11)], 0.017, tinta, lati=6, peso=0.4)


# ---------------------------------------------------------------- varchi
def portale(lato, u, w):
    """Telaio passante in acciaio nero con il filo di luce sulle due facce."""
    for s in (-1, 1):
        pezzo(lato, u + s * (w / 2 + 0.05), PORTA_ALTA / 2, -0.1, (0.18, PORTA_ALTA, 0.46), NERO, r=0.012)
        for d in (0.134, -0.334):
            pezzo(lato, u + s * (w / 2 + 0.05), PORTA_ALTA / 2, d, (0.026, PORTA_ALTA - 0.2, 0.008), CIANO, dove=luci, r=0)
        pezzo(lato, u + s * (w / 2 - 0.044), PORTA_ALTA / 2, -0.1, (0.008, PORTA_ALTA - 0.2, 0.026), BLU, dove=luci, r=0)
    pezzo(lato, u, PORTA_ALTA + 0.1, -0.1, (w + 0.28, 0.22, 0.46), NERO, r=0.012)
    pezzo(lato, u, PORTA_ALTA - 0.014, -0.1, (w - 0.2, 0.01, 0.05), BIANCO, dove=luci, r=0)
    pezzo(lato, u, 0.004, -0.1, (w, 0.008, 0.46), "#6d7278", r=0)


portale("nord", -4.9, 2.2)
portale("nord", 5.5, 2.2)
portale("ovest", 0.0, 2.6)

# Uscita verso la piazza: due ante in acciaio con il vetro.
t = LATI["sud"][0]
for s in (-1, 1):
    pezzo("sud", s * 1.33, 1.5, 0.05, (0.16, 3.0, 0.14), NERO, r=0.012)
    pezzo("sud", s * 1.33, 1.5, 0.124, (0.026, 2.8, 0.008), LIME, dove=luci, r=0)
    pezzo("sud", s * 0.625, 0.42, 0.035, (1.2, 0.78, 0.07), GRAFITE, "paint", r=0.01)
    pezzo("sud", s * 0.625, 2.62, 0.035, (1.2, 0.46, 0.07), GRAFITE, "paint", r=0.01)
    for du in (-0.5, 0.5):
        pezzo("sud", s * 0.625 + du, 1.6, 0.035, (0.2, 1.6, 0.07), GRAFITE, "paint", r=0.01)
    pezzo("sud", s * 0.625, 1.6, 0.02, (0.84, 1.6, 0.01), "#9fc4d6", "paint", r=0)
    pezzo("sud", s * 0.625, 1.6, 0.03, (0.84, 0.03, 0.03), NERO, r=0.004)
    k.tubo([t(s * 0.1, 0.95, 0.07), t(s * 0.1, 0.95, 0.13), t(s * 0.1, 1.55, 0.13), t(s * 0.1, 1.55, 0.07)], 0.014, ACCIAIO, "metal", 10, curva=0.03)
    pezzo("sud", s * 0.625, 0.16, 0.074, (1.1, 0.2, 0.004), ACCIAIO, r=0)
pezzo("sud", 0, 3.05, 0.05, (2.82, 0.16, 0.14), NERO, r=0.012)
pezzo("sud", 0, 3.4, 0.05, (0.62, 0.26, 0.07), NERO, r=0.012)
pezzo("sud", 0, 3.4, 0.088, (0.54, 0.18, 0.006), "#1d9e55", dove=luci, r=0)
pezzo("sud", 0.05, 3.4, 0.093, (0.24, 0.03, 0.004), "#eafff2", dove=luci, r=0)
for s in (-1, 1):
    pezzo("sud", -0.05, 3.4 + s * 0.03, 0.093, (0.11, 0.028, 0.004), "#eafff2", dove=luci, r=0, rz=s * 0.7)

# ---------------------------------------------------------------- piste di luce a terra
piste = [
    # Dall'ingresso al tavolo, poi verso le tre stanze: come le piste di una scheda.
    [(-0.35, 7.3), (-0.35, 3.2), (-0.9, 2.65)], [(0.35, 7.3), (0.35, 3.2), (0.9, 2.65)],
    [(-2.55, 0.5), (-3.3, -0.25), (-9.85, -0.25)], [(-2.55, 1.1), (-3.2, 0.45), (-9.85, 0.45)],
    [(-1.9, -0.55), (-4.55, -3.2), (-4.55, -7.85)], [(-2.3, -0.2), (-5.25, -3.15), (-5.25, -7.85)],
    [(1.9, -0.55), (3.75, -2.4), (3.75, -6.45), (5.15, -7.85)], [(2.3, -0.2), (4.25, -2.15), (4.25, -5.95), (5.85, -7.55), (5.85, -7.85)],
    [(2.55, 1.1), (4.1, 2.65), (9.85, 2.65)], [(2.55, 1.6), (4.3, 3.35), (9.85, 3.35)],
]
for pista in piste:
    for a, b in zip(pista, pista[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]
        lungo = math.hypot(dx, dz) + 0.045
        giro = -math.atan2(dz, dx)
        cx, cz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        k.scatola((cx, 0.0015, cz), (lungo + 0.05, 0.003, 0.11), NERO, "metal", r=0, ry=giro, peso=0.5)
        luci.scatola((cx, 0.004, cz), (lungo, 0.003, 0.045), BLU, r=0, ry=giro)
    for x, z in (pista[0], pista[-1]):
        k.cilindro((x, 0.002, z), 0.15, 0.15, 0.004, NERO, "metal", 16, r=0)
        luci.cilindro((x, 0.004, z), 0.105, 0.105, 0.005, CIANO, lati=16, r=0)
        k.cilindro((x, 0.005, z), 0.06, 0.06, 0.007, NERO, "metal", 12, r=0)
# Giunti del pavimento industriale.
for x in (-6.7, -3.4, 3.4, 6.7):
    k.scatola((x, 0.0008, 0), (0.014, 0.0016, Z * 2), "#4b4e51", r=0, peso=0.3)
for z in (-5.4, -2.7, 2.7, 5.4):
    k.scatola((0, 0.0008, z), (X * 2, 0.0016, 0.014), "#4b4e51", r=0, peso=0.3)


# ---------------------------------------------------------------- lampade
def sospesa(a, b, y, forza, tinta="#ffeeda"):
    (x0, z0), (x1, z1) = a, b
    lungo_x = abs(x1 - x0) > abs(z1 - z0)
    lungo = math.dist(a, b)
    c = ((x0 + x1) / 2, (z0 + z1) / 2)
    k.scatola((c[0], y, c[1]), (lungo, 0.08, 0.1) if lungo_x else (0.1, 0.08, lungo), NERO, "metal", r=0.01, peso=0.5)
    luci.scatola((c[0], y - 0.042, c[1]), (lungo - 0.04, 0.012, 0.07) if lungo_x else (0.07, 0.012, lungo - 0.04), "#eef4ff", r=0)
    for q in (0.12, 0.88):
        x, z = x0 + (x1 - x0) * q, z0 + (z1 - z0) * q
        k.tubo([(x, y + 0.03, z), (x, ALTO, z)], 0.005, NERO, lati=5, peso=0.3)
    luce((c[0], y - 0.06, c[1]), (lungo - 0.05, 0.07) if lungo_x else (0.07, lungo - 0.05), forza, tinta)


def campana(x, y, z, forza):
    """Lampada bassa e calda: fa una chiazza sul posto di lavoro e lascia il resto in penombra."""
    k.cilindro((x, y, z), 0.24, 0.09, 0.16, NERO, "metal", 20, r=0.004)
    luci.cilindro((x, y - 0.082, z), 0.17, 0.17, 0.008, "#ffd9a0", lati=16, r=0)
    k.tubo([(x, y + 0.08, z), (x, ALTO, z)], 0.005, NERO, lati=4, peso=0.3)
    chiazza = luce((x, y - 0.1, z), (0.34, 0.34), forza, "#ffd09a")
    chiazza.data.spread = math.radians(105)


# Alte: da chi entra e dal banco centrale l'insegna si legge intera, sotto di loro.
sospesa((-3.3, -3.9), (7.3, -3.9), 4.25, 90)
for z in (-0.35, 2.35):
    sospesa((-2.1, z), (2.1, z), 4.25, 44)
for x in (-2.1, 2.1):
    sospesa((x, -0.4), (x, 2.4), 4.25, 34)
for x in (-2, 2, 6):
    campana(x, 3.1, -3.85, 460)
campana(-2.35, 3.1, 5.15, 560)
campana(2.35, 3.1, 5.3, 260)

# ---------------------------------------------------------------- parete nord
# Parete video: la figura la mette il gioco, qui c'è la luce che manda.
pezzo("nord", 0.6, 3.0, 0.05, (6.0, 3.0, 0.1), NERO, r=0.014)
for i in range(4):
    pezzo("nord", -1.65 + i * 1.5, 1.36, 0.07, (1.3, 0.16, 0.06), FERRO, r=0.008)
luce((0.6, 3.0, -Z + 0.2), (5.6, 2.7), 85, "#5fb4ff", (0, -0.15, 1))
# Pannello forato con gli attrezzi, a sinistra della porta del laboratorio.
px = -7.75
pezzo("nord", px, 2.0, 0.03, (2.5, 1.4, 0.03), "#59626e", "paint", r=0.006, peso=1.2)
pezzo("nord", px, 2.73, 0.05, (2.56, 0.06, 0.08), NERO, r=0.006)
pezzo("nord", px, 1.27, 0.09, (2.56, 0.04, 0.16), QUERCIA, "wood", r=0.006)
pezzo("nord", px, 2.695, 0.075, (2.4, 0.01, 0.03), BIANCO, dove=luci, r=0)
luce((px, 2.68, -Z + 0.11), (2.4, 0.03), 13, "#f4f6ff", (0, -1, 0.35))
muro = -Z + 0.06
for i in range(12):
    for j in range(5):
        k.scatola((px - 1.15 + i * 0.2, 1.5 + j * 0.25, muro - 0.014), (0.014, 0.014, 0.002), NERO, r=0)
for i, x in enumerate((-1.05, -0.93, -0.81, -0.69)):
    posa("screwdrivers_02", (px + x, 2.35, muro + 0.01), solo=["screwdrivers_02_a" if i % 2 else "screwdrivers_02_b"], centro=(0, 0, 0) if i % 2 else (-0.075, 0, 0), rx=math.pi / 2, scala=1.25, peso=2)
for x in (-0.5, -0.36, -0.22):
    posa("pliers", (px + x, 2.38, muro + 0.01), scala=1.25, peso=2)
# Chiavi combinate, dalla grande alla piccola.
for i in range(7):
    x, h = px + 0.02 + i * 0.1, 0.36 - i * 0.032
    k.scatola((x, 2.46 - h / 2, muro + 0.012), (0.018, h, 0.009), ACCIAIO, "metal", r=0.003, giri=1)
    for y, r in ((2.46, 0.024), (2.46 - h, 0.02)):
        k.cilindro((x, y, muro + 0.012), r, r, 0.012, ACCIAIO, "metal", 14, r=0.002, rx=math.pi / 2)
        k.cilindro((x, y, muro + 0.014), r * 0.55, r * 0.55, 0.012, NERO, "metal", 6, r=0, rx=math.pi / 2)
for x, tinta in ((0.86, BLU), (1.03, NERO)):
    for giro in range(4):
        a = 0.07 + giro * 0.006
        k.tubo([(px + x + a * math.sin(q / 14 * math.tau), 2.3 - giro * 0.006 + 1.3 * a * math.cos(q / 14 * math.tau), muro + 0.01 + giro * 0.009) for q in range(15)], 0.0055, tinta, lati=5)
for i in range(6):
    x = px - 1.0 + i * 0.26
    k.scatola((x, 1.36, -Z + 0.1), (0.2, 0.13, 0.13), (ARANCIO, NERO, "#4c6f94")[i % 3], r=0.008)
    k.scatola((x, 1.37, -Z + 0.167), (0.1, 0.03, 0.004), BIANCO, r=0)
# Morsa e trapano a colonna sul carrello, contro il muro a destra.
posa("tool_cart", (7.6, 0, -7.55), scala=0.98, peso=1.2)
posa("metal_tool_chest", (7.37, 0.945, -7.58), scala=0.95, peso=1.6)
posa("bench_vice_01", (8.0, 0.945, -7.6), solo=["bench_vice"], ry=0.3, scala=1.1, peso=1.8)
k.scatola((8.8, 0.42, -7.6), (0.62, 0.84, 0.6), GRAFITE, "paint", r=0.012, peso=1.2)
k.scatola((8.8, 0.86, -7.6), (0.68, 0.045, 0.66), QUERCIA, "wood", r=0.008, peso=1.4)
k.scatola((8.8, 0.45, -7.295), (0.54, 0.7, 0.012), "#4b5665", "paint", r=0.006)
k.scatola((9.02, 0.6, -7.282), (0.02, 0.16, 0.02), ACCIAIO, "metal", r=0.004)
posa("drill_press_01", (8.8, 0.882, -7.64), ry=0.12, scala=1.15, peso=1.7)
posa("power_box_01", (7.55, 1.75, -Z + 0.055), solo=["box"], scala=1.3, peso=1.4)
for dx in (-0.1, 0.0, 0.1):
    k.tubo([(7.55 + dx, 2.05, -Z + 0.04), (7.55 + dx, 4.0, -Z + 0.04)], 0.016, "#9da1a5", "metal", 8, peso=0.6)


# ---------------------------------------------------------------- armadi dei server e scaffali
def server(x, z, verso):
    """Tre armadi in fila. Le spie che lampeggiano le accende il gioco (posizioni in hangar/index.ts)."""
    for i in (-1, 0, 1):
        cz = z + i * 0.98
        fronte = x + verso * 0.35
        k.scatola((x, 0.05, cz), (0.62, 0.1, 0.88), NERO, r=0.004)
        k.scatola((x - verso * 0.02, 1.13, cz), (0.62, 2.06, 0.94), NERO, "paint", r=0.012, giri=2)
        for dz in (-0.44, 0.44):
            k.scatola((fronte - verso * 0.03, 1.13, cz + dz), (0.05, 2.02, 0.05), FERRO, "metal", r=0.006)
        luci.scatola((fronte + verso * 0.0, 2.1, cz), (0.006, 0.02, 0.72), CIANO, r=0)
        for j in range(15):
            y = 0.24 + j * 0.122
            tinta = ("#4d5661", "#5b6572", "#454d57")[(i + j) % 3]
            k.scatola((fronte - verso * 0.045, y, cz), (0.05, 0.108, 0.8), tinta, "metal", r=0)
            if (i * 3 + j) % 4 == 0:
                for q in range(4):
                    k.scatola((fronte - verso * 0.018, y, cz - 0.27 + q * 0.18), (0.008, 0.075, 0.16), "#87919d", "metal", r=0)
            else:
                for q in range(3):
                    k.scatola((fronte - verso * 0.0185, y, cz - 0.22 + q * 0.17), (0.004, 0.06, 0.09), "#15171a", r=0)
        for j in range(4):
            y = 0.6 + j * 0.36
            k.tubo([(fronte, y, cz + 0.36), (fronte + verso * 0.05, y - 0.08, cz + 0.385), (fronte + verso * 0.03, y - 0.24, cz + 0.4), (fronte, y - 0.36, cz + 0.36)], 0.007, (BLU, ARANCIO, BLU, LIME)[j], lati=4)
    luce((x + verso * 1.1, 2.6, z), (0.1, 2.8), 48, "#a9d4ff", (-verso, -0.9, 0))


server(9.5, -4.9, -1)


# Con `porta` si cuoce solo la porta dentro la stanza intera, per innestarla nel modello già cotto.
sua, sue_luci = (Cantiere("porta"), Cantiere("porta_luci")) if MODO == "porta" else (k, luci)


def porta(u, y, d, misure, tinta, tipo="metal", dove=None, **come):
    pezzo("ovest", u, y, d, misure, tinta, tipo, dove=dove or sua, **come)


# L'ascensore per il piano di sotto, sulla parete ovest (u = -z).
ascensore.telaio(porta, -5.2, sue_luci)
for s in (-1, 1):
    ascensore.anta(porta, -5.2, s, 0.055)
luce(LATI["ovest"][0](-5.2, 2.22, 0.32), (1.3, 0.2), 3, ascensore.CALDA, (0.5, -1, 0))


def vaschetta(x, y, z, tinta, ry):
    w, d, h = 0.2, 0.3, 0.13
    c, s = math.cos(ry), math.sin(ry)
    dove = lambda px, py, pz: (x + px * c + pz * s, y + py, z - px * s + pz * c)
    k.scatola(dove(0, 0.006, 0), (w, 0.012, d), tinta, r=0, ry=ry)
    for q in (-1, 1):
        k.prisma([(-d / 2, 0), (d / 2, 0), (d / 2, h * 0.55), (d / 2 - 0.08, h), (-d / 2, h)], 0.008, tinta, "paint", dove(q * (w / 2 - 0.004), 0, 0), r=0, ry=ry)
    k.scatola(dove(0, h * 0.27, d / 2 - 0.004), (w, h * 0.54, 0.008), tinta, r=0, ry=ry)
    k.scatola(dove(0, h / 2, -d / 2 + 0.004), (w, h, 0.008), tinta, r=0, ry=ry)
    k.scatola(dove(0, h * 0.4, 0), (w - 0.03, 0.03, d - 0.04), random.choice(("#c9a227", "#8d9299", "#3c6e9e", "#1f2123")), r=0, ry=ry)


ripiani = (0.153, 0.734, 1.317, 1.899, 2.449)
for x, z0, ry in ((-9.55, -4.9, math.pi / 2), (9.55, 0.0, -math.pi / 2)):
    for dz in (-0.7, 0.7):
        posa("steel_frame_shelves_01", (x, 0, z0 + dz), ry=ry, scala=0.115, peso=1.0)
    for j, y in enumerate(ripiani):
        z = z0 - 1.2
        while z < z0 + 1.1:
            scelta = random.random()
            if j in (2, 3) and scelta < 0.62:
                vaschetta(x, y, z, (ARANCIO, NERO, "#3f73a8", LIME)[random.randrange(4)], ry)
                z += 0.235
            elif scelta < 0.3 and j < 4:
                cassetta(k, (x, y, z + 0.1), ry=ry, scala=0.95, peso=1.1, fine=False)
                z += 0.56
            elif scelta < 0.75:
                scala = random.uniform(0.75, 1.05)
                posa("cardboard_box_01", (x, y, z + 0.08), ry=ry + random.uniform(-0.12, 0.12) + (math.pi / 2 if scelta < 0.5 else 0), scala=scala, peso=1.1)
                z += 0.52 * scala + 0.05
            else:
                z += 0.3

# ---------------------------------------------------------------- tavolo dell'ologramma
tx, tz = 0.0, 1.0
sagoma = lambda w, d, s: [(-w / 2 + s, -d / 2), (w / 2 - s, -d / 2), (w / 2, -d / 2 + s), (w / 2, d / 2 - s), (w / 2 - s, d / 2), (-w / 2 + s, d / 2), (-w / 2, d / 2 - s), (-w / 2, -d / 2 + s)]


def ottagono(y0, y1, sotto, sopra, tinta, tipo="paint", dove=k, **come):
    a = [(tx + x, y0, tz + z) for x, z in sagoma(*sotto)]
    b = [(tx + x, y1, tz + z) for x, z in sagoma(*sopra)]
    for i in range(8):
        j = (i + 1) % 8
        dove.lastra([a[j], a[i], b[i], b[j]], tinta, tipo, **come)
    if come.get("tappo", True):
        dove.lastra(b[::-1], tinta, tipo)


ottagono(0, 0.09, (2.3, 0.9, 0.2), (2.3, 0.9, 0.2), NERO, "metal")
ottagono(0.09, 0.62, (2.06, 0.7, 0.18), (2.2, 0.8, 0.2), GRAFITE)
ottagono(0.62, 0.8, (2.2, 0.8, 0.2), (2.94, 1.34, 0.34), "#4a5464")
ottagono(0.8, 0.88, (2.98, 1.38, 0.35), (2.98, 1.38, 0.35), NERO, "metal")
ottagono(0.88, 0.9, (2.98, 1.38, 0.35), (2.94, 1.34, 0.34), NERO, "metal")
ottagono(0.835, 0.85, (2.995, 1.395, 0.353), (2.995, 1.395, 0.353), CIANO, dove=luci)
ottagono(0.1, 0.115, (2.31, 0.91, 0.2), (2.31, 0.91, 0.2), BLU, dove=luci)
# Il piano: vetro scuro con cornice di luce e griglia, il proiettore al centro.
for (w, d, s), tinta, y in (((2.1, 0.98, 0.25), CIANO, 0.904), ((2.06, 0.94, 0.24), "#0c1a28", 0.907)):
    b = [(tx + x, y, tz + z) for x, z in sagoma(w, d, s)]
    (luci if tinta == CIANO else k).lastra(b[::-1], tinta, "paint")
for i in range(-6, 7):
    luci.scatola((tx + i * 0.15, 0.909, tz), (0.004, 0.001, 0.86 if abs(i) < 6 else 0.6), "#0f4f8c", r=0)
for i in range(-2, 3):
    luci.scatola((tx, 0.909, tz + i * 0.17), (1.9, 0.001, 0.004), "#0f4f8c", r=0)
k.cilindro((tx, 0.915, tz), 0.2, 0.17, 0.022, NERO, "metal", 32)
luci.cilindro((tx, 0.927, tz), 0.14, 0.14, 0.006, CIANO, lati=32, r=0)
luce((tx, 1.0, tz), (1.4, 0.7), 14, "#4cc3ff", (0, 1, 0))
for s in (-1, 1):
    k.scatola((tx + s * 1.22, 0.915, tz + 0.1), (0.3, 0.012, 0.21), NERO, r=0.004, ry=s * 0.15)
    luci.scatola((tx + s * 1.22, 0.922, tz + 0.1), (0.27, 0.002, 0.18), "#2470b8", r=0, ry=s * 0.15)
    for x in (-0.6, -0.2, 0.2, 0.6):
        k.scatola((tx + x, 0.35, tz + s * 0.395), (0.3, 0.34, 0.012), "#465061", "paint", r=0.006)


# Chi lavora al tavolo ha lasciato le sue cose sul bordo.
k.cilindro((tx - 0.95, 0.955, tz + 0.55), 0.036, 0.032, 0.09, ARANCIO, lati=22)
k.cilindro((tx - 0.95, 0.992, tz + 0.55), 0.03, 0.03, 0.01, "#4a2c1a", lati=22, r=0)
k.tubo([(tx - 0.918, 0.975, tz + 0.55), (tx - 0.888, 0.972, tz + 0.55), (tx - 0.888, 0.938, tz + 0.55), (tx - 0.918, 0.935, tz + 0.55)], 0.005, ARANCIO, lati=8, curva=0.012)
k.scatola((tx - 0.62, 0.914, tz + 0.57), (0.2, 0.018, 0.14), "#2a78c2", r=0.003, ry=0.12)
k.scatola((tx - 0.62, 0.9235, tz + 0.57), (0.19, 0.004, 0.13), "#c2bfb7", r=0, ry=0.12)
k.cilindro((tx - 0.57, 0.93, tz + 0.57), 0.004, 0.004, 0.13, LIME, lati=8, r=0, rz=math.pi / 2, ry=0.7)
k.tubo([(tx + 0.72 + 0.085 * math.cos(a), 0.945 + 0.02 * math.sin(a), tz + 0.56 - 0.07 * math.sin(a)) for a in (0.0, 0.5, 1.0, 1.57, 2.1, 2.6, 3.14)], 0.009, NERO, lati=8)
for s in (-1, 1):
    k.cilindro((tx + 0.72 + s * 0.085, 0.94, tz + 0.57), 0.036, 0.036, 0.028, FERRO, lati=22, r=0.006, rz=math.pi / 2)
    k.cilindro((tx + 0.72 + s * 0.068, 0.94, tz + 0.57), 0.03, 0.03, 0.02, ARANCIO, "fabric", 20, r=0.006, rz=math.pi / 2)
posa("circuit_board", (tx + 0.3, 0.902, tz + 0.56), ry=0.2, scala=0.42, peso=2)
posa("screwdrivers_02", (tx + 0.1, 0.912, tz - 0.57), ry=1.4, scala=0.9, peso=2)

# ---------------------------------------------------------------- rover sulla pedana e casse da trasporto
rx0, rz0 = -2.35, 5.15
k.cilindro((rx0, 0.05, rz0), 0.98, 0.94, 0.1, NERO, "metal", 56, r=0.008)
luci.cilindro((rx0, 0.05, rz0), 0.985, 0.985, 0.014, CIANO, lati=56, r=0)
k.cilindro((rx0, 0.103, rz0), 0.88, 0.88, 0.008, "#5a636e", "metal", 56, r=0)
q = lambda x, y, z: (rx0 + x, 0.107 + y, rz0 + z)
for s in (-1, 1):
    # Bilanciere: due ruote davanti sul braccio snodato, una dietro.
    k.tubo([q(s * 0.3, 0.3, 0.02), q(s * 0.33, 0.26, 0.24), q(s * 0.33, 0.13, 0.4)], 0.017, ACCIAIO, "metal", 12, curva=0.04)
    k.tubo([q(s * 0.33, 0.25, 0.22), q(s * 0.33, 0.13, 0.0)], 0.015, ACCIAIO, "metal", 12)
    k.tubo([q(s * 0.3, 0.3, 0.02), q(s * 0.33, 0.28, -0.2), q(s * 0.33, 0.13, -0.4)], 0.017, ACCIAIO, "metal", 12, curva=0.04)
    k.cilindro(q(s * 0.31, 0.3, 0.02), 0.035, 0.035, 0.06, ARANCIO, "metal", 22, rz=math.pi / 2)
    for z in (-0.4, 0.0, 0.4):
        k.cilindro(q(s * 0.4, 0.125, z), 0.125, 0.125, 0.12, "#2b2f34", "fabric", 20, r=0.014, rz=math.pi / 2)
        for i in range(14):
            a = i / 14 * math.tau
            k.scatola(q(s * 0.4, 0.125 + 0.126 * math.cos(a), z + 0.126 * math.sin(a)), (0.115, 0.012, 0.018), "#1d2024", r=0, rx=-a)
        k.cilindro(q(s * 0.462, 0.125, z), 0.07, 0.064, 0.012, ACCIAIO, "metal", 24, rz=math.pi / 2)
        k.cilindro(q(s * 0.47, 0.125, z), 0.026, 0.024, 0.014, ARANCIO, "metal", 16, rz=math.pi / 2)
k.scatola(q(0, 0.33, 0), (0.46, 0.13, 0.7), "#979ea5", r=0.03, giri=3)
k.scatola(q(0, 0.262, 0), (0.4, 0.03, 0.64), NERO, r=0.008)
k.scatola(q(0, 0.41, -0.12), (0.5, 0.014, 0.44), "#17345c", "metal", r=0.004)
for i in range(4):
    for j in range(3):
        k.scatola(q(-0.18 + i * 0.12, 0.418, -0.26 + j * 0.14), (0.112, 0.004, 0.13), "#235a9c", r=0)
k.scatola(q(0, 0.33, 0.353), (0.3, 0.07, 0.012), NERO, r=0.004)
for s in (-1, 1):
    luci.cilindro(q(s * 0.1, 0.33, 0.361), 0.022, 0.022, 0.006, "#eef4ff", lati=20, r=0, rx=math.pi / 2)
luci.scatola(q(0, 0.4, 0.2), (0.3, 0.004, 0.02), LIME, r=0)
k.tubo([q(0.13, 0.4, 0.22), q(0.13, 0.68, 0.22)], 0.014, NERO, "metal", 12)
k.scatola(q(0.13, 0.72, 0.235), (0.2, 0.08, 0.08), "#979ea5", r=0.016, giri=3)
for s in (-1, 1):
    k.cilindro(q(0.13 + s * 0.05, 0.72, 0.28), 0.026, 0.028, 0.02, NERO, lati=20, rx=math.pi / 2)
k.tubo([q(-0.15, 0.4, 0.2), q(-0.15, 0.56, 0.28), q(-0.15, 0.44, 0.5), q(-0.15, 0.36, 0.5)], 0.014, ARANCIO, "metal", 12, curva=0.025)
k.tubo([q(-0.18, 0.4, -0.3), q(-0.18, 0.82, -0.34)], 0.004, NERO, lati=6)
luci.cilindro(q(-0.18, 0.825, -0.34), 0.01, 0.01, 0.018, CIANO, lati=10, r=0)

cx0, cz0 = 2.35, 5.3


def cassa(x, y, z, w, h, d, tinta, ry=0.0):
    c, s = math.cos(ry), math.sin(ry)
    q = lambda px, py, pz: (x + px * c + pz * s, y + py, z - px * s + pz * c)
    k.scatola(q(0, h / 2, 0), (w - 0.02, h - 0.02, d - 0.02), tinta, r=0.006, ry=ry)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.scatola(q(sx * (w / 2 - 0.012), h / 2, sz * (d / 2 - 0.012)), (0.03, h, 0.03), ACCIAIO, "metal", r=0.004, ry=ry)
        for py in (0.012, h - 0.012, h * 0.62):
            k.scatola(q(0, py, sx * (d / 2 - 0.01)), (w, 0.024, 0.024), ACCIAIO, "metal", r=0.003, ry=ry)
        for py in (0.012, h - 0.012):
            k.scatola(q(sx * (w / 2 - 0.01), py, 0), (0.024, 0.024, d), ACCIAIO, "metal", r=0.003, ry=ry)
        k.scatola(q(sx * w * 0.28, h * 0.62, d / 2 + 0.003), (0.07, 0.09, 0.012), "#7d848b", "metal", r=0.003, ry=ry)
    k.tubo([q(-0.07, h * 0.36, d / 2), q(-0.07, h * 0.36, d / 2 + 0.03), q(0.07, h * 0.36, d / 2 + 0.03), q(0.07, h * 0.36, d / 2)], 0.008, NERO, lati=8, curva=0.012)


for sx in (-1, 1):
    for sz in (-1, 1):
        k.cilindro((cx0 + sx * 0.48, 0.045, cz0 + sz * 0.24), 0.045, 0.045, 0.03, NERO, lati=18, rz=math.pi / 2)
cassa(cx0, 0.09, cz0, 1.15, 0.46, 0.66, "#2a4f80")
cassa(cx0 - 0.17, 0.55, cz0 - 0.03, 0.72, 0.32, 0.5, "#30363d", 0.08)
k.scatola((cx0 + 0.42, 0.62, cz0), (0.2, 0.14, 0.3), ARANCIO, r=0.014, giri=2, ry=-0.1)
k.tubo([(cx0 + 0.42, 0.69, cz0 - 0.09), (cx0 + 0.42, 0.74, cz0 - 0.09), (cx0 + 0.42, 0.74, cz0 + 0.09), (cx0 + 0.42, 0.69, cz0 + 0.09)], 0.009, NERO, lati=8, curva=0.015)
# Portatile aperto che guarda l'ingresso.
k.scatola((cx0 - 0.17, 0.882, cz0 + 0.02), (0.34, 0.018, 0.23), "#9aa1a8", "metal", r=0.005)
k.scatola((cx0 - 0.17, 0.892, cz0 + 0.0), (0.3, 0.003, 0.12), "#24282d", r=0)
k.scatola((cx0 - 0.17, 0.985, cz0 - 0.13), (0.34, 0.22, 0.01), "#9aa1a8", "metal", r=0.004, rx=-0.28)
luci.scatola((cx0 - 0.17, 0.985, cz0 - 0.123), (0.315, 0.195, 0.004), "#12406e", r=0, rx=-0.28)
for i, w in enumerate((0.12, 0.2, 0.16, 0.09)):
    luci.scatola((cx0 - 0.3 + w / 2, 1.045 - i * 0.034, cz0 - 0.1375 + i * 0.0098), (w, 0.01, 0.003), (CIANO, LIME, ARANCIO, CIANO)[i], r=0, rx=-0.28)
sospesa((-3.2, 5.2), (3.2, 5.2), 3.35, 95)


# ---------------------------------------------------------------- i tre banchi
def banco(x, accento):
    z, w, d = -4.0, 2.4, 1.1
    k.scatola((x, PIANO - 0.022, z), (w, 0.044, d), QUERCIA, "wood", r=0.008, peso=1.6)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.scatola((x + sx * (w / 2 - 0.06), (PIANO - 0.044) / 2, z + sz * (d / 2 - 0.06)), (0.06, PIANO - 0.044, 0.06), NERO, "metal", r=0.006)
            k.cilindro((x + sx * (w / 2 - 0.06), 0.012, z + sz * (d / 2 - 0.06)), 0.045, 0.04, 0.024, FERRO, lati=14)
        k.scatola((x + sx * (w / 2 - 0.06), 0.16, z), (0.05, 0.05, d - 0.16), NERO, "metal", r=0.004)
        # Portale leggero che regge la luce.
        k.scatola((x + sx * (w / 2 - 0.03), 1.55, z - d / 2 + 0.06), (0.045, 1.2, 0.045), NERO, "metal", r=0.006)
        k.scatola((x + sx * (w / 2 - 0.03), 2.13, z - 0.24), (0.045, 0.045, 0.56), NERO, "metal", r=0.006)
    k.scatola((x, PIANO - 0.07, z + d / 2 - 0.05), (w - 0.18, 0.05, 0.03), NERO, "metal", r=0.004)
    luci.scatola((x, PIANO - 0.07, z + d / 2 - 0.032), (w - 0.24, 0.014, 0.006), accento, r=0)
    k.scatola((x, 0.2, z - 0.1), (w - 0.1, 0.03, d - 0.36), QUERCIA, "wood", r=0.006, peso=1.2)
    k.scatola((x, 2.13, z + 0.04), (w - 0.02, 0.05, 0.07), NERO, "metal", r=0.008)
    luci.scatola((x, 2.102, z + 0.04), (w - 0.12, 0.008, 0.045), "#f3f7ff", r=0)
    luce((x, 2.09, z + 0.04), (w - 0.12, 0.05), 12, "#f1f5ff")
    # Cassettiera.
    for i, h in enumerate((0.13, 0.13, 0.24)):
        y = PIANO - 0.1 - sum((0.13, 0.13, 0.24)[:i]) - h / 2
        k.scatola((x - w / 2 + 0.42, y, z + 0.05), (0.5, h - 0.008, 0.85), "#525d6b", "paint", r=0.008)
        k.scatola((x - w / 2 + 0.42, y + h / 2 - 0.035, z + 0.485), (0.26, 0.016, 0.02), ACCIAIO, "metal", r=0.005)
    # Tappeto di gomma davanti.
    k.scatola((x, 0.006, z + 1.15), (2.1, 0.012, 0.95), "#2c3034", "fabric", r=0.004, peso=1.1)


P0 = PIANO + 0.001
for x, accento in ((-2, ARANCIO), (2, CIANO), (6, LIME)):
    banco(x, accento)


def elica(cx, y, cz, raggio, giro, tinta):
    k.cilindro((cx, y, cz), 0.012, 0.01, 0.016, NERO, "metal", 12, r=0.002)
    for v in (0, math.pi):
        a = giro + v
        c, s = math.cos(a), math.sin(a)
        dove = lambda r, q, h: (cx + r * c - q * s, y + h, cz + r * s + q * c)
        sezioni = [(0.01, 0.010, 0.006), (0.3 * raggio, 0.019, 0.008), (0.7 * raggio, 0.014, 0.004), (raggio, 0.006, 0.001)]
        for (r0, q0, h0), (r1, q1, h1) in zip(sezioni, sezioni[1:]):
            su = [dove(r0, -q0, h0), dove(r0, q0, -h0), dove(r1, q1, -h1), dove(r1, -q1, h1)]
            k.lastra(su, tinta, "paint")
            k.lastra(su[::-1], tinta, "paint")


def drone(x, y, z, ry):
    c, s = math.cos(ry), math.sin(ry)
    q = lambda px, py, pz: (x + px * c + pz * s, y + py, z - px * s + pz * c)
    k.scatola(q(0, 0.13, 0), (0.15, 0.014, 0.27), NERO, "metal", r=0.004, ry=ry)
    k.scatola(q(0, 0.182, 0), (0.15, 0.006, 0.27), NERO, "metal", r=0.002, ry=ry)
    k.scatola(q(0, 0.213, -0.01), (0.1, 0.055, 0.19), ARANCIO, r=0.014, giri=3, ry=ry)
    k.scatola(q(0, 0.155, -0.02), (0.11, 0.036, 0.16), "#1d6fb8", r=0.004, ry=ry)
    for px in (-0.06, 0.06):
        for pz in (-0.12, 0.12):
            k.cilindro(q(px, 0.157, pz), 0.005, 0.005, 0.048, ACCIAIO, "metal", 8, r=0)
    k.cilindro(q(0, 0.255, -0.08), 0.028, 0.026, 0.02, "#e8eaec", lati=20)
    # Telecamera su snodo.
    k.scatola(q(0, 0.1, 0.15), (0.07, 0.05, 0.02), NERO, r=0.006, giri=2, ry=ry)
    k.scatola(q(0, 0.09, 0.18), (0.05, 0.05, 0.045), "#5b626a", r=0.012, giri=3, ry=ry)
    k.cilindro(q(0, 0.09, 0.207), 0.017, 0.019, 0.016, NERO, lati=20, rx=math.pi / 2)
    for i, (sx, sz) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        fine = q(sx * 0.31, 0.15, sz * 0.27)
        k.tubo([q(sx * 0.05, 0.137, sz * 0.09), fine], 0.013, "#30353b", "metal", 12)
        k.cilindro((fine[0], fine[1] + 0.012, fine[2]), 0.027, 0.027, 0.05, FERRO, "metal", 20, r=0.004)
        k.cilindro((fine[0], fine[1] + 0.047, fine[2]), 0.023, 0.025, 0.018, ARANCIO if sz > 0 else ACCIAIO, "metal", 20, r=0.003)
        elica(fine[0], fine[1] + 0.066, fine[2], 0.155, 0.5 + i * 1.1, "#22262b" if sz < 0 else ARANCIO)
        luci.cilindro((fine[0], fine[1] - 0.019, fine[2]), 0.013, 0.011, 0.012, LIME if sz < 0 else "#ff3a20", lati=12, r=0)
        k.tubo([q(sx * 0.07, 0.125, sz * 0.05), q(sx * 0.14, 0.008, sz * 0.05)], 0.006, NERO, lati=8)
    for sx in (-1, 1):
        k.tubo([q(sx * 0.14, 0.008, -0.14), q(sx * 0.14, 0.008, 0.14)], 0.008, NERO, lati=8)


# Banco dei droni.
k.scatola((-1.95, P0 + 0.002, -3.92), (1.0, 0.005, 0.72), "#2d3338", "fabric", r=0.002, peso=1.6)
for i in range(1, 10):
    k.scatola((-2.45 + i * 0.1, P0 + 0.0048, -3.92), (0.002, 0.0006, 0.7), "#56616b", r=0)
drone(-1.95, P0 + 0.005, -3.93, 0.35)
posa("prop-monitor", (-2.8, P0, -4.22), ry=0.45, peso=2)
lampada(k, luci, (-1.05, P0 + 0.085, -4.25), ry=2.6, scala=0.9, peso=1.6)
for i in range(3):
    k.scatola((-1.12 - i * 0.012, P0 + 0.024 + i * 0.047, -3.62), (0.15, 0.045, 0.075), ("#24466e", NERO, "#24466e")[i], r=0.006, giri=2, ry=0.12 * i)
    k.scatola((-1.12 - i * 0.012, P0 + 0.024 + i * 0.047, -3.62), (0.1, 0.03, 0.0765), ARANCIO, r=0, ry=0.12 * i)
# Radiocomando.
k.scatola((-2.72, P0 + 0.028, -3.64), (0.2, 0.05, 0.13), NERO, r=0.02, giri=3, ry=0.25)
for s in (-1, 1):
    k.cilindro((-2.72 + s * 0.05, P0 + 0.062, -3.65 - s * 0.012), 0.017, 0.02, 0.012, FERRO, "metal", 18)
    k.cilindro((-2.72 + s * 0.05, P0 + 0.08, -3.65 - s * 0.012), 0.006, 0.004, 0.03, ACCIAIO, "metal", 10, r=0)
    k.tubo([(-2.72 + s * 0.07, P0 + 0.04, -3.71), (-2.72 + s * 0.09, P0 + 0.17, -3.76)], 0.005, NERO, lati=8)
for i in range(3):
    elica(-1.28, P0 + 0.008 + i * 0.012, -4.02 + i * 0.02, 0.13, i * 0.9, ARANCIO if i % 2 else NERO)
posa("screwdrivers_02", (-1.35, P0 + 0.012, -3.62), ry=0.6, peso=2)


# Banco della stampa: macchina chiusa a telaio, bobine, pezzi già fatti.
def bobina(x, y, z, tinta, **come):
    k.cilindro((x, y, z), 0.07, 0.07, 0.056, tinta, "fabric", 26, r=0.004, **come)
    for s in (-1, 1):
        giro = (x + s * 0.031, y, z) if "rz" in come else (x, y + s * 0.031, z)
        k.cilindro(giro, 0.1, 0.1, 0.006, NERO, lati=28, r=0.002, **come)


sx, sz, lato, su = 1.72, -4.1, 0.56, 0.62
k.scatola((sx, P0 + 0.05, sz), (lato, 0.1, lato), NERO, r=0.014, giri=2, peso=1.6)
k.scatola((sx, P0 + su + 0.04, sz), (lato, 0.08, lato), NERO, r=0.014, giri=2, peso=1.6)
for a in (-1, 1):
    for b in (-1, 1):
        k.scatola((sx + a * (lato / 2 - 0.02), P0 + su / 2 + 0.05, sz + b * (lato / 2 - 0.02)), (0.04, su - 0.08, 0.04), FERRO, "metal", r=0.006)
    k.scatola((sx + a * (lato / 2 - 0.008), P0 + su / 2 + 0.05, sz), (0.006, su - 0.1, lato - 0.08), "#20262c", r=0)
k.scatola((sx, P0 + su / 2 + 0.05, sz - lato / 2 + 0.008), (lato - 0.08, su - 0.1, 0.006), "#2b323a", r=0)
luci.scatola((sx, P0 + su - 0.005, sz + 0.2), (lato - 0.12, 0.006, 0.02), "#f3f7ff", r=0)
luce((sx, P0 + su - 0.012, sz + 0.12), (0.4, 0.2), 3.2, "#f1f5ff")
luci.scatola((sx + 0.12, P0 + 0.055, sz + lato / 2 + 0.001), (0.16, 0.055, 0.004), "#2aa7ff", r=0)
k.cilindro((sx - 0.16, P0 + 0.055, sz + lato / 2 + 0.006), 0.022, 0.02, 0.018, ACCIAIO, "metal", 20, rx=math.pi / 2)
k.scatola((sx, P0 + 0.155, sz), (0.42, 0.012, 0.42), "#6d747c", "metal", r=0.003)
for a in (-1, 1):
    k.cilindro((sx + a * 0.17, P0 + 0.34, sz - 0.2), 0.007, 0.007, 0.5, ACCIAIO, "metal", 10, r=0)
    k.scatola((sx + a * 0.225, P0 + 0.5, sz), (0.025, 0.03, 0.46), ACCIAIO, "metal", r=0.004)
k.scatola((sx, P0 + 0.5, sz - 0.02), (0.43, 0.022, 0.022), ACCIAIO, "metal", r=0.003)
k.scatola((sx - 0.03, P0 + 0.49, sz + 0.01), (0.075, 0.1, 0.07), ARANCIO, r=0.01, giri=2)
k.cilindro((sx - 0.03, P0 + 0.425, sz + 0.01), 0.004, 0.013, 0.03, "#c9a227", "metal", 12, r=0)
# Il pezzo in stampa: un vaso a spicchi.
for i in range(12):
    y = P0 + 0.166 + i * 0.02
    r = 0.075 + 0.03 * math.sin(i / 11 * math.pi * 1.25)
    k.cilindro((sx - 0.02, y, sz), r, r + 0.004 * math.cos(i / 11 * math.pi), 0.02, "#2fa8e0", lati=9, r=0, ry=i * 0.09)
for i, tinta in enumerate((ARANCIO, "#2fa8e0", LIME)):
    bobina(2.28 + i * 0.1, P0 + 0.36, -4.36, tinta, rz=math.pi / 2)
k.cilindro((2.38, P0 + 0.36, -4.36), 0.011, 0.011, 0.46, ACCIAIO, "metal", 12, r=0, rz=math.pi / 2)
for x in (2.17, 2.59):
    k.scatola((x, P0 + 0.19, -4.36), (0.016, 0.38, 0.05), NERO, "metal", r=0.003)
k.scatola((2.38, P0 + 0.008, -4.36), (0.46, 0.016, 0.2), NERO, "metal", r=0.004)
posa("prop-monitor", (2.88, P0, -4.2), ry=-0.4, peso=2)


def ruota(x, y, z, raggio, denti, tinta, spesso=0.024, **come):
    k.cilindro((x, y, z), raggio, raggio, spesso, tinta, lati=30, r=0.002, **come)
    for i in range(denti):
        a = i / denti * math.tau
        k.scatola((x + (raggio + 0.006) * math.cos(a), y, z + (raggio + 0.006) * math.sin(a)), (0.022, spesso, math.tau * raggio / denti * 0.5), tinta, r=0, ry=-a)
    k.cilindro((x, y + 0.001, z), raggio * 0.3, raggio * 0.3, spesso + 0.002, NERO, lati=18, r=0)


ruota(2.3, P0 + 0.013, -3.72, 0.075, 14, ARANCIO)
ruota(2.455, P0 + 0.013, -3.66, 0.05, 10, BIANCO)
for i in range(3):
    k.scatola((2.72 + i * 0.09, P0 + 0.03 + i * 0.004, -3.66 - i * 0.05), (0.06, 0.06, 0.06), (LIME, "#2fa8e0", ARANCIO)[i], r=0.008, giri=2, ry=i * 0.5)
k.scatola((1.15, P0 + 0.004, -3.75), (0.26, 0.006, 0.34), "#c9d2d8", r=0.001, ry=0.12)
posa("pliers", (1.14, P0 + 0.018, -3.74), rx=math.pi / 2, rz=0.4, peso=2)


# Banco della robotica: un braccio a sei snodi, a riposo.
def braccio(x, y, z, ry):
    c, s = math.cos(ry), math.sin(ry)
    q = lambda px, py, pz: (x + px * c + pz * s, y + py, z - px * s + pz * c)
    grigio, giunto = "#b4babf", "#2387d8"
    k.cilindro(q(0, 0.012, 0), 0.13, 0.13, 0.024, FERRO, "metal", 36, r=0.004)
    k.cilindro(q(0, 0.075, 0), 0.085, 0.075, 0.11, grigio, lati=36, r=0.008)
    luci.cilindro(q(0, 0.137, 0), 0.077, 0.077, 0.012, CIANO, lati=36, r=0)
    k.cilindro(q(0, 0.2, 0), 0.075, 0.075, 0.12, grigio, lati=36, r=0.012)
    snodi = [(0, 0.2), (-0.12, 0.62), (0.26, 0.86), (0.42, 0.72)]

    def perno(px, py, r, da, a):
        meta = (da + a) / 2
        centro = q(px, py, meta)
        k.cilindro(centro, r, r, a - da, grigio, lati=20, r=0.012, rx=math.pi / 2, ry=ry)
        for lato_z in (da, a):
            k.cilindro(q(px, py, lato_z), r * 0.86, r * 0.86, 0.018, giunto, lati=20, r=0.004, rx=math.pi / 2, ry=ry)

    perno(*snodi[0], 0.068, -0.075, 0.12)
    k.tubo([q(*snodi[0], 0.075), q(*snodi[1], 0.075)], 0.05, grigio, lati=28)
    perno(*snodi[1], 0.06, -0.03, 0.135)
    k.tubo([q(*snodi[1], 0.0), q(*snodi[2], 0.0)], 0.041, grigio, lati=28)
    perno(*snodi[2], 0.047, -0.05, 0.065)
    k.tubo([q(snodi[2][0], snodi[2][1], 0.02), q(*snodi[3], 0.02)], 0.036, grigio, lati=24)
    perno(*snodi[3], 0.042, -0.035, 0.075)
    px, py = snodi[3]
    k.cilindro(q(px, py - 0.075, 0.02), 0.036, 0.036, 0.09, grigio, lati=28, r=0.006)
    k.scatola(q(px, py - 0.145, 0.02), (0.13, 0.05, 0.07), NERO, r=0.01, giri=2, ry=ry)
    for lato_x in (-1, 1):
        k.scatola(q(px + lato_x * 0.045, py - 0.215, 0.02), (0.018, 0.1, 0.04), FERRO, "metal", r=0.004, ry=ry)
        k.scatola(q(px + lato_x * 0.034, py - 0.24, 0.02), (0.008, 0.05, 0.036), ARANCIO, r=0, ry=ry)
    k.tubo([q(-0.05, 0.22, -0.07), q(-0.24, 0.45, -0.05), q(-0.2, 0.66, -0.05), q(0.05, 0.84, -0.06), q(0.25, 0.9, -0.05)], 0.011, NERO, lati=8, curva=0.06)


k.scatola((5.95, P0 + 0.006, -4.02), (1.35, 0.012, 0.9), "#454d57", "metal", r=0.003, peso=1.4)
braccio(5.72, P0 + 0.012, -4.12, -0.25)
for i in range(4):
    for j in range(2):
        k.cilindro((5.42 + i * 0.36, P0 + 0.013, -3.66 - j * 0.72), 0.009, 0.009, 0.004, NERO, lati=10, r=0)
k.scatola((6.06, P0 + 0.018, -3.86), (0.34, 0.012, 0.24), "#bcc1c5", r=0.004)
for i, tinta in enumerate((ARANCIO, LIME, "#2fa8e0", ARANCIO, BIANCO)):
    k.scatola((5.97 + (i % 3) * 0.08, P0 + 0.049, -3.91 + (i // 3) * 0.09), (0.05, 0.05, 0.05), tinta, r=0.006, giri=2, ry=0.1 * i)
posa("prop-monitor", (6.86, P0, -4.22), ry=-0.4, peso=2)
k.scatola((5.1, P0 + 0.09, -4.3), (0.26, 0.18, 0.3), "#a9afb5", r=0.01, giri=2)
k.scatola((5.1, P0 + 0.1, -4.148), (0.2, 0.1, 0.004), NERO, r=0)
luci.scatola((5.07, P0 + 0.12, -4.145), (0.09, 0.035, 0.003), LIME, r=0)
k.cilindro((5.17, P0 + 0.1, -4.143), 0.016, 0.016, 0.014, "#d8322a", lati=20, rx=math.pi / 2)
posa("circuit_board", (6.72, P0 + 0.012, -3.72), ry=0.3, scala=0.7, peso=2)
posa("screwdrivers_02", (5.12, P0 + 0.012, -3.72), ry=1.1, peso=2)
for x, z, a in ((7.55, -4.0, 0.4), (-1.9, 1.0, 1.0), (1.9, 1.0, 0.2)):
    posa("metal_stool_02", (x, 0, z), ry=a, scala=1.35, peso=1.3)

# ---------------------------------------------------------------- salotto
k.scatola((7.3, 0.008, 5.7), (5.0, 0.016, 3.5), "#2f3b4b", "fabric", r=0.005, peso=1.3)
k.scatola((7.3, 0.0095, 5.7), (4.7, 0.016, 3.2), "#4a5b70", "fabric", r=0.004, peso=1.3)
STOFFA, CUSCINO = "#5d6b7d", "#69788b"
k.scatola((7, 0.2, 6.55), (2.6, 0.2, 0.86), STOFFA, "fabric", r=0.05, giri=4, peso=1.6)
k.scatola((7, 0.52, 6.88), (2.6, 0.62, 0.22), STOFFA, "fabric", r=0.09, giri=3, peso=1.6)
for s in (-1, 1):
    k.scatola((7 + s * 1.2, 0.4, 6.52), (0.22, 0.46, 0.92), STOFFA, "fabric", r=0.09, giri=3, peso=1.6)
    k.scatola((7 + s * 0.545, 0.385, 6.44), (1.07, 0.18, 0.72), CUSCINO, "fabric", r=0.07, giri=3, peso=1.8)
    k.scatola((7 + s * 0.545, 0.68, 6.74), (1.04, 0.44, 0.2), CUSCINO, "fabric", r=0.085, giri=3, rx=-0.2, peso=1.8)
    for z in (6.2, 6.88):
        k.cilindro((7 + s * 1.15, 0.05, z), 0.02, 0.014, 0.1, NERO, "metal", 12)
for x, tinta, a in ((6.15, ARANCIO, 0.25), (7.88, "#2a78c2", -0.3)):
    k.scatola((x, 0.64, 6.56), (0.4, 0.4, 0.13), tinta, "fabric", r=0.06, giri=3, rx=-0.35, ry=a, peso=1.6)
posa("modern_coffee_table_01", (7, 0.016, 5.0), ry=math.pi / 2, scala=0.9, peso=1.8)
posa("modern_arm_chair_01", (8.95, 0.016, 5.0), ry=-math.pi / 2 - 0.25, peso=1.6)
for i, (tinta, w) in enumerate((("#2a78c2", 0.27), ("#e4e0d6", 0.24), (ARANCIO, 0.2))):
    k.scatola((6.72, 0.38 + i * 0.024, 4.98), (w, 0.022, w * 0.72), tinta, r=0.002, ry=0.2 + i * 0.25)
k.cilindro((7.32, 0.41, 5.05), 0.034, 0.03, 0.085, BIANCO, lati=22)
k.cilindro((7.32, 0.445, 5.05), 0.029, 0.029, 0.01, "#4a2c1a", lati=22, r=0)
# Lampada da terra.
k.cilindro((5.35, 0.03, 6.75), 0.15, 0.14, 0.03, NERO, "metal", 28)
k.tubo([(5.35, 0.03, 6.75), (5.35, 1.62, 6.75), (5.78, 1.72, 6.55)], 0.011, NERO, "metal", 10, curva=0.12)
k.cilindro((5.82, 1.68, 6.53), 0.14, 0.06, 0.14, NERO, "metal", 28, r=0.002)
luci.cilindro((5.82, 1.62, 6.53), 0.1, 0.1, 0.02, "#ffd9a0", lati=20, r=0)
luce((5.82, 1.6, 6.53), (0.2, 0.2), 16, "#ffcf94")
for x, z, a, q in ((-9.4, -7.4, 0.3, 1.5), (9.4, 7.3, 5.1, 1.55)):
    posa("potted_plant_02", (x, 0, z), ry=a, scala=q, peso=1.3)
k.cilindro((1.72, 0.3, 7.9), 0.085, 0.085, 0.5, "#c0392b", "metal", 20, r=0.02)
k.cilindro((1.72, 0.59, 7.9), 0.03, 0.03, 0.07, NERO, "metal", 12)
k.tubo([(1.72, 0.61, 7.9), (1.6, 0.6, 7.9), (1.6, 0.28, 7.84)], 0.012, NERO, lati=6, curva=0.04)
k.scatola((1.72, 0.9, 7.985), (0.2, 0.2, 0.012), "#c0392b", r=0)

# ---------------------------------------------------------------- unione
pezzi = unisci(k, luci, posati, ("steel_frame_shelves", "tool_cart", "modern_coffee_table"))
if MODO == "conta":
    sys.exit()

# Pomeriggio chiaro dalla piazza; dalle altre stanze entra la loro luce.
mondo = bpy.data.worlds.new("cielo")
bpy.context.scene.world = mondo
mondo.use_nodes = True
sfondo = next(n for n in mondo.node_tree.nodes if n.type == "BACKGROUND")
sfondo.inputs[0].default_value = (*lineare("#c4d8ee"), 1)
sfondo.inputs[1].default_value = 2.5
sole((0.5, -0.62, -0.72), 11, "#ffb060")
for u, w, sotto, sopra in VANI["sud"]:
    ingresso = luce(LATI["sud"][0](u, (sotto + sopra) / 2, -0.32), (w, sopra - sotto), 1, "#ffffff", (0, 0, -1))
    ingresso.data.cycles.is_portal = True
fuori = Cantiere("vicine")
for lato in ("nord", "ovest", "est"):
    for u, w, _, _ in VANI[lato]:
        pezzo(lato, u, 1.5, -0.95, (w + 1.2, 3.8, 0.02), "#ffe9d0", "paint", dove=fuori, r=0)
        for s in (-1, 1):
            pezzo(lato, u + s * (w / 2 + 0.6), 1.5, -0.65, (0.02, 3.8, 0.6), "#707070", "paint", dove=fuori, r=0)
        pezzo(lato, u, 3.4, -0.65, (w + 1.2, 0.02, 0.6), "#303030", "paint", dove=fuori, r=0)
        pezzo(lato, u, -0.02, -0.65, (w + 1.2, 0.02, 0.6), "#807a70", "paint", dove=fuori, r=0)
fuori.oggetto(materiale_luce("vicine", 0.5))

if MODO == "porta":
    cuoci_parte(sua.oggetto(materiale_colori("porta_colori")), sue_luci.oggetto(materiale_luce("porta_luci", 6)), USCITA, CAMPIONI)
    sys.exit()

if MODO == "prova":
    fotografa(USCITA, (
        ("ingresso", (0, 2.1, 7.6), (0, 1.0, 1), 18), ("banchi", (1.2, 1.9, -1.0), (2.2, 1.1, -4.4), 20),
        ("rover", (0.4, 1.7, 2.2), (-0.9, 0.4, 5.4), 18), ("ovest", (3.5, 2.2, 5.5), (-8, 1.2, -1), 19),
        ("ascensore", (-7.0, 1.75, 6.4), (-10.0, 1.35, 5.0), 22),
    ))
    sys.exit()

minuterie = serramenti.oggetto(materiale_colori("serramenti_colori"))
minuterie.name = minuterie.data.name = "serramenti"
cuoci_stanza(*pezzi, USCITA, LATO, CAMPIONI, vetri={"vetro": vetri}, parti=(minuterie,))
