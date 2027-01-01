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
BETULLA, SMALTO, FORO = "#d8c6a4", "#e4e4df", "#5a4a36"
ARANCIO, LIME, CHIARO, NOTTE, GIALLO = "#fa9f0b", "#8fdc14", "#8b96a3", "#3f4d64", "#e3b413"
PIANO_LEGNO, GOMMA, UTENSILE = "#c3a47c", "#26292e", "#9da3a9"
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
# La materia della stanza è il compensato chiaro forato, con il bianco: il colore lo portano le bobine e i pezzi stampati.
k.lastra([(-X, 0, Z), (X, 0, Z), (X, 0, -Z), (-X, 0, -Z)], "#b9bcb6", "concrete", peso=1.1)
k.lastra([(-X, ALTO, -Z), (X, ALTO, -Z), (X, ALTO, Z), (-X, ALTO, Z)], "#c9c9c4", "plaster", peso=0.3)
# Resina: le zone consumate davanti al banco e fra le porte, e il riquadro giallo di sicurezza attorno alla grande stampante.
for x, z, w, d in ((-2.5, 2.9, 1.5, 2.4), (-1.7, -2.4, 1.2, 2.8), (1.7, 3.15, 2.4, 0.9), (0.4, -3.7, 2.6, 1.0)):
    k.scatola((x, 0.0006, z), (w, 0.0012, d), "#aeb1ab", "concrete", r=0, peso=0.5)
for dx, dz, w, d in ((0, -1.55, 3.18, 0.08), (0, 1.55, 3.18, 0.08), (-1.55, 0, 0.08, 3.02), (1.55, 0, 0.08, 3.02)):
    k.scatola((0.7 + dx, 0.002, -0.7 + dz), (w, 0.0016, d), GIALLO, r=0, peso=0.5)


def compensato(lato, a, b, giu, su):
    """Fogli di betulla forata, con la fuga fra un foglio e l'altro."""
    if b - a < 0.06 or su - giu < 0.06:
        return
    t = stanza.lati[lato][0]
    k.lastra([t(a, giu), t(b, giu), t(b, su), t(a, su)], "#5d4930", "wood", peso=0.2)
    fogli = max(1, round((b - a) / 1.22))
    largo = (b - a) / fogli
    for i in range(fogli):
        u0, u1 = a + i * largo + 0.005, a + (i + 1) * largo - 0.005
        k.lastra([t(u0, giu, 0.012), t(u1, giu, 0.012), t(u1, su, 0.012), t(u0, su, 0.012)], ("#d8c6a4", "#cfba95", "#dfcfb0")[(i * 2 + len(lato)) % 3], "wood", peso=0.9)
        colonne, righe = int((u1 - u0 - 0.12) / 0.2), int((su - giu - 0.14) / 0.2)
        for c in range(colonne + 1):
            for r in range(righe + 1):
                u, y = (u0 + u1) / 2 + (c - colonne / 2) * 0.2, (giu + su) / 2 + (r - righe / 2) * 0.2
                k.lastra([t(u - 0.012, y - 0.012, 0.0135), t(u + 0.012, y - 0.012, 0.0135), t(u + 0.012, y + 0.012, 0.0135), t(u - 0.012, y + 0.012, 0.0135)], FORO, "wood", peso=0.2)


random.seed(11)
# Graffi vicino alla stampante grande, aloni e due gocce di colore sulla resina.
for _ in range(26):
    a, r = random.uniform(0, math.tau), random.uniform(1.75, 2.5)
    x, z, giro, lungo = 0.7 + r * math.cos(a), -0.7 + r * math.sin(a), random.uniform(0, math.pi), random.uniform(0.08, 0.3)
    dx, dz = math.cos(giro) * lungo / 2, math.sin(giro) * lungo / 2
    nx, nz = -math.sin(giro) * 0.0035, math.cos(giro) * 0.0035
    k.lastra([(x - dx + nx, 0.0015, z - dz + nz), (x + dx + nx, 0.0015, z + dz + nz), (x + dx - nx, 0.0015, z + dz - nz), (x - dx - nx, 0.0015, z - dz - nz)], ("#9a9d98", "#cfd1cc")[_ % 2], "paint")
for x, z, r, tinta in ((-1.15, 0.9, 0.05, ARANCIO), (-1.02, 1.02, 0.018, ARANCIO), (2.35, 0.8, 0.036, "#2d7fd1"), (2.46, 0.72, 0.012, "#2d7fd1")):
    k.cilindro((x, 0.0016, z), r, r, 0.002, tinta, lati=11, r=0)
