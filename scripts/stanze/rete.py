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


def a_terra(c, x, y, z, w, d, tinta, tipo="paint", giro=0.0, **come):
    """Rettangolo piatto sul pavimento: quattro vertici invece di una scatola."""
    q = girato(x, z, giro)
    c.lastra([q(-w / 2, y, d / 2), q(w / 2, y, d / 2), q(w / 2, y, -d / 2), q(-w / 2, y, -d / 2)], tinta, tipo, **come)


def di_faccia(c, x, y, z, w, h, tinta, tipo="paint", **come):
    """Rettangolo piatto rivolto a nord, come il fronte degli armadi."""
    c.lastra([(x + w / 2, y - h / 2, z), (x - w / 2, y - h / 2, z), (x - w / 2, y + h / 2, z), (x + w / 2, y + h / 2, z)], tinta, tipo, **come)


def girato(x, z, giro):
    """Da coordinate del mobile a coordinate della stanza."""
    c, s = math.cos(giro), math.sin(giro)
    return lambda px, py, pz: (x + px * c + pz * s, py, z - px * s + pz * c)


# ---------------------------------------------------------------- guscio
# La materia della stanza è il feltro fonoassorbente antracite; il blu resta solo nelle luci degli apparecchi.
FELTRO = ("#556072", "#616d80", "#4a5464")
# Pavimento flottante: piastrelle in acciaio verniciato, con le fughe scure.
QUADRO = 0.6
APERTA = (-6, -3)  # la piastrella alzata, con i cavi sotto: di fianco al mobile, fuori dal passaggio
PASSAGGIO = ((-4.85, 1.6), (-2.6, 1.3), (-1.0, 0.1), (1.4, -0.2), (3.5, -0.4))


def dal_passaggio(x, z):
    d = []
    for (ax, az), (bx, bz) in zip(PASSAGGIO, PASSAGGIO[1:]):
        t = max(0, min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)))
        d.append(math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)))
    return min(d)


for ix in range(-8, 9):
    for iz in range(-7, 8):
        x0, x1 = max(-X, (ix - 0.5) * QUADRO), min(X, (ix + 0.5) * QUADRO)
        z0, z1 = max(-Z, (iz - 0.5) * QUADRO), min(Z, (iz + 0.5) * QUADRO)
        if x1 - x0 < 0.01 or z1 - z0 < 0.01 or (ix, iz) == APERTA:
            continue
        tinta = ("#737a85", "#7d858f", "#6b727c", "#777f89")[(ix * 7 + iz * 11 + ix * iz) % 4]
        lontano = dal_passaggio((x0 + x1) / 2, (z0 + z1) / 2)
        if lontano < 0.75:
            tinta = ("#8b9097", "#868a91")[(ix + iz) % 2] if lontano < 0.4 else "#80868e"
        k.lastra([(x0, 0, z1), (x1, 0, z1), (x1, 0, z0), (x0, 0, z0)], tinta, "metal", peso=1.1)
k.lastra([(-X, ALTO, -Z), (X, ALTO, -Z), (X, ALTO, Z), (-X, ALTO, Z)], "#262a31", "fabric", peso=0.3)
for i in range(-8, 9):
    k.scatola((i * QUADRO + QUADRO / 2, 0.0008, 0), (0.008, 0.0016, Z * 2), "#23262b", r=0, peso=0.3) if abs(i * QUADRO + QUADRO / 2) < X else None
    k.scatola((0, 0.0008, i * QUADRO + QUADRO / 2), (X * 2, 0.0016, 0.008), "#23262b", r=0, peso=0.3) if abs(i * QUADRO + QUADRO / 2) < Z else None


def forata(ix, iz):
    """Piastrella forata: sotto si vede la luce dei cavi."""
    cx, cz = ix * QUADRO, iz * QUADRO
    k.scatola((cx, 0.0012, cz), (QUADRO - 0.03, 0.0024, QUADRO - 0.03), "#6d747d", "metal", r=0, peso=0.8)
    for a in range(5):
        for b in range(5):
            a_terra(k, cx - 0.2 + a * 0.1, 0.0034, cz - 0.2 + b * 0.1, 0.056, 0.056, "#0d1013", peso=0.3)
    for b in range(5):
        a_terra(luci, cx, 0.0038, cz - 0.2 + b * 0.1, 0.44, 0.006, "#1d6f96")


for ix in (-2, 0, 2, 4):
    forata(ix, 4)
