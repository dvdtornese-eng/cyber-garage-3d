"""Laboratorio di elettronica: modella, arreda, cuoce la luce, esporta.

blender -b --factory-startup -P elettronica.py -- <ridotti> <cielo.hdr> <uscita> [prova|bozza|finale]
prova: solo una foto dal Blender. bozza: luce veloce. finale: luce pulita.
"""
import json
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from mathutils import Vector
from officina import *  # noqa: E402,F403

RIDOTTI, CIELO, USCITA, MODO = sys.argv[sys.argv.index("--") + 1 :]
USCITA = Path(USCITA)
USCITA.mkdir(parents=True, exist_ok=True)
ELENCO = json.loads((Path(__file__).parent / "elettronica.json").read_text())["modelli"]
LATO, CAMPIONI = {"conta": (0, 1), "prova": (0, 96), "bozza": (2048, 128), "finale": (2048, 512)}[MODO]
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
cicli(CAMPIONI)

# Pianta: le stesse misure stanno in src/content/rooms/garage-electronics.ts.
X, Z, ALTO = 5.1, 4.1, 3.9
PORTA, PORTA_ALTA = 2.2, 2.9
BANCO = (0.0, -3.5, 3.5, 0.95)  # x, z, larghezza, profondità
PIANO = 0.95
FINESTRE = [(1.95, 2.3), (-1.35, 2.3)]  # u lungo la parete ovest, larghezza
DAVANZALE, ARCHITRAVE = 1.02, 3.05

NERO, FERRO, ACCIAIO, QUERCIA = "#2f2b27", "#3b3732", "#aaa8a4", "#b8875a"
ARANCIO, LIME, CALCE, GRAFITE = "#fa9f0b", "#8fdc14", "#e2dacb", "#5a5147"

k = Cantiere("officina")
luci = Cantiere("luci")
m = Magazzino(RIDOTTI, ELENCO)
posati = []
posa = lambda *a, **b: posati.extend(m.posa(*a, **b))

# ---------------------------------------------------------------- guscio
LATI = {
    "nord": lambda u, y, d=0: (u, y, -Z + d),
    "sud": lambda u, y, d=0: (-u, y, Z - d),
    "ovest": lambda u, y, d=0: (-X + d, y, -u),
    "est": lambda u, y, d=0: (X - d, y, u),
}


def fascia(lato, da, a, sotto, sopra, tinta, tipo, d=0, **come):
    t = LATI[lato]
    k.lastra([t(da, sotto, d), t(a, sotto, d), t(a, sopra, d), t(da, sopra, d)], tinta, tipo, **come)


k.lastra([(-X, 0, Z), (X, 0, Z), (X, 0, -Z), (-X, 0, -Z)], "#9b8c76", "concrete", peso=1.3)
k.lastra([(-X, ALTO, -Z), (X, ALTO, -Z), (X, ALTO, Z), (-X, ALTO, Z)], "#6f6a63", "plaster", peso=0.4)
fascia("nord", -X, X, 0, ALTO, "#a47b69", "brick")
for lato, meta in (("est", Z), ("ovest", Z), ("sud", X)):
    vani = {"est": [], "ovest": [(u - w / 2, u + w / 2, DAVANZALE, ARCHITRAVE) for u, w in sorted(FINESTRE)], "sud": [(-PORTA / 2, PORTA / 2, 0, PORTA_ALTA)]}[lato]
    da = -meta
    pieni = []
    for a, b, sotto, sopra in vani:
        pieni += [(da, a, 0, ALTO), (a, b, sopra, ALTO)] + ([(a, b, 0, sotto)] if sotto else [])
        da = b
    pieni.append((da, meta, 0, ALTO))
    for a, b, sotto, sopra in pieni:
        if sotto < 1.0:
            fascia(lato, a, b, 0, 1.0, GRAFITE, "paint")
        fascia(lato, a, b, max(sotto, 1.0), sopra, CALCE, "plaster")
        if sotto == 0:
            t, lungo = LATI[lato], b - a
            for y, h, s, tinta in ((0.06, 0.12, 0.024, NERO), (1.0, 0.035, 0.03, QUERCIA)):
                if y > 0.5 and sopra <= DAVANZALE:
                    continue
                misure = (lungo, h, s) if lato == "sud" else (s, h, lungo)
                k.scatola(t((a + b) / 2, y, s / 2), misure, tinta, "wood" if tinta == QUERCIA else "paint", r=0.005)
k.scatola((0, 0.06, -Z + 0.012), (X * 2, 0.12, 0.024), NERO, r=0.005)

# Finestre sul cortile, con lo stesso infisso delle altre stanze e il vetro a parte.
vetri = []
t = LATI["ovest"]
for u, w in FINESTRE:
    sguancio(k, t, u, w, DAVANZALE, ARCHITRAVE, CALCE)
    serramento(
        lambda u_, y, d, misure, tinta, tipo="metal", **come: k.scatola(t(u_, y, d), (misure[2], misure[1], misure[0]), tinta, tipo, **come),
        u, w, DAVANZALE, ARCHITRAVE, 5, NERO, (QUERCIA, "wood"),
    )
    a, b, giu, su = u - w / 2 + 0.06, u + w / 2 - 0.06, DAVANZALE + 0.08, ARCHITRAVE - 0.06
    vetri.append([t(a, giu, -0.255), t(b, giu, -0.255), t(b, su, -0.255), t(a, su, -0.255)])

# ---------------------------------------------------------------- il cortile di là dai vetri
# Un cortile chiuso, largo due metri: un muretto di mattoni con la copertina di pietra, un rampicante fitto, una lampada,
# la panca e il pluviale. Sopra il muro si vede il fuori vero; due chiome scavalcano il muretto. Lo guarda solo chi sta dentro.
cortile = Cantiere("cortile")
caso = random.Random(21)
V, F, NORD, SUD, SU = -X - 0.43, -X - 1.9, -3.9, 3.5, 2.2  # filo del muro di casa, muro di fondo, fianchi, altezza
MATTONE, FIANCO, PIETRA = "#6e3d2f", "#663a2e", "#a8a194"


def scurita(tinta, quanto):
    return "#" + "".join(f"{min(255, int(int(tinta[i : i + 2], 16) * quanto)):02x}" for i in (1, 3, 5))


