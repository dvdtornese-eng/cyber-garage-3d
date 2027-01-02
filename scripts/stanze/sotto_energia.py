"""Energia (piano di sotto): il laboratorio di Nives, di mezzogiorno. Modella, cuoce la luce, esporta.

python3 sotto_energia.py -- <uscita> [conta|prova|bozza|finale]   (con il modulo bpy, oppure blender -b -P)

Scheda. Serve a: volano, quartiere, batterie e banco del contatore. Misura: 9 x 7 m, volano di 1,6 m.
Materiali: cemento chiaro, ferro verniciato ocra, acciaio, rame, legno, foglie. Segni d'uso: guanto, oliatore, chiave, tazza.
Si guarda da 1 a 6 metri; dalla porta il volano è la cosa più chiara.

Coordinate della stanza: x est, z sud, h altezza, origine al centro del pavimento. Gli arredi stanno negli ingombri
della pianta; le scritte e le persone non stanno qui. Non usa arredi scaricati né foto.

Mesh a sé (in metri della stanza):
- `volano`: gira attorno all'asse X per (0,3; 1,05; -0,3). Da fermo il contrappeso è in basso, la maniglia a sud.
- `luci-quartiere`: le finestre accese del plastico. Nascoste, restano le finestre scure.
- `pannelli`: i due moduli grandi a est, si inclinano attorno all'asse Z per (4,3; 2,12; z).
"""
import math
import random
import sys
from pathlib import Path

import bpy  # va importato prima di bmesh e mathutils
import bmesh
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import officina  # noqa: E402
from officina import *  # noqa: E402,F403

USCITA, MODO = sys.argv[sys.argv.index("--") + 1 :]
USCITA = Path(USCITA)
USCITA.mkdir(parents=True, exist_ok=True)
LATO, CAMPIONI = {"conta": (0, 1), "prova": (0, 32), "bozza": (1024, 48), "finale": (1024, 512)}[MODO]
caso = random.Random(16)
bpy.ops.wm.read_factory_settings(use_empty=True)
cicli(CAMPIONI)

X, Z, ALTO = 4.5, 3.5, 5.05
PORTA, PORTA_ALTA = 2.2, 2.9

CEMENTO, CEMENTO_BASSO, SOFFITTO, FUGA = "#c3bcad", "#a49d8e", "#a8a092", "#6c665a"
PIETRA = ("#a09989", "#989183", "#a69f90", "#938c7f")
OCRA, OCRA_SCURA, RAME, RAME_SCURO = "#c6972f", "#96722a", "#bf7a4c", "#8c5537"
FERRO, FERRO_SCURO, ACCIAIO, ACCIAIO_CHIARO, NERO = "#656a71", "#3e4248", "#aeb5bb", "#d3d8dc", "#2a2b2e"
LEGNO, LEGNO_SCURO, LEGNO_CHIARO = "#b8875a", "#7d5739", "#cfa574"
AVORIO, TERRA, COTTO = "#e9e1cb", "#4e3a2a", "#a5533a"
VERDI = ("#5f8f3e", "#79a648", "#487236", "#93b456", "#3f6a34")
CELLA, CELLA_CHIARA = "#1d3256", "#2b4672"
ROSSO, ARANCIO, LIME, SOLE, LUCE_CALDA = "#d8322a", "#fa9f0b", "#8fdc14", "#fff0c4", "#ffd27a"


class Sala(Cantiere):
    """I pezzi piccoli prendono un punto solo delle superfici: a quella misura la grana non si legge e il file pesa meno."""

    def _unisci(self, bm, *a, **c):
        minuto = max(max(v.co[i] for v in bm.verts) - min(v.co[i] for v in bm.verts) for i in range(3)) < 0.14
        prima = len(self.grandi.bm.faces), len(self.minuti.bm.faces)
        super()._unisci(bm, *a, **c)
        if not (minuto or self.arredo or self.nome == "luci"):
            return
        for raccolta, da in zip((self.grandi, self.minuti), prima):
            raccolta.bm.faces.ensure_lookup_table()
            for f in raccolta.bm.faces[da:]:
                for giro in f.loops:
                    giro[raccolta.uv].uv = (0.25, 0.25)

    def cilindro(self, dove, sotto, sopra, altezza, tinta, tipo="paint", lati=20, r=0.0, **come):
        # Lo smusso di un tondo costa: si chiede solo dove si vede.
        super().cilindro(dove, sotto, sopra, altezza, tinta, tipo, lati, r, **come)

    def tubo(self, punti, raggio, tinta, tipo="paint", lati=6, curva=0.0, **come):
        if curva:
            # Gomiti con un punto solo in mezzo: la metà dei triangoli di un arco pieno.
            giro = [Vector(p) for p in punti]
            morbidi = [giro[0]]
            for a, b, c in zip(giro, giro[1:], giro[2:]):
                i = b + (a - b).normalized() * min(curva, (a - b).length / 2)
                u = b + (c - b).normalized() * min(curva, (c - b).length / 2)
                morbidi += [i, i * 0.25 + b * 0.5 + u * 0.25, u]
            punti = morbidi + [giro[-1]]
        # Sotto il centimetro e mezzo quattro lati bastano.
        if raggio < 0.016:
            lati = min(lati, 4)
        # Un filo lungo nel foglio della luce diventa una scheggia: prende la luce nei vertici.
        prima, self.arredo = self.arredo, True
        super().tubo(punti, raggio, tinta, tipo, lati, **come)
        self.arredo = prima


k, luci = Sala("sala"), Sala("luci")
volano, finestre, pannelli = Sala("volano"), Sala("luci-quartiere"), Sala("pannelli")
volano.arredo = finestre.arredo = pannelli.arredo = True
stanza = Stanza(k, luci, X, Z, ALTO, {"nord": [], "sud": [], "ovest": [(0.0, PORTA, 0, PORTA_ALTA)], "est": []})
pezzo, LATI = stanza.pezzo, stanza.lati


# ------------------------------------------------------------------ mattoni
def maglia(c, punti, facce, tinta, tipo="paint", liscio=False, **come):
    """Pezzo libero: `punti` in metri della stanza, `facce` per indice, in senso antiorario viste da fuori."""
    bm = bmesh.new()
    v = [bm.verts.new(P(*p)) for p in punti]
    for f in facce:
        bm.faces.new([v[i] for i in f])
    c._unisci(bm, tinta, tipo, (0, 0, 0), liscio=liscio, **come)


def assi(n):
    """Destra e alto di chi guarda una faccia rivolta verso `n`."""
    n = Vector(n).normalized()
    u = Vector((0, 1, 0)).cross(n).normalized() if abs(n.y) < 0.9 else Vector((1, 0, 0))
    return u, n.cross(u), n


def quadro(c, centro, n, u0, u1, v0, v1, tinta, tipo="paint", **come):
    """Rettangolo piatto su un piano rivolto verso `n`, in coordinate (destra, alto) da `centro`."""
    u, v, _ = assi(n)
    o = Vector(centro)
    maglia(c, [o + u * a + v * b for a, b in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))], [(0, 1, 2, 3)], tinta, tipo, **come)


def disco(c, centro, n, r, tinta, lati=12, tipo="paint", **come):
    u, v, _ = assi(n)
    o = Vector(centro)
    punti = [o + (u * math.cos(i / lati * math.tau) + v * math.sin(i / lati * math.tau)) * r for i in range(lati)]
    maglia(c, punti, [tuple(range(lati))], tinta, tipo, **come)


def arco(c, centro, n, r0, r1, a0, a1, tinta, passi=8, tipo="paint", **come):
    """Settore di corona piatta, angoli in gradi dalla destra verso l'alto."""
    u, v, _ = assi(n)
    o = Vector(centro)
    punti = []
    for i in range(passi + 1):
        a = math.radians(a0 + (a1 - a0) * i / passi)
        d = u * math.cos(a) + v * math.sin(a)
        punti += [o + d * r0, o + d * r1]
    verso = 1 if a1 > a0 else -1
    facce = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2)[::verso] for i in range(passi)]
    maglia(c, punti, facce, tinta, tipo, **come)


def raggio_piatto(c, centro, n, angolo, r0, r1, largo, tinta, punta=1.0, **come):
    """Tacca o lancetta che parte dal centro di un quadrante."""
    u, v, _ = assi(n)
    o = Vector(centro)
    a = math.radians(angolo)
    d, q = u * math.cos(a) + v * math.sin(a), u * -math.sin(a) + v * math.cos(a)
    maglia(c, [o + d * r0 - q * largo / 2, o + d * r1 - q * largo * punta / 2, o + d * r1 + q * largo * punta / 2, o + d * r0 + q * largo / 2],
           [(0, 1, 2, 3)], tinta, **come)