for ix, iz in ((-3, -1), (5, -1), (5, 1)):
    forata(ix, iz)

# La piastrella sollevata: il vano con i cavi, la piastrella appoggiata accanto e la ventosa.
ax0, ax1, az0, az1 = (APERTA[0] - 0.5) * QUADRO, (APERTA[0] + 0.5) * QUADRO, (APERTA[1] - 0.5) * QUADRO, (APERTA[1] + 0.5) * QUADRO
GIU = -0.14
k.lastra([(ax0, GIU, az1), (ax1, GIU, az1), (ax1, GIU, az0), (ax0, GIU, az0)], "#14171b", "concrete", peso=0.6)
for angoli in (
    [(ax0, GIU, az0), (ax1, GIU, az0), (ax1, 0, az0), (ax0, 0, az0)], [(ax1, GIU, az1), (ax0, GIU, az1), (ax0, 0, az1), (ax1, 0, az1)],
    [(ax0, GIU, az1), (ax0, GIU, az0), (ax0, 0, az0), (ax0, 0, az1)], [(ax1, GIU, az0), (ax1, GIU, az1), (ax1, 0, az1), (ax1, 0, az0)],
):
    k.lastra(angoli, "#2a2e34", "metal", peso=0.5)
acx, acz = (ax0 + ax1) / 2, (az0 + az1) / 2
for i, tinta in enumerate(("#1f6fd0", "#23262b", "#d8902a", "#1f6fd0", "#6fae22", "#23262b", "#1f6fd0")):
    d = -0.2 + i * 0.062
    k.tubo([(ax0, -0.11 + 0.012 * (i % 3), acz + d), (acx - 0.08, -0.115, acz + d + 0.05 * math.sin(i * 2.1)), (acx + 0.1, -0.1, acz + d * 0.6), (ax1, -0.11, acz + d * 0.8)], 0.007, tinta, "fabric", 5, curva=0.05)
luci.scatola((acx, GIU + 0.002, az0 + 0.05), (0.46, 0.002, 0.012), CIANO, r=0)
for dx, dz, w, h in ((0, -0.29, 0.6, 0.02), (0, 0.29, 0.6, 0.02), (-0.29, 0, 0.02, 0.56), (0.29, 0, 0.02, 0.56)):
    k.scatola((acx + dx, 0.0015, acz + dz), (w, 0.003, h), ACCIAIO, "metal", r=0, peso=0.4)
tx, tz = acx + 0.04, acz - 0.6
k.scatola((tx, 0.022, tz), (0.58, 0.034, 0.58), "#7d858f", "metal", r=0.006, ry=0.38, peso=1.2)
for sx in (-0.07, 0.07):
    k.cilindro((tx + sx, 0.05, tz - sx * 0.4), 0.052, 0.04, 0.022, NERO, lati=20, r=0.004)
    k.cilindro((tx + sx, 0.075, tz - sx * 0.4), 0.012, 0.012, 0.03, "#c8402c", "metal", 10, r=0)
k.tubo([(tx - 0.07, 0.085, tz + 0.028), (tx - 0.07, 0.12, tz + 0.028), (tx + 0.07, 0.12, tz - 0.028), (tx + 0.07, 0.085, tz - 0.028)], 0.012, "#c8402c", "metal", 8, curva=0.015)

# Pareti: feltro scuro, zoccolo in lamiera. Vani per la finestra e la porta.
for lato, (t, meta) in stanza.lati.items():
    da, pieni = -meta, []
    for u, w, sotto, sopra in sorted(VANI[lato]):
        a, b = u - w / 2, u + w / 2
        pieni += [(da, a, 0, ALTO), (a, b, sopra, ALTO)] + ([(a, b, 0, sotto)] if sotto else [])
        da = b
    pieni.append((da, meta, 0, ALTO))
    for a, b, sotto, sopra in pieni:
        k.lastra([t(a, sotto), t(b, sotto), t(b, sopra), t(a, sopra)], "#353b45", "fabric", peso=0.6)
        if sotto == 0:
            pezzo(lato, (a + b) / 2, 0.09, 0.012, (b - a, 0.18, 0.024), "#6d747d", "metal", r=0.004)