def griglia(angolo, passo_u, passo_v, colonne, righe, tinta, tipo, vario=0.035):
    """Parete a riquadri piccoli: la luce sta nei vertici e cambia da un riquadro all'altro."""
    for c in range(colonne):
        for r in range(righe):
            q = [tuple(angolo[i] + passo_u[i] * (c + dc) + passo_v[i] * (r + dr) for i in range(3)) for dc, dr in ((0, 0), (1, 0), (1, 1), (0, 1))]
            cortile.lastra(q, scurita(tinta, caso.uniform(1 - vario, 1 + vario)), tipo)


lungo = SUD - NORD
griglia((F, 0, SUD), (0, 0, -lungo / 30), (0, SU / 9, 0), 30, 9, MATTONE, "brick")
griglia((F, 0, NORD), ((V - F) / 8, 0, 0), (0, SU / 9, 0), 8, 9, FIANCO, "brick")
griglia((V, 0, SUD), (-(V - F) / 8, 0, 0), (0, SU / 9, 0), 8, 9, FIANCO, "brick")
griglia((F, 0.001, SUD), ((V - F) / 6, 0, 0), (0, 0, -lungo / 20), 6, 20, "#8a857c", "paving")
cortile.scatola((F + 0.02, SU + 0.035, (NORD + SUD) / 2), (0.15, 0.07, lungo + 0.12), PIETRA, "stone", r=0)
for z in (NORD, SUD):
    cortile.scatola(((V + F) / 2, SU + 0.035, z), (V - F, 0.07, 0.15), PIETRA, "stone", r=0)


def foglia(punto, verso, fuori, lungo_, tinta):
    """Una foglia con la punta: dall'attacco `punto`, lunga `lungo_` lungo `verso`, sollevata di `fuori` dalla parete."""
    d = Vector(verso).normalized()
    di = Vector((1.0, 0.0, 0.0)) * fuori + Vector((0, d.z, -d.y)).normalized()
    di = (di - d * di.dot(d)).normalized() * lungo_ * 0.34
    base = Vector(punto)
    pancia = base + d * lungo_ * 0.42
    q = [base, pancia + di, base + d * lungo_ + Vector((fuori * lungo_ * 0.3, 0, 0)), pancia - di]
    normale = (q[1] - q[0]).cross(q[2] - q[0])
    # Il gioco disegna una faccia sola: ogni foglia guarda verso la stanza.
    cortile.lastra([tuple(v) for v in (q if normale.x > 0 else q[::-1])], tinta, "grass")


def verso_a_caso(giu=0.6):
    return (caso.uniform(-0.15, 0.25), caso.uniform(-1, 1) - giu, caso.uniform(-1, 1))


SCURE, CHIARE = ("#243d1e", "#2f4a24", "#35522a"), ("#4f7a32", "#6b9440", "#5d8a38", "#7da84a", "#8fae52")
# Il rampicante: fondo scuro, foglie scure dietro e chiare davanti, bordo irregolare e tralci che pendono.
for za, zb, alto in ((-3.4, -1.35, 2.12), (0.35, 2.75, 1.98)):
    for strato, quante, tinte, dentro, fin in ((0, 330, SCURE, 0.02, 0.07), (1, 230, CHIARE, 0.09, 0.16)):
        for _ in range(quante):
            z = caso.uniform(za, zb)
            cima = alto + 0.2 * math.sin(z * 4.3) + 0.12 * math.sin(z * 11.0)
            y = caso.uniform(0.46 + 0.12 * math.sin(z * 6.1), cima if strato else cima - 0.15)
            foglia((F + dentro + caso.uniform(0, fin), y, z), verso_a_caso(), caso.uniform(0.2, 0.9), caso.uniform(0.11, 0.17) if strato else caso.uniform(0.17, 0.25), tinte[caso.randrange(len(tinte))])
    # Tralci sopra la copertina e giù dal bordo di sotto.
    for i in range(9):
        z, y = za + (i + caso.random()) * (zb - za) / 9, caso.uniform(0.55, 0.95) if i % 3 else caso.uniform(1.9, 2.32)
        for passo in range(caso.randrange(4, 8)):
            foglia((F + 0.17 + 0.05 * math.sin(passo + i), y - passo * 0.065, z + 0.04 * math.sin(passo * 1.7 + i)), verso_a_caso(1.2), caso.uniform(0.3, 1.0), caso.uniform(0.07, 0.11), CHIARE[caso.randrange(5)])
# Due chiome a cavallo del muretto.
for cz, cy, ry_, rz_ in ((-2.5, 2.75, 0.75, 1.0), (2.3, 2.55, 0.55, 0.8)):
    for _ in range(150):
        a, b, quanto = caso.uniform(0, math.tau), math.acos(caso.uniform(-1, 1)), caso.uniform(0.55, 1.0)
        y, z = cy + math.cos(b) * ry_ * quanto, cz + math.sin(b) * math.cos(a) * rz_ * quanto
        davanti = math.sin(b) * math.sin(a) * quanto
        foglia((F + 0.12 + davanti * 0.2, y, z), verso_a_caso(0.2), caso.uniform(0.3, 1.0), caso.uniform(0.17, 0.27), (CHIARE if davanti > 0.25 and y > cy else SCURE)[caso.randrange(3)])
# Panca di legno sotto la finestra di destra, con l'annaffiatoio.
for i in range(3):
    cortile.scatola((F + 0.36 + i * 0.13, 0.45, 1.3), (0.11, 0.035, 1.5), "#a7784c", "wood", r=0)
for i in range(2):
    cortile.scatola((F + 0.27, 0.66 + i * 0.16, 1.3), (0.035, 0.11, 1.5), "#a7784c", "wood", r=0)
for z in (0.65, 1.95):
    cortile.scatola((F + 0.49, 0.22, z), (0.42, 0.44, 0.05), NERO, "metal", r=0)
ax, az = F + 0.55, 0.85
cortile.cilindro((ax, 0.565, az), 0.1, 0.09, 0.19, "#8397a3", "metal", lati=14, r=0)
cortile.tubo([(ax, 0.52, az + 0.09), (ax, 0.66, az + 0.24), (ax, 0.7, az + 0.3)], 0.014, "#8397a3", "metal", 6)
cortile.cilindro((ax, 0.705, az + 0.31), 0.03, 0.03, 0.025, "#8397a3", "metal", lati=10, r=0, rx=1.0)
cortile.tubo([(ax, 0.65, az + 0.04), (ax, 0.74, az - 0.04), (ax, 0.7, az - 0.14), (ax, 0.56, az - 0.1)], 0.012, "#8397a3", "metal", 6, curva=0.05)
# Vasi a terra con le loro piante.
for x, z, r in ((F + 0.4, -2.3, 0.24), (F + 0.75, -2.75, 0.17), (F + 0.35, 3.0, 0.2)):
    cortile.cilindro((x, r, z), r * 0.75, r, r * 2, "#9c5238", "concrete", lati=12, r=0)
    for i in range(44):
        a, h = caso.uniform(0, math.tau), caso.random()
        foglia((x + math.cos(a) * r * 0.5, 2 * r - 0.03 + h * r * 1.8, z + math.sin(a) * r * 0.5), (math.cos(a), 0.9 - h * 0.6, math.sin(a)), caso.uniform(0.2, 0.8), caso.uniform(0.11, 0.18), CHIARE[caso.randrange(5)] if h > 0.35 else SCURE[caso.randrange(3)])