for x, z, w, d, tinta in ((1.9, 2.3, 0.7, 0.5, "#b2b5af"), (-0.6, -2.9, 0.9, 0.45, "#bfc2bc"), (2.9, -2.6, 0.5, 0.9, "#b3b6b0"), (-1.9, 0.2, 0.55, 0.8, "#bec1bb")):
    k.cilindro((x, 0.0011, z), 0.5, 0.5, 0.0012, tinta, "concrete", 13, r=0, peso=0.4)


# Pareti: betulla forata in basso, intonaco bianco in alto; i vani restano aperti.
for lato, (t, meta) in stanza.lati.items():
    da, pieni = -meta, []
    for u, w, sotto, sopra in sorted(VANI[lato]):
        a, b = u - w / 2, u + w / 2
        pieni += [(da, a, 0, ALTO), (a, b, sopra, ALTO)] + ([(a, b, 0, sotto)] if sotto else [])
        da = b
    pieni.append((da, meta, 0, ALTO))
    fascia = {"nord": 2.44, "sud": 3.0, "ovest": 1.5, "est": 0.9}[lato]
    for a, b, sotto, sopra in pieni:
        y = max(sotto, fascia)
        if y < sopra:
            k.lastra([t(a, y), t(b, y), t(b, sopra), t(a, sopra)], "#e2e1da", "plaster", peso=0.7)
        compensato(lato, a, b, max(sotto, 0.1), min(sopra, fascia))
        if sotto == 0:
            pezzo(lato, (a + b) / 2, 0.05, 0.016, (b - a, 0.1, 0.032), SMALTO, "paint", r=0.004)
            pezzo(lato, (a + b) / 2, fascia + 0.012, 0.02, (b - a, 0.026, 0.04), BETULLA, "wood", r=0.004)
for u, w, sotto, sopra in VANI["ovest"]:
    stanza.finestra("ovest", u, w, sotto, sopra, 4)
stanza.portale("sud", VERSO_STUDIO, 1.7, PORTA_ALTA)
stanza.portale("nord", VERSO_DRONI, 2.0, PORTA_ALTA)
# Travi bianche e pannelli di luce piatti: luce diffusa da laboratorio.
for z in (-3.2, 0.2, 3.4):
    for dy, h, b in ((0.16, 0.028, 0.22), (0, 0.32, 0.026), (-0.16, 0.028, 0.22)):
        k.scatola((0, ALTO - 0.27 + dy, z), (2 * X, h, b), "#d5d5d0", "metal", r=0, peso=0.4)
for x in (-2.1, 1.9):
    for z in (-1.5, 1.8):
        k.scatola((x, 3.75, z), (1.3, 0.07, 0.72), SMALTO, "paint", r=0.012, peso=0.5)
        luci.scatola((x, 3.712, z), (1.2, 0.006, 0.62), "#f6f8ff", r=0)
        for sx in (-0.55, 0.55):
            k.tubo([(x + sx, 3.79, z), (x + sx, ALTO, z)], 0.005, NERO, lati=5, peso=0.3)
        luce((x, 3.7, z), (0.7, 0.4), 34, "#f4f6fb")
# Condotto che porta fuori l'aria calda delle stampanti.
k.tubo([(-3.4, 4.35, -Z), (-3.4, 4.35, Z)], 0.16, "#c3c8cd", "metal", 18, peso=0.6)
for i in range(6):
    k.cilindro((-3.4, 4.35, -4.4 + i * 1.7), 0.172, 0.172, 0.05, FERRO, "metal", 18, r=0.004, rx=math.pi / 2, peso=0.5)


# ---------------------------------------------------------------- pezzi stampati
def scura(tinta, quanto=0.86):
    return "#" + "".join(f"{int(int(tinta[i : i + 2], 16) * quanto):02x}" for i in (1, 3, 5))