def pannelli(lato, libero=lambda a, b, giu, su: True):
    """Quadrotti fonoassorbenti di due spessori, sfalsati, con la fuga in ombra."""
    meta = stanza.lati[lato][1]
    passo = (2 * meta - 0.06) / round((2 * meta - 0.06) / 0.8)
    colonne = round((2 * meta - 0.06) / passo)
    for i in range(colonne):
        u = -meta + 0.03 + passo * (i + 0.5)
        for j, (giu, su) in enumerate(((0.2, 1.1), (1.12, 2.02), (2.04, 2.94), (2.96, 3.86), (3.88, 4.62))):
            if libero(u - passo / 2, u + passo / 2, giu, su):
                spesso = 0.07 if (i * 3 + j) % 4 == 0 else 0.04
                tinta = FELTRO[(i + j * 2) % 3]
                pezzo(lato, u, (giu + su) / 2, spesso / 2, (passo - 0.016, su - giu - 0.004, spesso), tinta, "fabric", r=0.018, giri=1, peso=0.7)


def fuori_da(*zone):
    return lambda a, b, giu, su: all(b <= za or a >= zb or su <= zg or giu >= zs for za, zb, zg, zs in zone)


pannelli("nord", fuori_da((0.4 - 3.25, 0.4 + 3.25, 0, 4.2)))
pannelli("sud")
pannelli("ovest", fuori_da((-PORTA - 1.2, -PORTA + 1.2, 0, 3.15), (0.35, 3.15, 1.4, 3.0), (0.3, 3.2, 0, 0.86)))
for u, w, sotto, sopra in VANI["est"]:
    stanza.finestra("est", u, w, sotto, sopra, 5)
pannelli("est", fuori_da((-0.4 - 2.0, -0.4 + 2.0, 1.15, 4.3)))
stanza.portale("ovest", -PORTA, 2.0, PORTA_ALTA)
# Travi senza fili di luce, e poche lampade basse: la stanza la accendono gli apparecchi.
for z in (-2.6, 0.4):
    for dy, h, b in ((0.16, 0.028, 0.22), (0, 0.32, 0.026), (-0.16, 0.028, 0.22)):
        k.scatola((0, ALTO - 0.27 + dy, z), (2 * X, h, b), "#2b3038", "metal", r=0, peso=0.5)
stanza.sospesa((-1.4, -2.35), (2.2, -2.35), 3.6, 150)
stanza.sospesa((-3.4, 0.2), (-1.0, 0.2), 3.5, 100)
stanza.sospesa((3.75, -1.6), (3.75, 0.8), 3.0, 95)
stanza.sospesa((-1.2, 2.25), (2.8, 2.25), 3.7, 90)
luce((-4.1, 4.55, -0.6), (0.12, 5.4), 65, "#d6e4ff", (-0.55, -1, 0))
luce((0.4, 4.55, -3.4), (7.0, 0.12), 34, "#d6e4ff", (0, -1, -0.55))
luce((4.1, 4.55, 1.4), (0.12, 3.6), 28, "#d6e4ff", (0.55, -1, 0))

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
    k.scatola(q(0.32, PIANO + 0.015, 0.18), (0.06, 0.03, 0.1), NERO, r=0.014, giri=2, ry=giro)


def sedia(x, z, giro):
    """Sedia da operatore: cinque razze, pistone, seduta e schienale. `giro` 0 = rivolta a nord."""
    q = girato(x, z, giro)
    for i in range(5):
        a = i * math.tau / 5 + giro
        k.tubo([(x, 0.09, z), (x + 0.28 * math.sin(a), 0.055, z + 0.28 * math.cos(a))], 0.018, NERO, lati=6)
        k.cilindro((x + 0.28 * math.sin(a), 0.028, z + 0.28 * math.cos(a)), 0.028, 0.028, 0.035, "#14161a", lati=10, r=0.004, rz=math.pi / 2, ry=a)
    k.cilindro((x, 0.26, z), 0.028, 0.028, 0.34, ACCIAIO, "metal", 14, r=0)
    k.scatola(q(0, 0.47, 0), (0.46, 0.08, 0.44), "#2a3038", "fabric", r=0.035, giri=2, ry=giro, peso=1.2)
    k.scatola(q(0, 0.6, 0.23), (0.06, 0.26, 0.03), NERO, "metal", r=0.008, ry=giro)
    k.scatola(q(0, 0.88, 0.235), (0.42, 0.46, 0.07), "#2a3038", "fabric", r=0.035, giri=2, ry=giro, peso=1.2)
    for s in (-1, 1):
        k.tubo([q(s * 0.25, 0.46, 0.08), q(s * 0.27, 0.65, 0.08)], 0.014, NERO, lati=6)
        k.scatola(q(s * 0.27, 0.665, 0.02), (0.06, 0.028, 0.24), NERO, r=0.012, giri=2, ry=giro)