# Pluviale d'angolo con i collari.
cortile.tubo([(F + 0.14, SU, -3.55), (F + 0.14, 0.28, -3.55), (F + 0.3, 0.12, -3.55)], 0.055, "#7c8288", "metal", 10, curva=0.08)
for y in (0.7, 1.8):
    cortile.cilindro((F + 0.14, y, -3.55), 0.068, 0.068, 0.04, "#5d6268", "metal", 10, r=0)
# La lanterna accesa tra le due macchie di verde.
LANTERNA = (F + 0.17, 1.68, -0.5)
cortile.scatola((F + 0.06, 1.69, -0.5), (0.08, 0.26, 0.16), NERO, "metal", r=0)
cortile.scatola((F + 0.17, 1.81, -0.5), (0.2, 0.03, 0.2), NERO, "metal", r=0)
luci.scatola(LANTERNA, (0.13, 0.2, 0.13), "#ffcf8a", r=0)


def pozzo_di_luce(ob):
    """Il sole del tramonto entra solo dall'alto, con un taglio netto; sotto è ombra fredda, più fonda negli angoli.
    La luce cotta del cielo è quasi piatta: il carattere sta nel colore dei vertici."""
    colori = ob.data.attributes["Color"].data
    centro = P(*LANTERNA)
    for faccia in ob.data.polygons:
        # Una faccia sta tutta di qua o di là del taglio.
        _, meno_z, quota = faccia.center
        al_sole = quota > 1.46 + 0.13 * meno_z
        for i in faccia.vertices:
            punto = ob.data.vertices[i].co
            angolo = min(1.0, max(0.0, min(-punto.y - NORD, SUD + punto.y)) / 0.8)
            buio = (0.5 + 0.5 * angolo) * (0.72 + 0.28 * min(1.0, punto.z / 0.9))
            tinta = (1.75, 1.3, 0.85) if al_sole else (0.7 * buio, 0.74 * buio, 0.86 * buio)
            alone = max(0.0, 1 - (punto - centro).length / 0.9) ** 2
            tinta = [t + alone * a for t, a in zip(tinta, (2.4, 1.5, 0.6))]
            c = colori[i].color
            colori[i].color = (min(1.0, c[0] * tinta[0]), min(1.0, c[1] * tinta[1]), min(1.0, c[2] * tinta[2]), 1.0)

# Travi a doppia T e impianti a vista.
for z in (-2.7, 0, 2.7):
    for y, w, h in ((ALTO - 0.012, 0.2, 0.024), (ALTO - 0.13, 0.024, 0.22), (ALTO - 0.25, 0.2, 0.024)):
        k.scatola((0, y, z), (X * 2, h, w), GRAFITE, "metal", r=0.003, giri=1, peso=0.5)
k.tubo([(-X, 3.36, -1.35), (X, 3.36, -1.35)], 0.17, "#b4b8bb", "metal", 20, peso=0.6)
for i in range(7):
    k.cilindro((-4.4 + i * 1.47, 3.36, -1.35), 0.182, 0.182, 0.035, "#8e9296", "metal", 20, rz=math.pi / 2, peso=0.5)
for x in (-2.9, 0.6, 3.6):
    k.scatola((x, 3.36, -1.17), (0.32, 0.16, 0.05), "#8e9296", "metal", peso=0.6)
    for j in range(4):
        k.scatola((x, 3.31 + j * 0.034, -1.143), (0.27, 0.012, 0.02), NERO, r=0, peso=0.5)
for dz, tinta in ((0.0, "#9da1a5"), (0.07, "#9da1a5"), (0.14, ARANCIO)):
    k.tubo([(X, 3.5 + dz * 0.2, 1.3 + dz), (-1.2 - dz, 3.5 + dz * 0.2, 1.3 + dz), (-1.2 - dz, 3.5 + dz * 0.2, 3.98), (-1.2 - dz, 2.2, 3.98)], 0.018, tinta, "metal", 8, curva=0.12, peso=0.5)
# Canala dei cavi sul muro nord, fino al banco.
k.scatola((0, 2.62, -Z + 0.045), (7.4, 0.07, 0.09), FERRO, "metal", peso=0.7)
for x in (-1.5, 1.5):
    k.tubo([(x, 2.6, -Z + 0.05), (x, 1.9, -Z + 0.05)], 0.016, "#9da1a5", "metal", 8)

# ---------------------------------------------------------------- luci
def lineare_sospesa(x, y, z, lungo, forza):
    k.scatola((x, y, z), (lungo, 0.07, 0.09), NERO, "metal", r=0.01)
    luci.scatola((x, y - 0.036, z), (lungo - 0.05, 0.012, 0.062), "#fff6ea", r=0)
    for s in (-1, 1):
        k.tubo([(x + s * lungo * 0.4, y + 0.03, z), (x + s * lungo * 0.4, ALTO, z)], 0.004, NERO, lati=5, peso=0.3)
    luce((x, y - 0.05, z), (lungo - 0.05, 0.06), forza, "#fff0de")


lineare_sospesa(0, 2.75, -2.6, 2.6, 92)
lineare_sospesa(-3.5, 2.8, 0.2, 1.8, 26)
lineare_sospesa(3.9, 2.8, 0.35, 1.8, 34)
lineare_sospesa(2.35, 2.75, 0.95, 1.8, 40)

# Diodo luminoso in tubo arancione sul mattone.
def neon(punti, tinta=ARANCIO, chiuso=False):
    luci.tubo([(x + 0.0, y + 3.18, -Z + 0.07) for x, y in (punti + punti[:1] if chiuso else punti)], 0.016, tinta, lati=8)