def trave(c, a, b, largo, alto, tinta, tipo="metal", r=0.008, **come):
    """Profilato smussato da un punto all'altro."""
    pa, pb = P(*a), P(*b)
    d = pb - pa
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((largo, alto, d.length, 1)))
    if r:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=1, affect="EDGES")
    m = Matrix.Translation((pa + pb) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    c._unisci(bm, tinta, tipo, (0, 0, 0), **come)


def tornito_x(c, centro, profilo, tinta, tipo="metal", lati=20, chiuso=False, **come):
    """Solido girato attorno a un asse parallelo a X. `profilo`: (raggio, scostamento in x). `chiuso`: un anello."""
    bm = bmesh.new()
    cx, cy, cz = centro
    giri = [[bm.verts.new(P(cx + dx, cy + r * math.sin(j / lati * math.tau), cz + r * math.cos(j / lati * math.tau))) for j in range(lati)] for r, dx in profilo]
    coppie = list(zip(giri, giri[1:])) + ([(giri[-1], giri[0])] if chiuso else [])
    for a, b in coppie:
        for j in range(lati):
            bm.faces.new((a[j], a[(j + 1) % lati], b[(j + 1) % lati], b[j]))
    if not chiuso:
        bm.faces.new(giri[0])
        bm.faces.new(giri[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    c._unisci(bm, tinta, tipo, (0, 0, 0), **come)


def foglia(c, piede, verso, lunga, tinta):
    """Una foglia a rombo, piegata in mezzo, visibile dalle due parti."""
    o, d = Vector(piede), Vector(verso).normalized()
    q = d.cross(Vector((0, 1, 0)))
    q = q.normalized() if q.length > 0.05 else Vector((1, 0, 0))
    su = q.cross(d).normalized()
    if su.y < 0:
        su, q = -su, -q
    mezzo = o + d * lunga * 0.5 + su * lunga * 0.08
    punti = [o, mezzo + q * lunga * 0.3, o + d * lunga, mezzo - q * lunga * 0.3]
    normale = (punti[1] - o).cross(punti[2] - o)
    if normale.dot(su) < 0:
        punti = punti[::-1]
    maglia(c, punti, [(0, 1, 2, 3)], tinta, "paint")
    maglia(c, [p - su * 0.002 for p in punti], [(3, 2, 1, 0)], tinta, "paint")


def chioma(c, centro, raggi, quante, lunga, tinte=VERDI):
    for _ in range(quante):
        while True:
            d = Vector((caso.uniform(-1, 1), caso.uniform(-1, 1), caso.uniform(-1, 1)))
            if 0.25 < d.length < 1:
                break
        p = Vector(centro) + Vector((d.x * raggi[0], d.y * raggi[1], d.z * raggi[2]))
        fuori = d.normalized() + Vector((caso.uniform(-0.6, 0.6), caso.uniform(-0.2, 0.7), caso.uniform(-0.6, 0.6)))
        foglia(c, p, fuori, lunga * caso.uniform(0.75, 1.25), caso.choice(tinte))


def frutto(c, dove, r, tinta, **come):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
    c._unisci(bm, tinta, "paint", dove, **come)


def bullone(c, dove, n, r=0.014, tinta=ACCIAIO_CHIARO):
    disco(c, dove, n, r, tinta, 6, "metal")


# ------------------------------------------------------------------ pavimento: lastre di cemento con i giunti
k.lastra([(-X, -0.005, Z), (X, -0.005, Z), (X, -0.005, -Z), (-X, -0.005, -Z)], FUGA, "concrete", peso=0.2)
for i in range(6):
    for j in range(5):
        x0, z0 = -X + i * 1.5 + 0.006, -Z + j * 1.4 + 0.006
        x1, z1 = x0 + 1.488, z0 + 1.388
        k.lastra([(x0, 0, z1), (x1, 0, z1), (x1, 0, z0), (x0, 0, z0)], PIETRA[(i * 3 + j * 5) % 4], "concrete", peso=0.9)
# Attorno al volano: la piastra imbullonata e il cerchio color ocra che dice di non avvicinarsi.
VX, VY, VZ, VR = 0.3, 1.05, -0.3, 0.8
k.scatola((VX, 0.006, VZ), (1.1, 0.012, 1.7), "#7f858b", "metal", r=0.004, peso=1.3)
for dx in (-0.5, 0.5):
    for dz in (-0.8, -0.27, 0.27, 0.8):
        bullone(k, (VX + dx, 0.0135, VZ + dz), (0, 1, 0), 0.018)
arco(k, (VX, 0.002, VZ), (0, 1, 0), 1.03, 1.085, 0, 360, OCRA, 32)
# La canalina di rame nel pavimento, dal volano al quadro sulla parete nord.
for dx, tinta in ((-0.035, RAME), (0.035, RAME_SCURO)):
    k.tubo([(VX + 0.45 + dx, 0.014, VZ - 0.8), (1.62 + dx, 0.014, -2.2), (1.62 + dx, 0.014, -3.4)], 0.014, tinta, "metal", lati=5, curva=0.2)

# ------------------------------------------------------------------ pareti: cemento chiaro con i fori dei casseri
for lato, parti in (("nord", [(-X, X)]), ("est", [(-Z, Z)]), ("sud", [(-X, X)]), ("ovest", [(-Z, -PORTA / 2), (PORTA / 2, Z)])):
    t, meta = LATI[lato]
    normale = Vector(t(0, 0, 1)) - Vector(t(0, 0, 0))
    for a, b in parti:
        k.lastra([t(a, 1.12), t(b, 1.12), t(b, ALTO), t(a, ALTO)], CEMENTO, "plaster", peso=0.75)
        k.lastra([t(a, 0), t(b, 0), t(b, 1.12), t(a, 1.12)], CEMENTO_BASSO, "concrete", peso=0.7)
        pezzo(lato, (a + b) / 2, 0.06, 0.012, (b - a, 0.12, 0.024), FERRO, "metal", r=0, peso=0.3)
        pezzo(lato, (a + b) / 2, 1.13, 0.018, (b - a, 0.045, 0.036), RAME, "metal", r=0.006, peso=0.5)
    u = -meta + 0.75
    while u < meta:
        if lato != "ovest":
            quadro(k, t(u, (1.15 + ALTO) / 2, 0.002), normale, -0.006, 0.006, -(ALTO - 1.15) / 2, (ALTO - 1.15) / 2, "#958e80", "concrete")
            for y in (1.65, 3.05):
                for s in ((-0.5, 0.5) if y < 2 else (0.5,)):
                    if abs(u + s) < meta - 0.1:
                        disco(k, t(u + s, y, 0.003), normale, 0.022, "#807a6e", 6)
        u += 1.5
    # La passerella dei cavi in alto, tutto attorno.
    pezzo(lato, 0, 3.75, 0.09, (2 * meta, 0.025, 0.16), FERRO, r=0, peso=0.4)
    pezzo(lato, 0, 3.79, 0.17, (2 * meta, 0.06, 0.012), ACCIAIO, r=0, peso=0.4)
    u = -meta + 0.4
    while u < meta:
        pezzo(lato, u, 3.71, 0.08, (0.03, 0.05, 0.15), FERRO_SCURO, r=0)
        u += 1.6
    for d, y, r, tinta in ((0.07, 3.805, 0.022, RAME), (0.12, 3.8, 0.015, NERO)):
        k.tubo([t(-meta + 0.12, y, d), t(meta - 0.12, y, d)], r, tinta, "metal", lati=4)

# Sopra la porta il muro continua.
t = LATI["ovest"][0]
k.lastra([t(-PORTA / 2, PORTA_ALTA), t(PORTA / 2, PORTA_ALTA), t(PORTA / 2, ALTO), t(-PORTA / 2, ALTO)], CEMENTO, "plaster", peso=0.6)

# ------------------------------------------------------------------ soffitto, travi e il camino di luce
CX0, CX1, CZ0, CZ1 = 2.85, 4.3, 0.15, 2.35
for x0, x1, z0, z1 in ((-X, CX0, -Z, Z), (CX1, X, -Z, Z), (CX0, CX1, -Z, CZ0), (CX0, CX1, CZ1, Z)):
    k.lastra([(x0, ALTO, z0), (x1, ALTO, z0), (x1, ALTO, z1), (x0, ALTO, z1)], SOFFITTO, "concrete", peso=0.35)
for z in (-2.25, -0.18, 2.75):
    k.scatola((0, ALTO - 0.15, z), (2 * X, 0.3, 0.26), "#b3ac9d", "concrete", r=0.018, peso=0.45)
for x in (-2.3, 0.45):
    k.scatola((x, ALTO - 0.06, 0), (0.2, 0.12, 2 * Z), "#aaa394", "concrete", r=0.014, peso=0.35)
CIMA = 6.25
xm, zm = (CX0 + CX1) / 2, (CZ0 + CZ1) / 2
for angoli in (
    [(CX0, ALTO, CZ1), (CX0, ALTO, CZ0), (CX0, CIMA, CZ0), (CX0, CIMA, CZ1)],
    [(CX1, ALTO, CZ0), (CX1, ALTO, CZ1), (CX1, CIMA, CZ1), (CX1, CIMA, CZ0)],
    [(CX0, ALTO, CZ0), (CX1, ALTO, CZ0), (CX1, CIMA, CZ0), (CX0, CIMA, CZ0)],
    [(CX1, ALTO, CZ1), (CX0, ALTO, CZ1), (CX0, CIMA, CZ1), (CX1, CIMA, CZ1)],
):
    k.lastra(angoli, "#e8dcb8", "plaster", peso=0.7)
quadro(luci, (xm, CIMA, zm), (0, -1, 0), -(CX1 - CX0) / 2, (CX1 - CX0) / 2, -(CZ1 - CZ0) / 2, (CZ1 - CZ0) / 2, SOLE)
# La bocca del camino: una cornice di legno e rame che scende sotto il soffitto, con il suo filo di sole.
for z in (CZ0 - 0.04, CZ1 + 0.04):
    k.scatola((xm, ALTO - 0.1, z), (CX1 - CX0 + 0.16, 0.24, 0.08), LEGNO, "wood", r=0.012, peso=0.8)
    k.scatola((xm, ALTO - 0.232, z), (CX1 - CX0 + 0.18, 0.028, 0.1), RAME, "metal", r=0.007, peso=0.5)
for x in (CX0 - 0.04, CX1 + 0.04):
    k.scatola((x, ALTO - 0.1, zm), (0.08, 0.24, CZ1 - CZ0), LEGNO, "wood", r=0.012, peso=0.8)
    k.scatola((x, ALTO - 0.232, zm), (0.1, 0.028, CZ1 - CZ0), RAME, "metal", r=0.007, peso=0.5)
for x, n in ((CX0 + 0.004, (1, 0, 0)), (CX1 - 0.004, (-1, 0, 0))):
    quadro(luci, (x, ALTO + 0.04, zm), n, -1.05, 1.05, -0.012, 0.012, "#ffe6a0")
# Due lame inclinate che girano il sole verso le piante.
for x, z in ((3.2, zm), (3.95, zm)):
    k.scatola((x, ALTO + 0.55, z), (0.22, 0.014, CZ1 - CZ0 - 0.06), ACCIAIO_CHIARO, "metal", r=0, rz=0.55, peso=0.4)


def pendente(x, y, z, r=0.2, tinta=OCRA):
    """Lampada da officina appesa: paralume smaltato, il suo bordo e il disco acceso."""
    k.tubo([(x, y + 0.24, z), (x, ALTO - 0.02, z)], 0.006, NERO, lati=3)
    k.tornio((x, y, z), [(r, 0), (r * 0.95, 0.045), (r * 0.62, 0.13), (r * 0.3, 0.17), (r * 0.22, 0.25)], tinta, "paint", 14)
    arco(k, (x, y - 0.001, z), (0, -1, 0), r * 0.84, r * 1.03, 0, 360, ACCIAIO_CHIARO, 14, "metal")
    disco(luci, (x, y - 0.002, z), (0, -1, 0), r * 0.82, "#ffe4ac", 14)


# ------------------------------------------------------------------ il volano: ciò che gira
def corona():
    tornito_x(volano, (VX, VY, VZ), [(VR, -0.05), (VR, 0.05), (VR - 0.02, 0.072), (0.665, 0.072), (0.645, 0.05), (0.645, -0.05), (0.665, -0.072), (VR - 0.02, -0.072)],
              "#c4cacf", "metal", 40, chiuso=True)
    # La fascia ocra sulla faccia che si vede, con le viti.
    arco(volano, (VX - 0.074, VY, VZ), (-1, 0, 0), 0.692, 0.748, 0, 360, OCRA, 40)
    for i in range(12):
        a = (i + 0.5) / 12 * math.tau
        bullone(volano, (VX - 0.076, VY + 0.72 * math.sin(a), VZ + 0.72 * math.cos(a)), (-1, 0, 0), 0.015)


corona()
for i in range(6):
    a = i / 6 * math.tau
    co, si = math.cos(a), math.sin(a)
    # Raggio rastremato: largo al mozzo, stretto alla corona.
    nervo = lambda r, w, dx: (VX + dx, VY + r * si + w * co, VZ + r * co - w * si)
    punti = [nervo(r, w, dx) for dx in (-0.032, 0.032) for r, w in ((0.14, -0.06), (0.66, -0.035), (0.66, 0.035), (0.14, 0.06))]
    bm = bmesh.new()
    v = [bm.verts.new(P(*p)) for p in punti]
    for f in ((0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
        bm.faces.new([v[j] for j in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.009, segments=1, affect="EDGES")
    volano._unisci(bm, "#737980", "metal", (0, 0, 0))
tornito_x(volano, (VX, VY, VZ), [(0.155, -0.085), (0.18, -0.06), (0.18, 0.06), (0.155, 0.085)], FERRO, "metal", 20)
tornito_x(volano, (VX, VY, VZ), [(0.065, -0.112), (0.085, -0.095), (0.085, -0.084)], RAME, "metal", 14)
for i in range(6):
    a = (i + 0.5) / 6 * math.tau
    bullone(volano, (VX - 0.087, VY + 0.128 * math.sin(a), VZ + 0.128 * math.cos(a)), (-1, 0, 0), 0.018)
# Il contrappeso, in basso quando è fermo.
tacche = 9
punti = []
for i in range(tacche + 1):
    a = math.radians(-118 + 56 * i / tacche)
    for r, dx in ((0.46, -0.108), (0.66, -0.108), (0.46, -0.055), (0.66, -0.055)):
        punti.append((VX + dx, VY + r * math.sin(a), VZ + r * math.cos(a)))
facce = []
for i in range(tacche):
    a, b = 4 * i, 4 * (i + 1)
    facce += [(a, a + 1, b + 1, b), (a + 1, a + 3, b + 3, b + 1), (b, b + 2, a + 2, a)]
facce += [(0, 2, 3, 1), (4 * tacche, 4 * tacche + 1, 4 * tacche + 3, 4 * tacche + 2)]
maglia(volano, punti, facce, FERRO_SCURO, "metal")
for gradi in (-108, -90, -72):
    a = math.radians(gradi)
    bullone(volano, (VX - 0.111, VY + 0.56 * math.sin(a), VZ + 0.56 * math.cos(a)), (-1, 0, 0), 0.026)
# La maniglia di legno a un quarto di giro, sul raggio a sud: il suo collare è arancione, si può usare.
MZ = VZ + 0.54
volano.scatola((VX - 0.05, VY, MZ), (0.04, 0.12, 0.17), FERRO_SCURO, "metal", r=0.01)
tornito_x(volano, (VX, VY, MZ), [(0.022, -0.07), (0.022, -0.105)], ACCIAIO_CHIARO, "metal", 10)
tornito_x(volano, (VX, VY, MZ), [(0.048, -0.105), (0.048, -0.122)], ARANCIO, "paint", 12)
tornito_x(volano, (VX, VY, MZ), [(0.032, -0.122), (0.043, -0.17), (0.035, -0.215), (0.044, -0.255), (0.026, -0.275)], LEGNO_CHIARO, "wood", 12)
# La puleggia dietro, per la cinghia.
tornito_x(volano, (VX, VY, VZ), [(0.17, 0.15), (0.2, 0.17), (0.2, 0.19), (0.17, 0.21)], FERRO, "metal", 14)

# ------------------------------------------------------------------ il suo telaio: fermo
AO, AE = VX - 0.33, VX + 0.33  # i due cavalletti, davanti e dietro la ruota
k.tubo([(AO - 0.02, VY, VZ), (AE + 0.04, VY, VZ)], 0.045, ACCIAIO_CHIARO, "metal", lati=10)
for x, n in ((AO, (-1, 0, 0)), (AE, (1, 0, 0))):
    for s in (-1, 1):
        trave(k, (x, 0.07, VZ + s * 0.56), (x, VY - 0.03, VZ + s * 0.07), 0.075, 0.06, OCRA)
        k.scatola((x, 0.027, VZ + s * 0.57), (0.16, 0.03, 0.22), OCRA_SCURA, "metal", r=0.008)
        for d in (-0.07, 0.07):
            bullone(k, (x, 0.044, VZ + s * 0.57 + d), (0, 1, 0), 0.018)
    trave(k, (x, 0.42, VZ - 0.37), (x, 0.42, VZ + 0.37), 0.05, 0.05, OCRA)
    k.scatola((x, VY, VZ), (0.09, 0.17, 0.2), OCRA_SCURA, "metal", r=0.022)
    disco(k, (x + n[0] * 0.047, VY, VZ), n, 0.058, RAME, 12, "metal")
    disco(k, (x + n[0] * 0.049, VY, VZ), n, 0.024, ACCIAIO_CHIARO, 8, "metal")
    for dy in (-0.06, 0.06):
        for dz in (-0.075, 0.075):
            bullone(k, (x + n[0] * 0.047, VY + dy, VZ + dz), n, 0.011)
for z in (VZ - 0.57, VZ + 0.57):
    trave(k, (AO, 0.06, z), (AE, 0.06, z), 0.07, 0.07, FERRO)
# Il contagiri, sul cavalletto davanti: quadrante chiaro, lancetta e il segno verde da raggiungere.
gx, gy, gz = AO - 0.05, 0.74, VZ - 0.43
k.tubo([(AO, 0.52, VZ - 0.33), (gx + 0.03, gy - 0.1, gz)], 0.018, FERRO, "metal", lati=5)
tornito_x(k, (gx, gy, gz), [(0.135, 0.045), (0.135, -0.01), (0.12, -0.02)], RAME, "metal", 18)
disco(k, (gx - 0.023, gy, gz), (-1, 0, 0), 0.108, AVORIO, 18)
for i in range(9):
    raggio_piatto(k, (gx - 0.0245, gy, gz), (-1, 0, 0), 200 - i * 27.5, 0.078, 0.098, 0.007, NERO)
arco(k, (gx - 0.025, gy, gz), (-1, 0, 0), 0.062, 0.078, 70, 38, "#4e9a3c", 4)
raggio_piatto(k, (gx - 0.027, gy, gz), (-1, 0, 0), 196, -0.015, 0.09, 0.012, ROSSO, 0.2)
disco(k, (gx - 0.028, gy, gz), (-1, 0, 0), 0.016, NERO, 8)
# La cinghia scende alla dinamo, con la sua lampada (spenta: il volano è fermo o quasi).
DX, DY, DZ = VX + 0.18, 0.2, VZ + 0.56
for a, b in (((DX, VY + 0.19, VZ + 0.05), (DX, DY + 0.08, DZ + 0.06)), ((DX, VY - 0.17, VZ - 0.08), (DX, DY - 0.06, DZ - 0.06))):
    trave(k, a, b, 0.035, 0.012, NERO, "fabric", r=0)
tornito_x(k, (DX, DY, DZ), [(0.08, -0.025), (0.08, 0.025)], FERRO, "metal", 14)
tornito_x(k, (DX, DY, DZ), [(0.12, 0.035), (0.135, 0.06), (0.135, 0.2), (0.11, 0.22)], "#3f6a6c", "metal", 16)
for i in range(5):
    tornito_x(k, (DX, DY, DZ), [(0.146, 0.08 + i * 0.025), (0.146, 0.09 + i * 0.025)], "#33585a", "metal", 12)
k.scatola((DX + 0.13, 0.04, DZ), (0.2, 0.06, 0.3), FERRO_SCURO, "metal", r=0.01)
k.tubo([(DX + 0.19, 0.3, DZ), (DX + 0.22, 0.62, DZ + 0.02), (DX + 0.22, 0.75, DZ + 0.02)], 0.012, RAME, "metal", lati=5, curva=0.08)
k.cilindro((DX + 0.22, 0.775, DZ + 0.02), 0.03, 0.036, 0.05, NERO, "paint", 10, r=0)
k.tornio((DX + 0.22, 0.8, DZ + 0.02), [(0.025, 0), (0.05, 0.035), (0.055, 0.07), (0.036, 0.11), (0.012, 0.125)], "#d9d4c4", "paint", 10)


# Il guanto di cuoio lasciato sulla base, l'oliatore e la chiave inglese.
def guanto(x, y, z, giro):
    co, si = math.cos(giro), math.sin(giro)
    q = lambda u, w: (x + u * co + w * si, z - u * si + w * co)
    k.scatola((x, y, z), (0.11, 0.032, 0.12), "#b98a4e", "fabric", r=0.012, ry=giro)
    for i in range(4):
        cx, cz = q(-0.04 + i * 0.027, -0.095 + abs(i - 1.5) * 0.008)
        k.scatola((cx, y - 0.003, cz), (0.022, 0.022, 0.085), "#b98a4e", "fabric", r=0.008, ry=giro)
    cx, cz = q(0.075, -0.015)
    k.scatola((cx, y - 0.004, cz), (0.03, 0.024, 0.07), "#a97a40", "fabric", r=0.009, ry=giro - 0.6)
    cx, cz = q(0, 0.085)
    k.scatola((cx, y, cz), (0.115, 0.04, 0.06), "#8a2f27", "fabric", r=0.012, ry=giro)


guanto(VX + 0.02, 0.03, VZ + 0.76, 0.7)
ox, oz = VX + 0.28, VZ - 0.77
k.tornio((ox, 0.012, oz), [(0.075, 0), (0.08, 0.02), (0.078, 0.09), (0.055, 0.125), (0.022, 0.14), (0.022, 0.16)], RAME, "metal", 14)
k.tubo([(ox, 0.16, oz), (ox - 0.06, 0.24, oz), (ox - 0.2, 0.25, oz - 0.02)], 0.008, RAME, "metal", lati=5, curva=0.05)
k.tubo([(ox + 0.07, 0.04, oz), (ox + 0.13, 0.08, oz), (ox + 0.08, 0.13, oz)], 0.009, RAME_SCURO, "metal", lati=3)
trave(k, (VX - 0.38, 0.022, VZ - 0.7), (VX - 0.12, 0.022, VZ - 0.83), 0.032, 0.014, ACCIAIO_CHIARO, r=0.004)
for x, z, a in ((VX - 0.39, VZ - 0.695, 2.7), (VX - 0.11, VZ - 0.835, -0.45)):
    arco(k, (x, 0.031, z), (0, 1, 0), 0.018, 0.04, math.degrees(a) + 40, math.degrees(a) + 320, ACCIAIO_CHIARO, 7, "metal")

pendente(VX - 1.05, 3.05, VZ, 0.24)

# ------------------------------------------------------------------ la parete delle batterie (nord)
BX0, BX1, BZ0, BZ1 = -2.9, 1.3, -3.47, -2.88
montanti = [BX0 + 0.03 + i * (BX1 - BX0 - 0.06) / 4 for i in range(5)]
for x in montanti:
    for z in (BZ0 + 0.03, BZ1 - 0.03):
        k.scatola((x, 1.12, z), (0.05, 2.24, 0.05), FERRO_SCURO, "metal", r=0.006, peso=0.6)
PIANI = (0.14, 0.84, 1.54)
for y in (*PIANI, 2.22):
    k.scatola(((BX0 + BX1) / 2, y - 0.022, (BZ0 + BZ1) / 2), (BX1 - BX0, 0.044, BZ1 - BZ0), OCRA if y > 2 else FERRO, "metal", r=0.008, peso=0.7)
for piano, y in enumerate(PIANI):
    for v in range(4):
        x0, x1 = montanti[v] + 0.035, montanti[v + 1] - 0.035
        passo = (x1 - x0) / 3
        poli = []
        for i in range(3):
            x = x0 + passo * (i + 0.5)
            # Casse scure da accumulatore: il chiaro della stanza resta al volano.
            cassa = ("#59636b", "#59636b", "#4d6668")[(v + piano) % 3]
            k.scatola((x, y + 0.21, -3.13), (passo - 0.045, 0.42, 0.42), cassa, "paint", r=0.022, peso=0.75)
            k.scatola((x, y + 0.44, -3.13), (passo - 0.035, 0.045, 0.43), FERRO_SCURO, "paint", r=0, peso=0.6)
            # Il fronte: la fascia di rame e i segni dei due poli.
            quadro(k, (x, y + 0.27, -2.918), (0, 0, 1), -passo / 2 + 0.06, passo / 2 - 0.06, -0.012, 0.012, RAME, "metal")
            for s, largo in ((-1, 0.022), (1, 0.022)):
                quadro(k, (x + s * 0.085, y + 0.36, -2.917), (0, 0, 1), -largo, largo, -0.006, 0.006, "#d9d4c4")
            quadro(k, (x - 0.085, y + 0.36, -2.9165), (0, 0, 1), -0.006, 0.006, -0.022, 0.022, "#d9d4c4")
            stato = LIME if (v * 3 + i + piano * 5) % 13 else "#ffb347"
            quadro(luci, (x + passo / 2 - 0.085, y + 0.07, -2.917), (0, 0, 1), -0.036, 0.036, -0.015, 0.015, stato)
            for s, tinta in ((-1, ROSSO), (1, NERO)):
                # Del morsetto si vedono il sopra e il davanti.
                quadro(k, (x + s * 0.085, y + 0.51, -3.0), (0, 1, 0), -0.025, 0.025, -0.025, 0.025, tinta)
                quadro(k, (x + s * 0.085, y + 0.486, -2.975), (0, 0, 1), -0.025, 0.025, -0.024, 0.024, tinta)
            poli.append(x)
        # Le piastrine che li collegano in serie, da un polo al successivo.
        for a, b in zip(poli, poli[1:]):
            quadro(k, ((a + b) / 2, y + 0.514, -3.0), (0, 1, 0), -(b - a) / 2 + 0.085, (b - a) / 2 - 0.085, -0.017, 0.017, RAME, "metal")
            quadro(k, ((a + b) / 2, y + 0.504, -2.983), (0, 0, 1), -(b - a) / 2 + 0.085, (b - a) / 2 - 0.085, -0.01, 0.01, RAME_SCURO, "metal")
        k.tubo([(poli[0] - 0.085, y + 0.51, -3.0), (poli[0] - 0.115, y + 0.56, -3.1), (poli[0] - 0.115, y + 0.6, -3.35)], 0.014, "#a63a30", lati=3)
    # La barra di rame che raccoglie il piano.
    k.tubo([(BX0 + 0.08, y + 0.6, -3.35), (BX1 - 0.08, y + 0.6, -3.35)], 0.018, RAME, "metal", lati=5)
# Sopra: il regolatore di carica, con il quadrante, la colonna delle tacche e le spie.
QX = -0.8
k.scatola((QX, 2.76, -3.38), (1.5, 0.82, 0.2), OCRA, "metal", r=0.03, peso=1.3)
k.scatola((QX, 2.76, -3.275), (1.38, 0.7, 0.02), FERRO_SCURO, "metal", r=0.008, peso=1.4)
disco(k, (QX - 0.36, 2.78, -3.262), (0, 0, 1), 0.24, RAME, 24, "metal")
disco(k, (QX - 0.36, 2.78, -3.258), (0, 0, 1), 0.205, AVORIO, 24)
for i in range(11):
    raggio_piatto(k, (QX - 0.36, 2.74, -3.255), (0, 0, 1), 160 - i * 14, 0.15, 0.185, 0.009, NERO)
raggio_piatto(k, (QX - 0.36, 2.74, -3.253), (0, 0, 1), 62, -0.02, 0.165, 0.016, ROSSO, 0.2)
disco(k, (QX - 0.36, 2.74, -3.251), (0, 0, 1), 0.028, NERO, 10)
for i in range(7):
    y = 2.53 + i * 0.075
    quadro(luci if i < 5 else k, (QX + 0.12, y, -3.262), (0, 0, 1), -0.07, 0.07, 0, 0.05, "#8fdc14" if i < 5 else "#30352c")
for i in range(3):
    for j in range(2):
        x, y = QX + 0.36 + i * 0.11, 2.63 + j * 0.2
        k.cilindro((x, y, -3.25), 0.028, 0.032, 0.04, ACCIAIO_CHIARO if j else NERO, "metal", 10, r=0, rx=math.pi / 2)
for x in (QX - 0.62, QX, QX + 0.62):
    k.tubo([(x, 2.35, -3.35), (x, 2.22, -3.35)], 0.022, RAME, "metal", lati=6)
for x, y in ((-2.6, 2.46), (1.0, 2.46)):
    k.tubo([(QX + (0.75 if x > QX else -0.75), 2.6, -3.43), (x, 2.6, -3.43), (x, 2.2, -3.4)], 0.028, RAME, "metal", lati=6, curva=0.15)
# La lampada lineare sopra la parete.
k.scatola((QX, 3.42, -3.15), (3.4, 0.07, 0.12), FERRO, "metal", r=0.014, peso=0.6)
quadro(luci, (QX, 3.383, -3.15), (0, -1, 0), -1.66, 1.66, -0.04, 0.04, "#ffe9bc")
for x in (QX - 1.4, QX + 1.4):
    k.tubo([(x, 3.43, -3.5), (x, 3.43, -3.2)], 0.014, FERRO, "metal", lati=4)
# La spazzola e la chiave isolata, lasciate sull'ultimo ripiano.
trave(k, (-2.4, 2.245, -3.05), (-2.12, 2.245, -3.0), 0.05, 0.03, LEGNO, "wood")
trave(k, (-2.04, 2.238, -3.08), (-1.82, 2.238, -2.99), 0.03, 0.018, ROSSO, "paint", r=0.005)

# La bobina di cavo nell'angolo fra batterie e banco.
for x in (1.49, 1.79):
    tornito_x(k, (x, 0.27, -3.17), [(0.27, -0.022), (0.27, 0.022)], LEGNO, "wood", 16)
    disco(k, (x + (0.024 if x > 1.6 else -0.024), 0.27, -3.17), (1 if x > 1.6 else -1, 0, 0), 0.04, NERO, 8)
tornito_x(k, (1.64, 0.27, -3.17), [(0.15, -0.13), (0.17, -0.06), (0.17, 0.06), (0.15, 0.13)], RAME_SCURO, "metal", 16)
k.tubo([(1.66, 0.43, -3.12), (1.7, 0.25, -2.94), (1.66, 0.025, -2.86), (1.9, 0.025, -2.72)], 0.012, RAME, "metal", lati=4, curva=0.1)
# L'orologio di parete: quando serve di più.
disco(k, (1.62, 2.75, -3.47), (0, 0, 1), 0.27, RAME, 24, "metal")
disco(k, (1.62, 2.75, -3.462), (0, 0, 1), 0.232, AVORIO, 24)
for i in range(12):
    raggio_piatto(k, (1.62, 2.75, -3.458), (0, 0, 1), i * 30, 0.18, 0.215, 0.018 if i % 3 == 0 else 0.009, NERO)
raggio_piatto(k, (1.62, 2.75, -3.455), (0, 0, 1), 92, -0.02, 0.175, 0.014, NERO, 0.3)
raggio_piatto(k, (1.62, 2.75, -3.453), (0, 0, 1), 118, -0.02, 0.115, 0.022, NERO, 0.4)

# ------------------------------------------------------------------ il banco del contatore
MX0, MX1, MZ0, MZ1, MH = 2.02, 4.2, -3.44, -2.68, 0.92
k.scatola(((MX0 + MX1) / 2, MH - 0.03, (MZ0 + MZ1) / 2), (MX1 - MX0, 0.06, MZ1 - MZ0), LEGNO, "wood", r=0.014, peso=2.0)
for x in (MX0 + 0.07, MX1 - 0.07):
    for z in (MZ0 + 0.07, MZ1 - 0.07):
        k.scatola((x, (MH - 0.06) / 2, z), (0.055, MH - 0.06, 0.055), FERRO_SCURO, "metal", r=0.008)
    trave(k, (x, 0.22, MZ0 + 0.07), (x, 0.22, MZ1 - 0.07), 0.035, 0.035, FERRO_SCURO)
k.scatola(((MX0 + MX1) / 2, 0.25, (MZ0 + MZ1) / 2), (MX1 - MX0 - 0.14, 0.035, MZ1 - MZ0 - 0.1), LEGNO_SCURO, "wood", r=0.007, peso=0.8)
for x, w, h, tinta in ((2.4, 0.4, 0.24, "#557a7c"), (2.88, 0.32, 0.18, OCRA_SCURA), (3.78, 0.46, 0.28, "#8a8272")):
    k.scatola((x, 0.268 + h / 2, -3.08), (w, h, 0.46), tinta, "paint", r=0.018, peso=0.6)
    quadro(k, (x, 0.268 + h * 0.6, -2.847), (0, 0, 1), -w * 0.2, w * 0.2, -0.02, 0.02, AVORIO)
# La spalliera di legno su cui sta il contatore.
k.scatola(((MX0 + MX1) / 2, 1.68, -3.47), (2.16, 1.46, 0.045), "#9a7048", "wood", r=0.01, peso=1.5)
for x in (MX0 + 0.06, MX1 - 0.06):
    for y in (1.02, 2.34):
        bullone(k, (x, y, -3.445), (0, 0, 1), 0.018)
# Il contatore: cassa scura, quadrante grande, tacca rossa e lancetta.
CMX, CMY = 3.1, 1.7
k.scatola((CMX, CMY, -3.37), (0.86, 0.78, 0.15), FERRO_SCURO, "paint", r=0.06, peso=1.6)
disco(k, (CMX, CMY + 0.01, -3.29), (0, 0, 1), 0.345, RAME, 32, "metal")
disco(k, (CMX, CMY + 0.01, -3.286), (0, 0, 1), 0.31, "#f1ead4", 32)
cy = CMY - 0.06
arco(k, (CMX, cy, -3.283), (0, 0, 1), 0.2, 0.265, 50, 28, ROSSO, 5)
for i in range(13):
    raggio_piatto(k, (CMX, cy, -3.281), (0, 0, 1), 152 - i * 10.33, 0.215 if i % 2 == 0 else 0.235, 0.265, 0.014 if i % 2 == 0 else 0.008, NERO)
raggio_piatto(k, (CMX, cy, -3.278), (0, 0, 1), 50, 0.17, 0.29, 0.02, ROSSO)
arco(k, (CMX, cy, -3.28), (0, 0, 1), 0.195, 0.205, 28, 152, NERO, 12)
raggio_piatto(k, (CMX, cy, -3.272), (0, 0, 1), 128, -0.05, 0.25, 0.024, NERO, 0.15)
k.cilindro((CMX, cy, -3.275), 0.04, 0.032, 0.03, RAME_SCURO, "metal", 12, r=0, rx=math.pi / 2)
for x in (-0.37, 0.37):
    for y in (-0.33, 0.33):
        bullone(k, (CMX + x, CMY + y, -3.293), (0, 0, 1), 0.017)
quadro(luci, (CMX, CMY - 0.355, -3.293), (0, 0, 1), -0.03, 0.03, -0.012, 0.012, LIME)
# La levetta generale, a destra: impugnatura arancione.
k.scatola((3.83, 1.72, -3.4), (0.3, 0.5, 0.09), OCRA, "metal", r=0.025, peso=1.6)
quadro(k, (3.83, 1.72, -3.353), (0, 0, 1), -0.022, 0.022, -0.15, 0.15, NERO)
k.cilindro((3.83, 1.72, -3.34), 0.045, 0.045, 0.05, FERRO_SCURO, "metal", 12, r=0, rx=math.pi / 2)
for s in (-1, 1):
    trave(k, (3.83 + s * 0.055, 1.72, -3.33), (3.83 + s * 0.055, 1.89, -3.24), 0.02, 0.028, ACCIAIO_CHIARO, r=0.004)
k.tubo([(3.76, 1.9, -3.235), (3.9, 1.9, -3.235)], 0.026, ARANCIO, lati=8)
for x in (3.72, 3.94):
    bullone(k, (x, 1.93, -3.353), (0, 0, 1), 0.012)
    bullone(k, (x, 1.51, -3.353), (0, 0, 1), 0.012)
# Le due colonne del consumo, a sinistra: tubi con il livello e le tacche.
for x, alto, tinta in ((2.27, 0.16, OCRA), (2.47, 0.5, RAME)):
    k.scatola((x, 1.68, -3.43), (0.14, 0.82, 0.04), AVORIO, "paint", r=0.01, peso=1.4)
    k.tubo([(x, 1.33, -3.38), (x, 1.33 + alto, -3.38)], 0.034, tinta, lati=8)
    k.tubo([(x, 1.33 + alto, -3.38), (x, 2.03, -3.38)], 0.026, "#b9c6c4", "metal", lati=8)
    for y in (1.3, 2.05):
        k.cilindro((x, y, -3.38), 0.045, 0.045, 0.045, RAME_SCURO, "metal", 10, r=0)
    for i in range(6):
        quadro(k, (x + 0.052, 1.42 + i * 0.11, -3.408), (0, 0, 1), -0.014, 0.014, -0.004, 0.004, NERO)
# La presa multipla con quattro posti e le spine.
k.scatola((2.9, MH + 0.028, -2.98), (0.66, 0.056, 0.12), AVORIO, "paint", r=0.016, peso=2.0)
POSTI = [2.67 + i * 0.145 for i in range(4)]
for i, x in enumerate(POSTI):
    disco(k, (x, MH + 0.0575, -2.98), (0, 1, 0), 0.042, "#c9c1aa", 12)
    for s in (-1, 1):
        disco(k, (x + s * 0.016, MH + 0.058, -2.98), (0, 1, 0), 0.007, NERO, 6)
quadro(luci, (2.595, MH + 0.058, -2.98), (0, 1, 0), -0.009, 0.009, -0.022, 0.022, "#ff8a3c")
# La lampadina sul suo zoccolo, il bollitore e il fornetto: ognuno con la sua spina.
lx, lz = 2.25, -2.92
k.cilindro((lx, MH + 0.02, lz), 0.075, 0.065, 0.04, LEGNO_SCURO, "wood", 14, r=0.006)
k.cilindro((lx, MH + 0.065, lz), 0.032, 0.032, 0.05, ACCIAIO, "metal", 10, r=0)
k.tornio((lx, MH + 0.09, lz), [(0.028, 0), (0.035, 0.025), (0.062, 0.07), (0.066, 0.105), (0.048, 0.145), (0.018, 0.162)], "#f3eedc", "paint", 12)
bx, bz = 3.48, -3.02
k.cilindro((bx, MH + 0.02, bz), 0.12, 0.12, 0.04, NERO, "paint", 18, r=0.008)
k.tornio((bx, MH + 0.04, bz), [(0.105, 0), (0.115, 0.03), (0.105, 0.16), (0.082, 0.225), (0.05, 0.245), (0.018, 0.25)], "#c9cfd3", "metal", 18)
k.cilindro((bx, MH + 0.305, bz), 0.022, 0.028, 0.035, NERO, "paint", 10, r=0.004)
k.tubo([(bx + 0.09, MH + 0.23, bz), (bx + 0.17, MH + 0.24, bz), (bx + 0.17, MH + 0.07, bz), (bx + 0.1, MH + 0.07, bz)], 0.018, NERO, lati=6, curva=0.05)
k.tubo([(bx - 0.08, MH + 0.14, bz), (bx - 0.14, MH + 0.21, bz), (bx - 0.165, MH + 0.23, bz)], 0.02, "#b4babf", "metal", lati=6)
fx, fz = 3.93, -3.04
k.scatola((fx, MH + 0.17, fz), (0.46, 0.3, 0.36), "#5c7d7e", "paint", r=0.028, peso=1.8)
quadro(k, (fx - 0.055, MH + 0.165, fz + 0.182), (0, 0, 1), -0.155, 0.155, -0.105, 0.105, "#23201c", "metal")
for d in (-0.02, -0.065):
    quadro(k, (fx - 0.055, MH + 0.165 + d, fz + 0.183), (0, 0, 1), -0.135, 0.135, -0.003, 0.003, ACCIAIO)
k.tubo([(fx - 0.18, MH + 0.285, fz + 0.205), (fx + 0.07, MH + 0.285, fz + 0.205)], 0.012, ACCIAIO_CHIARO, "metal", lati=6)
for i in range(3):
    k.cilindro((fx + 0.16, MH + 0.25 - i * 0.08, fz + 0.19), 0.028, 0.025, 0.025, AVORIO, "paint", 10, r=0, rx=math.pi / 2)
for x in (fx - 0.19, fx + 0.19):
    k.cilindro((x, MH + 0.012, fz + 0.14), 0.022, 0.022, 0.024, NERO, "paint", 8, r=0)
for (x0, z0), posto, tinta in (((lx, lz - 0.06), 0, AVORIO), ((bx - 0.09, bz - 0.06), 1, "#a63a30"), ((fx - 0.2, fz - 0.17), 2, NERO)):
    x = POSTI[posto]
    inserita = posto == 0
    zp = -2.98 if inserita else -2.8 + posto * 0.01
    yp = MH + (0.085 if inserita else 0.03)
    xp = x if inserita else x + 0.14 * posto
    k.cilindro((xp, yp, zp), 0.034, 0.037, 0.05, tinta, "paint", 10)
    k.tubo([(x0, MH + 0.02, z0), ((x0 + xp) / 2, MH + 0.012, -3.2), (xp, MH + 0.015, -3.12), (xp, yp + 0.06, zp - 0.015), (xp, yp + 0.025, zp)], 0.009, tinta, lati=4, curva=0.07)
k.tubo([(3.23, MH + 0.03, -2.98), (3.32, MH + 0.02, -3.18), (3.34, MH + 0.04, -3.41), (3.34, 1.35, -3.43)], 0.012, NERO, lati=4, curva=0.06)
appunti(k, (3.05, MH + 0.001, -2.79), 0.18)
pendente(3.1, 2.62, -2.9, 0.17, "#4d7072")
# Lo sgabello, spinto di fianco: lo spazio davanti al contatore resta libero.
sx, sz = 4.1, -2.35
k.cilindro((sx, 0.62, sz), 0.17, 0.17, 0.055, LEGNO, "wood", 20, r=0.012)
for i in range(4):
    a = i / 4 * math.tau + 0.5
    k.tubo([(sx + 0.1 * math.cos(a), 0.6, sz + 0.1 * math.sin(a)), (sx + 0.19 * math.cos(a), 0.0, sz + 0.19 * math.sin(a))], 0.018, FERRO_SCURO, "metal", lati=5)
k.tubo([(sx + 0.155 * math.cos(i / 12 * math.tau + 0.5), 0.2, sz + 0.155 * math.sin(i / 12 * math.tau + 0.5)) for i in range(13)], 0.01, FERRO_SCURO, "metal", lati=3)

# ------------------------------------------------------------------ i pannelli grandi (est): si inclinano
PX, PY, PIEGA = 4.3, 2.12, 0.19
for zc in (-1.86, -0.86):
    co, si = math.cos(PIEGA), math.sin(PIEGA)
    # Il piano guarda verso ovest e un poco in su, al camino di luce.
    n = (-co, si, 0)
    su = Vector((si, co, 0))
    o = Vector((PX, PY, zc))
    punto = lambda w, h, d=0.0: o + Vector((0, 0, w)) + su * h + Vector(n) * d
    trave(pannelli, punto(0, -0.72), punto(0, 0.72), 0.92, 0.035, ACCIAIO_CHIARO, r=0.006)
    quadro(pannelli, punto(0, 0, 0.019), n, -0.43, 0.43, -0.69, 0.69, "#8f99a6", "metal")
    for i in range(4):
        for j in range(7):
            quadro(pannelli, punto(0, 0, 0.021), n, -0.418 + i * 0.212, -0.216 + i * 0.212, -0.678 + j * 0.195, -0.491 + j * 0.195,
                   CELLA_CHIARA if (i + 2 * j) % 5 == 0 else CELLA, "metal")
    for i in range(4):
        quadro(pannelli, punto(0, 0, 0.022), n, -0.32 + i * 0.212, -0.314 + i * 0.212, -0.678, 0.684, "#aab4c2", "metal")
    # I bracci a muro restano fermi.
    for s in (-0.36, 0.36):
        trave(k, (X, PY, zc + s), (PX + 0.03, PY, zc + s), 0.05, 0.05, FERRO_SCURO)
        k.scatola((X - 0.015, PY, zc + s), (0.03, 0.22, 0.1), FERRO_SCURO, "metal", r=0.006)
        k.cilindro((PX + 0.035, PY, zc + s), 0.045, 0.045, 0.07, RAME, "metal", 10, r=0, rx=math.pi / 2)
    k.tubo([(X - 0.04, 1.5, zc), (X - 0.04, 0.72, zc), (X - 0.04, 0.62, zc - 0.12)], 0.016, NERO, lati=4, curva=0.08)
# La scatola di giunzione sotto i pannelli e i tubi di rame verso le batterie.
k.scatola((X - 0.08, 0.62, -1.36), (0.14, 0.34, 0.5), OCRA, "metal", r=0.025, peso=1.2)
for i in range(3):
    disco(luci if i < 2 else k, (X - 0.153, 0.72, -1.5 + i * 0.14), (-1, 0, 0), 0.022, LIME if i < 2 else "#31402a", 8)
for i, d in enumerate((0.05, 0.11)):
    k.tubo([(X - d, 0.62, -1.62 - i * 0.02), (X - d, 0.62, -2.5), (X - d, 2.46 + i * 0.07, -2.6), (X - d, 2.46 + i * 0.07, -3.43), (1.25, 2.46 + i * 0.07, -3.43)],
           0.022, RAME, "metal", lati=6, curva=0.14)

# ------------------------------------------------------------------ le piante sotto il camino di luce


def vasca(x0, x1, z0, z1, h):
    xm, zm = (x0 + x1) / 2, (z0 + z1) / 2
    k.scatola((xm, h / 2 - 0.02, zm), (x1 - x0 - 0.08, h - 0.04, z1 - z0 - 0.08), "#b9b2a3", "concrete", r=0.02, peso=1.0)
    for z in (z0 + 0.045, z1 - 0.045):
        k.scatola((xm, h, z), (x1 - x0, 0.055, 0.09), LEGNO, "wood", r=0.012, peso=1.2)
    for x in (x0 + 0.045, x1 - 0.045):
        k.scatola((x, h, zm), (0.09, 0.055, z1 - z0 - 0.18), LEGNO, "wood", r=0.012, peso=1.2)
    quadro(k, (xm, h - 0.004, zm), (0, 1, 0), -(x1 - x0) / 2 + 0.08, (x1 - x0) / 2 - 0.08, -(z1 - z0) / 2 + 0.08, (z1 - z0) / 2 - 0.08, TERRA, "stone")


vasca(3.05, 4.4, -0.2, 1.15, 0.56)
vasca(3.05, 4.4, 1.26, 2.6, 0.42)
# Il piccolo limone.
tx, tz = 3.85, 0.62
k.tubo([(tx, 0.52, tz), (tx + 0.03, 1.0, tz - 0.02), (tx - 0.02, 1.45, tz)], 0.038, "#7a5b3e", "bark", lati=7, curva=0.2)
for a, b in (((tx + 0.02, 1.1, tz), (tx - 0.25, 1.62, tz + 0.18)), ((tx, 1.3, tz), (tx + 0.18, 1.8, tz - 0.22)), ((tx, 1.4, tz), (tx - 0.05, 2.0, tz + 0.02))):
    k.tubo([a, b], 0.018, "#7a5b3e", "bark", lati=4)
for c, r, q in (((tx - 0.24, 1.68, tz + 0.18), (0.3, 0.26, 0.3), 38), ((tx + 0.16, 1.85, tz - 0.2), (0.3, 0.27, 0.3), 38), ((tx - 0.05, 2.1, tz), (0.36, 0.3, 0.36), 50)):
    chioma(k, c, r, q, 0.155, ("#5f8f3e", "#487236", "#79a648"))
for d in ((-0.36, 1.6, 0.25), (-0.1, 1.86, -0.3), (-0.34, 2.02, -0.04), (0.06, 1.7, 0.1), (-0.18, 2.16, 0.26)):
    frutto(k, (tx + d[0], d[1], tz + d[2]), 0.046, "#e6c23a")
# Pomodori sul tutore, dall'altra vasca.
for px, pz in ((3.4, 1.62), (3.92, 2.2)):
    k.tubo([(px, 0.4, pz), (px, 1.38, pz)], 0.011, LEGNO_CHIARO, "wood", lati=4)
    for y in (0.65, 0.9, 1.15):
        chioma(k, (px, y, pz), (0.2, 0.13, 0.2), 15, 0.14)
    for i in range(6):
        a = i * 2.3
        frutto(k, (px + 0.18 * math.cos(a), 0.62 + i * 0.1, pz + 0.18 * math.sin(a)), 0.036, ROSSO if i < 4 else "#b9b23c")
# Ciuffi d'erba, basilico e lattughe.
for px, py, pz in ((3.3, 0.55, 0.05), (3.35, 0.55, 0.95), (4.15, 0.55, 0.05), (3.35, 0.41, 2.38), (4.15, 0.41, 1.5)):
    for i in range(12):
        a = caso.uniform(0, math.tau)
        d = Vector((math.cos(a) * caso.uniform(0.2, 0.7), 1, math.sin(a) * caso.uniform(0.2, 0.7)))
        foglia(k, (px + caso.uniform(-0.06, 0.06), py, pz + caso.uniform(-0.06, 0.06)), d, caso.uniform(0.18, 0.34), caso.choice(VERDI))
for px, py, pz, tinta in ((3.35, 0.6, 0.5, ("#79a648", "#93b456")), (3.9, 0.46, 1.72, ("#93b456", "#a8c463")), (3.45, 0.46, 2.05, ("#487236", "#5f8f3e"))):
    chioma(k, (px, py, pz), (0.17, 0.08, 0.17), 20, 0.145, tinta)
# Il gocciolatoio di rame e l'annaffiatoio posato sul bordo.
k.tubo([(3.2, 0.62, -0.12), (3.2, 0.62, 1.1), (3.2, 0.5, 1.25), (3.2, 0.48, 2.52)], 0.012, RAME, "metal", lati=5, curva=0.06)
ax, ay, az = 3.16, 0.448, 2.46
k.cilindro((ax, ay + 0.1, az), 0.09, 0.082, 0.19, RAME, "metal", 14, r=0.012)
k.tubo([(ax, ay + 0.06, az - 0.08), (ax, ay + 0.2, az - 0.22), (ax, ay + 0.24, az - 0.27)], 0.016, RAME, "metal", lati=6)
k.cilindro((ax, ay + 0.245, az - 0.28), 0.016, 0.036, 0.03, RAME_SCURO, "metal", 10, r=0, rx=-0.9)
k.tubo([(ax, ay + 0.19, az - 0.05), (ax, ay + 0.29, az), (ax, ay + 0.28, az + 0.09), (ax, ay + 0.1, az + 0.085)], 0.011, RAME_SCURO, "metal", lati=5, curva=0.05)
# I tralci che scendono dal camino.
for px, pz, lungo in ((CX0 - 0.06, 0.3, 0.9), (CX0 - 0.06, 0.75, 0.55), (CX0 - 0.06, 2.1, 1.15), (CX1 + 0.05, 1.5, 0.8), (3.35, CZ1 + 0.05, 0.7), (3.9, CZ0 - 0.05, 0.6)):
    punti = [(px + 0.05 * math.sin(i * 1.7), ALTO - 0.2 - i * lungo / 5, pz + 0.05 * math.cos(i * 2.1)) for i in range(6)]
    k.tubo(punti, 0.006, "#4c6b34", lati=3)
    for i, p in enumerate(punti[1:]):
        for s in range(2):
            a = i * 1.9 + s * 1.6
            foglia(k, p, (math.cos(a), -0.25, math.sin(a)), 0.135, caso.choice(VERDI))
# Due vasi di cotto a terra, nell'angolo di sud-est.
for px, pz, s in ((4.2, 3.05, 1.0), (3.75, 3.2, 0.72)):
    k.tornio((px, 0, pz), [(0.17 * s, 0), (0.19 * s, 0.03), (0.24 * s, 0.38 * s), (0.265 * s, 0.39 * s), (0.265 * s, 0.45 * s), (0.22 * s, 0.45 * s), (0.21 * s, 0.4 * s)], COTTO, "plaster", 12)
    chioma(k, (px, 0.72 * s, pz), (0.28 * s, 0.33 * s, 0.25 * s), int(36 * s), 0.21 * s)

# ------------------------------------------------------------------ il quartiere in miniatura (sud)
TX0, TX1, TZ0, TZ1, TH = -2.08, 0.68, 2.14, 3.28, 0.8
txm, tzm = (TX0 + TX1) / 2, (TZ0 + TZ1) / 2
k.scatola((txm, TH - 0.035, tzm), (TX1 - TX0, 0.07, TZ1 - TZ0), LEGNO, "wood", r=0.016, peso=1.8)
for x in (TX0 + 0.1, TX1 - 0.1):
    for z in (TZ0 + 0.1, TZ1 - 0.1):
        k.cilindro((x, (TH - 0.07) / 2, z), 0.035, 0.05, TH - 0.07, LEGNO_SCURO, "wood", 10, r=0.008)
k.scatola((txm, 0.24, tzm), (TX1 - TX0 - 0.24, 0.035, TZ1 - TZ0 - 0.24), LEGNO_SCURO, "wood", r=0.008, peso=0.7)
for x, w, h, tinta in ((-1.6, 0.46, 0.2, "#8a8272"), (-0.95, 0.34, 0.14, "#557a7c"), (0.1, 0.52, 0.24, "#b09068")):
    k.scatola((x, 0.258 + h / 2, tzm), (w, h, 0.5), tinta, "fabric", r=0.018, peso=0.5)
# Il terreno e le strade.
quadro(k, (txm, TH + 0.003, tzm), (0, 1, 0), -1.31, 1.31, -0.52, 0.52, "#78905a", "grass", peso=2.0)
for x0, x1, z0, z1 in ((TX0 + 0.07, TX1 - 0.07, 2.67, 2.79), (-1.02, -0.9, 2.21, 2.67), (-0.22, -0.1, 2.79, 3.21)):
    quadro(k, ((x0 + x1) / 2, TH + 0.005, (z0 + z1) / 2), (0, 1, 0), -(x1 - x0) / 2, (x1 - x0) / 2, -(z1 - z0) / 2, (z1 - z0) / 2, "#8d877a", "stone", peso=2.0)


def casa(x, z, w, h, d, muro, tetto, pannello=False, accese=(0, 1), camino=True):
    """Casetta con il tetto a due falde, la porta, le finestre (il fronte guarda a nord, verso chi gioca) e il comignolo."""
    y = TH + 0.004
    k.scatola((x, y + h / 2, z), (w, h, d), muro, "plaster", r=0.004, peso=2.0)
    c, s = y + h + w * 0.34, 0.018
    a, b = x - w / 2 - s, x + w / 2 + s
    za, zb = z - d / 2 - s, z + d / 2 + s
    gronda = y + h - 0.004
    maglia(k, [(a, gronda, za), (x, c, za), (x, c, zb), (a, gronda, zb)], [(0, 3, 2, 1)], tetto)
    maglia(k, [(x, c, za), (b, gronda, za), (b, gronda, zb), (x, c, zb)], [(0, 3, 2, 1)], tetto)
    maglia(k, [(x - w / 2, y + h, z - d / 2), (x + w / 2, y + h, z - d / 2), (x, c - 0.012, z - d / 2)], [(0, 2, 1)], muro, "plaster")
    maglia(k, [(x - w / 2, y + h, z + d / 2), (x + w / 2, y + h, z + d / 2), (x, c - 0.012, z + d / 2)], [(0, 1, 2)], muro, "plaster")
    fronte = (x, y, z - d / 2 - 0.0015)
    quadro(k, fronte, (0, 0, -1), -0.022, 0.022, 0, 0.072, "#5c3f2c", "wood")
    n = 0
    for fy in ([0.07] if h < 0.2 else [0.07, 0.16]):
        for fu in (-w * 0.3, w * 0.3):
            quadro(k, fronte, (0, 0, -1), fu - 0.03, fu + 0.03, fy - 0.032, fy + 0.032, AVORIO)
            quadro(k, (x, y, z - d / 2 - 0.0025), (0, 0, -1), fu - 0.022, fu + 0.022, fy - 0.024, fy + 0.024, "#3a4a58", "metal")
            if n in accese:
                quadro(finestre, (x, y, z - d / 2 - 0.004), (0, 0, -1), fu - 0.022, fu + 0.022, fy - 0.024, fy + 0.024, "#ffd27a")
            n += 1
    # Il fianco a ovest, visto da chi entra.
    fianco = (x - w / 2 - 0.0015, y, z)
    quadro(k, fianco, (-1, 0, 0), -0.028, 0.028, 0.05, 0.105, "#3a4a58", "metal")
    if 0 in accese:
        quadro(finestre, (x - w / 2 - 0.003, y, z), (-1, 0, 0), -0.028, 0.028, 0.05, 0.105, "#ffd27a")
    if pannello:
        # Il pannello sulla falda a est.
        q = lambda t, zz: (x + (w / 2 + s) * t + 0.006, c - (c - gronda) * t + 0.008, zz)
        punti = [q(0.14, z - d * 0.4), q(0.86, z - d * 0.4), q(0.86, z + d * 0.4), q(0.14, z + d * 0.4)]
        maglia(k, punti, [(0, 3, 2, 1)], CELLA_CHIARA, "metal")
        q = lambda t, zz: (x - (w / 2 + s) * t - 0.006, c - (c - gronda) * t + 0.008, zz)
        punti = [q(0.14, z - d * 0.4), q(0.86, z - d * 0.4), q(0.86, z + d * 0.4), q(0.14, z + d * 0.4)]
        maglia(k, punti, [(0, 1, 2, 3)], CELLA_CHIARA, "metal")
    elif camino:
        k.scatola((x + w * 0.24, c - 0.02, z + d * 0.18), (0.035, 0.08, 0.035), COTTO, "brick", r=0)


casa(-1.82, 2.42, 0.22, 0.16, 0.2, "#e4d6b4", COTTO, accese=(0,))
casa(-1.46, 2.46, 0.26, 0.23, 0.22, "#c9d1c4", "#6a5148", True, accese=(1, 2))
casa(-0.62, 2.44, 0.24, 0.17, 0.2, "#d8b08a", "#8a4632", accese=(0, 1))
casa(-0.27, 2.42, 0.2, 0.15, 0.2, "#e9e2d0", "#6a5148", True, accese=(1,))
casa(-1.72, 3.0, 0.3, 0.22, 0.24, "#e9e2d0", COTTO, True, accese=(0, 3))
casa(-1.18, 3.04, 0.22, 0.15, 0.2, "#d6c08c", "#8a4632", accese=(1,))
casa(-0.62, 2.98, 0.34, 0.25, 0.26, "#c98a66", "#5d4a42", accese=(0, 1, 2, 3))
# Il forno del pane: il comignolo di mattoni e la bocca accesa.
k.scatola((-0.41, TH + 0.2, 3.07), (0.07, 0.4, 0.07), "#9a5a44", "brick", r=0.006)
quadro(finestre, (-0.62, TH + 0.004, 2.845), (0, 0, -1), -0.032, 0.032, 0.004, 0.05, "#ff9a3c")
# Alberi, pali e fili di rame.
for x, z, s in ((-2.0, 2.7, 0.8), (-1.2, 2.34, 1.0), (-1.46, 3.14, 0.9), (-0.94, 3.12, 1.1), (0.02, 2.36, 0.9), (0.54, 2.4, 1.15), (0.16, 2.56, 0.7)):
    k.cilindro((x, TH + 0.03 * s, z), 0.008 * s, 0.008 * s, 0.06 * s, "#6a4a32", "bark", 5, r=0)
    k.tornio((x, TH + 0.045 * s, z), [(0.035 * s, 0), (0.062 * s, 0.035 * s), (0.048 * s, 0.085 * s), (0.014 * s, 0.135 * s)], VERDI[int(x * 7) % 5], "grass", 7)
pali = [(-2.0, 2.63), (-1.25, 2.63), (-0.46, 2.63), (0.1, 2.63)]
for x, z in pali:
    k.tubo([(x, TH, z), (x, TH + 0.24, z)], 0.007, LEGNO_SCURO, "wood", lati=4)
    k.scatola((x, TH + 0.23, z), (0.01, 0.01, 0.07), LEGNO_SCURO, "wood", r=0)
for (a, z), (b, _) in zip(pali, pali[1:]):
    for d in (-0.028, 0.028):
        k.tubo([(a, TH + 0.238, z + d), ((a + b) / 2, TH + 0.2, z + d), (b, TH + 0.238, z + d)], 0.0025, RAME, "metal", lati=3)
# La pala nell'angolo di sud-est.
wx, wz = 0.42, 3.04
k.cilindro((wx, TH + 0.015, wz), 0.07, 0.06, 0.03, FERRO, "metal", 10, r=0)
k.cilindro((wx, TH + 0.27, wz), 0.024, 0.012, 0.52, AVORIO, "paint", 8, r=0)
k.scatola((wx, TH + 0.54, wz), (0.04, 0.04, 0.09), AVORIO, "paint", r=0.008)
mozzo = (wx, TH + 0.54, wz - 0.05)
for i in range(3):
    raggio_piatto(k, mozzo, (0, 0, -1), 90 + i * 120 + 14, 0.015, 0.25, 0.052, "#f3eedc", 0.25)
    raggio_piatto(k, (mozzo[0], mozzo[1], mozzo[2] + 0.004), (0, 0, 1), 90 - i * 120 - 14, 0.015, 0.25, 0.052, "#d9d4c4", 0.25)
k.cilindro(mozzo, 0.022, 0.012, 0.03, RAME, "metal", 10, r=0, rx=math.pi / 2)
# La batteria del quartiere: un cilindro fasciato di rame con le sue tacche.
qx, qz = 0.22, 2.98
k.cilindro((qx, TH + 0.015, qz), 0.085, 0.085, 0.03, FERRO_SCURO, "metal", 14, r=0.006)
k.cilindro((qx, TH + 0.14, qz), 0.062, 0.062, 0.22, "#c3d2cf", "metal", 14, r=0)
for y in (0.035, 0.25):
    k.cilindro((qx, TH + y, qz), 0.072, 0.072, 0.026, RAME, "metal", 14, r=0.005)
for i in range(4):
    quadro(luci if i < 3 else k, (qx, TH + 0.065 + i * 0.045, qz - 0.064), (0, 0, -1), -0.02, 0.02, -0.015, 0.015, LIME if i < 3 else "#33402c")
# L'arco di ottone su cui passa il sole, e il suo lumino.
arco_punti = [(txm - 1.33 * math.cos(i / 18 * math.pi), TH - 0.02 + 0.76 * math.sin(i / 18 * math.pi), 3.25) for i in range(19)]
k.tubo(arco_punti, 0.012, "#c9a257", "metal", lati=5)
for x in (txm - 1.33, txm + 1.33):
    k.scatola((x, TH - 0.01, 3.25), (0.07, 0.07, 0.07), FERRO_SCURO, "metal", r=0.01)
sx, sy, sz = arco_punti[6]
k.tornio((sx, sy - 0.05, sz - 0.03), [(0.07, 0), (0.066, 0.025), (0.04, 0.058), (0.016, 0.07)], "#c9a257", "metal", 12)
disco(luci, (sx, sy - 0.051, sz - 0.03), (0, -1, 0), 0.058, "#ffd27a", 10)
# La leva del tavolo, sul bordo davanti: arancione, si può usare.
k.scatola((-0.7, TH - 0.03, TZ0 - 0.012), (0.2, 0.12, 0.03), FERRO_SCURO, "metal", r=0.01)
trave(k, (-0.7, TH - 0.04, TZ0 - 0.03), (-0.64, TH + 0.09, TZ0 - 0.07), 0.018, 0.018, ACCIAIO_CHIARO, r=0.004)
k.cilindro((-0.637, TH + 0.105, TZ0 - 0.075), 0.026, 0.026, 0.05, ARANCIO, "paint", 10, r=0.008)
# La tazza di Nives.
mx, mz = 0.55, 2.23
k.cilindro((mx, TH + 0.055, mz), 0.044, 0.04, 0.11, "#557a7c", "paint", 12, r=0.006)
disco(k, (mx, TH + 0.1115, mz), (0, 1, 0), 0.034, "#3a2415", 10)
k.tubo([(mx + 0.04, TH + 0.085, mz), (mx + 0.075, TH + 0.075, mz), (mx + 0.07, TH + 0.035, mz), (mx + 0.04, TH + 0.028, mz)], 0.007, "#557a7c", lati=4, curva=0.012)
pendente(-0.75, 2.5, 2.68, 0.17, "#4d7072")

# La tavola delle curve sulla parete sud: il sole, il vento e quanto si consuma, senza parole.
pezzo("sud", 0.7, 2.18, 0.015, (2.3, 1.14, 0.03), LEGNO, "wood", r=0.008, peso=0.9)
pezzo("sud", 0.7, 2.18, 0.033, (2.18, 1.02, 0.008), AVORIO, "paint", r=0, peso=1.2)
t = LATI["sud"][0]
for i in range(9):
    quadro(k, t(-0.3 + i * 0.25, 2.18, 0.0385), (0, 0, -1), -0.003, 0.003, -0.44, 0.44, "#c9c1aa")
for y in (1.76, 2.06, 2.36):
    quadro(k, t(0.7, y, 0.039), (0, 0, -1), -1.02, 1.02, -0.004, 0.004, "#b4ac96")
for valori, tinta, largo in (((0, 0, 0.1, 0.4, 0.68, 0.76, 0.6, 0.3, 0.06, 0), OCRA, 0.03), ((0.3, 0.26, 0.4, 0.34, 0.24, 0.3, 0.2, 0.46, 0.7, 0.44), RAME, 0.022)):
    punti = [(-0.29 + i * 0.22, 1.76 + v) for i, v in enumerate(valori)]
    for (u0, y0), (u1, y1) in zip(punti, punti[1:]):
        maglia(k, [t(u0, y0 - largo / 2, 0.04), t(u1, y1 - largo / 2, 0.04), t(u1, y1 + largo / 2, 0.04), t(u0, y0 + largo / 2, 0.04)], [(0, 1, 2, 3)], tinta)
for u, y, tinta in ((-0.05, 2.52, OCRA), (1.15, 2.55, "#557a7c"), (1.5, 2.08, RAME)):
    quadro(k, t(u, y, 0.046), (0, 0, -1), -0.09, 0.09, -0.07, 0.07, "#f3eedc")
    disco(k, t(u, y + 0.06, 0.048), (0, 0, -1), 0.016, tinta, 8)
    for i in range(3):
        quadro(k, t(u, y + 0.015 - i * 0.028, 0.048), (0, 0, -1), -0.065, 0.065 - i * 0.02, -0.004, 0.004, "#5a564c")

# ------------------------------------------------------------------ la porta (ovest): acciaio, rame e luce di mezzogiorno
for s in (-1, 1):
    u = s * (PORTA / 2 + 0.07)
    pezzo("ovest", u, PORTA_ALTA / 2, -0.09, (0.18, PORTA_ALTA, 0.44), FERRO, r=0.016, peso=0.9)
    for d in (0.138, -0.318):
        pezzo("ovest", u, PORTA_ALTA / 2, d, (0.03, PORTA_ALTA - 0.25, 0.012), LUCE_CALDA, dove=luci, r=0)
    pezzo("ovest", s * (PORTA / 2 - 0.024), PORTA_ALTA / 2, -0.09, (0.012, PORTA_ALTA - 0.2, 0.03), LUCE_CALDA, dove=luci, r=0)
    for y in (0.2, 1.4, 2.65):
        pezzo("ovest", u, y, 0.14, (0.22, 0.09, 0.02), RAME, r=0.006)
pezzo("ovest", 0, PORTA_ALTA + 0.11, -0.09, (PORTA + 0.36, 0.22, 0.44), FERRO, r=0.016, peso=0.9)
pezzo("ovest", 0, PORTA_ALTA + 0.11, 0.135, (PORTA + 0.1, 0.035, 0.01), LUCE_CALDA, dove=luci, r=0)
pezzo("ovest", 0, 0.004, -0.09, (PORTA, 0.008, 0.44), "#8a8f94", r=0, peso=1.2)

# ------------------------------------------------------------------ la parete della porta: quadro elettrico e attrezzi
pezzo("ovest", 2.35, 1.72, 0.09, (0.9, 1.04, 0.18), "#557a7c", r=0.025, peso=1.1)
for s in (-1, 1):
    pezzo("ovest", 2.35 + s * 0.215, 1.72, 0.188, (0.4, 0.94, 0.016), "#63898b", r=0.006, peso=1.2)
    pezzo("ovest", 2.35 + s * 0.04, 1.72, 0.205, (0.026, 0.14, 0.03), NERO, r=0.005)
for i in range(3):
    disco(luci, LATI["ovest"][0](2.1 + i * 0.09, 2.08, 0.198), (1, 0, 0), 0.022, (LIME, LIME, "#ffb347")[i], 8)
for u, d in ((2.05, 0.08), (2.65, 0.08)):
    k.tubo([LATI["ovest"][0](u, 2.25, d), LATI["ovest"][0](u, 3.72, d)], 0.028, RAME, "metal", lati=6)
    k.tubo([LATI["ovest"][0](u, 1.2, d), LATI["ovest"][0](u, 0.16, d)], 0.028, RAME, "metal", lati=6)
# Il pannello degli attrezzi, con le matasse.
pezzo("ovest", -2.3, 1.82, 0.015, (1.7, 1.06, 0.03), LEGNO_CHIARO, "wood", r=0.006, peso=1.0)
for i, (u, lungo, tinta) in enumerate(((-3.0, 0.3, ROSSO), (-2.82, 0.4, ACCIAIO), (-2.64, 0.34, OCRA_SCURA), (-2.46, 0.44, ACCIAIO))):
    pezzo("ovest", u, 2.22 - lungo / 2, 0.048, (0.028, lungo * 0.55, 0.02), ACCIAIO_CHIARO, r=0.004)
    pezzo("ovest", u, 2.22 - lungo * 0.9, 0.052, (0.045, lungo * 0.4, 0.034), tinta if tinta != ACCIAIO else FERRO_SCURO, "paint", r=0.01)
for u, tinta in ((-1.95, RAME), (-1.9, "#a63a30")):
    for d, r in ((0.055, 0.2), (0.075, 0.18)):
        k.tubo([LATI["ovest"][0](u + r * math.cos(q / 12 * math.tau), 1.72 + r * math.sin(q / 12 * math.tau), d) for q in range(13)], 0.013, tinta, lati=3)
for i in range(5):
    pezzo("ovest", -2.9 + i * 0.22, 1.5, 0.06, (0.13, 0.11, 0.08), ("#8a8272", "#557a7c")[i % 2], "paint", r=0.01)
# Sotto, due cassette e la giacca di tela appesa al suo piolo.
k.scatola((-4.25, 0.125, 2.3), (0.4, 0.25, 0.5), "#8a7a4a", "paint", r=0.022)
for y in (0.07, 0.2):
    quadro(k, (-4.048, y, 2.3), (1, 0, 0), -0.22, 0.22, -0.012, 0.012, "#6f6138")
k.scatola((-4.24, 0.34, 2.34), (0.36, 0.17, 0.42), "#557a7c", "paint", r=0.02, ry=0.1)
for px, pz, s in ((-4.15, -3.15, 1.0), (-4.18, 3.1, 0.85)):
    k.tornio((px, 0, pz), [(0.17 * s, 0), (0.19 * s, 0.03), (0.23 * s, 0.4 * s), (0.255 * s, 0.41 * s), (0.255 * s, 0.47 * s), (0.21 * s, 0.47 * s), (0.2 * s, 0.42 * s)], COTTO, "plaster", 12)
    k.tubo([(px, 0.4 * s, pz), (px + 0.02, 0.9 * s, pz)], 0.018, "#7a5b3e", "bark", lati=4)
    chioma(k, (px, 1.08 * s, pz), (0.26 * s, 0.38 * s, 0.26 * s), int(40 * s), 0.22 * s)

# ------------------------------------------------------------------ unione e luce


def togli_nascoste(ob):
    """Le facce appoggiate contro un muro o il pavimento non si vedono mai. In coordinate di Blender."""
    piani = [((0, 0, -1), 0.0, 0.004), ((-1, 0, 0), X, 0.012), ((1, 0, 0), X, 0.012), ((0, 1, 0), Z, 0.012), ((0, -1, 0), Z, 0.012)]
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    via = []
    for f in bm.faces:
        c, n = f.calc_center_median(), f.normal
        for verso, quota, margine in piani:
            if n.dot(Vector(verso)) > 0.95 and -0.004 <= quota - c.dot(Vector(verso)) <= margine and (verso[2] == 0 or quota - c.dot(Vector(verso)) < -0.001 + margine):
                # Le lastre del pavimento e le pareti guardano in dentro: quelle da togliere guardano fuori.
                via.append(f)
                break
    bmesh.ops.delete(bm, geom=via, context="FACES")
    bm.to_mesh(ob.data)
    bm.free()
    return len(via)


def alleggerisci(ob):
    """Per il peso: smussi lisci, così i vertici si condividono. (Le posizioni non si arrotondano: i segni a un millimetro
    dalle facce finirebbero dentro e verrebbero neri.)"""
    attiva(ob)
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
    ob.data.set_sharp_from_angle(angle=math.radians(50))
    ob.modifiers.new("n", "WEIGHTED_NORMAL").keep_sharp = True
    bpy.ops.object.modifier_apply(modifier="n")


pezzi = unisci(k, luci, [])
print("## facce nascoste tolte", sum(togli_nascoste(ob) for ob in pezzi[:2]))
mobili = []
for c in (volano, finestre, pannelli):
    ob = c.oggetto(bpy.data.materials["colori"])
    ob.name = c.nome
    mobili.append(ob)
    print("## mobile", c.nome, sum(len(p.vertices) - 2 for p in ob.data.polygons), "triangoli")
for ob in (pezzi[0], pezzi[1], *mobili):
    alleggerisci(ob)
# Le finestre accese non lasciano ombre né impronte.
mobili[1].visible_shadow = mobili[1].visible_diffuse = False
# Coordinate delle superfici arrotondate: il file si comprime molto meglio.
# I pezzi minuti prendono un punto solo: a quella misura la grana non si legge.
for passi, ob in ((8, pezzi[0]), (0, pezzi[1]), *((0, m) for m in mobili)):
    strato = ob.data.uv_layers[0].uv
    uv = np.empty(len(strato) * 2, np.float32)
    strato.foreach_get("vector", uv)
    strato.foreach_set("vector", np.round(uv * passi) / passi if passi else np.full_like(uv, 0.25))
print("## tutto", sum(len(p.vertices) - 2 for ob in (pezzi[0], pezzi[1], pezzi[3], *mobili) for p in ob.data.polygons), "triangoli")
if MODO == "conta":
    sys.exit()

mondo = bpy.data.worlds.new("buio")
bpy.context.scene.world = mondo
mondo.use_nodes = True
sfondo = next(n for n in mondo.node_tree.nodes if n.type == "BACKGROUND")
sfondo.inputs[0].default_value = (0, 0, 0, 1)


def lume(dove, misure, potenza, tinta, verso=(0, -1, 0), stretta=None):
    ob = luce(dove, misure, potenza, tinta, verso)
    if stretta:
        ob.data.spread = stretta
    return ob


# Il sole dal camino: la pozza sulle piante.
lume((3.6, CIMA - 0.1, 1.2), (1.2, 1.9), 150, "#ffe09a", stretta=1.35)
lume((3.55, ALTO - 0.3, 1.25), (1.1, 1.7), 22, "#ffe6ac", (-0.25, -1, 0))
# La macchia di sole che scende dal camino sul pavimento davanti al volano.
cima_sole, meta_sole = (1.2, ALTO - 0.5, 1.0), (VX - 1.4, 0.0, VZ + 0.5)
lume(cima_sole, (0.8, 0.8), 95, "#ffd27a", tuple(b - a for a, b in zip(cima_sole, meta_sole)), 0.35)
# Il volano: la lampada davanti, la cosa più chiara dalla porta.
lume((VX - 1.06, 3.02, VZ), (0.34, 0.34), 52, "#ffe6b4", (1.06, -1.95, 0), 1.9)
lume((VX - 1.9, 2.3, VZ + 0.9), (0.6, 0.6), 16, "#fff0d0", (1.9, -1.2, -0.9), 1.6)
# Riempimento largo e caldo, perché pavimento e angoli non restino neri.
lume((-0.5, 4.6, 0.1), (6.0, 4.6), 88, "#f6ead0")
lume((0, 3.95, -3.2), (7.0, 0.14), 8, "#ffd692", (0, 1, 0.25))
lume((0, 3.95, 3.2), (7.0, 0.14), 8, "#ffd692", (0, 1, -0.25))
lume((-3.2, 2.9, -2.2), (0.9, 0.9), 10, "#ffe2ac", (-0.4, -1, -0.4))
lume((-3.2, 2.9, 2.2), (0.9, 0.9), 10, "#ffe2ac", (-0.4, -1, 0.4))
# Batterie, banco e quartiere.
lume((QX, 3.36, -3.1), (3.3, 0.1), 20, "#ffe9c0", (0, -1, -0.15))
lume((3.1, 2.6, -2.86), (0.26, 0.26), 20, "#ffd692", (0, -1, -0.5))
lume((-0.75, 2.48, 2.66), (0.26, 0.26), 22, "#ffd692", (0, -1, 0.1))
# Dalla porta entra la luce del Nodo.
lume((-X - 0.6, 1.7, 0), (2.0, 2.6), 24, "#eef0ea", (1, -0.15, 0))
fuori = Cantiere("vicine")
pezzo("ovest", 0, 1.5, -0.95, (3.8, 3.8, 0.02), "#d5dcd8", "paint", dove=fuori, r=0)
for s in (-1, 1):
    pezzo("ovest", s * 1.9, 1.5, -0.65, (0.02, 3.8, 0.6), "#707070", "paint", dove=fuori, r=0)
pezzo("ovest", 0, 3.4, -0.65, (3.8, 0.02, 0.6), "#303030", "paint", dove=fuori, r=0)
pezzo("ovest", 0, -0.02, -0.65, (3.8, 0.02, 0.6), "#8a8d90", "paint", dove=fuori, r=0)
fuori.oggetto(materiale_luce("vicine", 0.4))

VISTE = (
    ("porta", (-4.28, 1.75, 0.3), (0.6, 1.35, -0.28), 18),
    ("banco", (1.25, 2.0, -0.35), (1.85, 1.3, -3.2), 17),
    ("quartiere", (-2.75, 2.15, 0.1), (0.6, 0.85, 2.55), 19),
)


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
    fili.new(conto("MULTIPLY", metallo, 0.55), base.inputs["Metallic"])
    fili.new(conto("SUBTRACT", 0.8, conto("MULTIPLY", metallo, 0.4)), base.inputs["Roughness"])


if MODO == "prova":
    superfici_in_anteprima(bpy.data.materials["colori"])
    for m in bpy.data.materials:
        if m.name == "luci":
            next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Emission Strength"].default_value = 1.5
    mobili[1].data.materials[0] = bpy.data.materials["luci"]
    fotografa(USCITA, VISTE)
    sys.exit()

stendi_di_serie, cotta_di_serie = officina.stendi, officina.cuoci_vertici


def stendi_a_passi(*a):
    """Le coordinate del foglio su una griglia di un punto immagine: occupano meno."""
    stendi_di_serie(*a)
    strato = pezzi[0].data.uv_layers["Luce"].uv
    uv = np.empty(len(strato) * 2, np.float32)
    strato.foreach_get("vector", uv)
    strato.foreach_set("vector", np.round(uv * LATO) / LATO)


def cotta_a_gradini(ob):
    if ob.name == "luci-quartiere":
        # Sono accese: piene, qualunque sia la scala della stanza.
        return np.full((len(ob.data.vertices), 3), 1e3, np.float32)
    valori = cotta_di_serie(ob)
    if ob.name == "volano":
        # Gira: la luce deve essere la stessa per tutti i punti alla stessa distanza dall'asse, o ruoterebbe con lui.
        punti = np.array([v.co for v in ob.data.vertices])  # coordinate di Blender: asse lungo X
        raggio = np.hypot(punti[:, 1] + VZ, punti[:, 2] - VY)
        chiavi = np.stack((np.round(raggio / 0.04), np.round(punti[:, 0] / 0.03)), 1)
        _, gruppo = np.unique(chiavi, axis=0, return_inverse=True)
        gruppo = gruppo.ravel()
        quanti = np.bincount(gruppo)
        valori = np.stack([np.bincount(gruppo, valori[:, i]) / quanti for i in range(3)], 1)[gruppo].astype(np.float32)
    # Gradini fitti nelle ombre e radi nelle luci: l'occhio non li vede e il file pesa meno.
    return (np.round(np.sqrt(valori) * 19) / 19) ** 2


officina.stendi, officina.cuoci_vertici = stendi_a_passi, cotta_a_gradini
cuoci_stanza(*pezzi, USCITA, LATO, CAMPIONI, mobili)