def strati(x, y, z, altezza, raggio, tinta, lati=16, passo=0.018):
    """Solido di rotazione fatto a strati, uno chiaro e uno un poco rientrato e scuro: si vede che è stampato.
    `raggio(t, a)` in metri, con t da 0 a 1. Tutto nei vertici: nel foglio della luce finirebbe in briciole."""
    n = max(4, round(altezza / passo))
    prima, k.arredo = k.arredo, True
    for pari, colore, quanto in ((0, tinta, 1.0), (1, scura(tinta), 0.965)):
        bm = bmesh.new()
        for i in range(pari, n, 2):
            anelli = []
            for t in (i / n, (i + 1) / n):
                anelli.append([bm.verts.new((raggio(t, a) * quanto * math.cos(a), raggio(t, a) * quanto * math.sin(a), t * altezza)) for a in (j / lati * math.tau for j in range(lati))])
            for j in range(lati):
                bm.faces.new((anelli[0][j], anelli[0][(j + 1) % lati], anelli[1][(j + 1) % lati], anelli[1][j]))
        k._unisci(bm, colore, "paint", (x, y, z))
    k.cilindro((x, y + altezza - 0.002, z), raggio(1, 0) * 0.9, raggio(1, 0) * 0.9, 0.004, scura(tinta, 0.7), "paint", lati, r=0)
    k.arredo = prima


def tornito(x, y, z, profilo, tinta, lati=16):
    """Solido di rotazione: coppie (altezza, raggio) dal basso."""
    def raggio(t, a):
        q = profilo[0][0] + t * (profilo[-1][0] - profilo[0][0])
        for (y0, r0), (y1, r1) in zip(profilo, profilo[1:]):
            if q <= y1:
                return r0 + (r1 - r0) * (q - y0) / max(y1 - y0, 1e-6)
        return profilo[-1][1]

    strati(x, y + profilo[0][0], z, profilo[-1][0] - profilo[0][0], raggio, tinta, lati)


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


def vaso(x, y, z, h, tinta, lobi=6, lati=24, passo=0.018):
    """Vaso a spicchi ritorti: a mano non si farebbe, con una stampante sì."""
    strati(x, y, z, h, lambda t, a: h * (0.27 + 0.1 * math.sin(t * 5.2 + 0.2) - 0.05 * t) * (1 + 0.13 * math.cos(lobi * (a + t * 1.1))), tinta, lati, passo)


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
    k.cilindro((x, y, z), r * 0.86, r * 0.86, r * 0.52, tinta, "fabric", 14, r=0, **come)
    for s in (-1, 1):
        c = (x + s * r * 0.3, y, z) if asse == "x" else (x, y, z + s * r * 0.3)
        k.cilindro(c, r, r, r * 0.07, NERO, "paint", 16, r=0, **come)
        d = (x + s * r * 0.34, y, z) if asse == "x" else (x, y, z + s * r * 0.34)
        k.cilindro(d, r * 0.3, r * 0.3, r * 0.03, "#6b7785", "paint", 8, r=0, **come)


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
k.scatola((BX, PIANO - 0.024, BZ), (BD, 0.048, BL), PIANO_LEGNO, "wood", r=0.008, peso=1.6)
k.scatola((BX - 0.12, 0.42, BZ), (BD - 0.3, 0.7, BL - 0.2), SMALTO, "paint", r=0.01, peso=0.9)
k.scatola((BX - 0.12, 0.05, BZ), (BD - 0.34, 0.1, BL - 0.24), NERO, r=0.004)
luci.scatola((BX + BD / 2 - 0.01, PIANO - 0.062, BZ), (0.008, 0.014, BL - 0.2), CIANO, r=0)
for i in range(8):
    z = BZ - BL / 2 + 0.1 + (i + 0.5) * (BL - 0.2) / 8
    k.scatola((BX + 0.2, 0.44, z), (0.02, 0.62, (BL - 0.2) / 8 - 0.03), SMALTO, "paint", r=0.005)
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
k.scatola((GX, 0.27, GZ), (GL + 0.1, 0.18, GL + 0.1), SMALTO, "paint", r=0.02, giri=2, peso=1.3)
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
pezzo("est", -0.9, 2.5, 0.03, (5.0, 2.5, 0.03), "#eeece6", "paint", r=0.006, peso=1.1)
for y in (1.23, 3.78):
    pezzo("est", -0.9, y, 0.05, (5.06, 0.05, 0.08), BETULLA, "wood", r=0.006)
for u in (-3.42, -0.9, 1.62):
    pezzo("est", u, 2.5, 0.06, (0.05, 2.55, 0.09), BETULLA, "wood", r=0.006)