neon([(-1.15, 0), (-0.32, 0)])
neon([(-0.3, 0.27), (-0.3, -0.27), (0.22, 0)], chiuso=True)
neon([(0.26, 0.28), (0.26, -0.28)])
neon([(0.28, 0), (1.15, 0)])
for dx in (0, 0.2):
    neon([(0.12 + dx, 0.32), (0.36 + dx, 0.56)], "#ffd27a")
    neon([(0.24 + dx, 0.55), (0.36 + dx, 0.56), (0.35 + dx, 0.44)], "#ffd27a")
for x in (-1.0, -0.3, 0.26, 1.0):
    k.cilindro((x, 3.18, -Z + 0.035), 0.012, 0.012, 0.07, NERO, rx=math.pi / 2, lati=8)
luce((0, 3.18, -Z + 0.16), (2.0, 0.4), 3.5, "#ff8a3a", (0, 0, -1))
luce((0, 3.18, -Z + 0.18), (2.0, 0.4), 5, "#ff7a2a", (0, -0.3, 1))

# ---------------------------------------------------------------- banco del LED
bx, bz, bw, bd = BANCO
k.scatola((bx, PIANO - 0.025, bz), (bw, 0.05, bd), QUERCIA, "wood", r=0.008, peso=1.8)
for x in (-bw / 2 + 0.05, 0, bw / 2 - 0.05):
    for z in (-bd / 2 + 0.05, bd / 2 - 0.05):
        k.scatola((bx + x, (PIANO - 0.05) / 2, bz + z), (0.05, PIANO - 0.05, 0.05), NERO, "metal")
        k.cilindro((bx + x, 0.012, bz + z), 0.035, 0.03, 0.024, FERRO, lati=14)
    k.scatola((bx + x, PIANO - 0.085, bz), (0.05, 0.05, bd - 0.1), NERO, "metal")
    k.scatola((bx + x, 0.2, bz), (0.05, 0.04, bd - 0.1), NERO, "metal")
k.scatola((bx, PIANO - 0.085, bz + bd / 2 - 0.05), (bw - 0.1, 0.05, 0.04), NERO, "metal")
k.scatola((bx, 0.23, bz - 0.05), (bw - 0.06, 0.025, bd - 0.25), QUERCIA, "wood")
# Cassettiera sotto il piano.
for i, h in enumerate((0.14, 0.14, 0.22)):
    y = PIANO - 0.13 - sum((0.14, 0.14, 0.22)[:i]) - h / 2
    k.scatola((bx + 1.3, y, bz + 0.02), (0.6, h - 0.008, 0.72), "#8d8271", "paint", r=0.008)
    k.scatola((bx + 1.3, y + h / 2 - 0.035, bz + 0.395), (0.3, 0.018, 0.022), ACCIAIO, "metal", r=0.006)
# Pannello a doghe con mensola e luce.
for x in (-bw / 2 + 0.04, -0.6, 0.6, bw / 2 - 0.04):
    k.scatola((bx + x, PIANO + 0.55, -Z + 0.05), (0.05, 1.1, 0.06), NERO, "metal")
for i in range(6):
    k.scatola((bx, PIANO + 0.1 + i * 0.115, -Z + 0.09), (bw - 0.02, 0.1, 0.022), "#7f7567", "paint", r=0.004, peso=1.4)
k.scatola((bx, 1.82, -Z + 0.22), (bw, 0.035, 0.34), QUERCIA, "wood", r=0.006, peso=1.6)
for x in (-1.5, 0, 1.5):
    k.prisma([(-0.15, 0), (0.15, 0), (0.13, -0.03), (-0.12, -0.2), (-0.15, -0.2)], 0.012, NERO, "metal", (bx + x, 1.8, -Z + 0.22))
k.scatola((bx, 1.79, -Z + 0.34), (bw - 0.2, 0.022, 0.035), NERO, "metal", r=0.004)
luci.scatola((bx, 1.777, -Z + 0.34), (bw - 0.26, 0.006, 0.022), "#fff4e0", r=0)
luce((bx, 1.77, -Z + 0.34), (bw - 0.26, 0.03), 37, "#fff2e2", (0, -1, 0.7))
# Tappetino antistatico: al centro resta libero il posto della scheda.
k.scatola((bx, PIANO + 0.002, bz + 0.12), (1.15, 0.006, 0.62), "#4a4035", "fabric", r=0.002, peso=2)
k.scatola((bx, PIANO + 0.0035, bz + 0.12), (1.09, 0.0055, 0.56), "#5e5242", "fabric", r=0.002, peso=2)

for i in range(1, 11):
    k.scatola((bx - 0.545 + i * 0.0991, PIANO + 0.0064, bz + 0.12), (0.0025, 0.0006, 0.55), "#8a7c69", r=0)
for i in range(1, 6):
    k.scatola((bx, PIANO + 0.0064, bz - 0.16 + i * 0.0934), (1.08, 0.0006, 0.0025), "#8a7c69", r=0)


def vaschetta(x, y, z, tinta, w=0.12, ry=0.0):
    """Contenitore dei componenti, con la bocca davanti."""
    d, h = 0.16, 0.075
    c, s = math.cos(ry), math.sin(ry)
    dove = lambda px, py, pz: (x + px * c + pz * s, y + py, z - px * s + pz * c)
    k.scatola(dove(0, 0.004, 0), (w, 0.008, d), tinta, r=0.002, giri=1, ry=ry)
    k.scatola(dove(0, h / 2, -d / 2 + 0.004), (w, h, 0.008), tinta, r=0.002, giri=1, ry=ry)
    k.scatola(dove(0, 0.022, d / 2 - 0.004), (w, 0.044, 0.008), tinta, r=0.002, giri=1, ry=ry)
    for q in (-1, 1):
        k.prisma([(-d / 2, 0), (d / 2, 0), (d / 2, 0.044), (d / 2 - 0.05, h), (-d / 2, h)], 0.007, tinta, "paint", dove(q * (w / 2 - 0.0035), 0, 0), r=0, ry=ry)
    pezzo = random.choice(("#c9a227", "#b04a2f", "#3c6e9e", "#d8d3c8", "#4d8b52", "#1f2123"))
    for _ in range(6):
        px, pz = random.uniform(-w / 2 + 0.02, w / 2 - 0.02), random.uniform(-d / 2 + 0.02, d / 2 - 0.02)
        k.scatola(dove(px, random.uniform(0.012, 0.03), pz), (0.022, 0.012, 0.012), pezzo, r=0, ry=random.uniform(0, 3), rx=random.uniform(-0.6, 0.6))


