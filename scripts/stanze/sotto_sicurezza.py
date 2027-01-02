"""Sicurezza, al piano di sotto: la bottega di un fabbro diventata sala di controllo. Modella, cuoce la luce, esporta.

blender -b --factory-startup -P sotto_sicurezza.py -- <ridotti> <uscita> [conta|prova|bozza|finale]

Non usa arredi ridotti: tutto è modellato qui, `<ridotti>` resta per avere lo stesso comando delle altre stanze.
`prova` scatta tre viste con le superfici del gioco, le altre cuociono la luce.
"""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import officina  # noqa: E402
from officina import *  # noqa: E402,F403

RIDOTTI, USCITA, MODO = sys.argv[sys.argv.index("--") + 1 :]
USCITA = Path(USCITA)
USCITA.mkdir(parents=True, exist_ok=True)
LATO, CAMPIONI = {"conta": (0, 1), "prova": (0, 32), "bozza": (1024, 48), "finale": (1024, 384)}[MODO]
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
cicli(CAMPIONI)

# Pianta: metri dal centro della stanza. La porta è a est, verso il Nodo; finestre non ce ne sono.
X, Z, ALTO = 4.5, 3.5, 5.05
PORTA, PORTA_ALTA = 2.2, 2.9
VANI = {"nord": [], "sud": [], "ovest": [], "est": [(0.0, PORTA, 0, PORTA_ALTA)]}

NERO, FERRO, FERRO_CHIARO, ACCIAIO = "#1e2022", "#37383a", "#5a5b5c", "#c3c7cb"
NOCE, NOCE_SCURO, ROVERE, CUOIO = "#5b3b28", "#432b1e", "#8a5d3a", "#7a4826"
OTTONE, OTTONE_CHIARO, RAME = "#b48b33", "#d2a94c", "#9a5b3c"
VERDE, VERDE_SCURO, PIETRA, MATTONE = "#2f5a41", "#20402f", "#8d8172", "#734e42"
AMBRA, LUCE_CALDA, LIME, ROSSO = "#ffa62b", "#ffc078", "#8fdc14", "#d8322a"



class Parco(Cantiere):
    """Il dettaglio va in proporzione alla misura: niente smussi e pochi lati dove non si vedono."""

    tutto_minuto = False

    def _unisci(self, bm, *a, **c):
        # Sotto i dieci centimetri la venatura non si legge: un punto solo del foglio, che compresso non pesa.
        minuto = max(max(v.co[i] for v in bm.verts) - min(v.co[i] for v in bm.verts) for i in range(3)) < 0.1
        prima = len(self.grandi.bm.faces), len(self.minuti.bm.faces)
        super()._unisci(bm, *a, **c)
        for raccolta, da in zip((self.grandi, self.minuti), prima):
            raccolta.bm.faces.ensure_lookup_table()
            giri = [giro[raccolta.uv] for f in raccolta.bm.faces[da:] for giro in f.loops]
            if not giri:
                continue
            if minuto or self.nome == "luci":
                for g in giri:
                    g.uv = (0.25, 0.25)
            elif raccolta is self.minuti or self.tutto_minuto:
                # Il foglio si ripete: spostato di un numero intero di volte non cambia nulla.
                for i in (0, 1):
                    zero = math.floor(min(g.uv[i] for g in giri))
                    largo = max(1.0, max(g.uv[i] for g in giri) - zero)
                    for g in giri:
                        g.uv[i] = (g.uv[i] - zero) / largo

    def scatola(self, dove, misure, tinta, tipo="paint", r=0.006, **come):
        super().scatola(dove, misure, tinta, tipo, r=r if sorted(misure)[1] >= 0.14 else 0, **come)

    def cilindro(self, dove, sotto, sopra, altezza, tinta, tipo="paint", lati=20, r=0.003, **come):
        grosso = max(sotto, sopra)
        super().cilindro(dove, sotto, sopra, altezza, tinta, tipo, min(lati, max(6, int(grosso * 55) + 5)), r=r if grosso >= 0.1 else 0, **come)

    def tubo(self, punti, raggio, tinta, tipo="paint", lati=10, **come):
        super().tubo(punti, raggio, tinta, tipo, min(lati, 3 if raggio < 0.02 else 4 if raggio < 0.025 else 6 if raggio < 0.03 else 8), **come)

    def tornio(self, dove, profilo, tinta, tipo="paint", lati=24, **come):
        super().tornio(dove, profilo, tinta, tipo, min(lati, max(8, int(max(r for r, _ in profilo) * 60) + 7)), **come)


k = Parco("sicurezza")
luci = Parco("luci")
stanza = Stanza(k, luci, X, Z, ALTO, VANI)
pezzo = stanza.pezzo


# Tutte le lampade insieme: si alza o si abbassa la penombra da qui.
FORZA = 2.4
# I filetti accesi che fanno solo arredo: più spenti delle cose che si usano.
FILO = "#a8743f"
accendi = luce


def luce(dove, misure, potenza, tinta, verso=(0, -1, 0)):
    return accendi(dove, misure, potenza * FORZA, tinta, verso)


# ---------------------------------------------------------------- attrezzi della stanza
def faccia(punti, verso, tinta, tipo="paint", **come):
    """Poligono piatto che si vede dal lato `verso`."""
    p = [Vector(q) for q in punti]
    if (p[1] - p[0]).cross(p[2] - p[0]).dot(Vector(verso)) < 0:
        punti = punti[::-1]
    k.lastra(punti, tinta, tipo, **come)


def piano(c, x0, x1, z0, z1, y, tinta, tipo="paint", **come):
    """Rettangolo orizzontale rivolto in alto."""
    c.lastra([(x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0)], tinta, tipo, **come)