sedia(CX - 0.35, -1.08, 0.3)
sedia(CX + 1.5, -0.86, -0.5)
# La felpa lasciata sullo schienale della prima sedia.
q = girato(CX - 0.35, -1.08, 0.3)
FELPA = "#b9652a"
k.scatola(q(0, 1.09, 0.235), (0.47, 0.09, 0.11), FELPA, "fabric", r=0.04, giri=2, ry=0.3, peso=1.3)
k.scatola(q(0.01, 0.94, 0.283), (0.44, 0.3, 0.035), FELPA, "fabric", r=0.016, giri=2, ry=0.3, peso=1.3)
k.scatola(q(0, 1.02, 0.188), (0.4, 0.14, 0.03), FELPA, "fabric", r=0.014, giri=2, ry=0.3)
for s, fine in ((-1, 0.66), (1, 0.73)):
    k.tubo([q(s * 0.2, 1.07, 0.27), q(s * 0.25, 0.92, 0.3), q(s * 0.235, fine, 0.305)], 0.036, FELPA, "fabric", 8, curva=0.08)
    k.tubo([q(s * 0.235, fine + 0.035, 0.305), q(s * 0.235, fine - 0.01, 0.305)], 0.032, "#8f4a1d", "fabric", 8)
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
    # Etichetta in alto: tessera chiara con le righe della scritta.
    k.scatola((cx - 0.2, 2.028, f(0.005)), (0.24, 0.07, 0.006), "#e4e1d8", r=0)
    for riga, lungo in ((0.012, 0.18), (-0.014, 0.12)):
        k.scatola((cx - 0.29 + lungo / 2, 2.028 + riga, f(0.0015)), (lungo, 0.01, 0.002), NERO, r=0)
    for j in range(15):
        y = 0.24 + j * 0.122
        k.scatola((cx, y, f(0.045)), (0.78, 0.108, 0.05), ("#4d5661", "#5b6572", "#454d57")[(indice + j) % 3], "metal", r=0)
        tipo = ("cieco", "cieco", "cieco", "porte", "lamelle")[(j * 3) % 5] if indice == 0 else ("porte", "prese", "dischi", "porte", "lamelle")[(indice * 2 + j) % 5]
        if indice == 2 and j in (7, 8):
            continue
        if indice == 3:
            tipo = "prese" if j % 3 == 0 else "cieco" if j % 3 == 1 else "porte"
        if tipo == "cieco":
            for s in (-1, 1):
                di_faccia(k, cx + s * 0.35, y, f(0.015), 0.014, 0.014, ACCIAIO, "metal")
        elif tipo == "lamelle":
            for n in range(12):
                di_faccia(k, cx - 0.3 + n * 0.054, y, f(0.015), 0.022, 0.072, "#1a1d22")
        elif tipo == "dischi":
            for n in range(4):
                k.scatola((cx - 0.26 + n * 0.175, y, f(0.018)), (0.155, 0.075, 0.008), "#87919d", "metal", r=0)
                di_faccia(luci, cx - 0.2 + n * 0.175, y - 0.022, f(0.011), 0.012, 0.012, LIME if (n + j) % 3 else CIANO)
        else:
            for n in range(9):
                di_faccia(k, cx - 0.31 + n * 0.054, y, f(0.0165), 0.03, 0.05 if tipo == "porte" else 0.03, "#15171a")
            if tipo == "porte":
                for n in range(0, 9, 2):
                    di_faccia(luci, cx - 0.31 + n * 0.054, y + 0.036, f(0.0165), 0.012, 0.008, LIME if (n + j + indice) % 5 else ARANCIO)
            elif indice != 3:
                for n in range(0, 9, 3):
                    a = cx - 0.31 + n * 0.054
                    k.tubo(
                        [(a, y, f(0.01)), (a, y - 0.03, f(-0.045)), (cx + 0.29, y - 0.08, f(-0.055)), (cx + 0.37, y - 0.18, f(-0.03)), (cx + 0.37, y - 0.4 if y > 0.7 else 0.12, f(-0.02))],
                        0.0045, ("#1f6fd0", "#d8902a", "#6fae22")[n // 3], lati=4, curva=0.03,
                    )
    if indice == 2:
        # Un apparecchio sfilato a metà sulle guide.
        y = 0.24 + 7.5 * 0.122
        k.scatola((cx, y, f(0.05)), (0.78, 0.23, 0.02), "#0e1013", r=0)
        k.scatola((cx, y - 0.01, f(-0.14)), (0.72, 0.17, 0.4), "#79828e", "metal", r=0.006, peso=1.3)
        k.scatola((cx, y - 0.01, f(-0.345)), (0.76, 0.2, 0.012), "#5b6572", "metal", r=0.004)
        for n in range(4):
            k.scatola((cx - 0.26 + n * 0.175, y - 0.01, f(-0.355)), (0.155, 0.13, 0.006), "#87919d", "metal", r=0)
        for s in (-1, 1):
            k.scatola((cx + s * 0.385, y - 0.06, f(-0.12)), (0.018, 0.028, 0.36), ACCIAIO, "metal", r=0)
        # Il coperchio aperto lascia vedere la scheda.
        k.scatola((cx, y + 0.078, f(-0.14)), (0.66, 0.006, 0.34), "#1f5a3c", r=0)
        for n in range(6):
            k.scatola((cx - 0.26 + n * 0.1, y + 0.092, f(-0.06 - 0.03 * (n % 2))), (0.05, 0.02, 0.07), ("#2b2f36", "#a9adb2")[n % 2], "metal", r=0.003)
        for n in range(5):
            k.scatola((cx - 0.06 + n * 0.022, y + 0.102, f(-0.22)), (0.008, 0.04, 0.12), "#a9adb2", "metal", r=0)
    if indice == 3:
        # Cavi pettinati: due fasci ordinati ai lati, fermati dalle fascette.
        for s in (-1, 1):
            for n in range(6):
                a, y = cx + s * (0.335 + n * 0.012), 0.36 + n * 0.25
                k.tubo([(cx + s * 0.2, y, f(0.012)), (a, y, f(-0.035)), (a, 1.98, f(-0.035)), (a, 2.06, f(0.06))], 0.005, ("#1f6fd0", "#6fae22", "#d9d4c8")[n % 3], lati=4, curva=0.03)
            for y in (0.6, 1.1, 1.6, 1.9):
                k.scatola((cx + s * 0.365, y, f(-0.035)), (0.095, 0.022, 0.022), NERO, "fabric", r=0)


for i in range(5):
    armadio(AX + (i - 2) * PASSO, i)
luce((AX, 2.7, 2.3), (4.4, 0.1), 120, "#a9d4ff", (0, -0.9, 1))
# Passerella dei cavi sopra gli armadi, con le calate.
for dz in (-0.17, 0.17):
    k.scatola((0, 2.75, 3.6 + dz), (2 * X, 0.08, 0.02), FERRO, "metal", peso=0.6)
for i in range(16):
    k.scatola((-4.6 + i * 0.61, 2.72, 3.6), (0.03, 0.016, 0.32), FERRO, "metal", r=0, peso=0.5)
for x in (-3.6, -0.6, 2.4, 4.4):
    for dz in (-0.17, 0.17):
        k.tubo([(x, 2.78, 3.6 + dz), (x, ALTO, 3.6 + dz)], 0.006, NERO, lati=5, peso=0.3)
MATASSA = ("#1f6fd0", "#23262b", "#d8902a", "#1f6fd0", "#d9d4c8", "#6fae22", "#23262b")
for n in range(14):
    dz = -0.12 + n * 0.019
    k.tubo([(-X + i * 0.97, 2.748 + 0.007 * (n % 3), 3.6 + dz + 0.01 * math.sin(i * 1.9 + n)) for i in range(11)], 0.0065, MATASSA[n % 7], "fabric", 4, peso=0.4)
for i in range(5):
    x = AX + (i - 2) * PASSO
    for n in range(7):
        dx, dz = (n % 4) * 0.012 - 0.02, (n // 4) * 0.012
        sparso = (n - 3) * 0.022
        k.tubo(
            [(x - 0.18 + sparso, 2.755, 3.52 + dz), (x - 0.18 + dx, 2.66, 3.47 + dz), (x - 0.17 + dx, 2.42, 3.47 + dz), (x - 0.05 + dx, 2.28, 3.5 + dz), (x - 0.05 + dx, 2.14, 3.5 + dz)],
            0.0055, MATASSA[(n + i) % 7], "fabric", 4, curva=0.06, peso=0.6,
        )
    for fx, y in ((-0.17, 2.57), (-0.1, 2.34)):
        k.scatola((x + fx - 0.002, y, 3.476), (0.062, 0.022, 0.042), "#14161a", "fabric", r=0)
    k.scatola((x - 0.05, 2.17, 3.505), (0.11, 0.03, 0.07), NERO, "metal", r=0.004)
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
k.scatola((BX + 0.05, P0 + 0.04, rz), (0.2, 0.05, 0.32), "#39424e", r=0.016, giri=2)
for i in range(4):
    luci.scatola((BX - 0.052, P0 + 0.045, rz - 0.09 + i * 0.045), (0.004, 0.01, 0.018), (LIME, LIME, CIANO, ARANCIO)[i], r=0)
for i, a in ((-1, -0.22), (0, 0.0), (1, 0.22)):
    k.cilindro((BX + 0.13, P0 + 0.17, rz + i * 0.13 + a * 0.12), 0.011, 0.008, 0.24, NERO, lati=12, r=0.002, rx=a)
gz = BZ + 0.38
# L'armadio di strada in piccolo: lamiera grigia su un basamento di cemento, un'anta aperta sulle fibre.
k.scatola((BX + 0.07, P0 + 0.022, gz), (0.24, 0.044, 0.38), "#9a948a", "concrete", r=0.006)
k.scatola((BX + 0.075, P0 + 0.215, gz), (0.18, 0.34, 0.34), "#a7ada6", "metal", r=0.012, giri=2)
k.scatola((BX + 0.07, P0 + 0.395, gz), (0.215, 0.022, 0.37), "#8d938c", "metal", r=0.006)
k.scatola((BX - 0.012, P0 + 0.215, gz - 0.082), (0.01, 0.31, 0.16), "#9ea49d", "metal", r=0.003)
for i in range(6):
    k.scatola((BX - 0.019, P0 + 0.13 + i * 0.016, gz - 0.082), (0.004, 0.006, 0.11), "#3a3f3c", r=0)
k.cilindro((BX - 0.019, P0 + 0.24, gz - 0.02), 0.008, 0.008, 0.008, OTTONE, "metal", 12, r=0, rz=math.pi / 2)
k.scatola((BX - 0.019, P0 + 0.3, gz - 0.082), (0.002, 0.03, 0.045), "#e0b43c", r=0)
for y in (0.1, 0.33):
    k.cilindro((BX - 0.018, P0 + y, gz - 0.166), 0.006, 0.006, 0.035, "#6d747d", "metal", 8, r=0)
# L'anta aperta di lato e dentro il pannello delle prese con le fibre arrotolate.
k.scatola((BX - 0.085, P0 + 0.215, gz + 0.2), (0.16, 0.31, 0.01), "#9ea49d", "metal", r=0.003, ry=-0.45)
k.scatola((BX - 0.013, P0 + 0.215, gz + 0.082), (0.004, 0.3, 0.155), "#161b20", r=0)
for i, tinta in enumerate((CIANO, LIME, CIANO)):
    y = P0 + 0.11 + i * 0.04
    k.scatola((BX - 0.018, y, gz + 0.082), (0.006, 0.022, 0.14), "#2f3640", "metal", r=0)
    for n in range(6):
        k.scatola((BX - 0.022, y, gz + 0.03 + n * 0.021), (0.003, 0.012, 0.012), "#0b0d10", r=0)
    luci.scatola((BX - 0.022, y + 0.014, gz + 0.082), (0.002, 0.003, 0.12), tinta, r=0)
for r, tinta in ((0.045, "#d8b13a"), (0.037, "#d8b13a"), (0.029, "#c8742c")):
    k.tubo([(BX - 0.02, P0 + 0.29 + r * math.sin(t / 16 * math.tau), gz + 0.082 + r * math.cos(t / 16 * math.tau)) for t in range(17)], 0.0028, tinta, lati=4)
sz = BZ + 1.05
k.scatola((BX + 0.05, P0 + 0.16, sz), (0.3, 0.3, 0.4), NERO, "metal", r=0.012, giri=2)
for i in range(4):
    k.scatola((BX - 0.103, P0 + 0.055 + i * 0.07, sz), (0.012, 0.056, 0.36), "#5b6572", "metal", r=0.002)
    for n in range(5):
        k.scatola((BX - 0.11, P0 + 0.055 + i * 0.07, sz + 0.02 + n * 0.028), (0.003, 0.032, 0.014), "#15171a", r=0)
    luci.scatola((BX - 0.111, P0 + 0.055 + i * 0.07, sz - 0.14), (0.003, 0.014, 0.014), LIME if i % 2 else CIANO, r=0)
# Il cavo che li unisce, sottile, con gli spinotti alle estremità, e il punto di luce del messaggio.
tappe = [BZ - 0.88, rz - 0.18, rz + 0.18, gz - 0.2, gz + 0.2, sz - 0.22]
for a, b in zip(tappe[::2], tappe[1::2]):
    k.tubo([(BX - 0.02, P0 + 0.018, a), (BX - 0.12, P0 + 0.012, a + (b - a) * 0.3), (BX - 0.13, P0 + 0.012, a + (b - a) * 0.7), (BX - 0.02, P0 + 0.018, b)], 0.0042, "#2c5f9a", "fabric", 6, curva=0.03)
    for z, verso in ((a, 1), (b, -1)):
        k.scatola((BX - 0.022, P0 + 0.02, z + verso * 0.012), (0.014, 0.011, 0.028), "#c9ced4", r=0.002)
        k.scatola((BX - 0.022, P0 + 0.02, z + verso * 0.034), (0.012, 0.012, 0.018), "#2c5f9a", r=0.002)
    luci.cilindro((BX - 0.125, P0 + 0.014, (a + b) / 2), 0.007, 0.007, 0.01, CIANO, lati=12, r=0)


def lucchetto(cx, cy, cz, lato, tinta, giro=0.0, aperto=False):
    """Lucchetto in piedi con il fronte verso +z del mobile."""
    q = girato(cx, cz, giro)
    k.scatola(q(0, cy + lato * 0.42, 0), (lato, lato * 0.84, lato * 0.42), tinta, "metal", r=lato * 0.1, giri=2, ry=giro)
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
cassetta(k, (BX + 0.1, 0.216, BZ - 0.85), ry=math.pi / 2, scala=0.95, peso=1.1)
posa("cardboard_box_01", (BX + 0.12, 0.216, BZ + 0.1), ry=0.12, scala=0.9, peso=1.1)
posa("cardboard_box_01", (BX + 0.1, 0.216, BZ + 0.8), ry=-0.1, scala=0.9, peso=1.1)

# Una lampada calda sul banco: la stanza non è tutta fredda e il legno respira.
lampada(k, luci, (BX + BD / 2 - 0.08, ALTEZZA, BZ - BL / 2 + 0.16), ry=math.pi / 2 - 0.5, scala=0.75)
luce((BX - 0.15, 1.55, BZ - 0.5), (0.5, 1.8), 22, "#ffb266", (0.15, -1, 0.1))

# ---------------------------------------------------------------- parete dei lucchetti e mobile basso a ovest
UX, OZ = -X, -1.75
pezzo("ovest", -OZ, 2.2, 0.03, (2.7, 1.45, 0.03), "#3f4c5e", "paint", r=0.006, peso=1.2)
for y in (1.46, 2.94):
    pezzo("ovest", -OZ, y, 0.05, (2.76, 0.05, 0.08), NERO, r=0.006)
pezzo("ovest", -OZ, 2.905, 0.075, (2.6, 0.01, 0.03), BIANCO, dove=luci, r=0)
luce((UX + 0.11, 2.89, OZ), (0.03, 2.6), 14, "#f4f6ff", (0.35, -1, 0))
# Bacheca: lucchetti di grandezza vera, ognuno col suo cartellino.
bacheca = [OTTONE, "#2d6cb0", ACCIAIO, "#c8742c", "#6f8f3a", ACCIAIO, OTTONE, "#2d6cb0", "#c0463c", OTTONE]
for i, tinta in enumerate(bacheca):
    dz, y, lato = -1.0 + (i % 5) * 0.5, 2.56 if i < 5 else 2.14, 0.1 + 0.018 * (i % 3)
    k.scatola((UX + 0.062, y + lato * 1.44, OZ + dz), (0.035, 0.012, 0.012), ACCIAIO, "metal", r=0)
    lucchetto(UX + 0.08, y, OZ + dz, lato, tinta, math.pi / 2, aperto=i == 3)
    pezzo("ovest", -(OZ + dz), y - 0.06, 0.05, (0.16, 0.04, 0.006), "#d9d4c8", "paint", r=0)
    pezzo("ovest", -(OZ + dz) + 0.015, y - 0.06, 0.054, (0.1, 0.008, 0.003), NERO, r=0)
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

# ---------------------------------------------------------------- canalette dei cavi, a filo del pavimento


def canaletta(*punti):
    """Griglia d'acciaio da un punto (x, z) all'altro, con un filo di luce sotto."""
    for a, b in zip(punti, punti[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]
        lungo, giro = math.hypot(dx, dz), -math.atan2(dz, dx)
        c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        k.scatola((c[0], 0.0025, c[1]), (lungo + 0.12, 0.005, 0.14), "#14171b", r=0, ry=giro, peso=0.5)
        luci.scatola((c[0], 0.0054, c[1]), (lungo, 0.0004, 0.014), "#1d6f96", r=0, ry=giro)
        for s in (-1, 1):
            q = girato(c[0], c[1], giro)(0, 0.007, s * 0.066)
            k.scatola(q, (lungo + 0.12, 0.006, 0.012), "#8a9099", "metal", r=0, ry=giro, peso=0.5)
        for i in range(int(lungo / 0.09) + 1):
            q = girato(c[0], c[1], giro)(-lungo / 2 + i * 0.09, 0.008, 0)
            a_terra(k, q[0], 0.0105, q[2], 0.024, 0.12, "#767c85", "metal", giro, peso=0.3)


canaletta((-4.85, PORTA), (-1.2, PORTA), (-0.45, 2.35), (2.6, 2.35))
canaletta((2.6, 2.35), (3.0, 1.9), (3.0, -0.4), (3.55, -0.4))
canaletta((-1.2, PORTA), (-0.35, 1.05))

# ---------------------------------------------------------------- parete di vetro davanti agli armadi
MZ, MH = 2.92, 2.5
MONTANTI = (-2.15, -1.05, 0.15, 1.35, 2.55, 3.75, 4.8)
for x in MONTANTI:
    k.scatola((x, MH / 2, MZ), (0.05, MH, 0.07), NERO, "metal", r=0.008)
for y, h in ((0.05, 0.1), (MH - 0.03, 0.06)):
    k.scatola(((MONTANTI[0] + MONTANTI[-1]) / 2, y, MZ), (MONTANTI[-1] - MONTANTI[0], h, 0.08), NERO, "metal", r=0.008)
for i, (a, b) in enumerate(zip(MONTANTI, MONTANTI[1:])):
    # Due righe satinate all'altezza degli occhi: così il vetro si legge.
    for y, h in ((1.18, 0.012), (1.3, 0.012)):
        k.scatola(((a + b) / 2, y, MZ), (b - a - 0.06, h, 0.008), "#aeb8c4", "paint", r=0, peso=0.5)
    for x in (a + 0.07, b - 0.07):
        for y in (0.16, MH - 0.12):
            k.cilindro((x, y, MZ - 0.012), 0.018, 0.018, 0.02, ACCIAIO, "metal", 10, r=0, rx=math.pi / 2)
    if i == 2:
        # La porta: maniglione e lettore di tessere.
        k.tubo([(b - 0.14, 0.95, MZ - 0.07), (b - 0.14, 1.45, MZ - 0.07)], 0.016, ACCIAIO, "metal", 10)
        for y in (0.98, 1.42):
            k.scatola((b - 0.14, y, MZ - 0.04), (0.018, 0.018, 0.06), ACCIAIO, "metal", r=0)
        k.scatola((b + 0.09, 1.2, MZ - 0.055), (0.09, 0.14, 0.03), "#23262b", r=0.008)
        luci.scatola((b + 0.09, 1.24, MZ - 0.072), (0.04, 0.012, 0.002), LIME, r=0)

# ---------------------------------------------------------------- unione
pezzi = unisci(k, luci, posati)
if MODO == "conta":
    sys.exit()
stanza.cielo((-0.75, -0.6, 0.34))

if MODO == "prova":
    fotografa(USCITA, (
        ("porta", (-4.5, 1.9, 1.7), (1.5, 1.1, -0.6), 17), ("armadi", (-1.6, 1.8, -0.4), (1.6, 1.2, 3.6), 18),
        ("alto", (0.2, 4.4, 3.4), (0.2, 0.2, -0.8), 14), ("plancia", (0.9, 1.9, 1.9), (0.3, 1.3, -3), 18),
        ("tavolo", (2.6, 1.75, -0.7), (4.4, 0.95, -0.4), 20), ("lucchetti", (-1.6, 1.8, -0.3), (-4.8, 1.5, -1.9), 20),
    ))
    sys.exit()

cuoci_stanza(*pezzi, USCITA, LATO, CAMPIONI, vetri={"vetro-satinato": stanza.vetri})