for fila, y in enumerate((PIANO + 0.33, PIANO + 0.56)):
    for i in range(6 if fila else 7):
        vaschetta(bx - 1.62 + i * 0.133, y, -Z + 0.19, (ARANCIO, "#2b2d30", LIME)[(i * 2 + fila) % 3] if i % 3 else ARANCIO)

# Attrezzi appesi al pannello.
for i, (pezzo, x) in enumerate((("screwdrivers_02_a", 0.02), ("screwdrivers_02_b", 0.13))):
    posa("screwdrivers_02", (bx + x, 1.5, -Z + 0.125), solo=[pezzo], centro=((0.0, 0, 0) if i == 0 else (-0.075, 0, 0)), rx=math.pi / 2, peso=2)
for x in (0.28, 0.42):
    posa("pliers", (bx + x, 1.52, -Z + 0.12), peso=2)
for x in (0.02, 0.13, 0.28, 0.42):
    k.cilindro((bx + x, 1.57, -Z + 0.12), 0.005, 0.005, 0.05, ACCIAIO, "metal", 8, r=0, rx=math.pi / 2)
# Matasse di cavo.
for x, tinta in ((0.62, "#c23b22"), (0.8, "#1f2123"), (0.98, "#d9a514"), (1.16, "#2f7d5b")):
    k.cilindro((bx + x, 1.56, -Z + 0.13), 0.005, 0.005, 0.07, ACCIAIO, "metal", 8, r=0, rx=math.pi / 2)
    for giro in range(4):
        a = 0.055 + giro * 0.004
        k.tubo([(bx + x + a * math.sin(t / 28 * math.tau), 1.49 - giro * 0.005 + 1.25 * a * math.cos(t / 28 * math.tau), -Z + 0.122 + giro * 0.007) for t in range(29)], 0.0045, tinta, lati=6)

# Sul banco.
posa("retro_multimeter", (bx - 1.3, PIANO, bz + 0.14), ry=0.4, peso=2.4)
posa("prop-monitor", (bx - 0.34, PIANO, bz - 0.36), ry=0.08, peso=2.4)
posa("prop-oscilloscope", (bx + 1.03, PIANO, bz - 0.2), ry=-0.22, peso=2.6)
posa("prop-power-supply", (bx + 1.43, PIANO, bz - 0.17), ry=-0.32, peso=2.6)
lampada(k, luci, (bx - 1.42, PIANO, bz - 0.12), ry=1.9, scala=0.95, peso=2)
posa("industrial_microscope", (bx - 0.95, PIANO, bz + 0.02), ry=0.5, peso=2.2)
posa("stationery_supplies", (bx + 0.72, PIANO + 0.075, bz - 0.27), ry=0.4, solo=["cup", "pen_blue", "pencil_new_a"], senza=["pen_blue", "pencil_new_a"], centro=(0.095, 0, 0), peso=2.4)
posa("office_notepads", (bx - 0.86, PIANO + 0.001, bz + 0.34), solo=["yellow_pad"], centro=(0.15, 0, -0.175), ry=0.25, peso=2.2)
posa("stationery_supplies", (bx - 0.82, PIANO + 0.013, bz + 0.33), solo=["pen_red"], centro=(-0.07, 0, 0), ry=0.9, peso=2.4)
# Al centro del tappetino: il circuito appena finito, col LED acceso.
prima = k.segna(), luci.segna()
ox, oy, oz = bx - 0.06, PIANO + 0.0066, bz + 0.17
k.scatola((ox, oy + 0.006, oz), (0.23, 0.012, 0.078), "#aaa498", r=0.002)
k.scatola((ox, oy + 0.0123, oz), (0.226, 0.001, 0.006), "#4a4238", r=0)
for riga in range(10):
    z = oz - 0.03 + riga * 0.0055 + (0.0105 if riga > 4 else 0)
    for foro in range(30):
        x, y = ox - 0.105 + foro * 0.00724, oy + 0.0123
        k.lastra([(x - 0.0014, y, z + 0.0014), (x + 0.0014, y, z + 0.0014), (x + 0.0014, y, z - 0.0014), (x - 0.0014, y, z - 0.0014)], "#3a332b", "paint")
for z, tinta in ((-0.0365, "#d8322a"), (0.0365, "#33302c")):
    k.scatola((ox, oy + 0.0124, oz + z), (0.21, 0.0006, 0.0012), tinta, r=0)
luci.cilindro((ox + 0.04, oy + 0.034, oz - 0.012), 0.0075, 0.0085, 0.014, "#ff2a18", lati=16, r=0.003)
k.cilindro((ox + 0.04, oy + 0.0255, oz - 0.012), 0.0105, 0.0105, 0.003, "#a01c14", lati=16)
for x in (-0.004, 0.004):
    k.tubo([(ox + 0.04 + x, oy + 0.024, oz - 0.012), (ox + 0.04 + x, oy + 0.012, oz - 0.012)], 0.0007, ACCIAIO, "metal", 5)
luce((ox + 0.04, oy + 0.075, oz - 0.012), (0.05, 0.05), 0.12, "#ff3a20")
k.cilindro((ox - 0.02, oy + 0.02, oz - 0.012), 0.004, 0.004, 0.02, "#d8bd8a", rz=math.pi / 2, lati=10)
for i, tinta in enumerate(("#c4661c", "#c4661c", "#4a2f1c", "#c9a227")):
    k.cilindro((ox - 0.027 + i * 0.0042, oy + 0.02, oz - 0.012), 0.0042, 0.0042, 0.0016, tinta, rz=math.pi / 2, lati=10, r=0)
k.tubo([(ox - 0.044, oy + 0.012, oz - 0.012), (ox - 0.044, oy + 0.02, oz - 0.012), (ox + 0.004, oy + 0.02, oz - 0.012), (ox + 0.004, oy + 0.012, oz - 0.012)], 0.0007, ACCIAIO, "metal", 5)
# Alimentatore a pile e fili.
k.scatola((ox - 0.27, oy + 0.016, oz - 0.02), (0.115, 0.032, 0.066), NERO, r=0.006, ry=0.25)
k.scatola((ox - 0.25, oy + 0.033, oz - 0.005), (0.018, 0.005, 0.01), "#d8322a", r=0.001, ry=0.25)
for dz, alto, tinta in ((-0.012, 0.07, "#d8322a"), (0.014, 0.055, "#24211e")):
    da, a = (ox - 0.215, oz - 0.03 + dz), (ox - 0.085 - dz, oz - 0.0365 if dz < 0 else oz + 0.0365)
    punti = [(da[0] + (a[0] - da[0]) * t / 12, oy + 0.014 + alto * math.sin(t / 12 * math.pi) ** 0.8, da[1] + (a[1] - da[1]) * t / 12 + dz * 2 * math.sin(t / 12 * math.pi)) for t in range(13)]
    k.tubo(punti, 0.0018, tinta, lati=6)