def anello(dove, profilo, tinta, tipo="metal", lati=24, **come):
    """Profilo chiuso (raggio, quota) girato attorno all'asse: cornici tonde e cerchioni."""
    bm = bmesh.new()
    giri = [[bm.verts.new((r * math.cos(j / lati * math.tau), r * math.sin(j / lati * math.tau), y)) for j in range(lati)] for r, y in profilo]
    for a, b in zip(giri, giri[1:] + giri[:1]):
        for j in range(lati):
            bm.faces.new((a[j], a[(j + 1) % lati], b[(j + 1) % lati], b[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    k._unisci(bm, tinta, tipo, dove, **come)


def borchia(dove, r, tinta=OTTONE, asse="y", peso=1.0):
    """Testa di ribattino: una cupola a sei lati."""
    giro = {"y": {}, "+x": {"rz": -math.pi / 2}, "-x": {"rz": math.pi / 2}, "+z": {"rx": math.pi / 2}, "-z": {"rx": -math.pi / 2}}[asse]
    bm = bmesh.new()
    base = [bm.verts.new((r * math.cos(i * math.tau / 4), r * math.sin(i * math.tau / 4), -r * 0.3)) for i in range(4)]
    cima = bm.verts.new((0, 0, r * 0.5))
    for i in range(4):
        bm.faces.new((base[i], base[(i + 1) % 4], cima))
    k._unisci(bm, tinta, "metal", dove, peso=peso, liscio=False, **giro)


def muro(lato, a, b, giu, su, tinta, tipo, d=0.0, peso=0.85):
    t = stanza.lati[lato][0]
    k.lastra([t(a, giu, d), t(b, giu, d), t(b, su, d), t(a, su, d)], tinta, tipo, peso=peso)


# ---------------------------------------------------------------- pavimento di tavole scure
caso = random.Random(41)
piano(k, -X, X, -Z, Z, -0.004, "#1a120d", "wood", peso=0.25)
LARGA = 0.25
for i in range(int(2 * Z / LARGA)):
    z0, z1 = -Z + i * LARGA + 0.004, -Z + (i + 1) * LARGA - 0.004
    tagli = [-X]
    while tagli[-1] < X - 2.6:
        tagli.append(tagli[-1] + caso.uniform(1.6, 3.2))
    tagli.append(X)
    for a, b in zip(tagli, tagli[1:]):
        piano(k, a + 0.004, b - 0.004, z0, z1, 0, caso.choice(("#5c3d29", "#553826", "#63422c", "#503423")), "wood", peso=1.05)
# Filetto d'ottone incassato: dalla porta al portellone.
TRACCIA = [(4.5, 0.0), (2.3, 0.0), (1.5, -0.85), (-2.5, -0.85), (-3.25, -1.6), (-3.7, -1.6)]
for (xa, za), (xb, zb) in zip(TRACCIA, TRACCIA[1:]):
    lungo = math.hypot(xb - xa, zb - za)
    k.scatola(((xa + xb) / 2, 0.002, (za + zb) / 2), (lungo + 0.03, 0.004, 0.035), OTTONE, "metal", r=0, ry=-math.atan2(zb - za, xb - xa), peso=0.4)
for x, z in TRACCIA[1:-1]:
    k.cilindro((x, 0.004, z), 0.05, 0.05, 0.008, OTTONE_CHIARO, "metal", 12, r=0, peso=0.4)
# Davanti al portellone, la piastra di ferro con le borchie.
k.scatola((-4.05, 0.004, -1.6), (0.9, 0.008, 2.0), "#4a4b4c", "metal", r=0, peso=1)
for dx in (-0.4, 0.4):
    for i in range(4):
        borchia((-4.05 + dx, 0.012, -2.45 + i * 0.56), 0.02, FERRO_CHIARO)

# ---------------------------------------------------------------- pareti: boiserie, corrimano d'ottone, intonaco e mattoni
BOISERIE = 1.35


def bugna(lato, u, y, w, h, spesso, tinta):
    """Pannello in rilievo con lo smusso largo: la faccia e i quattro fianchi inclinati, nient'altro."""
    t, s = stanza.lati[lato][0], 0.022
    fuori = [(u - w / 2, y - h / 2), (u + w / 2, y - h / 2), (u + w / 2, y + h / 2), (u - w / 2, y + h / 2)]
    dentro = [(a + (s if a < u else -s), b + (s if b < y else -s)) for a, b in fuori]
    k.lastra([t(a, b, spesso) for a, b in dentro], tinta, "wood")
    for i in range(4):
        j = (i + 1) % 4
        k.lastra([t(*fuori[i], 0.0), t(*fuori[j], 0.0), t(*dentro[j], spesso), t(*dentro[i], spesso)], tinta, "wood")


def boiserie(lato, a, b):
    largo = b - a
    muro(lato, a, b, 0, BOISERIE, NOCE_SCURO, "wood")
    pezzo(lato, (a + b) / 2, 0.08, 0.018, (largo, 0.16, 0.036), "#2c1d14", "wood", r=0.006)
    pezzo(lato, (a + b) / 2, BOISERIE, 0.03, (largo, 0.075, 0.06), NOCE, "wood", r=0.01)
    pezzo(lato, (a + b) / 2, BOISERIE - 0.075, 0.05, (largo, 0.022, 0.022), OTTONE, "metal", r=0)
    n = max(1, round(largo / 0.72))
    for i in range(n):
        u = a + largo * (i + 0.5) / n
        bugna(lato, u, 0.7, largo / n - 0.16, 0.86, 0.028, NOCE)


SOPRA = {"nord": (MATTONE, "brick"), "sud": (VERDE, "plaster"), "ovest": (VERDE, "plaster"), "est": (VERDE, "plaster")}
VUOTO = (0.48, 2.72, 2.24)  # il quadro di pietra del portellone, sulla parete ovest (u cresce verso nord)
for lato, (tinta, tipo) in SOPRA.items():
    meta = stanza.lati[lato][1]
    if lato == "est":
        for a, b in ((-meta, -PORTA / 2), (PORTA / 2, meta)):
            boiserie(lato, a, b)
            muro(lato, a, b, BOISERIE, ALTO, tinta, tipo)
        muro(lato, -PORTA / 2, PORTA / 2, PORTA_ALTA, ALTO, tinta, tipo)
    elif lato == "ovest":
        for a, b in ((-meta, VUOTO[0]), (VUOTO[1], meta)):
            boiserie(lato, a, b)
            muro(lato, a, b, BOISERIE, ALTO, tinta, tipo)
        muro(lato, VUOTO[0], VUOTO[1], VUOTO[2], ALTO, tinta, tipo)
    else:
        boiserie(lato, -meta, meta)
        muro(lato, -meta, meta, BOISERIE, ALTO, tinta, tipo)

# ---------------------------------------------------------------- soffitto a voltine di mattoni fra travi di ferro
IMPOSTA, FRECCIA = 4.5, 0.46
TRAVI = [-Z, -Z / 2, 0.0, Z / 2, Z]
for za, zb in zip(TRAVI, TRAVI[1:]):
    arco = [(za + (zb - za) * i / 7, IMPOSTA + FRECCIA * math.sin(math.pi * i / 7)) for i in range(8)]
    for (z0, y0), (z1, y1) in zip(arco, arco[1:]):
        k.lastra([(-X, y0, z0), (X, y0, z0), (X, y1, z1), (-X, y1, z1)], "#855d4e", "brick", peso=0.45)
for z in TRAVI[1:-1]:
    for y, h, b in ((IMPOSTA + 0.04, 0.035, 0.2), (IMPOSTA - 0.09, 0.24, 0.035), (IMPOSTA - 0.22, 0.035, 0.22)):
        k.scatola((0, y, z), (2 * X, h, b), FERRO, "metal", r=0, peso=0.45)
    for i in range(5):
        for s in (-1, 1):
            borchia((-4.1 + i * 2.05, IMPOSTA - 0.09, z + s * 0.022), 0.022, FERRO_CHIARO, "+z" if s > 0 else "-z", 0.4)
for s in (-1, 1):
    k.scatola((0, IMPOSTA - 0.09, s * (Z - 0.06)), (2 * X, 0.26, 0.12), FERRO, "metal", r=0, peso=0.45)

# ---------------------------------------------------------------- porta: stipiti di ferro, arco di mattoni, anta scorrevole
for s in (-1, 1):
    pezzo("est", s * (PORTA / 2 + 0.08), PORTA_ALTA / 2, -0.1, (0.16, PORTA_ALTA, 0.44), FERRO, "metal", r=0.012)
    for i in range(6):
        borchia(stanza.lati["est"][0](s * (PORTA / 2 + 0.08), 0.25 + i * 0.5, 0.125), 0.024, OTTONE, "-x")
    for d in (0.124, -0.324):
        pezzo("est", s * (PORTA / 2 + 0.005), PORTA_ALTA / 2, d, (0.022, PORTA_ALTA - 0.12, 0.01), AMBRA, dove=luci, r=0)
pezzo("est", 0, PORTA_ALTA + 0.08, -0.1, (PORTA + 0.32, 0.16, 0.44), FERRO, "metal", r=0.012)
pezzo("est", 0, PORTA_ALTA - 0.012, -0.1, (PORTA - 0.1, 0.012, 0.06), AMBRA, dove=luci, r=0)
pezzo("est", 0, 0.005, -0.1, (PORTA, 0.01, 0.46), "#6a6256", "metal", r=0)
# Arco ribassato: conci contigui, a filo del muro, che poggiano sull'architrave.
RAGGIO, CENTRO = 1.99, 1.56
APERTO = math.acos((PORTA / 2 + 0.16) / RAGGIO)
for i in range(13):
    a0, a1 = (APERTO + (math.pi - 2 * APERTO) * (i + q) / 13 for q in (0.02, 0.98))
    concio = [(r * math.cos(a), CENTRO + r * math.sin(a)) for r, a in ((RAGGIO, a0), (RAGGIO + 0.27, a0), (RAGGIO + 0.27, a1), (RAGGIO, a1))]
    k.prisma(concio, 0.05, ("#84594c", "#70493e")[i % 2], "brick", (X - 0.025, 0, 0), r=0, peso=0.7)
# Il binario e l'anta di tavole ferrate, fatta scorrere da parte.
pezzo("est", 0.75, 3.06, 0.14, (4.0, 0.05, 0.03), NERO, r=0)
for i in range(7):
    pezzo("est", 1.39 + i * 0.19, 1.49, 0.1, (0.184, 2.94, 0.05), (ROVERE, "#7c5233")[i % 2], "wood", r=0.006)
for y in (0.35, 1.5, 2.65):
    pezzo("est", 1.96, y, 0.132, (1.33, 0.11, 0.012), FERRO, r=0)
    for i in range(7):
        borchia(stanza.lati["est"][0](1.39 + i * 0.19, y, 0.142), 0.02, FERRO_CHIARO, "-x")
for u in (1.55, 2.4):
    k.cilindro(stanza.lati["est"][0](u, 3.09, 0.14), 0.07, 0.07, 0.03, NERO, "metal", 14, r=0, rz=math.pi / 2)
    pezzo("est", u, 3.0, 0.14, (0.04, 0.14, 0.012), FERRO, r=0)
k.tubo([stanza.lati["est"][0](1.45, y, d) for y, d in ((1.25, 0.125), (1.25, 0.18), (1.65, 0.18), (1.65, 0.125))], 0.016, OTTONE, "metal", 8, curva=0.02)

# ---------------------------------------------------------------- portellone tondo e nicchia delle chiavi (0,8 x 2, a ovest)
CZ, CY = -1.6, 1.12
R_VANO, R_CORNICE = 0.83, 0.95
N = 32
cerchio, quadro = [], []
for i in range(N):
    a = i / N * math.tau
    c, s = math.cos(a), math.sin(a)
    cerchio.append((CZ + R_VANO * c, CY + R_VANO * s))
    q = 1.12 / max(abs(c), abs(s))
    quadro.append((CZ + q * c, CY + q * s))
FONDO = -X - 0.72
for i in range(N):
    j = (i + 1) % N
    (z0, y0), (z1, y1), (Z0, Y0), (Z1, Y1) = cerchio[i], cerchio[j], quadro[i], quadro[j]
    faccia([(-X, Y0, Z0), (-X, Y1, Z1), (-X, y1, z1), (-X, y0, z0)], (1, 0, 0), PIETRA, "stone")
    # Il tubo della nicchia e il suo fondo foderato di verde.
    faccia([(-X, y0, z0), (-X, y1, z1), (FONDO, y1, z1), (FONDO, y0, z0)], (0, CY - (y0 + y1) / 2, CZ - (z0 + z1) / 2), FERRO, "metal")
    faccia([(FONDO, y0, z0), (FONDO, y1, z1), (FONDO, CY, CZ)], (1, 0, 0), VERDE_SCURO, "fabric")
# Conci di pietra lungo il bordo del quadro.
for i in range(7):
    y = 0.16 + i * 0.32
    for s in (-1, 1):
        k.scatola((-X + 0.02, y, CZ + s * (1.06 if i % 2 else 1.02)), (0.04, 0.3, 0.14 if i % 2 else 0.22), "#9a8d7c", "stone", r=0)
for i in range(6):
    k.scatola((-X + 0.025, 2.28, CZ - 0.94 + i * 0.376), (0.05, 0.2, 0.36), "#9a8d7c", "stone", r=0.012)
anello((-X, CY, CZ), [(R_VANO - 0.02, -0.02), (R_VANO - 0.02, 0.1), (R_VANO + 0.02, 0.14), (R_CORNICE - 0.035, 0.14), (R_CORNICE, 0.1), (R_CORNICE, -0.02)], "#55575a", lati=32, rz=-math.pi / 2)
anello((-X + 0.14, CY, CZ), [(0.858, -0.004), (0.862, 0.014), (0.888, 0.014), (0.892, -0.004)], OTTONE, rz=-math.pi / 2)
for i in range(16):
    a = (i + 0.5) / 16 * math.tau
    borchia((-X + 0.155, CY + 0.922 * math.sin(a), CZ + 0.922 * math.cos(a)), 0.024, ACCIAIO, "+x")
# L'architrave di ferro, ribattuta, sopra il quadro di pietra.
k.scatola((-X + 0.05, 2.47, CZ), (0.1, 0.17, 2.3), FERRO, "metal", r=0)
for i in range(8):
    borchia((-X + 0.105, 2.47, CZ - 1.02 + i * 0.29), 0.03, OTTONE, "+x")
# Dentro la nicchia: due mensole e tre file di chiavi.


def chiave(x, y, z, tinta, grande=1.0, verso=1):
    anello_ = [(x, y + 0.022 * grande * math.sin(i / 5 * math.tau), z + 0.022 * grande * math.cos(i / 5 * math.tau)) for i in range(6)]
    k.tubo(anello_, 0.005 * grande, tinta, "metal", 3)
    # Gambo e dente sono piatti: di una chiave appesa si vede solo la faccia.
    for dz, dy, largo, alto in ((0, -0.065, 0.012, 0.09), (0.016, -0.095, 0.022, 0.028)):
        a, b, giu, su = (dz - largo / 2) * grande, (dz + largo / 2) * grande, (dy - alto / 2) * grande, (dy + alto / 2) * grande
        faccia([(x, y + giu, z + a), (x, y + giu, z + b), (x, y + su, z + b), (x, y + su, z + a)], (verso, 0, 0), tinta, "metal")


for fila, y in enumerate((1.62, 1.3, 0.98)):
    k.scatola((FONDO + 0.012, y + 0.04, CZ), (0.024, 0.04, 1.22), NOCE, "wood", r=0)
    for i in range(7):
        if (fila, i) not in ((1, 4), (2, 1)):
            chiave(FONDO + 0.045, y, CZ - 0.48 + i * 0.16, (OTTONE_CHIARO, ACCIAIO, RAME)[(i + fila * 2) % 3], caso.uniform(1.3, 1.7))
for y, mezzo in ((0.62, 0.66), (1.84, 0.4)):
    k.scatola((-X - 0.44, y, CZ), (0.52, 0.035, mezzo * 2), NOCE, "wood", r=0.006)
for i, (dz, w, h, tinta) in enumerate(((-0.4, 0.26, 0.2, VERDE), (-0.05, 0.32, 0.13, FERRO_CHIARO), (0.36, 0.22, 0.24, CUOIO))):
    k.scatola((-X - 0.36, 0.64 + h / 2, CZ + dz), (0.3, h, w), tinta, "metal" if i < 2 else "fabric", r=0.014)
    k.scatola((-X - 0.205, 0.64 + h * 0.55, CZ + dz), (0.012, 0.035, 0.06), OTTONE_CHIARO, "metal", r=0)
luci.scatola((-X - 0.22, CY + 0.76, CZ), (0.06, 0.012, 0.5), LUCE_CALDA, r=0)
luce((-X - 0.2, CY + 0.72, CZ), (0.2, 0.9), 22, "#ffc47e", (-0.35, -1, 0))

# L'anta, girata sul perno verticale: metà vano è aperto.
GIRO = math.radians(-48)
NORMALE = Vector((math.cos(GIRO), 0, math.sin(GIRO)))
LATERALE = Vector((math.sin(GIRO), 0, -math.cos(GIRO)))
PERNO = Vector((-X + 0.07, CY, CZ))


def sull_anta(a, b, c):
    """a: di lato (positivo verso la stanza), b: in alto, c: in fuori dalla faccia."""
    return tuple(PERNO + LATERALE * a + Vector((0, b, 0)) + NORMALE * c)


asse_anta = {"rz": -math.pi / 2, "ry": -GIRO}
k.tornio(tuple(PERNO), [
    (0.74, -0.08), (0.79, -0.075), (0.81, -0.055), (0.81, 0.05), (0.79, 0.07), (0.69, 0.07), (0.68, 0.05), (0.52, 0.05),
    (0.51, 0.066), (0.46, 0.066), (0.45, 0.048), (0.12, 0.048),
], "#686b6f", "metal", 24, **asse_anta)
anello(sull_anta(0, 0, 0.066), [(0.71, -0.004), (0.715, 0.014), (0.765, 0.014), (0.77, -0.004)], OTTONE, **asse_anta)
for i in range(12):
    a = i / 12 * math.tau
    borchia(sull_anta(0.61 * math.cos(a), 0.61 * math.sin(a), 0.06), 0.022, ACCIAIO, "+x")
# I perni lucidi, tutto attorno al bordo.
for i in range(8):
    a = (i + 0.5) / 8 * math.tau
    c, s = math.cos(a), math.sin(a)
    for da, fino, r in ((0.78, 0.835, 0.05), (0.82, 0.868, 0.034)):
        k.tubo([sull_anta(da * c, da * s, -0.005), sull_anta(fino * c, fino * s, -0.005)], r, ACCIAIO if r < 0.04 else FERRO_CHIARO, "metal", 10)
# Volante a cinque razze, mozzo e disco della combinazione.
k.tubo([sull_anta(0.3 * math.cos(i / 20 * math.tau), 0.3 * math.sin(i / 20 * math.tau), 0.17) for i in range(21)], 0.022, OTTONE_CHIARO, "metal", 6)
for i in range(5):
    a = i / 5 * math.tau + math.pi / 2
    k.tubo([sull_anta(0, 0, 0.13), sull_anta(0.3 * math.cos(a), 0.3 * math.sin(a), 0.17)], 0.016, OTTONE, "metal", 8)
    k.tubo([sull_anta(0.31 * math.cos(a), 0.31 * math.sin(a), 0.17), sull_anta(0.39 * math.cos(a), 0.39 * math.sin(a), 0.17)], 0.024, ACCIAIO, "metal", 8)
k.tornio(sull_anta(0, 0, 0.04), [(0.11, 0), (0.11, 0.05), (0.06, 0.07), (0.055, 0.14), (0.04, 0.155)], OTTONE, "metal", 20, **asse_anta)
k.tornio(sull_anta(0, -0.52, 0.05), [(0.11, 0), (0.11, 0.022), (0.075, 0.03), (0.07, 0.065), (0.055, 0.072)], ACCIAIO, "metal", 24, **asse_anta)
for i in range(12):
    a = i / 12 * math.tau
    k.tubo([sull_anta(0.084 * math.cos(a), -0.52 + 0.084 * math.sin(a), 0.082), sull_anta(0.103 * math.cos(a), -0.52 + 0.103 * math.sin(a), 0.078)], 0.005, NERO, "paint", 3)
# Perno e staffe.
for s in (-1, 1):
    k.cilindro(sull_anta(0, s * 0.84, 0), 0.045, 0.045, 0.09, ACCIAIO, "metal", 14, r=0.004)
    k.scatola((-X + 0.07, CY + s * 0.885, CZ), (0.17, 0.06, 0.18), FERRO, "metal", r=0.012)

# ---------------------------------------------------------------- banco delle serrature (3 x 0,8, a nord)
BX, BZ, BH = -0.6, -2.95, 0.93
for i in range(4):
    k.scatola((BX, BH - 0.045, BZ - 0.3 + i * 0.2), (3.0, 0.09, 0.197), (ROVERE, "#7e5434")[i % 2], "wood", r=0.006, peso=1.7)
for s in (-1, 1):
    k.scatola((BX + s * 1.47, BH - 0.045, BZ), (0.06, 0.1, 0.8), FERRO, "metal", r=0.008)
    for i in range(3):
        borchia((BX + s * 1.502, BH - 0.045, BZ - 0.28 + i * 0.28), 0.018, OTTONE, "+x" if s > 0 else "-x")
    # Gambe di ferro battuto con la mensola a ricciolo.
    for dz in (-0.31, 0.31):
        k.scatola((BX + s * 1.34, 0.42, BZ + dz), (0.07, 0.84, 0.07), FERRO, "metal", r=0.01)
        k.scatola((BX + s * 1.34, 0.012, BZ + dz), (0.13, 0.024, 0.13), NERO, "metal", r=0)
    ricciolo = [(BX + s * x, y, BZ + 0.31) for x, y in ((1.34, 0.46), (1.26, 0.62), (1.12, 0.75), (0.98, 0.79), (0.92, 0.75), (0.95, 0.69), (1.01, 0.71))]
    k.tubo(ricciolo, 0.016, FERRO, "metal", 6)
k.scatola((BX, 0.24, BZ), (2.7, 0.045, 0.6), NOCE, "wood", r=0.006)
# Cassettiera a sinistra, con le maniglie a conchiglia.
k.scatola((BX - 0.92, 0.66, BZ), (0.7, 0.36, 0.66), NOCE_SCURO, "wood", r=0.01)
for y in (0.575, 0.75):
    k.scatola((BX - 0.92, y, BZ + 0.338), (0.64, 0.15, 0.02), NOCE, "wood", r=0.006)
    k.scatola((BX - 0.92, y + 0.01, BZ + 0.358), (0.16, 0.035, 0.022), OTTONE, "metal", r=0.008)
# Incudine sul ceppo, sotto il banco.
k.cilindro((BX + 0.75, 0.22, BZ + 0.02), 0.2, 0.17, 0.4, "#5a3d28", "bark", 14, r=0.012)
k.scatola((BX + 0.75, 0.48, BZ + 0.02), (0.2, 0.12, 0.13), FERRO, "metal", r=0.02)
k.scatola((BX + 0.75, 0.59, BZ + 0.02), (0.34, 0.1, 0.16), FERRO_CHIARO, "metal", r=0.018)
k.cilindro((BX + 1.0, 0.6, BZ + 0.02), 0.055, 0.006, 0.17, FERRO_CHIARO, "metal", 10, r=0, rz=-math.pi / 2)
# Cassette di ferro sul ripiano.
for i, tinta in enumerate((VERDE, FERRO_CHIARO)):
    k.scatola((BX - 0.35 + i * 0.44, 0.355, BZ + 0.02), (0.38, 0.18, 0.3), tinta, "metal", r=0.016)
    k.scatola((BX - 0.35 + i * 0.44, 0.39, BZ + 0.18), (0.12, 0.03, 0.02), OTTONE, "metal", r=0)

# Morsa all'angolo destro.
mx = BX + 1.18
k.scatola((mx, BH + 0.02, BZ + 0.18), (0.18, 0.04, 0.2), "#3d4f49", "metal", r=0.008)
k.cilindro((mx, BH + 0.08, BZ + 0.18), 0.065, 0.05, 0.09, "#3d4f49", "metal", 14, r=0.006)
for dz in (0.22, 0.31):
    k.scatola((mx, BH + 0.16, BZ + dz), (0.2, 0.09, 0.055), "#3d4f49", "metal", r=0.012)
    k.scatola((mx, BH + 0.215, BZ + dz), (0.17, 0.025, 0.04), ACCIAIO, "metal", r=0)
k.cilindro((mx, BH + 0.13, BZ + 0.37), 0.022, 0.022, 0.09, ACCIAIO, "metal", 10, r=0, rx=math.pi / 2)
k.tubo([(mx - 0.11, BH + 0.13, BZ + 0.4), (mx + 0.11, BH + 0.13, BZ + 0.4)], 0.009, ACCIAIO, "metal", 6)

# Tre serrature in mostra sui loro zoccoli: a cilindro aperta, lucchetto gigante, serratura a leve.
for x in (BX - 0.95, BX - 0.25, BX + 0.45):
    k.scatola((x, BH + 0.03, BZ - 0.12), (0.44, 0.06, 0.26), NOCE_SCURO, "wood", r=0.012, peso=1.8)
    k.scatola((x, BH + 0.035, BZ + 0.014), (0.13, 0.028, 0.008), OTTONE_CHIARO, "metal", r=0)
x = BX - 0.95
for s in (-1, 1):
    k.scatola((x + s * 0.12, BH + 0.09, BZ - 0.12), (0.03, 0.08, 0.1), FERRO, "metal", r=0.004)
k.cilindro((x, BH + 0.16, BZ - 0.12), 0.075, 0.075, 0.34, OTTONE, "metal", 20, r=0.006, rz=math.pi / 2)
k.cilindro((x - 0.176, BH + 0.16, BZ - 0.12), 0.05, 0.05, 0.016, ACCIAIO, "metal", 18, r=0, rz=math.pi / 2)
k.scatola((x - 0.187, BH + 0.16, BZ - 0.12), (0.006, 0.05, 0.012), NERO, r=0)
k.scatola((x + 0.015, BH + 0.25, BZ - 0.12), (0.27, 0.05, 0.035), OTTONE_CHIARO, "metal", r=0.006)
for i, h in enumerate((0.065, 0.04, 0.08, 0.05, 0.07)):
    px = x - 0.08 + i * 0.048
    k.cilindro((px, BH + 0.275 + h / 2, BZ - 0.12), 0.012, 0.012, h, ACCIAIO, "metal", 8, r=0)
    k.cilindro((px, BH + 0.282 + h, BZ - 0.12), 0.016, 0.016, 0.014, ROSSO if i == 2 else OTTONE_CHIARO, "metal", 8, r=0)
chiave_x = x - 0.235
k.tubo([(chiave_x, BH + 0.16, BZ - 0.12), (chiave_x - 0.07, BH + 0.16, BZ - 0.12)], 0.01, ACCIAIO, "metal", 6)
x = BX - 0.25
k.scatola((x, BH + 0.17, BZ - 0.12), (0.26, 0.22, 0.09), OTTONE, "metal", r=0.035, giri=2)
k.tubo([(x - 0.08, BH + 0.27, BZ - 0.12), (x - 0.08, BH + 0.39, BZ - 0.12), (x + 0.08, BH + 0.39, BZ - 0.12), (x + 0.08, BH + 0.31, BZ - 0.12)], 0.022, ACCIAIO, "metal", 10, curva=0.06)
k.cilindro((x, BH + 0.17, BZ - 0.07), 0.028, 0.028, 0.012, NERO, "metal", 14, r=0, rx=math.pi / 2)
k.scatola((x, BH + 0.14, BZ - 0.067), (0.014, 0.05, 0.006), NERO, r=0)
x = BX + 0.45
k.scatola((x, BH + 0.17, BZ - 0.16), (0.34, 0.22, 0.03), FERRO_CHIARO, "metal", r=0.008)
for i in range(4):
    k.scatola((x - 0.09 + i * 0.05, BH + 0.17 + (i % 2) * 0.025, BZ - 0.135), (0.035, 0.13, 0.012), (OTTONE, OTTONE_CHIARO)[i % 2], "metal", r=0)
k.scatola((x + 0.14, BH + 0.16, BZ - 0.13), (0.14, 0.045, 0.022), ACCIAIO, "metal", r=0.006)
for dx in (-0.15, 0.15):
    for dy in (0.085, 0.255):
        borchia((x + dx, BH + dy, BZ - 0.14), 0.012, ACCIAIO, "+z")
# Disordine da lavoro: chiavi stese, lime, grimaldelli sul panno, tazza, schizzo.
k.scatola((BX - 0.62, BH + 0.003, BZ + 0.2), (0.46, 0.006, 0.26), CUOIO, "fabric", r=0, ry=0.08, peso=1.6)
for i in range(7):
    k.scatola((BX - 0.8 + i * 0.055, BH + 0.011, BZ + 0.2), (0.009, 0.006, 0.17), ACCIAIO, "metal", r=0, ry=0.08 + caso.uniform(-0.05, 0.05))
    k.scatola((BX - 0.79 + i * 0.055, BH + 0.011, BZ + 0.11), (0.026, 0.008, 0.03), ACCIAIO, "metal", r=0, ry=0.08)
for i in range(6):
    x, z, a = BX + 0.12 + i * 0.075 + caso.uniform(-0.02, 0.02), BZ + 0.24 + caso.uniform(-0.06, 0.05), caso.uniform(-1.2, 1.2)
    tinta = (OTTONE_CHIARO, ACCIAIO, RAME)[i % 3]
    k.tubo([(x + 0.018 * math.cos(j / 5 * math.tau), BH + 0.008, z + 0.018 * math.sin(j / 5 * math.tau)) for j in range(6)], 0.0045, tinta, "metal", 3)
    k.scatola((x + 0.05 * math.sin(a), BH + 0.008, z + 0.05 * math.cos(a)), (0.01, 0.007, 0.075), tinta, "metal", r=0, ry=a)
cacciavite(k, (BX + 0.75, BH, BZ + 0.25), ry=1.1, tinta=OTTONE)
appunti(k, (BX - 1.2, BH, BZ + 0.17), ry=-0.25)
k.tornio((BX + 0.8, BH, BZ - 0.12), [(0.04, 0), (0.048, 0.004), (0.05, 0.1), (0.043, 0.1), (0.04, 0.02)], VERDE, "paint", 14)
k.tubo([(BX + 0.848, BH + 0.08, BZ - 0.12), (BX + 0.882, BH + 0.065, BZ - 0.12), (BX + 0.848, BH + 0.03, BZ - 0.12)], 0.009, VERDE, "paint", 6, curva=0.02)
k.cilindro((BX - 1.36, BH + 0.02, BZ - 0.24), 0.08, 0.07, 0.04, OTTONE, "metal", 12, r=0)
k.tubo([(BX - 1.36, BH + 0.03, BZ - 0.24), (BX - 1.36, BH + 0.42, BZ - 0.26), (BX - 1.12, BH + 0.52, BZ - 0.12)], 0.014, OTTONE, "metal", curva=0.09)
k.tornio((BX - 1.08, BH + 0.4, BZ - 0.1), [(0.025, 0.14), (0.055, 0.11), (0.11, 0.0), (0.095, 0.0), (0.04, 0.085)], VERDE, "metal", 16)
luci.cilindro((BX - 1.08, BH + 0.43, BZ - 0.1), 0.035, 0.035, 0.02, "#ffd49a", lati=10, r=0)
luce((BX - 1.08, BH + 0.39, BZ - 0.1), (0.14, 0.14), 14, "#ffc886")

# ---------------------------------------------------------------- la cappa della vecchia forgia e, sotto, gli schermi
sotto = [(BX - 1.5, 2.34, -Z), (BX - 1.5, 2.34, -Z + 0.72), (BX + 1.5, 2.34, -Z + 0.72), (BX + 1.5, 2.34, -Z)]
sopra = [(BX - 0.55, 3.45, -Z), (BX - 0.55, 3.45, -Z + 0.34), (BX + 0.55, 3.45, -Z + 0.34), (BX + 0.55, 3.45, -Z)]
for i, verso in enumerate(((-1, 0.5, 0), (0, 0.4, 1), (1, 0.5, 0))):
    faccia([sotto[i], sotto[i + 1], sopra[i + 1], sopra[i]], verso, RAME, "metal")
faccia(sotto, (0, -1, 0), "#241a15", "metal")
k.scatola((BX, 2.34, -Z + 0.735), (3.06, 0.1, 0.04), OTTONE, "metal", r=0.008)
for s in (-1, 1):
    k.scatola((BX + s * 1.515, 2.34, -Z + 0.36), (0.04, 0.1, 0.74), OTTONE, "metal", r=0.008)
    k.tubo([sotto[1 if s < 0 else 2], sopra[1 if s < 0 else 2]], 0.018, OTTONE, "metal", 6)
for i in range(7):
    borchia((BX - 1.38 + i * 0.46, 2.34, -Z + 0.76), 0.02, FERRO, "+z")
k.scatola((BX, 4.0, -Z + 0.17), (1.04, 1.1, 0.34), "#7d4a33", "metal", r=0.012, peso=0.7)
for y in (3.48, 4.12):
    k.scatola((BX, y, -Z + 0.18), (1.1, 0.07, 0.37), FERRO, "metal", r=0.008)
luci.scatola((BX, 2.29, -Z + 0.6), (2.5, 0.012, 0.04), FILO, r=0)
luce((BX, 2.27, -Z + 0.58), (2.6, 0.08), 50, "#ffc27e", (0, -1, -0.12))


def schermo(x, y, w, h, giro, seme):
    """Monitor in cornice d'ottone: fondo verde spento e una rete disegnata di luce."""
    g = random.Random(seme)
    co, si = math.cos(giro), math.sin(giro)
    q = lambda a, b, c: (x + a * co + c * si, y + b, -Z + 0.14 - a * si + c * co)
    k.scatola(q(0, 0, 0), (w + 0.07, h + 0.07, 0.07), OTTONE, "metal", r=0.016, ry=giro)
    k.scatola(q(0, 0, 0.036), (w, h, 0.006), "#0d231b", "paint", r=0, ry=giro, peso=1.6)
    k.tubo([q(0, -0.05, -0.02), q(0, 0, -0.14)], 0.02, FERRO, "metal", 6)
    nodi = [(g.uniform(-w * 0.4, w * 0.4), g.uniform(-h * 0.18, h * 0.34)) for _ in range(6)]
    for (a0, b0), (a1, b1) in zip(nodi, nodi[1:]):
        dx, dy = a1 - a0, b1 - b0
        d = math.hypot(dx, dy) or 1
        nx, ny = -dy / d * 0.004, dx / d * 0.004
        angoli = [q(a0 - nx, b0 - ny, 0.0405), q(a1 - nx, b1 - ny, 0.0405), q(a1 + nx, b1 + ny, 0.0405), q(a0 + nx, b0 + ny, 0.0405)]
        luci.lastra(angoli, "#2f6e3c", "paint")
    for i, (a, b) in enumerate(nodi):
        luci.scatola(q(a, b, 0.042), (0.03, 0.03, 0.003), AMBRA if i == 2 else LIME, r=0, ry=giro)
    for i in range(3):
        lungo = g.uniform(0.2, 0.6) * w
        luci.scatola(q(-w * 0.44 + lungo / 2, -h * 0.28 - i * h * 0.075, 0.041), (lungo, 0.008, 0.002), "#2f6e3c", r=0, ry=giro)


schermo(BX, 1.78, 0.9, 0.55, 0.0, 3)
schermo(BX - 0.9, 1.75, 0.66, 0.46, 0.2, 5)
schermo(BX + 0.9, 1.75, 0.66, 0.46, -0.2, 8)
luce((BX, 1.75, -Z + 0.25), (2.4, 0.5), 3, "#7fd8a0", (0, -0.2, 1))

# Attrezzi da fabbro appesi alla rastrelliera, a destra della cappa.
k.scatola((2.25, 2.35, -Z + 0.04), (1.8, 0.07, 0.05), NOCE, "wood", r=0.01)
for i in range(7):
    x = 1.52 + i * 0.245
    k.cilindro((x, 2.35, -Z + 0.085), 0.012, 0.012, 0.06, OTTONE, "metal", 8, r=0, rx=math.pi / 2)
    z = -Z + 0.095
    if i % 3 == 0:  # martello
        k.scatola((x, 2.08, z), (0.035, 0.46, 0.03), ROVERE, "wood", r=0.008)
        k.scatola((x, 1.84, z), (0.17, 0.08, 0.07), FERRO_CHIARO, "metal", r=0.012)
    elif i % 3 == 1:  # tenaglie
        for s in (-1, 1):
            k.tubo([(x + s * 0.02, 2.33, z), (x + s * 0.055, 1.98, z), (x, 1.76, z), (x - s * 0.035, 1.66, z), (x - s * 0.012, 1.58, z)], 0.011, FERRO_CHIARO, "metal", 4)
        borchia((x, 1.76, z + 0.012), 0.022, OTTONE, "+z")
    else:  # ferro di cavallo
        k.tubo([(x + 0.085 * math.cos(a), 2.16 + 0.1 * math.sin(a), z) for a in (math.pi * (-0.3 + 1.6 * j / 10) for j in range(11))], 0.018, FERRO, "metal", 6)
# Orologio da officina.
k.cilindro((2.3, 2.95, -Z + 0.035), 0.24, 0.24, 0.07, OTTONE, "metal", 28, r=0.012, rx=math.pi / 2)
k.cilindro((2.3, 2.95, -Z + 0.075), 0.2, 0.2, 0.012, "#d9cdb0", "paint", 28, r=0, rx=math.pi / 2)
for i in range(4):
    a = i / 4 * math.tau
    k.scatola((2.3 + 0.165 * math.sin(a), 2.95 + 0.165 * math.cos(a), -Z + 0.083), (0.01, 0.032, 0.002), NERO, r=0, rz=a)
k.scatola((2.3, 3.0, -Z + 0.086), (0.012, 0.11, 0.003), NERO, r=0)
k.scatola((2.36, 2.94, -Z + 0.088), (0.14, 0.01, 0.003), NERO, r=0, rz=0.35)
# Mensola con vasi e scatole di chiavi grezze, a sinistra della cappa.
for y in (1.85, 2.42):
    k.scatola((-3.15, y, -Z + 0.14), (1.5, 0.04, 0.26), NOCE, "wood", r=0.008)
    for x in (-3.8, -2.5):
        k.tubo([(x, y - 0.02, -Z + 0.22), (x, y - 0.2, -Z + 0.03)], 0.012, FERRO, "metal", 5)
    x = -3.82
    while x < -2.55:
        w, h = caso.uniform(0.13, 0.26), caso.uniform(0.12, 0.3)
        if caso.random() < 0.5:
            k.scatola((x + w / 2, y + 0.02 + h / 2, -Z + 0.14), (w, h, 0.19), caso.choice((VERDE, CUOIO, FERRO_CHIARO, NOCE_SCURO)), "metal", r=0.012)
            k.scatola((x + w / 2, y + 0.02 + h / 2, -Z + 0.238), (w * 0.55, 0.035, 0.004), "#c9bb98", r=0)
        else:
            k.cilindro((x + w / 2, y + 0.02 + h / 2, -Z + 0.14), w / 2.2, w / 2.4, h, caso.choice((RAME, OTTONE, FERRO_CHIARO)), "metal", 10, r=0.01)
        x += w + 0.09

# ---------------------------------------------------------------- plastico della rete (2 x 1,3, al centro)
PX, PZ, PH = -0.4, 0.5, 0.86
for i, (dx, dz, w, d) in enumerate(((0, -0.6, 2.0, 0.1), (0, 0.6, 2.0, 0.1), (-0.95, 0, 0.1, 1.1), (0.95, 0, 0.1, 1.1))):
    k.scatola((PX + dx, PH, PZ + dz), (w, 0.085, d), NOCE, "wood", r=0.014, peso=1.6)
for dx, dz, w, d in ((0, -0.545, 1.8, 0.012), (0, 0.545, 1.8, 0.012), (-0.895, 0, 0.012, 1.1), (0.895, 0, 0.012, 1.1)):
    k.scatola((PX + dx, PH + 0.044, PZ + dz), (w, 0.008, d), OTTONE_CHIARO, "metal", r=0)
piano(k, PX - 0.9, PX + 0.9, PZ - 0.55, PZ + 0.55, PH + 0.02, "#242b31", "paint", peso=1.8)
for sx in (-1, 1):
    for sz in (-1, 1):
        gamba = (PX + sx * 0.86, 0, PZ + sz * 0.5)
        k.tornio(gamba, [(0.04, 0.0), (0.055, 0.05), (0.032, 0.1), (0.045, 0.3), (0.062, 0.5), (0.036, 0.66), (0.055, 0.7), (0.05, 0.82)], NOCE_SCURO, "wood", 8)
k.scatola((PX, 0.74, PZ), (1.72, 0.12, 1.0), NOCE_SCURO, "wood", r=0.01)
k.scatola((PX, 0.22, PZ), (1.72, 0.035, 0.07), FERRO, "metal", r=0)
CANALE, FINESTRA = "#1fc4f5", "#ffb648"
plastico = Parco("plastico")
plastico.tutto_minuto = True
PY = PH + 0.022  # il filo del piano


def striscia(c, a, b, y, largo, tinta):
    """Rettangolo piatto da (x, z) a (x, z), rivolto in alto."""
    d = math.hypot(b[0] - a[0], b[1] - a[1])
    nx, nz = (b[1] - a[1]) / d * largo / 2, -(b[0] - a[0]) / d * largo / 2
    c.lastra([(a[0] - nx, y, a[1] - nz), (b[0] - nx, y, b[1] - nz), (b[0] + nx, y, b[1] + nz), (a[0] + nx, y, a[1] + nz)], tinta, "paint", peso=1.6)


# Le canaline: dal nodo centrale a ogni casetta, ad angolo retto.
CANALI = (
    ((0, 0), (-0.36, 0), (-0.36, -0.3), (-0.62, -0.3)), ((-0.36, 0), (-0.36, 0.28), (-0.62, 0.28)),
    ((0, 0), (0.34, 0), (0.34, -0.28), (0.62, -0.28)), ((0.34, 0), (0.34, 0.27), (0.62, 0.27)),
    ((0, 0), (0, -0.36), (-0.22, -0.36)), ((0, 0), (0, 0.36), (0.14, 0.36)),
)
for giro, tratto in enumerate(CANALI):
    punti = [(PX + x, PZ + z) for x, z in tratto]
    for i, (a, b) in enumerate(zip(punti, punti[1:])):
        lungo, angolo = math.dist(a, b), -math.atan2(b[1] - a[1], b[0] - a[0])
        plastico.scatola(((a[0] + b[0]) / 2, PY + 0.006, (a[1] + b[1]) / 2), (lungo + 0.05, 0.012, 0.056), "#3a4046", "metal", r=0, ry=angolo)
        # Ogni tratto un capello più in alto: agli incroci le strisce non si sovrappongono.
        striscia(plastico, a, b, PY + 0.0128 + giro * 0.0002 + i * 0.00004, 0.032, CANALE)
    for x, z in punti[1:-1]:
        plastico.cilindro((x, PY + 0.018, z), 0.03, 0.03, 0.014, OTTONE_CHIARO, "metal", 8, r=0)
# Casette: zoccolo e montanti di metallo, pareti di vetro, finestre accese, tetto a due falde.
CASE = (
    (-0.64, -0.3, 0.22, 0.17, 0.12), (-0.64, 0.28, 0.18, 0.18, 0.16), (0.64, -0.28, 0.2, 0.18, 0.14),
    (0.64, 0.27, 0.24, 0.16, 0.1), (-0.25, -0.37, 0.15, 0.13, 0.09), (0.19, 0.37, 0.17, 0.13, 0.11), (0.0, 0.0, 0.24, 0.22, 0.22),
)
for i, (x, z, w, d, h) in enumerate(CASE):
    x, z, centrale = PX + x, PZ + z, i == len(CASE) - 1
    w, d, h = w * 1.12, d * 1.12, h * 1.15
    plastico.scatola((x, PY + 0.011, z), (w + 0.04, 0.022, d + 0.04), OTTONE, "metal", r=0)
    plastico.scatola((x, PY + 0.022 + h / 2, z), (w, h, d), "#2f6a82", "paint", r=0)
    for sx in (-1, 1):
        for sz in (-1, 1):
            plastico.scatola((x + sx * w / 2, PY + 0.022 + h / 2, z + sz * d / 2), (0.016, h, 0.016), ACCIAIO, "metal", r=0)
    y0, y1 = PY + 0.022 + h * 0.3, PY + 0.022 + h * 0.7
    for s in (-1, 1):
        fx, fz = w * 0.32, d * 0.32
        dz, dx = z + s * (d / 2 + 0.0015), x + s * (w / 2 + 0.0015)
        plastico.lastra([(x - s * fx, y0, dz), (x + s * fx, y0, dz), (x + s * fx, y1, dz), (x - s * fx, y1, dz)], FINESTRA, "paint")
        plastico.lastra([(dx, y0, z + s * fz), (dx, y0, z - s * fz), (dx, y1, z - s * fz), (dx, y1, z + s * fz)], FINESTRA, "paint")
    cima = PY + 0.022 + h
    if centrale:
        # Il nodo centrale: tetto piano, antenna e spia.
        plastico.scatola((x, cima + 0.012, z), (w + 0.04, 0.024, d + 0.04), "#6d747c", "metal", r=0)
        plastico.tubo([(x, cima + 0.02, z), (x, cima + 0.14, z)], 0.008, ACCIAIO, "metal")
        plastico.cilindro((x, cima + 0.15, z), 0.022, 0.016, 0.022, LIME, "paint", 8, r=0)
    else:
        plastico.prisma([(-d / 2 - 0.018, 0), (d / 2 + 0.018, 0), (0, 0.065)], w + 0.03, ("#565d66", "#3f464e")[i % 2], "metal", (x, cima, z), r=0)
        plastico.cilindro((x + w * 0.3, cima + 0.065, z), 0.012, 0.012, 0.018, ROSSO if i == 2 else LIME, "paint", 6, r=0)
# Bacchetta d'ottone e taccuino, lasciati sul bordo.
plastico.tubo([(PX + 0.35, PH + 0.052, PZ + 0.6), (PX + 0.82, PH + 0.052, PZ + 0.57)], 0.008, OTTONE_CHIARO, "metal")
plastico.scatola((PX - 0.6, PH + 0.056, PZ + 0.6), (0.17, 0.025, 0.11), VERDE_SCURO, "fabric", r=0, ry=0.18)

# ---------------------------------------------------------------- banco dell'ingresso (1,6 x 0,8, a sud-est)
GX, GZ = 2.9, 2.5
k.scatola((GX, 0.5, GZ), (1.52, 0.96, 0.68), NOCE_SCURO, "wood", r=0.012)
for s in (-1, 0, 1):
    k.scatola((GX + s * 0.49, 0.52, GZ - 0.346), (0.42, 0.66, 0.018), NOCE, "wood", r=0.012)
k.scatola((GX, 0.07, GZ - 0.345), (1.54, 0.12, 0.03), FERRO, "metal", r=0.006)
k.scatola((GX, 1.015, GZ), (1.6, 0.07, 0.8), ROVERE, "wood", r=0.014, peso=1.6)
k.scatola((GX, 0.93, GZ - 0.352), (1.54, 0.028, 0.016), OTTONE, "metal", r=0)
# Schermo girato verso la stanza, lettore di tessere, campanello, registro.
k.scatola((GX + 0.2, 1.25, GZ + 0.02), (0.44, 0.3, 0.035), FERRO, "metal", r=0.01, ry=0.25)
k.scatola((GX + 0.195, 1.25, GZ + 0.0), (0.4, 0.26, 0.004), "#0d231b", "paint", r=0, ry=0.25)
for i in range(4):
    luci.scatola((GX + 0.16, 1.33 - i * 0.052, GZ - 0.003), (0.22 - 0.035 * i, 0.012, 0.002), "#2f6e3c" if i != 1 else AMBRA, r=0, ry=0.25)
k.cilindro((GX + 0.2, 1.08, GZ + 0.05), 0.07, 0.04, 0.07, FERRO, "metal", 12, r=0.006)
k.scatola((GX - 0.42, 1.085, GZ - 0.2), (0.16, 0.07, 0.12), OTTONE, "metal", r=0.018, ry=-0.15)
luci.scatola((GX - 0.42, 1.122, GZ - 0.2), (0.05, 0.004, 0.05), LIME, r=0, ry=-0.15)
k.tornio((GX - 0.6, 1.05, GZ + 0.18), [(0.07, 0), (0.07, 0.012), (0.062, 0.03), (0.045, 0.06), (0.018, 0.075), (0.012, 0.092), (0.016, 0.1)], OTTONE_CHIARO, "metal", 18)
k.scatola((GX + 0.45, 1.062, GZ - 0.23), (0.3, 0.018, 0.2), "#d8ccae", r=0, ry=0.12, peso=1.8)
k.scatola((GX + 0.45, 1.054, GZ - 0.23), (0.33, 0.008, 0.22), CUOIO, "fabric", r=0, ry=0.12)
k.tubo([(GX + 0.51, 1.075, GZ - 0.3), (GX + 0.63, 1.075, GZ - 0.18)], 0.006, NERO, "paint", 5)

# ---------------------------------------------------------------- tornello a tre bracci, fra il banco e la porta
TX, TZ = 3.4, 1.45
k.cilindro((TX, 0.012, TZ), 0.18, 0.17, 0.024, FERRO, "metal", 16, r=0)
k.cilindro((TX, 0.43, TZ), 0.09, 0.08, 0.82, "#54585c", "metal", 12, r=0)
k.cilindro((TX, 0.06, TZ), 0.11, 0.1, 0.07, OTTONE, "metal", 12, r=0)
k.cilindro((TX, 1.0, TZ), 0.105, 0.095, 0.075, OTTONE, "metal", 14, r=0)
luci.cilindro((TX, 1.043, TZ), 0.05, 0.04, 0.014, LIME, lati=10, r=0)
# I bracci girano attorno alla colonna: sono una mesh a sé.
tornello = Parco("tornello")
tornello.tutto_minuto = True
tornello.cilindro((TX, 0.9, TZ), 0.11, 0.11, 0.11, OTTONE_CHIARO, "metal", 14, r=0.008)
for i in range(3):
    a = -math.pi / 2 + i * math.tau / 3
    verso = lambda r: (TX + r * math.cos(a), 0.9, TZ + r * math.sin(a))
    tornello.tubo([verso(0.09), verso(0.47)], 0.028, ACCIAIO, "metal", 8)
    tornello.tubo([verso(0.45), verso(0.49)], 0.036, OTTONE_CHIARO, "metal", 8)

# ---------------------------------------------------------------- la parete dei cento lucchetti (4,6 x 0,3, a sud)
LX, LARGO = -1.2, 4.5
k.scatola((LX, 1.48, Z - 0.075), (LARGO, 1.84, 0.04), VERDE_SCURO, "fabric", r=0, peso=1.1)
for y in (0.54, 2.43):
    k.scatola((LX, y, Z - 0.09), (LARGO + 0.1, 0.09, 0.09), NOCE, "wood", r=0.014)
for s in (-1, 1):
    k.scatola((LX + s * (LARGO / 2 + 0.005), 1.48, Z - 0.09), (0.09, 1.84, 0.09), NOCE, "wood", r=0.014)
# Mensola sotto il pannello, con le scatole delle chiavi.
k.scatola((LX, 0.47, Z - 0.16), (LARGO + 0.1, 0.035, 0.27), NOCE, "wood", r=0.008)
for i in range(7):
    x = LX - 1.95 + i * 0.65 + caso.uniform(-0.08, 0.08)
    if i % 3 != 1:
        k.scatola((x, 0.537, Z - 0.17), (caso.uniform(0.14, 0.28), 0.095, 0.17), caso.choice((CUOIO, FERRO_CHIARO, NOCE_SCURO)), "metal", r=0.01, ry=caso.uniform(-0.15, 0.15))
TINTE = (OTTONE, OTTONE, OTTONE_CHIARO, FERRO_CHIARO, ACCIAIO, RAME, "#7c6a3a", VERDE, "#7d2d25")
VUOTI = {(0, 13), (2, 6), (3, 17), (4, 2)}
PARETE = Z - 0.13
for riga in range(5):
    y = 2.22 - riga * 0.34
    k.scatola((LX, y, Z - 0.105), (LARGO - 0.14, 0.022, 0.02), OTTONE, "metal", r=0)
    for col in range(20):
        x = LX - 2.09 + col * 0.22 + caso.uniform(-0.012, 0.012)
        z = PARETE
        if (riga, col) in VUOTI:
            k.scatola((x, y - 0.03, z + 0.012), (0.012, 0.06, 0.012), ACCIAIO, "metal", r=0)
            continue
        s, tinta, gobba = caso.uniform(0.82, 1.22), caso.choice(TINTE), caso.choice((0.035, 0.035, 0.065))
        storto = caso.uniform(-0.09, 0.09)
        alto = y - gobba * s - 0.012
        archetto = [(x - 0.028 * s, alto, z), (x - 0.021 * s, y + 0.012, z), (x + 0.021 * s, y + 0.012, z), (x + 0.028 * s, alto, z)]
        k.tubo(archetto, 0.0085 * s, "#8f9398" if tinta != ACCIAIO else FERRO_CHIARO, "metal", 4)
        corpo = (x + storto * 0.1, alto - 0.045 * s, z)
        if (riga * 7 + col * 3) % 5 == 0:
            k.cilindro(corpo, 0.055 * s, 0.055 * s, 0.045, tinta, "metal", 8, r=0, rx=math.pi / 2)
        else:
            k.scatola(corpo, (0.1 * s, 0.09 * s, 0.044), tinta, "metal", r=0, rz=storto)
        faccia([(corpo[0] + dx, corpo[1] + dy, z - 0.0235) for dx, dy in ((-0.007, -0.024), (0.007, -0.024), (0.007, 0.008), (-0.007, 0.008))], (0, 0, -1), NERO)
# La lampada da quadro: un tubo d'ottone con la sua striscia.
k.tubo([(LX - 2.1, 2.66, Z - 0.3), (LX + 2.1, 2.66, Z - 0.3)], 0.035, OTTONE, "metal", 10)
for x in (-1.5, 0, 1.5):
    k.tubo([(LX + x, 2.66, Z - 0.3), (LX + x, 2.74, Z - 0.16), (LX + x, 2.62, Z - 0.02)], 0.012, OTTONE, "metal", 6, curva=0.06)
luci.scatola((LX, 2.622, Z - 0.3), (4.0, 0.008, 0.03), FILO, r=0)
luce((LX, 2.6, Z - 0.34), (4.2, 0.06), 30, "#ffbe78", (0, -1, 0.28))

# ---------------------------------------------------------------- armadio degli attrezzi (0,9 x 0,8, nell'angolo nord-est)
AX, AZ = 3.9, -2.9
for s in (-1, 1):
    k.scatola((AX + s * 0.425, 1.12, AZ), (0.05, 2.24, 0.76), NOCE, "wood", r=0.01)
    for y in (0.16, 1.02, 2.08):
        k.scatola((AX + s * 0.425, y, AZ + 0.385), (0.056, 0.14, 0.014), FERRO, "metal", r=0)
        borchia((AX + s * 0.425, y, AZ + 0.395), 0.018, OTTONE, "+z")
k.scatola((AX, 1.12, AZ - 0.37), (0.8, 2.24, 0.035), NOCE_SCURO, "wood", r=0)
k.scatola((AX, 2.26, AZ), (0.9, 0.08, 0.8), NOCE, "wood", r=0.02)
k.scatola((AX, 0.06, AZ), (0.88, 0.12, 0.76), FERRO, "metal", r=0.008)
for y in (1.02, 1.62):
    k.scatola((AX, y, AZ), (0.8, 0.04, 0.72), ROVERE, "wood", r=0.006)
for s in (-1, 1):
    k.scatola((AX + s * 0.2, 0.57, AZ + 0.355), (0.385, 0.84, 0.035), ROVERE, "wood", r=0.012)
    k.scatola((AX + s * 0.2, 0.57, AZ + 0.376), (0.27, 0.68, 0.014), NOCE, "wood", r=0.008)
    k.cilindro((AX + s * 0.05, 0.62, AZ + 0.4), 0.022, 0.016, 0.035, OTTONE_CHIARO, "metal", 10, r=0.004, rx=math.pi / 2)
for i in range(5):
    x = AX - 0.3 + i * 0.15
    k.scatola((x, 1.4, AZ - 0.31), (0.03, 0.3, 0.025), (ROVERE, ACCIAIO, ROVERE, FERRO_CHIARO, ROVERE)[i], "wood" if i % 2 == 0 else "metal", r=0)
    k.scatola((x, 1.24, AZ - 0.31), (0.09 if i % 2 == 0 else 0.05, 0.07, 0.05), FERRO_CHIARO, "metal", r=0.01)
for x, w, h, tinta in ((-0.24, 0.24, 0.22, VERDE), (0.06, 0.28, 0.15, FERRO_CHIARO), (0.3, 0.14, 0.26, RAME)):
    k.scatola((AX + x, 1.64 + h / 2, AZ + 0.02), (w, h, 0.4), tinta, "metal", r=0.018)
    k.scatola((AX + x, 1.64 + h * 0.55, AZ + 0.228), (w * 0.5, 0.035, 0.008), "#c9bb98", r=0)
k.tubo([(AX - 0.22 + 0.13 * math.cos(a), 1.08 + 0.028, AZ + 0.06 + 0.13 * math.sin(a)) for a in (i / 12 * math.tau for i in range(13))], 0.016, CUOIO, "fabric", 5)
k.cilindro((AX + 0.2, 1.11, AZ + 0.1), 0.06, 0.05, 0.14, OTTONE, "metal", 14, r=0.008)
k.tubo([(AX + 0.2, 1.17, AZ + 0.1), (AX + 0.32, 1.23, AZ + 0.16)], 0.008, OTTONE, "metal", 5)

# ---------------------------------------------------------------- il quadro sinottico, a ovest: la sala di controllo
t = stanza.lati["ovest"][0]
QU, QY = -1.6, 2.25  # u = -z
pezzo("ovest", QU, QY, 0.035, (2.5, 1.5, 0.05), NOCE, "wood", r=0.014)
pezzo("ovest", QU, QY, 0.062, (2.34, 1.34, 0.012), "#1c3a2b", "paint", r=0)
for s in (-1, 1):
    pezzo("ovest", QU, QY + s * 0.675, 0.07, (2.36, 0.018, 0.012), OTTONE_CHIARO, "metal", r=0)
    pezzo("ovest", QU + s * 1.175, QY, 0.07, (0.018, 1.36, 0.012), OTTONE_CHIARO, "metal", r=0)
linee = (((-0.95, 0.32), (-0.35, 0.32), (-0.35, 0.02), (0.3, 0.02)), ((-0.95, -0.15), (-0.62, -0.15), (-0.62, 0.02), (-0.35, 0.02)),
         ((0.3, 0.02), (0.3, 0.38), (0.9, 0.38)), ((0.3, 0.02), (0.62, -0.24), (0.9, -0.24)), ((-0.05, 0.02), (-0.05, -0.32), (0.22, -0.32)))
for linea_ in linee:
    for (a0, b0), (a1, b1) in zip(linea_, linea_[1:]):
        d = math.hypot(a1 - a0, b1 - b0)
        nx, ny = -(b1 - b0) / d * 0.009, (a1 - a0) / d * 0.009
        k.lastra([t(QU + a0 - nx, QY + b0 - ny, 0.0695), t(QU + a1 - nx, QY + b1 - ny, 0.0695), t(QU + a1 + nx, QY + b1 + ny, 0.0695), t(QU + a0 + nx, QY + b0 + ny, 0.0695)], OTTONE, "metal")
for i, (a, b) in enumerate(((-0.95, 0.32), (-0.95, -0.15), (-0.35, 0.02), (0.3, 0.02), (0.9, 0.38), (0.9, -0.24), (0.22, -0.32), (-0.05, 0.02))):
    k.cilindro(t(QU + a, QY + b, 0.08), 0.052, 0.052, 0.025, OTTONE, "metal", 14, r=0, rz=math.pi / 2)
    luci.cilindro(t(QU + a, QY + b, 0.096), 0.028, 0.022, 0.014, ROSSO if i == 5 else (LIME if i in (3, 7) else AMBRA), lati=10, r=0, rz=math.pi / 2)
for i, ago in enumerate((-0.7, 0.2, 0.9)):
    u = QU - 0.85 + i * 0.33
    k.cilindro(t(u, QY - 0.44, 0.085), 0.13, 0.13, 0.05, OTTONE, "metal", 24, r=0.01, rz=math.pi / 2)
    k.cilindro(t(u, QY - 0.44, 0.112), 0.102, 0.102, 0.008, "#ded2b4", "paint", 24, r=0, rz=math.pi / 2)
    p0, p1 = (u, QY - 0.46), (u + 0.08 * math.sin(ago), QY - 0.46 + 0.08 * math.cos(ago))
    k.tubo([t(*p0, 0.12), t(*p1, 0.12)], 0.005, NERO, "paint", 3)
for i in range(7):
    u = QU + 0.35 + i * 0.12
    pezzo("ovest", u, QY - 0.52, 0.075, (0.07, 0.11, 0.014), OTTONE, "metal", r=0)
    k.tubo([t(u, QY - 0.52, 0.08), t(u, QY - 0.52 + (0.05 if i % 3 else -0.05), 0.135)], 0.011, ACCIAIO, "metal", 6)
pezzo("ovest", QU, 1.47, 0.09, (2.5, 0.035, 0.16), NOCE, "wood", r=0.008)
luce((-X + 0.3, 3.25, 1.6), (0.08, 2.2), 12, "#ffbe78", (-0.3, -1, 0))
pezzo("ovest", QU, 3.14, 0.09, (2.2, 0.06, 0.09), OTTONE, "metal", r=0.016)
pezzo("ovest", QU, 3.105, 0.09, (2.1, 0.008, 0.035), FILO, dove=luci, r=0)

# ---------------------------------------------------------------- appendiabiti: il grembiule di ricambio e un mazzo di chiavi
pezzo("est", -1.8, 1.95, 0.03, (1.05, 0.11, 0.04), NOCE, "wood", r=0.012)
for u in (-2.05, -1.75, -1.45):
    k.tubo([stanza.lati["est"][0](u, y, d) for y, d in ((1.95, 0.05), (1.95, 0.13), (2.02, 0.15))], 0.016, OTTONE, "metal", 6)
pezzo("est", -2.02, 1.42, 0.075, (0.34, 0.42, 0.04), CUOIO, "fabric", r=0.018)
pezzo("est", -2.02, 0.92, 0.085, (0.56, 0.66, 0.05), "#6e4022", "fabric", r=0.022)
pezzo("est", -2.02, 0.98, 0.118, (0.34, 0.2, 0.02), CUOIO, "fabric", r=0.008)
for s in (-1, 1):
    k.tubo([stanza.lati["est"][0](-2.02 + s * 0.15, 1.62, 0.09), stanza.lati["est"][0](-2.02, 2.0, 0.12)], 0.012, "#5a3520", "fabric", 5)
for i in range(5):
    p = stanza.lati["est"][0](-1.45, 1.86 - (i % 2) * 0.02, 0.1 + i * 0.012)
    chiave(p[0], p[1], p[2] - 0.05 + i * 0.025, (OTTONE_CHIARO, ACCIAIO)[i % 2], 1.25, -1)

# ---------------------------------------------------------------- lampade basse sui banchi


def pendente(x, z, y, forza, raggio=0.24):
    """Campana d'ottone appesa a una catena dalla volta, con la sua pozza di luce."""
    soffitto = IMPOSTA + FRECCIA * abs(math.sin(math.pi * (z + Z) / (Z / 2)))
    k.tubo([(x, y + 0.2, z), (x, soffitto, z)], 0.009, NERO, "metal", 5, peso=0.4)
    k.cilindro((x, soffitto - 0.03, z), 0.07, 0.07, 0.05, OTTONE, "metal", 12, r=0)
    k.tornio((x, y, z), [(0.035, 0.22), (raggio * 0.72, 0.12), (raggio, -0.008), (raggio * 0.9, -0.004), (raggio * 0.64, 0.1), (0.05, 0.16)], OTTONE, "metal", 12)
    luci.cilindro((x, y + 0.085, z), 0.07, 0.07, 0.035, "#ffd49a", lati=10, r=0)
    luce((x, y - 0.02, z), (raggio * 1.3, raggio * 1.3), forza, "#ffbc70")


pendente(PX - 0.45, PZ, 2.15, 34)
pendente(PX + 0.5, PZ, 2.15, 34)
pendente(3.15, 1.9, 2.85, 40, 0.22)
pendente(3.4, -2.45, 2.75, 12, 0.18)
pendente(-3.35, -1.45, 2.95, 40, 0.22)
# Lanterne alle pareti: fanno salire un po' di luce sulle volte.


def lanterna(lato, u, y=2.55, forza=4):
    t_ = stanza.lati[lato][0]
    pezzo(lato, u, y, 0.02, (0.13, 0.28, 0.035), FERRO, "metal", r=0.012)
    k.tubo([t_(u, y - 0.08, 0.03), t_(u, y - 0.1, 0.16), t_(u, y - 0.03, 0.18)], 0.012, FERRO, "metal", 6)
    for dy, r in ((-0.025, 0.07), (0.2, 0.085)):
        k.cilindro(t_(u, y + dy, 0.18), r, r * 0.6, 0.035, OTTONE, "metal", 8, r=0)
    for i in range(2):
        a = (i + 0.25) * math.pi
        p = t_(u, y, 0.18)
        k.tubo([(p[0] + 0.06 * math.cos(a), y - 0.01, p[2] + 0.06 * math.sin(a)), (p[0] + 0.06 * math.cos(a), y + 0.19, p[2] + 0.06 * math.sin(a))], 0.006, FERRO, "metal", 3)
    luci.cilindro(t_(u, y + 0.08, 0.18), 0.032, 0.022, 0.1, "#ffc27a", lati=8, r=0)
    luce(t_(u, y + 0.28, 0.2), (0.14, 0.14), forza, "#ffc187", (0, 1, 0))
    luce(t_(u, y - 0.08, 0.24), (0.12, 0.12), forza * 0.5, "#ffc187")


lanterna("est", -1.8, 2.6)
lanterna("sud", -2.9, 2.6)  # la parete sud misura `u` verso ovest
lanterna("nord", -3.15, 3.0)
lanterna("nord", 1.5, 3.0)

# ---------------------------------------------------------------- unione, luce della porta e cottura
pezzi = unisci(k, luci, [])


def togli_nascoste(ob):
    """Le facce appoggiate contro un muro, il pavimento o il pannello dei lucchetti non si vedono mai."""
    # Verso della faccia, quota del piano lungo quel verso, quanto può staccarsene. In coordinate di Blender.
    piani = [((0, 0, -1), 0.0, 0.015), ((-1, 0, 0), X, 0.03), ((0, 1, 0), Z, 0.03), ((0, -1, 0), Z, 0.03), ((0, -1, 0), Z - 0.095, 0.022)]
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    via = []
    for f in bm.faces:
        c, n = f.calc_center_median(), f.normal
        for verso, quota, margine in piani:
            if n.dot(Vector(verso)) > 0.95 and -0.004 <= quota - c.dot(Vector(verso)) <= margine:
                via.append(f)
                break
    bmesh.ops.delete(bm, geom=via, context="FACES")
    bm.to_mesh(ob.data)
    bm.free()
    return len(via)


print("## facce nascoste tolte", sum(togli_nascoste(ob) for ob in pezzi[:2]))

# Le mesh che il gioco muove o nasconde: non lasciano ombre sul resto.
mobili = []
for c in (tornello, plastico):
    ob = c.oggetto(materiale_colori(f"m-{c.nome}"))
    ob.name = c.nome
    ob.visible_shadow = ob.visible_diffuse = False
    mobili.append(ob)
    print("## mobile", c.nome, sum(len(p.vertices) - 2 for p in ob.data.polygons), "triangoli")

# Canaline, finestre e spie del plastico restano chiare senza essere lampade: si segnano i vertici.
rete = mobili[1].data
tinte = np.array([lineare(t) for t in (CANALE, FINESTRA, LIME, ROSSO)])
colori = np.array([d.color[:3] for d in rete.color_attributes["Color"].data])
acceso = (np.abs(colori[:, None] - tinte[None]).max(2) < 1e-3).any(1)
rete.attributes.new("bagliore", "FLOAT", "POINT").data.foreach_set("value", acceso.astype(np.float32))
esporta_intera, salva_intera = officina.esporta, officina.salva_luce
pieno = {}


def salva_luce(foglio, png):
    """Si tiene il valore pieno della luce: il bagliore del plastico si misura su quello."""
    pieno["massimo"] = salva_intera(foglio, png)
    return pieno["massimo"]


officina.salva_luce = salva_luce


def esporta_tonda(glb, qualita=78):
    """Coordinate e luce arrotondate: agli occhi non cambia nulla, compresse pesano molto meno."""
    for ob in bpy.context.selected_objects:
        for strato in ob.data.uv_layers:
            passo = 512 if strato.name == "Luce" else 16
            dati = np.empty(len(strato.uv) * 2, np.float32)
            strato.uv.foreach_get("vector", dati)
            strato.uv.foreach_set("vector", np.round(dati * passo) / passo)
        cotta = ob.data.attributes.get("_LUCE")
        if cotta:
            dati = np.empty(len(cotta.data) * 3, np.float32)
            cotta.data.foreach_get("vector", dati)
            dati = np.round(dati * 32) / 32
            segno = ob.data.attributes.get("bagliore")
            if segno:
                acceso = np.empty(len(segno.data), np.float32)
                segno.data.foreach_get("value", acceso)
                # Quanto basta perché il gioco le porti quasi al bianco, senza bruciarle.
                dati.reshape(-1, 3)[acceso > 0.5] = officina.curva(np.float32(1.3), pieno["massimo"])
            cotta.data.foreach_set("vector", dati)
    esporta_intera(glb, qualita)


officina.esporta = esporta_tonda
if MODO == "conta":
    sys.exit()

mondo = bpy.data.worlds.new("buio")
bpy.context.scene.world = mondo
mondo.use_nodes = True
sfondo = next(n for n in mondo.node_tree.nodes if n.type == "BACKGROUND")
sfondo.inputs[0].default_value = (*lineare("#1a1512"), 1)
# Poco riempimento: dal soffitto caldo, dalla porta un poco più freddo (il Nodo).
luce((0.0, 4.05, 0.9), (5.0, 1.4), 28, "#ffd8ae")
luce((0.0, 3.4, 0.0), (6.0, 3.0), 6, "#ffd0a0", (0, 1, 0))
luce((X + 0.4, 1.9, 0.0), (1.8, 2.4), 45, "#cfdcf2", (-1, -0.1, 0))


def superfici_in_anteprima(materiale):
    """Solo per le viste di prova: lo stesso foglio di superfici che il gioco stende sui colori."""
    nodi, fili = materiale.node_tree.nodes, materiale.node_tree.links
    base = next(n for n in nodi if n.type == "BSDF_PRINCIPLED")
    colore = next(n for n in nodi if n.type == "VERTEX_COLOR")
    foto = bpy.data.images.load(str(Path(__file__).parents[2] / "src/assets/textures/superfici.webp"))
    foto.colorspace_settings.name = "Non-Color"

    def conto(operazione, a, b=None):
        n = nodi.new("ShaderNodeMath")
        n.operation = operazione
        for presa, v in zip(n.inputs, (a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                presa.default_value = v
            else:
                fili.new(v, presa)
        return n.outputs[0]

    tipo = nodi.new("ShaderNodeAttribute")
    tipo.attribute_name = "_SURFACE"
    uv = nodi.new("ShaderNodeUVMap")
    uv.uv_map = "UVMap"
    parti = nodi.new("ShaderNodeSeparateXYZ")
    fili.new(uv.outputs[0], parti.inputs[0])
    strati = foto.size[1] // 512
    strato = conto("ROUND", tipo.outputs["Fac"])
    v = conto("ADD", conto("SUBTRACT", 1.0, conto("DIVIDE", conto("ADD", strato, 1.0), strati)), conto("DIVIDE", conto("FRACT", parti.outputs["Y"]), strati))
    dove = nodi.new("ShaderNodeCombineXYZ")
    fili.new(conto("MULTIPLY", conto("FRACT", parti.outputs["X"]), 0.25), dove.inputs["X"])
    fili.new(v, dove.inputs["Y"])
    disegno = nodi.new("ShaderNodeTexImage")
    disegno.image = foto
    fili.new(dove.outputs[0], disegno.inputs[0])
    canale = nodi.new("ShaderNodeSeparateColor")
    fili.new(disegno.outputs[0], canale.inputs[0])
    tono = conto("MULTIPLY", conto("POWER", canale.outputs[0], 2.0), 4.0)
    per = nodi.new("ShaderNodeVectorMath")
    per.operation = "SCALE"
    fili.new(colore.outputs[0], per.inputs[0])
    fili.new(tono, per.inputs["Scale"])
    fili.new(per.outputs[0], base.inputs["Base Color"])
    metallo = conto("COMPARE", strato, 6.0)
    fili.new(conto("MULTIPLY", metallo, 0.85), base.inputs["Metallic"])
    fili.new(conto("SUBTRACT", 0.8, conto("MULTIPLY", metallo, 0.44)), base.inputs["Roughness"])


if MODO == "prova":
    superfici_in_anteprima(bpy.data.materials["colori"])
    # In anteprima il bagliore è un materiale che emette: nel gioco è la luce dei vertici.
    rete.materials.append(materiale_luce("bagliore", 1.4))
    for p in rete.polygons:
        if all(acceso[i] for i in p.vertices):
            p.material_index = 1
    fotografa(USCITA, (
        ("porta", (4.75, 1.9, 0.1), (-1.5, 1.1, 0.0), 14.5),
        ("trequarti", (-3.5, 3.5, 0.3), (2.0, 0.6, 0.2), 15),
        ("portellone", (-1.55, 1.68, -0.75), (-4.45, 1.15, -1.62), 28),
    ))
    sys.exit()

cuoci_stanza(*pezzi, USCITA, LATO, CAMPIONI, mobili)