pezzo("est", -0.9, 3.74, 0.075, (4.9, 0.01, 0.03), BIANCO, dove=luci, r=0)
luce((UX - 0.14, 3.72, -0.9), (0.03, 4.9), 34, "#f4f6ff", (-0.35, -1, 0))
# Per file di colore: dai caldi in alto ai freddi in basso.
TINTE = (("#d64545", "#e2603a", ARANCIO), (ARANCIO, "#f0a63a", GIALLO), (GIALLO, LIME, "#5fb84a"), ("#23b3a6", "#2d9fd1", "#2d7fd1"), ("#2d5fb8", "#7b5cd6", "#e88bb0"))
for riga in range(5):
    y = 1.46 + riga * 0.47
    k.cilindro((UX - 0.16, y, -0.9), 0.012, 0.012, 4.85, ACCIAIO, "metal", 8, r=0, rx=math.pi / 2)
    for u in (-3.42, -0.9, 1.62):
        k.scatola((UX - 0.11, y, u), (0.12, 0.022, 0.022), ACCIAIO, "metal", r=0)
    for i in range(13):
        if (riga * 5 + i * 3) % 13 == 0:
            continue
        z = -0.9 - 2.22 + i * 0.37
        tinta = TINTE[4 - riga][(i // 2 + riga) % 3]
        bobina(UX - 0.16, y - 0.045, z, 0.15, tinta, "z")
        # Etichetta di carta e capo del filo fermato nel bordo.
        k.lastra([(UX - 0.293, y - 0.07, z - 0.031), (UX - 0.293, y - 0.07, z + 0.031), (UX - 0.293, y - 0.02, z + 0.031), (UX - 0.293, y - 0.02, z - 0.031)], "#f1efe8", "paint")
        if (riga + i) % 4 == 1:
            k.tubo([(UX - 0.27, y - 0.1, z + 0.02), (UX - 0.33, y - 0.19, z + 0.035), (UX - 0.3, y - 0.25, z + 0.06)], 0.0035, tinta, lati=4, curva=0.04)
ml, md, mh = 5.0, 0.55, 0.86
k.scatola((UX - 0.1 - md / 2, mh - 0.02, -0.9), (md, 0.04, ml), QUERCIA, "wood", r=0.008, peso=1.4)
k.scatola((UX - 0.1 - md / 2, 0.06, -0.9), (md - 0.08, 0.12, ml - 0.06), NERO, r=0.006)
for i in range(6):
    z = -0.9 - ml / 2 + (i + 0.5) * ml / 6
    for j in range(3):
        k.scatola((UX - 0.09 - md / 2, 0.235 + j * 0.23, z), (md - 0.02, 0.215, ml / 6 - 0.02), SMALTO, "paint", r=0.006)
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
k.scatola((CX, 0.45, CZ), (1.2, 0.9, 0.95), SMALTO, "paint", r=0.014, giri=2, peso=1.1)
k.scatola((CX, 0.04, CZ), (1.22, 0.08, 0.97), NERO, r=0.004)
for s in (-1, 1):
    k.scatola((CX + s * 0.29, 0.47, CZ + 0.48), (0.55, 0.74, 0.02), "#d2d4cf", "paint", r=0.006)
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
k.scatola((TX, TH - 0.022, TZ), (TL, 0.044, TD), PIANO_LEGNO, "wood", r=0.004, peso=1.8)
# Sullo spigolo si vedono gli strati del compensato.
for y in (-0.033, -0.022, -0.011):
    di_costa = TZ - TD / 2 - 0.0006
    k.lastra([(TX + TL / 2 - 0.01, TH + y - 0.0022, di_costa), (TX - TL / 2 + 0.01, TH + y - 0.0022, di_costa), (TX - TL / 2 + 0.01, TH + y + 0.0022, di_costa), (TX + TL / 2 - 0.01, TH + y + 0.0022, di_costa)], "#8a6c48", "wood")
for sx in (-1, 1):
    for sz in (-1, 1):
        k.scatola((TX + sx * (TL / 2 - 0.06), (TH - 0.044) / 2, TZ + sz * (TD / 2 - 0.06)), (0.06, TH - 0.044, 0.06), NERO, "metal", r=0.006)
    k.scatola((TX + sx * (TL / 2 - 0.06), 0.16, TZ), (0.05, 0.05, TD - 0.16), NERO, "metal", r=0.004)
k.scatola((TX, TH - 0.07, TZ - TD / 2 + 0.05), (TL - 0.18, 0.05, 0.03), NERO, "metal", r=0.004)
luci.scatola((TX, TH - 0.07, TZ - TD / 2 + 0.032), (TL - 0.24, 0.014, 0.006), LIME, r=0)
k.scatola((TX, 0.2, TZ + 0.1), (TL - 0.1, 0.03, TD - 0.36), QUERCIA, "wood", r=0.006, peso=1.1)
k.scatola((TX, 0.006, TZ - 1.0), (2.4, 0.012, 0.85), "#2c3034", "fabric", r=0.004, peso=1.1)
# Segni sulla betulla dietro al banco.
for i in range(14):
    x, y = TX + random.uniform(-1.35, 1.35), random.uniform(0.98, 1.42)
    k.scatola((x, y, Z - 0.0145), (random.uniform(0.02, 0.11), random.uniform(0.003, 0.009), 0.001), ("#a8906a", "#8c8f90")[i % 2], "wood", r=0, rz=random.uniform(-0.6, 0.6))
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
# Raschietto: manico sagomato con i rivetti, ghiera e lama sottile che si allarga.
rq = lambda dx, dz: (TX - 1.0 + dx * math.cos(0.4) + dz * math.sin(0.4), TZ + 0.06 - dx * math.sin(0.4) + dz * math.cos(0.4))
for dz, w, h in ((0.105, 0.046, 0.022), (0.07, 0.038, 0.02), (0.035, 0.044, 0.022)):
    x, z = rq(0, dz)
    k.scatola((x, TH + 0.013, z), (w, h, 0.04), GOMMA, r=0.009, giri=2, ry=0.4, peso=2.2)
for dz in (0.105, 0.045):
    x, z = rq(0, dz)
    k.cilindro((x, TH + 0.025, z), 0.006, 0.006, 0.002, ACCIAIO, "metal", 10, r=0)
x, z = rq(0, 0.008)
k.scatola((x, TH + 0.012, z), (0.032, 0.018, 0.018), "#c8a24a", "metal", r=0.002, ry=0.4)
for i, (dz, w) in enumerate(((-0.012, 0.026), (-0.032, 0.046), (-0.054, 0.062), (-0.078, 0.076))):
    x, z = rq(0, dz)
    k.scatola((x, TH + 0.0065 - i * 0.0008, z), (w, 0.003, 0.025), "#c4c9ce", "metal", r=0, ry=0.4, peso=2.2)
# Tronchese: due bracci incrociati sul perno, manici gommati.
for s in (-1, 1):
    base = (TX - 0.74, TH + 0.012, TZ - 0.06)
    k.tubo([(base[0] + s * 0.004, base[1], base[2] - 0.055), base, (base[0] - s * 0.022, base[1], base[2] + 0.035)], 0.006, "#6d747d", "metal", 8, peso=2)
    k.tubo([(base[0] - s * 0.022, base[1], base[2] + 0.035), (base[0] - s * 0.032, base[1], base[2] + 0.085), (base[0] - s * 0.024, base[1], base[2] + 0.14)], 0.01, GOMMA, "paint", 10, curva=0.03, peso=2)
k.cilindro((TX - 0.74, TH + 0.02, TZ - 0.06), 0.007, 0.007, 0.006, NERO, "metal", 12, r=0)
# Pinzetta.
for s in (-1, 1):
    k.tubo([(TX + 0.7, TH + 0.008, TZ + 0.2), (TX + 0.62, TH + 0.008 + s * 0.002, TZ + 0.2 + s * 0.012), (TX + 0.55, TH + 0.008, TZ + 0.2 + s * 0.003)], 0.0035, "#a9adb2", "metal", 6, curva=0.02)
# Flacone di alcool con il beccuccio.
k.cilindro((TX - 1.3, TH + 0.08, TZ + 0.24), 0.052, 0.052, 0.16, "#e9ecee", "paint", 20, r=0.012)
k.cilindro((TX - 1.3, TH + 0.175, TZ + 0.24), 0.02, 0.03, 0.03, "#e9ecee", "paint", 14, r=0.003)
k.cilindro((TX - 1.3, TH + 0.2, TZ + 0.24), 0.018, 0.018, 0.022, "#c0402f", "paint", 14, r=0.002)
k.tubo([(TX - 1.3, TH + 0.205, TZ + 0.24), (TX - 1.3, TH + 0.25, TZ + 0.23), (TX - 1.25, TH + 0.255, TZ + 0.18)], 0.004, "#c0402f", lati=6, curva=0.02)
k.scatola((TX - 1.3, TH + 0.08, TZ + 0.187), (0.06, 0.07, 0.004), "#2d7fd1", r=0)
# Ventaglio di campioni di filo sul loro anello.
for i, tinta in enumerate((LIME, "#2d7fd1", "#e9e4d8", "#d64545", ARANCIO, "#7b5cd6")):
    a = -0.5 + i * 0.22
    k.scatola((TX - 1.08 + 0.07 * math.sin(a), TH + 0.006 + i * 0.004, TZ - 0.28 - 0.07 * math.cos(a)), (0.035, 0.004, 0.11), tinta, r=0.001, ry=a, peso=1.8)
    k.scatola((TX - 1.08 + 0.1 * math.sin(a), TH + 0.009 + i * 0.004, TZ - 0.28 - 0.1 * math.cos(a)), (0.02, 0.002, 0.02), "#f1efe8", r=0, ry=a)
k.tubo([(TX - 1.08 + 0.018 * math.sin(t / 12 * math.tau), TH + 0.012, TZ - 0.28 + 0.018 * math.cos(t / 12 * math.tau)) for t in range(13)], 0.003, ACCIAIO, "metal", 5)
# Cubo di prova con le lettere incise e barchetta di collaudo.
cx_, cz_ = TX + 0.72, TZ - 0.03
k.scatola((cx_, TH + 0.04, cz_), (0.062, 0.062, 0.062), "#23b3a6", r=0.004, peso=2.2)
for a, b in (((-0.016, 0.018), (0.016, -0.018)), ((0.016, 0.018), (-0.016, -0.018))):
    k.tubo([(cx_ + a[0], TH + 0.072, cz_ + a[1]), (cx_ + b[0], TH + 0.072, cz_ + b[1])], 0.0035, "#126a62", lati=4)
bx_, bz_ = TX + 0.86, TZ + 0.06
k.scatola((bx_, TH + 0.028, bz_), (0.14, 0.036, 0.07), "#d64545", r=0.016, giri=3, peso=2)
k.cilindro((bx_ + 0.075, TH + 0.028, bz_), 0.035, 0.001, 0.035, "#d64545", "paint", 4, r=0, rz=-math.pi / 2)
k.scatola((bx_ - 0.02, TH + 0.062, bz_), (0.06, 0.034, 0.05), "#e9e4d8", r=0.004)
k.scatola((bx_ - 0.02, TH + 0.084, bz_), (0.075, 0.01, 0.062), "#2d7fd1", r=0.002)
k.cilindro((bx_ + 0.005, TH + 0.102, bz_), 0.009, 0.009, 0.028, NERO, lati=10, r=0)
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
MURO = Z - 0.075


def gancetto(x, y):
    k.cilindro((x, y, Z - 0.06), 0.006, 0.006, 0.07, UTENSILE, "metal", 8, r=0, rx=math.pi / 2)


# Tronchese a taglio raso.
x = TX - 1.15
gancetto(x, 2.4)
for s in (-1, 1):
    k.tubo([(x - s * 0.008, 2.43, MURO), (x + s * 0.012, 2.35, MURO), (x + s * 0.045, 2.26, MURO), (x + s * 0.04, 2.13, MURO)], 0.015, GOMMA, "paint", 8, curva=0.04)
    k.scatola((x - s * 0.014, 2.47, MURO), (0.018, 0.08, 0.014), UTENSILE, "metal", r=0.003, rz=s * 0.16)
k.cilindro((x, 2.41, MURO - 0.012), 0.012, 0.012, 0.012, "#5b6169", "metal", 10, r=0, rx=math.pi / 2)
# Pinza a becchi lunghi.
x = TX - 0.7
gancetto(x, 2.33)
for s in (-1, 1):
    k.tubo([(x + s * 0.004, 2.52, MURO), (x + s * 0.01, 2.4, MURO), (x - s * 0.006, 2.34, MURO)], 0.007, UTENSILE, "metal", 6)
    k.tubo([(x - s * 0.006, 2.34, MURO), (x - s * 0.032, 2.25, MURO), (x - s * 0.028, 2.12, MURO)], 0.013, GOMMA, "paint", 8, curva=0.04)
# Cacciavite.
x = TX - 0.25
gancetto(x, 2.38)
k.cilindro((x, 2.44, MURO), 0.021, 0.018, 0.12, GOMMA, "paint", 12, r=0.006)
k.cilindro((x, 2.37, MURO), 0.01, 0.01, 0.025, UTENSILE, "metal", 10, r=0)
k.cilindro((x, 2.23, MURO), 0.005, 0.005, 0.26, UTENSILE, "metal", 8, r=0)
# Chiave a rullino.
x = TX + 0.25
gancetto(x, 2.45)
k.scatola((x, 2.28, MURO), (0.034, 0.28, 0.012), UTENSILE, "metal", r=0.005)
k.scatola((x, 2.13, MURO), (0.042, 0.09, 0.018), GOMMA, "paint", r=0.008)
for dx, h in ((-0.028, 0.08), (0.026, 0.055)):
    k.scatola((x + dx, 2.44 + h / 2 - 0.02, MURO), (0.022, h, 0.012), UTENSILE, "metal", r=0.004)
k.cilindro((x, 2.41, MURO - 0.01), 0.012, 0.012, 0.012, "#5b6169", "metal", 10, r=0, rx=math.pi / 2)
# Spatola larga.
x = TX + 0.72
gancetto(x, 2.46)
k.scatola((x, 2.4, MURO), (0.042, 0.13, 0.024), GOMMA, "paint", r=0.01, giri=2)
k.scatola((x, 2.31, MURO), (0.034, 0.05, 0.012), UTENSILE, "metal", r=0.003)
for i, w in enumerate((0.05, 0.075, 0.095, 0.11)):
    k.scatola((x, 2.275 - i * 0.032, MURO), (w, 0.032, 0.004), UTENSILE, "metal", r=0)
# Calibro.
x = TX + 1.2
gancetto(x, 2.48)
k.scatola((x, 2.27, MURO), (0.032, 0.38, 0.01), UTENSILE, "metal", r=0.002)
for i in range(11):
    k.scatola((x - 0.007, 2.13 + i * 0.027, MURO - 0.0055), (0.012, 0.002, 0.001), GOMMA, r=0)
for y, w in ((2.45, 0.1), (2.27, 0.085)):
    k.scatola((x - w / 2 + 0.01, y, MURO), (w, 0.022, 0.01), UTENSILE, "metal", r=0.002)
k.scatola((x + 0.002, 2.27, MURO - 0.008), (0.06, 0.07, 0.016), GOMMA, "paint", r=0.006)
k.scatola((x + 0.002, 2.28, MURO - 0.017), (0.044, 0.028, 0.002), "#a9c0a0", r=0)

k.scatola((TX, 1.59, Z - 0.13), (2.9, 0.03, 0.24), BETULLA, "wood", r=0.006, peso=1.3)
for i in range(4):
    x, tinta = TX - 1.05 + i * 0.7, ("#7b848e", "#8a939c")[i % 2]
    k.scatola((x, 1.611, Z - 0.13), (0.46, 0.012, 0.18), tinta, r=0.002)
    k.scatola((x, 1.685, Z - 0.046), (0.46, 0.16, 0.012), tinta, r=0.004)
    for sx in (-1, 1):
        k.scatola((x + sx * 0.224, 1.665, Z - 0.13), (0.012, 0.12, 0.18), tinta, r=0.004)
    k.scatola((x, 1.645, Z - 0.214), (0.46, 0.06, 0.012), tinta, r=0.004)
    k.scatola((x, 1.646, Z - 0.222), (0.13, 0.03, 0.004), "#f1efe8", r=0)
    k.scatola((x, 1.646, Z - 0.2245), (0.09, 0.005, 0.002), NERO, r=0)
    for n in range(14):
        px_, pz_ = x - 0.18 + (n % 7) * 0.06, Z - 0.165 + (n // 7) * 0.075
        py_ = 1.645 + 0.012 * ((n * 5 + i) % 3)
        if (n + i) % 3 == 0:
            k.cilindro((px_, py_, pz_), 0.032, 0.032, 0.014, FILI[(n + i * 3) % len(FILI)], lati=8, r=0)
        elif (n + i) % 3 == 1:
            k.cilindro((px_, py_, pz_), 0.022, 0.022, 0.06, FILI[(n * 2 + i) % len(FILI)], lati=8, r=0, rz=0.9 * (n % 2))
        else:
            k.scatola((px_, py_, pz_), (0.04, 0.05, 0.045), FILI[(n * 3 + i) % len(FILI)], r=0, ry=n * 0.7)
for x in (TX - 1.72, TX + 1.72):
    k.scatola((x, 2.05, Z - 0.035), (0.34, 0.34, 0.008), "#2b2f36", "metal", r=0.003, peso=1.4)
    k.scatola((x, 2.05, Z - 0.041), (0.3, 0.3, 0.003), "#b8912f", "concrete", r=0)
    k.scatola((x, 1.86, Z - 0.035), (0.11, 0.05, 0.008), "#2b2f36", "metal", r=0.002)
    for sx in (-0.09, 0.09):
        k.cilindro((x + sx, 2.2, Z - 0.05), 0.012, 0.012, 0.05, ACCIAIO, "metal", 10, r=0, rx=math.pi / 2)

for px_, pz_, cosa in ((-1.35, 4.55, "vaso"), (-3.6, -4.7, "torre")):
    k.scatola((px_, 0.31, pz_), (0.5, 0.62, 0.5), SMALTO, "paint", r=0.012, giri=2, peso=1.1)
    k.scatola((px_, 0.635, pz_), (0.54, 0.03, 0.54), BETULLA, "wood", r=0.006)
    if cosa == "vaso":
        vaso(px_, 0.65, pz_, 0.72, "#e9e4d8", lobi=8, lati=40, passo=0.024)
    else:
        for i in range(12):
            k.scatola((px_, 0.69 + i * 0.062, pz_), (0.3 - i * 0.013, 0.058, 0.3 - i * 0.013), ("#2d7fd1", "#23b3a6")[i % 2], r=0.008, ry=i * 0.17)

# ---------------------------------------------------------------- tracce di vita
# Il cestino con la stampa venuta male, un groviglio di filo.
cx_, cz_ = TX + 1.85, TZ + 0.35
k.cilindro((cx_, 0.2, cz_), 0.15, 0.19, 0.4, "#4d5661", "metal", 16, r=0.004)
k.cilindro((cx_, 0.395, cz_), 0.178, 0.178, 0.004, "#15171a", lati=16, r=0)
for giro in range(3):
    k.tubo([(cx_ + random.uniform(-0.12, 0.12), 0.4 + random.uniform(0, 0.1), cz_ + random.uniform(-0.12, 0.12)) for _ in range(9)], 0.0045, ARANCIO, lati=4, curva=0.03)
# Ritagli di filo per terra, vicino al banco e alle stampanti.
for i in range(18):
    x, z = (TX + random.uniform(-1.4, 1.4), TZ - 0.6 - random.uniform(0, 0.5)) if i % 2 else (BX + 0.55 + random.uniform(0, 0.4), BZ + random.uniform(-2.6, 2.6))
    a = random.uniform(0, math.tau)
    k.tubo([(x, 0.004, z), (x + 0.03 * math.cos(a), 0.004, z + 0.03 * math.sin(a)), (x + 0.045 * math.cos(a + 0.9), 0.004, z + 0.045 * math.sin(a + 0.9))], 0.0028, FILI[i % len(FILI)], lati=3)
# Occhiali di protezione lasciati sul banco.
ox, oz = TX - 0.95, TZ - 0.18
for s in (-1, 1):
    k.scatola((ox + s * 0.038, TH + 0.024, oz), (0.064, 0.042, 0.008), "#9fc4d6", "metal", r=0.012, giri=2, peso=2)
    k.tubo([(ox + s * 0.07, TH + 0.03, oz), (ox + s * 0.076, TH + 0.012, oz + 0.07), (ox + s * 0.06, TH + 0.006, oz + 0.12)], 0.004, GOMMA, lati=5, curva=0.02)
k.tubo([(ox - 0.007, TH + 0.035, oz), (ox + 0.007, TH + 0.035, oz)], 0.005, GOMMA, lati=5)
# Il foglietto sulla grande stampante: «non toccare, sta stampando».
fx, fz = GX - GL / 2 - 0.047, GZ + GL / 2
k.scatola((fx - 0.004, 1.55, fz), (0.004, 0.17, 0.17), "#f2df6b", r=0)
for dy, lungo in ((0.045, 0.13), (0.01, 0.11), (-0.025, 0.12), (-0.055, 0.06)):
    k.scatola((fx - 0.0065, 1.55 + dy, fz), (0.001, 0.009, lungo), "#3a3426", r=0)

# ---------------------------------------------------------------- unione
pezzi = unisci(k, luci, posati)
if MODO == "conta":
    sys.exit()
stanza.cielo((0.86, -0.45, -0.24), 12)

if MODO == "prova":
    fotografa(USCITA, (
        ("porta", (-3.0, 1.9, 4.5), (0.6, 1.2, -1.4), 17), ("banco", (1.2, 1.9, 1.9), (1.8, 1.1, 4.8), 18), ("bobine", (1.9, 1.8, -2.6), (4.0, 1.6, 0.0), 17), ("stampanti", (-0.9, 1.8, 1.0), (-3.8, 1.2, -1.6), 18),
        ("grande", (-1.6, 1.7, 1.6), (0.9, 1.3, -0.9), 20),
        ("alto", (0.2, 4.4, 4.4), (0.2, 0.2, -0.8), 14),
    ))
    sys.exit()

cuoci_stanza(*pezzi, USCITA, LATO, CAMPIONI, vetri={"vetro": stanza.vetri})