# Tutto il circuito un po' più grande del vero: si deve leggere da un passo di distanza.
for cantiere, da in zip((k, luci), prima):
    cantiere.ingrandisci(da, (ox, oy, oz), 1.4)
# La sonda dell'oscilloscopio è agganciata al piedino del LED.
sx, sy, sz = ox + 0.066, oy + 0.02, oz - 0.017
k.tubo([(sx, sy, sz), (sx + 0.004, sy + 0.022, sz - 0.006)], 0.0014, ACCIAIO, "metal", 6)
k.tubo([(sx + 0.004, sy + 0.02, sz - 0.006), (sx + 0.02, sy + 0.095, sz - 0.03)], 0.0062, "#4a4640", lati=10)
k.tubo([(sx + 0.02, sy + 0.093, sz - 0.03), (sx + 0.04, sy + 0.15, sz - 0.1), (bx + 0.2, PIANO + 0.03, bz - 0.2), (bx + 0.45, PIANO + 0.005, bz - 0.26), (bx + 0.8, PIANO + 0.005, bz - 0.12), (bx + 0.93, PIANO + 0.03, bz + 0.0), (bx + 0.96, PIANO + 0.05, bz - 0.06)], 0.0028, NERO, lati=6, curva=0.05)
posa("circuit_board", (bx + 0.36, PIANO + 0.013, bz + 0.04), ry=0.18, scala=0.85, peso=2.4)
# Stazione saldante: base, spia, supporto a molla e saldatore ancora caldo.
k.scatola((bx + 0.77, PIANO + 0.045, bz + 0.02), (0.13, 0.09, 0.15), NERO, r=0.012, peso=2)
luci.scatola((bx + 0.76, PIANO + 0.062, bz + 0.0962), (0.05, 0.02, 0.002), "#ff9a3c", r=0)
k.cilindro((bx + 0.81, PIANO + 0.035, bz + 0.0965), 0.012, 0.011, 0.012, ACCIAIO, "metal", 14, rx=math.pi / 2)
k.scatola((bx + 0.62, PIANO + 0.008, bz + 0.25), (0.1, 0.016, 0.16), FERRO, "metal", r=0.004)
k.scatola((bx + 0.62, PIANO + 0.02, bz + 0.306), (0.06, 0.014, 0.04), "#a8842e", "fabric", r=0.004)
base, verso = np.array((bx + 0.62, PIANO + 0.045, bz + 0.27)), np.array((0, 0.52, -0.854))
lato, alto = np.array((1, 0, 0)), np.array((0, 0.854, 0.52))
k.tubo([tuple(base + verso * t * 0.0016 + 0.017 * (lato * math.cos(t * 0.62) + alto * math.sin(t * 0.62))) for t in range(72)], 0.0017, ACCIAIO, "metal", 5)
for t in (0.012, 0.1):
    q = base + verso * t - alto * 0.018
    k.tubo([tuple(q), (float(q[0]), PIANO + 0.014, float(q[2]))], 0.0025, FERRO, "metal", 6)
k.tubo([tuple(base + verso * 0.02), tuple(base + verso * 0.13)], 0.0042, ACCIAIO, "metal", 10)
k.tubo([tuple(base + verso * 0.122), tuple(base + verso * 0.134)], 0.0135, NERO, lati=14)
k.tubo([tuple(base + verso * 0.13), tuple(base + verso * 0.245)], 0.0105, ARANCIO, lati=14)
coda = base + verso * 0.245
k.tubo([tuple(coda), tuple(coda + verso * 0.06), (bx + 0.66, PIANO + 0.03, bz - 0.12), (bx + 0.7, PIANO + 0.03, bz - 0.05)], 0.004, NERO, lati=6, curva=0.04)
# Rocchetto di stagno e tronchesi lasciate lì.
k.cilindro((bx - 0.42, PIANO + 0.03, bz + 0.3), 0.032, 0.032, 0.036, ACCIAIO, "metal", 24)
for y in (0.01, 0.05):
    k.cilindro((bx - 0.42, PIANO + y, bz + 0.3), 0.042, 0.042, 0.004, NERO, lati=24)
posa("pliers", (bx + 0.3, PIANO + 0.015, bz + 0.3), rx=math.pi / 2 - 0.02, rz=0.7, peso=2.2)

# In mensola.
posa("vintage_spacecraft_instrument", (bx - 1.25, 1.838 + 0.13, -Z + 0.21), peso=2)
posa("potted_plant_04", (bx + 0.5, 1.838, -Z + 0.2), peso=2)
posa("potted_plant_04", (bx - 0.72, 1.838, -Z + 0.2), ry=2, scala=0.8, peso=2)
for i in range(9):
    h, s = random.uniform(0.2, 0.28), random.uniform(0.022, 0.045)
    k.scatola((bx + 0.86 + i * 0.043, 1.838 + h / 2, -Z + 0.17), (s, h, 0.19), random.choice((ARANCIO, "#394a55", "#d9cdb8", "#5b7a3a", "#7c2f22", NERO)), r=0.003, giri=1, rz=0.0 if i < 8 else 0.12)
posa("cardboard_box_01", (bx + 1.5, 1.838, -Z + 0.21), scala=0.55, ry=0.05, peso=2)

# ---------------------------------------------------------------- parete nord: scaffali e cassettiera
SCAFFALE = 0.1
for x in (-2.75, -3.9):
    posa("steel_frame_shelves_01", (x, 0, -3.78), scala=SCAFFALE, peso=1.3)
piani = (0.133, 0.638, 1.145, 1.651, 2.13)
cassetta(k, (-2.97, piani[0], -3.78), peso=1.5)
cassetta(k, (-2.5, piani[1], -3.78), ry=math.pi / 2, scala=0.9, peso=1.5)
posa("cardboard_box_01", (-3.7, piani[0], -3.8), ry=0.1, peso=1.6)
posa("cardboard_box_01", (-4.12, piani[0], -3.76), ry=1.5, scala=0.8, peso=1.6)
posa("cardboard_box_01", (-3.0, piani[2], -3.8), ry=1.62, scala=0.85, peso=1.6)
posa("vintage_radio_transceiver", (-2.52, piani[2], -3.74), solo=["transceiver_1", "dial", "speaker"], senza=["plug"], scala=1.0, peso=2)
for x0, y, quante in ((-3.13, piani[1], 2), (-4.3, piani[2], 6), (-3.15, piani[3], 7), (-4.3, piani[3], 3)):
    for i in range(quante):
        vaschetta(x0 + i * 0.132, y, -3.7, (ARANCIO, "#2b2d30", LIME, "#d9cdb8")[(i + int(y * 9)) % 4])
posa("clipboard", (-3.62, piani[3] + 0.004, -3.76), ry=0.3, peso=2)
for i in range(6):
    h = random.uniform(0.22, 0.3)
    k.scatola((-2.95 + i * 0.05, piani[4] + h / 2 - 0.02, -3.8), (0.042, h, 0.2), random.choice((ARANCIO, "#394a55", "#d9cdb8", NERO, "#7c2f22")), r=0.003, giri=1)
posa("cardboard_box_01", (-3.9, piani[4], -3.78), ry=-0.06, scala=0.72, peso=1.6)

posa("drawer_cabinet", (2.65, 0, -3.78), peso=1.4)
posa("potted_plant_04", (2.3, 1.115, -3.78), scala=1.25, peso=2)
posa("office_notepads", (2.75, 1.118, -3.76), solo=["a4_stack"], centro=(-0.455, 0, -0.175), ry=0.1, peso=2)
posa("vintage_radio_transceiver", (2.8, 1.5, -3.76), solo=["transceiver_1", "dial"], peso=2)
posa("cardboard_box_01", (2.4, 1.5, -3.78), scala=0.6, ry=0.4, peso=2)
posa("tool_cart", (4.05, 0, -3.62), scala=0.94, peso=1.5)
posa("metal_tool_chest", (4.05, 0.89, -3.62), scala=0.95, peso=1.8)
# Quadro elettrico e tubi sul muro est.
posa("power_box_01", (X - 0.05, 1.75, -2.9), ry=-math.pi / 2, solo=["box"], peso=1.6)
for dz in (-0.06, 0.06):
    k.tubo([(X - 0.05, 2.0, -2.9 + dz), (X - 0.05, 3.5, -2.9 + dz)], 0.016, "#9da1a5", "metal", 8, peso=0.8)

# ---------------------------------------------------------------- parete ovest: banco lungo sotto le finestre
wx, wz, ww, wd = -4.66, -0.35, 4.4, 0.8
k.scatola((wx, 0.735, wz), (wd, 0.04, ww), QUERCIA, "wood", r=0.008, peso=1.7)
for z in (-ww / 2 + 0.1, 0, ww / 2 - 0.1):
    for x in (-wd / 2 + 0.05, wd / 2 - 0.05):
        k.scatola((wx + x, 0.357, wz + z), (0.045, 0.715, 0.045), NERO, "metal")
    k.scatola((wx, 0.1, wz + z), (wd - 0.1, 0.045, 0.045), NERO, "metal")
k.scatola((wx + wd / 2 - 0.05, 0.69, wz), (0.03, 0.05, ww - 0.2), NERO, "metal")
VOLTO = math.pi / 2
posa("classic_laptop", (wx + 0.02, 0.755, 0.55), ry=VOLTO - 0.15, scala=0.72, peso=2.2)
posa("office_notepads", (wx + 0.1, 0.756, 1.12), solo=["a4_stack"], centro=(-0.455, 0, -0.175), ry=VOLTO + 0.2, peso=2)
posa("stationery_supplies", (wx - 0.12, 0.83, 1.38), solo=["cup"], centro=(0.095, 0, 0), peso=2.2)
posa("retro_multimeter", (wx - 0.02, 0.755, -0.75), ry=VOLTO + 0.3, peso=2.2)
lampada(k, luci, (wx - 0.22, 0.755, -1.75), ry=3.6, scala=0.9, peso=2)
posa("cardboard_box_01", (wx - 0.05, 0, -1.9), ry=1.4, peso=1.5)
cassetta(k, (wx, 0, 1.2), ry=VOLTO, peso=1.5)

# ---------------------------------------------------------------- angolo della lettura
posa("modern_arm_chair_01", (-3.7, 0, 2.95), ry=2.45, peso=1.5)
posa("potted_plant_02", (-4.6, 0, 3.55), scala=1.45, peso=1.5)
k.cilindro((-3.2, 0.006, 2.55), 1.25, 1.25, 0.012, "#7a3d22", "fabric", 56, r=0.004)
k.cilindro((-3.2, 0.0075, 2.55), 1.14, 1.14, 0.012, "#c8b496", "fabric", 56, r=0.004)
k.cilindro((-2.7, 0.42, 3.35), 0.24, 0.24, 0.03, QUERCIA, "wood", 36, r=0.006)
for a in range(3):
    q = a / 3 * math.tau
    k.tubo([(-2.7 + 0.1 * math.cos(q), 0.41, 3.35 + 0.1 * math.sin(q)), (-2.7 + 0.2 * math.cos(q), 0, 3.35 + 0.2 * math.sin(q))], 0.011, NERO, "metal", 8)
k.scatola((-2.74, 0.45, 3.36), (0.2, 0.03, 0.27), ARANCIO, r=0.003, ry=0.4)
k.scatola((-2.72, 0.475, 3.35), (0.18, 0.022, 0.25), "#394a55", r=0.003, ry=0.1)
posa("potted_plant_02", (4.55, 0, 3.5), ry=2.2, scala=1.35, peso=1.5)

# ---------------------------------------------------------------- tavolo di montaggio
tx, tz, tw, td = 2.35, 0.95, 2.1, 1.05
k.scatola((tx, 0.755, tz), (tw, 0.045, td), QUERCIA, "wood", r=0.009, peso=1.8)
for sx in (-1, 1):
    x = tx + sx * (tw / 2 - 0.16)
    for sz in (-1, 1):
        k.tubo([(x, 0.73, tz + sz * 0.18), (x, 0.02, tz + sz * (td / 2 - 0.08))], 0.022, NERO, "metal", 10)
        k.cilindro((x, 0.01, tz + sz * (td / 2 - 0.08)), 0.032, 0.028, 0.02, FERRO, lati=12)
    k.tubo([(x, 0.25, tz - 0.36), (x, 0.25, tz + 0.36)], 0.014, NERO, "metal", 8)
k.scatola((tx, 0.004 + 0.778, tz + 0.12), (0.8, 0.006, 0.5), "#2c3032", "fabric", r=0.002, peso=2)
posa("circuit_board", (tx - 0.1, 0.795, tz + 0.12), ry=-0.3, scala=0.75, peso=2.4)
posa("screwdrivers_02", (tx + 0.33, 0.795, tz + 0.18), ry=0.5, peso=2.4)
posa("metal_tool_chest", (tx + 0.72, 0.778, tz - 0.24), ry=-0.3, scala=0.8, peso=1.9)
posa("office_notepads", (tx - 0.68, 0.779, tz + 0.18), solo=["yellow_pad"], centro=(0.15, 0, -0.175), ry=0.15, peso=2)
vaschetta(tx - 0.45, 0.778, tz - 0.28, ARANCIO)
vaschetta(tx - 0.31, 0.778, tz - 0.29, LIME)
vaschetta(tx - 0.17, 0.778, tz - 0.28, "#2b2d30")
for x, z, a in ((1.75, 1.95, 0.2), (2.95, 1.9, 1.1), (0.15, -2.55, 0.5), (-3.75, 0.55, 0.9)):
    posa("metal_stool_02", (x, 0, z), ry=a, scala=1.12 if z > 0.6 else 1.3, peso=1.4)

# ---------------------------------------------------------------- parete est: bacheca e mobile basso
sx, sz, sw, sd = 4.78, 0.35, 2.4, 0.5
k.scatola((sx, 0.42, sz), (sd, 0.6, sw), GRAFITE, "paint", r=0.01, peso=1.4)
k.scatola((sx, 0.735, sz), (sd + 0.03, 0.03, sw + 0.03), QUERCIA, "wood", r=0.006, peso=1.6)
for i in range(4):
    z = sz - sw / 2 + sw * (i + 0.5) / 4
    k.scatola((sx - sd / 2 - 0.006, 0.42, z), (0.016, 0.56, sw / 4 - 0.012), "#6b6053", r=0.005, peso=1.4)
    k.scatola((sx - sd / 2 - 0.022, 0.62, z), (0.018, 0.012, 0.14), ACCIAIO, "metal", r=0.004)
for dz in (-1, 1):
    k.scatola((sx, 0.06, sz + dz * (sw / 2 - 0.15)), (sd - 0.08, 0.12, 0.05), NERO, "metal")
posa("cardboard_box_01", (sx + 0.02, 0.75, sz + 0.85), ry=0.2, scala=0.75, peso=1.8)
k.scatola((X - 0.02, 1.68, sz), (0.035, 1.05, 2.0), QUERCIA, "wood", r=0.006)
k.scatola((X - 0.036, 1.68, sz), (0.012, 0.97, 1.92), "#a8784a", "bark", r=0)
for i in range(13):
    w, h = random.choice(((0.21, 0.28), (0.28, 0.21), (0.1, 0.1), (0.15, 0.15)))
    y, z = 1.3 + 0.25 * (i % 4) - (0.0 if h < 0.2 else 0.02), sz - 0.82 + 0.135 * i
    k.scatola((X - 0.046 - 0.001 * (i % 3), min(max(y, 1.24 + h / 2), 2.12 - h / 2), z), (0.003, h, w), random.choice(("#efe9dc", "#f2d14b", "#efe9dc", "#cfe0e4", ARANCIO, LIME)), r=0, rx=random.uniform(-0.05, 0.05))
    k.cilindro((X - 0.054, min(max(y, 1.24 + h / 2), 2.12 - h / 2) + h / 2 - 0.02, z), 0.007, 0.007, 0.012, "#c23b22", lati=8, r=0, rz=math.pi / 2)

# ---------------------------------------------------------------- unione
# Facce grandi e pochi vertici: a questi arredi la luce nei vertici non basta.
pezzi = unisci(k, luci, posati, ("steel_frame_shelves", "drawer_cabinet", "tool_cart"))
if MODO == "conta":
    sys.exit()

# Cielo e sole del tardo pomeriggio; di là dalla porta c'è la luce calda dell'hangar.
mondo = bpy.data.worlds.new("cielo")
bpy.context.scene.world = mondo
mondo.use_nodes = True
next(n for n in mondo.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (*lineare("#bcd4ee"), 1)
next(n for n in mondo.node_tree.nodes if n.type == "BACKGROUND").inputs[1].default_value = 4.2
sole((0.86, -0.5, -0.24), 9, "#ffe2c2")
for u, w in FINESTRE:
    porta = luce(LATI["ovest"](u, (DAVANZALE + ARCHITRAVE) / 2, -0.33), (w, ARCHITRAVE - DAVANZALE), 1, "#ffffff", (1, 0, 0))
    porta.data.cycles.is_portal = True
fuori = Cantiere("hangar")
fuori.scatola((0, 1.5, Z + 0.7), (3.4, 3.6, 0.02), "#ffe9d0", r=0)
fuori.scatola((0, 3.2, Z + 0.35), (3.4, 0.02, 0.8), "#202020", r=0)
fuori.scatola((0, -0.02, Z + 0.35), (3.4, 0.02, 0.8), "#807a70", r=0)
for s in (-1, 1):
    fuori.scatola((s * 1.7, 1.5, Z + 0.35), (0.02, 3.6, 0.8), "#707070", r=0)
fuori.oggetto(materiale_luce("hangar", 0.7))

# Il cortile non fa ombra e non rimbalza luce: la stanza resta illuminata com'era, dal cielo.
parte = cortile.oggetto(materiale_colori("cortile_colori"))
parte.name = parte.data.name = "cortile"
pozzo_di_luce(parte)
parte.visible_shadow = parte.visible_diffuse = parte.visible_glossy = False

if MODO == "prova":
    fotografa(USCITA, (
        ("cortile", (-2.4, 1.75, 0.5), (-7, 1.2, -0.3), 22),
        ("porta", (0.6, 2.0, 3.9), (-0.2, 1.25, -3), 20), ("banco", (0.5, 1.75, -1.6), (-0.1, 1.25, -4), 24),
        ("ovest", (1.2, 1.9, 1.2), (-5, 1.1, 0.4), 22), ("est", (-1.8, 1.9, -1.4), (4.6, 0.9, 1.2), 22),
    ))
    sys.exit()

cuoci_stanza(*pezzi, USCITA, LATO, CAMPIONI, vetri={"vetro": vetri}, parti=(parte,))
