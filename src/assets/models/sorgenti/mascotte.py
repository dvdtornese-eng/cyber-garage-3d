"""byte.glb e pixel.glb, versione 2: scocca stampata, visiera di vetro, snodi di metallo, gomma, AO cotta.

Tutto a codice e originale. Stesse ossa e stesse animazioni della versione 1 (mascotte.py).
Uso: python mascotte.py <cartella di uscita>
Variante leggera: TRIANGOLI_MAX=8000 python mascotte.py <cartella di uscita>

Come è fatto: i pezzi si modellano con materiali "segnaposto" (parte|superficie); poi si apre l'UV, si cuoce
l'AO con Cycles e si dipinge un atlante per funzioni della posizione 3D (linee di pannello, viti, griglie,
decalcomanie), da cui escono colore, normali e ORM. Visiera e luci usano una seconda texture emissiva.
"""
import math
import os
import sys
import tempfile

import bpy  # va importato prima di bmesh e mathutils
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageDraw, ImageFont

from comune import (applica, azzera, cilindro, clip, giro, lineare, materiale, pesa, scheletro, sfera, toro,
                    unisci, vesti)

# Tetto di triangoli per file: 12000 (piena) oppure 8000 (leggera).
TRIANGOLI_MAX = int(os.environ.get("TRIANGOLI_MAX", 12000))
QUALITA = {True: 0.92, False: 0.62}[TRIANGOLI_MAX > 8000]
LATO_ATLANTE = 1024 if TRIANGOLI_MAX > 8000 else 768
USCITA = sys.argv[1]
TMP = os.environ.get("TMP_TEXTURE") or tempfile.mkdtemp(prefix="mascotte-")

OSSA = [
    ("root", (0, 0, 0), (0, 0, 0.15), None),
    ("body", (0, 0, 0.34), (0, 0, 0.62), "root"),
    ("head", (0, 0, 0.64), (0, 0, 1.00), "body"),
    ("antenna", (0, 0, 1.02), (0, 0, 1.16), "head"),
]
for lato, s in (("l", 1), ("r", -1)):
    OSSA += [
        (f"upperarm.{lato}", (s * 0.19, 0, 0.56), (s * 0.31, 0, 0.56), "body"),
        (f"lowerarm.{lato}", (s * 0.31, 0, 0.56), (s * 0.43, 0, 0.56), f"upperarm.{lato}"),
        (f"upperleg.{lato}", (s * 0.09, 0, 0.34), (s * 0.09, 0, 0.09), "body"),
        (f"foot.{lato}", (s * 0.09, 0, 0.09), (s * 0.09, -0.09, 0.04), f"upperleg.{lato}"),
    ]

# superficie -> (colore sRGB, ruvidezza, metallo)
SUPERFICI = {
    "byte": {
        "scocca": ("#DEE3EC", 0.20, 0.0), "accento": ("#1668DC", 0.20, 0.0), "accento2": ("#123E7C", 0.28, 0.1),
        "gomma": ("#1A1E27", 0.78, 0.0), "scuro": ("#2A3242", 0.34, 0.35), "metallo": ("#A9B4C4", 0.30, 0.5),
        "t1": ("#4FD2F2", 0.25, 0.0), "t2": ("#F2B02E", 0.3, 0.0), "t3": ("#E4574A", 0.3, 0.0),
    },
    "pixel": {
        "scocca": ("#F6E2BC", 0.21, 0.0), "accento": ("#F27A14", 0.20, 0.0), "accento2": ("#B94F0C", 0.27, 0.05),
        "gomma": ("#2A201D", 0.76, 0.0), "scuro": ("#43342F", 0.34, 0.3), "metallo": ("#BDB3A6", 0.30, 0.5),
        "t1": ("#14B3A4", 0.22, 0.0), "t2": ("#D93A8A", 0.22, 0.0), "t3": ("#FFC01F", 0.24, 0.0),
    },
}
# regioni della texture dello schermo (u0, v0, u1, v1), v verso l'alto
REG_VISIERA = (0.0, 0.25, 1.0, 1.0)
REG_NUCLEO = (0.0, 0.0, 0.25, 0.25)
REG_LUCI = {"c": (0.27, 0.02, 0.35, 0.23), "d": (0.39, 0.02, 0.47, 0.23), "e": (0.51, 0.02, 0.59, 0.23)}


def n(x, minimo=6):
    """Numero di lati scalato sulla qualità (pari)."""
    return max(minimo, int(round(x * QUALITA / 2)) * 2)


class Cantiere:
    """Raccoglie i pezzi di una mascotte."""

    def __init__(self, nome):
        self.nome = nome
        self.opachi = []  # nell'atlante
        self.schermo = []  # visiera e luci
        self.parti = {}  # parte -> [oggetti], per posare viti sulla superficie

    def mat(self, parte, superficie):
        col, r, m = SUPERFICI[self.nome][superficie]
        return materiale(f"t|{parte}|{superficie}", col, r, m)

    def mat_schermo(self):
        return materiale("t|schermo|schermo", "#101830", 0.1)

    def metti(self, o, osso, parte, specchia=False):
        """Lega il pezzo a un osso. `specchia` = è il pezzo sinistro, il destro ne è la copia a specchio."""
        applica(o)
        pesa(o, osso)
        a = o.data.attributes.new("specchia", "INT", "FACE")
        for d in a.data:
            d.value = int(specchia)
        self.parti.setdefault(parte, []).append(o)
        self.opachi.append(o)
        return o

    def luce(self, o, osso, regione, specchia=False, uv=None):
        """Pezzo emissivo: UV dentro una regione della texture dello schermo."""
        applica(o)
        pesa(o, osso)
        a = o.data.attributes.new("specchia", "INT", "FACE")
        for d in a.data:
            d.value = int(specchia)
        o.data.materials.clear()
        o.data.materials.append(self.mat_schermo())
        while o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers[0])
        strato = o.data.uv_layers.new(name="UVMap")
        u0, v0, u1, v1 = regione
        co = np.array([v.co for v in o.data.vertices])
        lo, hi = co.min(0), co.max(0)
        for p in o.data.polygons:
            for li in p.loop_indices:
                c = co[o.data.loops[li].vertex_index]
                if uv == "fronte":  # proiezione sul piano davanti (x, z)
                    fu, fv = (c[0] - lo[0]) / (hi[0] - lo[0]), (c[2] - lo[2]) / (hi[2] - lo[2])
                else:
                    fu = fv = 0.5
                strato.data[li].uv = (u0 + (u1 - u0) * fu, v0 + (v1 - v0) * fv)
        self.schermo.append(o)
        return o

    def punto(self, parte, verso, direzione):
        """Punto sulla superficie di `parte`: raggio che parte lontano e arriva verso `verso` lungo `direzione`."""
        d = Vector(direzione).normalized()
        origine = Vector(verso) - d * 0.6
        meglio = None
        for o in self.parti[parte]:
            t = BVHTree.FromPolygons([v.co.copy() for v in o.data.vertices], [list(p.vertices) for p in o.data.polygons])
            hit = t.ray_cast(origine, d)
            if hit[0] is not None and (meglio is None or hit[3] < meglio[3]):
                meglio = hit
        if meglio is None:
            raise ValueError(f"nessuna superficie per {parte} verso {verso}")
        return np.array(meglio[0])


def _finito(nome, bm, mats, facce_mat=None, angolo=46):
    """bmesh -> oggetto liscio con spigoli vivi oltre `angolo`; normali in fuori."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(nome)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    o = bpy.data.objects.new(nome, me)
    bpy.context.scene.collection.objects.link(o)
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(angolo))
    return o


def loft(k, parte, superficie, asse, sezioni, lati, esp=2.0, origine=(0, 0, 0), tappi=(True, True), angolo=50):
    """Pelle tesa tra sezioni superellittiche.

    sezioni: (t, r1, r2[, o1, o2]); `asse` = direzione di t, r1/r2 semiassi e o1/o2 scostamenti sul piano
    perpendicolare (z: x,y — x: y,z — y: x,z). `superficie` = nome o lista (una per fascia).
    """
    bande = len(sezioni) - 1
    sup = [superficie] * bande if isinstance(superficie, str) else list(superficie)
    nomi = list(dict.fromkeys(sup))
    bm = bmesh.new()
    anelli = []
    for sez in sezioni:
        t, r1, r2 = sez[:3]
        o1, o2 = sez[3:5] if len(sez) > 3 else (0, 0)
        anello = []
        for i in range(lati):
            a = 2 * math.pi * (i + 0.5) / lati
            c, s = math.cos(a), math.sin(a)
            u = o1 + r1 * math.copysign(abs(c) ** (2 / esp), c)
            v = o2 + r2 * math.copysign(abs(s) ** (2 / esp), s)
            d = {"z": (u, v, t), "x": (t, u, v), "y": (u, t, v)}[asse]
            anello.append(bm.verts.new(Vector(origine) + Vector(d)))
        anelli.append(anello)
    for b in range(bande):
        for i in range(lati):
            j = (i + 1) % lati
            f = bm.faces.new((anelli[b][i], anelli[b][j], anelli[b + 1][j], anelli[b + 1][i]))
            f.material_index = nomi.index(sup[b])
    for quale, anello, s in ((0, anelli[0], sup[0]), (1, anelli[-1], sup[-1])):
        if tappi[quale]:
            f = bm.faces.new(anello)
            f.material_index = nomi.index(s)
    return _finito(f"{parte}_{len(bpy.data.objects)}", bm, [k.mat(parte, s) for s in nomi], angolo=angolo)


def bombato(t0, t1, r1, r2, b, o1=0.0, o2=0.0, k=1.0):
    """Sezioni di un cilindro smussato lungo t (raggio moltiplicato per `k` alla fine)."""
    return [(t0, r1 - b, r2 - b, o1, o2), (t0 + b * 0.35, r1 - b * 0.28, r2 - b * 0.28, o1, o2),
            (t0 + b, r1, r2, o1, o2), (t1 - b, r1 * k, r2 * k, o1, o2),
            (t1 - b * 0.35, (r1 - b * 0.28) * k, (r2 - b * 0.28) * k, o1, o2), (t1, (r1 - b) * k, (r2 - b) * k, o1, o2)]


def disco(k, parte, superficie, pos, raggio, spessore, asse, lati=12):
    o = cilindro(f"{parte}_d{len(bpy.data.objects)}", raggio, spessore, pos, k.mat(parte, superficie), lati=lati,
                 rot={"x": (0, math.pi / 2, 0), "y": (math.pi / 2, 0, 0), "z": (0, 0, 0)}[asse])
    return o


def palla(k, parte, superficie, pos, raggio, lati=12, anelli=8, scala=(1, 1, 1)):
    return sfera(f"{parte}_s{len(bpy.data.objects)}", raggio, pos, k.mat(parte, superficie), scala=scala,
                 lati=lati, anelli=anelli)


def anello(k, parte, superficie, pos, raggio, spessore, rot=(0, 0, 0), lati=20, sezione=6):
    return toro(f"{parte}_t{len(bpy.data.objects)}", raggio, spessore, pos, k.mat(parte, superficie), rot=rot,
                lati=lati, sezione=sezione)


def asta(k, parte, superficie, a, b, raggio, lati=8):
    """Cilindro tra due punti."""
    a, b = Vector(a), Vector(b)
    o = cilindro(f"{parte}_a{len(bpy.data.objects)}", raggio, (b - a).length, (a + b) / 2, k.mat(parte, superficie), lati=lati)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(b - a)
    return o


# ---------------------------------------------------------------- testa e visiera
def testa(k, centro, semi, p, visiera, nphi, nvis, nsh):
    """Superellissoide con l'apertura della visiera davanti (-Y), guarnizione, labbro e vetro bombato."""
    a, b, c = semi
    wx, wz, q, zo = visiera
    cz = Vector(centro)

    def direzione(th, ph):
        return Vector((math.sin(th) * math.cos(ph), -math.cos(th), math.sin(th) * math.sin(ph)))

    def raggio(d):
        return (abs(d.x / a) ** p + abs(d.y / b) ** p + abs(d.z / c) ** p) ** (-1 / p)

    def bordo(ph):
        lo, hi = 0.0, math.pi / 2
        for _ in range(40):
            m = (lo + hi) / 2
            d = direzione(m, ph)
            v = d * raggio(d)
            if abs(v.x / wx) ** q + abs((v.z - zo) / wz) ** q > 1:
                hi = m
            else:
                lo = m
        return lo

    incavo, labbro, pancia = 0.009, 0.0075, 0.016
    phis = [2 * math.pi * (i + 0.5) / nphi for i in range(nphi)]
    tv = [bordo(ph) for ph in phis]

    def anello_di(f_theta, scarto):
        punti = []
        for ph, t in zip(phis, tv):
            d = direzione(f_theta(t), ph)
            punti.append(cz + d * (raggio(d) + scarto))
        return punti

    vetro = [anello_di(lambda t, f=i / nvis: t * f, -incavo + pancia * (1 - (i / nvis) ** 2)) for i in range(1, nvis + 1)]
    bordi = [vetro[-1],
             anello_di(lambda t: t * 1.012, -incavo * 0.25),
             anello_di(lambda t: t * 1.040, labbro),
             anello_di(lambda t: t * 1.100, labbro * 0.85),
             anello_di(lambda t: t * 1.135, 0.0)]
    for i in range(1, nsh):
        x = i / nsh
        bordi.append(anello_di(lambda t, x=x: t * 1.135 + (math.pi - t * 1.135) * x, 0.0))
    retro = cz + Vector((0, 1, 0)) * raggio(Vector((0, 1, 0)))

    def maglia(anelli, polo_a, polo_b, mats, fascia_mat, nome):
        bm = bmesh.new()
        anelli_v = [[bm.verts.new(v) for v in r] for r in anelli]
        for bnd in range(len(anelli_v) - 1):
            for i in range(nphi):
                j = (i + 1) % nphi
                f = bm.faces.new((anelli_v[bnd][i], anelli_v[bnd][j], anelli_v[bnd + 1][j], anelli_v[bnd + 1][i]))
                f.material_index = fascia_mat(bnd)
        for polo, ring, bnd in ((polo_a, anelli_v[0], 0), (polo_b, anelli_v[-1], len(anelli_v) - 2)):
            if polo is not None:
                v = bm.verts.new(polo)
                for i in range(nphi):
                    f = bm.faces.new((ring[i], ring[(i + 1) % nphi], v))
                    f.material_index = fascia_mat(bnd)
        return _finito(nome, bm, mats, angolo=62)

    guscio = maglia(bordi, None, retro, [k.mat("testa", "gomma"), k.mat("testa", "scocca")],
                    lambda bnd: 0 if bnd == 0 else 1, "testa_guscio")
    k.metti(guscio, "head", "testa")
    d0 = Vector((0, -1, 0))
    polo = cz + d0 * (raggio(d0) - incavo + pancia)
    v = maglia(vetro, polo, None, [k.mat_schermo()], lambda bnd: 0, "visiera")
    applica(v)
    pesa(v, "head")
    at = v.data.attributes.new("specchia", "INT", "FACE")
    for d in at.data:
        d.value = 0
    strato = v.data.uv_layers.new(name="UVMap")
    u0, v0, u1, v1 = REG_VISIERA
    for poly in v.data.polygons:
        for li in poly.loop_indices:
            co = v.data.vertices[v.data.loops[li].vertex_index].co
            fu = min(1, max(0, (co.x - cz.x) / (wx * 2.04) + 0.5))
            fv = min(1, max(0, (co.z - cz.z - zo) / (wz * 2.04) + 0.5))
            strato.data[li].uv = (u0 + (u1 - u0) * fu, v0 + (v1 - v0) * fv)
    k.schermo.append(v)


# ---------------------------------------------------------------- parti comuni
def braccia(k, tondo):
    """Braccio sinistro (il destro è lo specchio): spalla, pistone, gomito, avambraccio, mano."""
    u, a = "upperarm.l", "lowerarm.l"
    e = 2.0 if tondo else 3.0
    M = lambda o, osso, parte="braccio": k.metti(o, osso, parte, True)
    z = 0.56
    M(palla(k, "giunto", "scuro", (0.190, 0, z), 0.033, n(12), n(8)), u, "giunto")
    M(loft(k, "spalla", "accento", "x", [(0.186, 0.030, 0.032), (0.193, 0.053, 0.055), (0.222, 0.058, 0.060),
                                          (0.241, 0.047, 0.050), (0.249, 0.028, 0.030)], n(14), e, origine=(0, 0, z + 0.003)), u, "spalla")
    M(asta(k, "asta", "metallo", (0.20, 0, z), (0.31, 0, z), 0.017, n(10)), u, "asta")
    M(loft(k, "braccio", "scocca", "x", bombato(0.243, 0.292, 0.037, 0.037, 0.010), n(14), e, origine=(0, 0, z)), u)
    M(asta(k, "pistone", "scuro", (0.232, -0.008, z - 0.040), (0.272, -0.008, z - 0.040), 0.0095, n(8)), u, "pistone")
    M(asta(k, "pistone", "metallo", (0.270, -0.008, z - 0.040), (0.316, -0.008, z - 0.030), 0.0050, 6), u, "pistone")
    M(disco(k, "gomito", "gomma", (0.310, 0, z), 0.031, 0.060, "y", n(16)), a, "gomito")
    for y in (-0.034, 0.034):
        M(disco(k, "bullone", "metallo", (0.310, y, z), 0.017, 0.010, "y", 6), a, "bullone")
    M(loft(k, "avambraccio", "scocca", "x", [(0.326, 0.022, 0.022), (0.331, 0.033, 0.033), (0.345, 0.039, 0.039),
                                              (0.385, 0.047, 0.047), (0.407, 0.046, 0.046), (0.414, 0.040, 0.040)],
              n(16), e, origine=(0, 0, z)), a, "avambraccio")
    M(loft(k, "polsino", "accento", "x", bombato(0.398, 0.422, 0.0505, 0.0505, 0.006), n(16), e, origine=(0, 0, z)), a, "polsino")
    M(disco(k, "polso", "metallo", (0.428, 0, z), 0.022, 0.018, "x", n(12)), a, "polso")
    M(anello(k, "polso", "gomma", (0.431, 0, z), 0.025, 0.006, rot=(0, math.pi / 2, 0), lati=n(12), sezione=4), a, "polso")
    M(loft(k, "mano", "scocca", "x", [(0.434, 0.022, 0.014), (0.440, 0.034, 0.022), (0.462, 0.040, 0.023),
                                       (0.476, 0.037, 0.018)], n(14), 2.8, origine=(0, 0, z)), a, "mano")
    lf = max(6, n(8))
    inizio_mano = len(k.opachi) - 1  # il palmo
    for y, lung in ((-0.0245, 0.0), (0.0005, 0.004), (0.0255, -0.003)):
        M(loft(k, "dito", "scocca", "x", [(0.473, 0.0095, 0.0100, 0, 0), (0.480, 0.0122, 0.0125, 0, -0.001),
                                           (0.492 + lung / 2, 0.0112, 0.0114, 0, -0.003), (0.496 + lung / 2, 0.0080, 0.0080, 0, -0.004)],
                  lf, origine=(0, y, z)), a, "dito")
        M(palla(k, "nocca", "scuro", (0.4975 + lung / 2, y, z - 0.0045), 0.0082, 6, 4), a, "nocca")
        M(loft(k, "punta", ["scocca", "gomma", "gomma"], "x",
               [(0.499, 0.0085, 0.0088, 0, -0.005), (0.512, 0.0108, 0.0108, 0, -0.010),
                (0.520, 0.0095, 0.0095, 0, -0.014), (0.525, 0.0045, 0.0045, 0, -0.017)],
               lf, origine=(0, y + 0, z), angolo=70) if not lung else
          loft(k, "punta", ["scocca", "gomma", "gomma"], "x",
               [(0.501, 0.0085, 0.0088, 0, -0.005), (0.515, 0.0108, 0.0108, 0, -0.010),
                (0.523, 0.0095, 0.0095, 0, -0.014), (0.528, 0.0045, 0.0045, 0, -0.017)],
               lf, origine=(0, y, z), angolo=70), a, "punta")
    M(loft(k, "pollice", ["scocca", "scocca", "scocca", "gomma"], "x",
           [(0.440, 0.012, 0.012, -0.030, -0.006), (0.454, 0.015, 0.014, -0.043, -0.010),
            (0.470, 0.0125, 0.012, -0.052, -0.015), (0.486, 0.0115, 0.011, -0.054, -0.019),
            (0.494, 0.0055, 0.0055, -0.054, -0.021)], lf, origine=(0, 0, z), angolo=70), a, "pollice")
    perno = Matrix.Translation((0.434, 0, z))
    for o in k.opachi[inizio_mano:]:
        o.data.transform(perno @ Matrix.Scale(1.24, 4) @ perno.inverted())


def gambe(k, tondo):
    """Gamba sinistra: anca, coscia, ginocchio, stinco con pistone, scarpone con suola di gomma."""
    g, f = "upperleg.l", "foot.l"
    e = 2.0 if tondo else 3.0
    M = lambda o, osso, parte: k.metti(o, osso, parte, True)
    x = 0.084
    M(palla(k, "giunto", "metallo", (x, 0, 0.314), 0.038, n(12), n(8)), g, "giunto")
    M(asta(k, "asta", "metallo", (x, 0, 0.09), (x, 0, 0.31), 0.019, n(10)), g, "asta")
    M(loft(k, "coscia", "scocca" if not tondo else "accento", "z",
           [(0.222, 0.030, 0.030), (0.229, 0.038, 0.040), (0.262, 0.047, 0.050), (0.288, 0.046, 0.048), (0.299, 0.034, 0.036)],
           n(16), e, origine=(x, 0, 0)), g, "coscia")
    M(disco(k, "ginocchio", "gomma", (x, 0, 0.200), 0.029, 0.068, "x", n(16)), g, "ginocchio")
    for dx in (-0.037, 0.037):
        M(disco(k, "bullone", "metallo", (x + dx, 0, 0.200), 0.016, 0.009, "x", 6), g, "bullone")
    M(loft(k, "rotula", "accento" if not tondo else "scocca", "y",
           [(-0.022, 0.026, 0.028), (-0.038, 0.025, 0.027), (-0.047, 0.018, 0.020), (-0.050, 0.007, 0.008)],
           n(12), e, origine=(x, 0, 0.200)), g, "rotula")
    M(loft(k, "stinco", "scocca", "z",
           [(0.088, 0.040, 0.042), (0.094, 0.053, 0.056), (0.106, 0.057, 0.060), (0.150, 0.048, 0.050),
            (0.172, 0.040, 0.042), (0.180, 0.028, 0.030)], n(16), e, origine=(x, 0, 0)), g, "stinco")
    M(asta(k, "pistone", "scuro", (x, 0.060, 0.108), (x, 0.052, 0.158), 0.0105, n(8)), g, "pistone")
    M(asta(k, "pistone", "metallo", (x, 0.052, 0.156), (x, 0.030, 0.210), 0.0055, 6), g, "pistone")
    M(anello(k, "caviglia", "gomma", (x, -0.002, 0.089), 0.037, 0.012, lati=n(14), sezione=4), f, "caviglia")
    xb = x + 0.004
    M(loft(k, "scarpa", "accento" if tondo else "scocca", "y",
           [(0.072, 0.030, 0.022, 0, 0.052), (0.062, 0.051, 0.038, 0, 0.056), (0.030, 0.062, 0.052, 0, 0.064),
            (-0.018, 0.065, 0.056, 0, 0.066), (-0.062, 0.067, 0.040, 0, 0.056), (-0.104, 0.064, 0.034, 0, 0.050),
            (-0.126, 0.050, 0.025, 0, 0.044), (-0.137, 0.026, 0.012, 0, 0.038)],
           n(18), 2.2 if tondo else 2.7, origine=(xb, 0, 0)), f, "scarpa")
    M(loft(k, "suola", "gomma", "z",
           [(0.000, 0.062, 0.100), (0.006, 0.072, 0.111), (0.024, 0.072, 0.111), (0.031, 0.066, 0.104)],
           n(16), 2.4 if tondo else 3.0, origine=(xb, -0.033, 0)), f, "suola")


def collo(k):
    k.metti(asta(k, "collo", "metallo", (0, 0.006, 0.595), (0, 0.006, 0.675), 0.034, n(14)), "head", "collo")
    for z in (0.622, 0.645):
        k.metti(anello(k, "collo", "gomma", (0, 0.006, z), 0.040, 0.010, lati=n(16), sezione=4), "head", "collo")
    for x in (-0.052, 0.052):
        k.metti(asta(k, "pistone", "scuro", (x, 0.004, 0.595), (x * 0.95, 0.004, 0.632), 0.0085, 6), "head", "pistone")
        k.metti(asta(k, "pistone", "metallo", (x * 0.95, 0.004, 0.630), (x * 0.9, 0.004, 0.668), 0.0048, 6), "head", "pistone")


def vita(k, tondo):
    e = 2.0 if tondo else 2.8
    sez = []
    for i, z in enumerate((0.362, 0.373, 0.383, 0.393, 0.403, 0.414)):
        r = 0.092 if i % 2 else 0.078
        sez.append((z, r, r * 0.82))
    k.metti(loft(k, "vita", "gomma", "z", sez, n(20), e, angolo=25), "body", "vita")
    k.metti(loft(k, "bacino", "accento2" if tondo else "accento", "z",
                 [(0.300, 0.050, 0.045), (0.314, 0.092, 0.068), (0.340, 0.118, 0.088), (0.362, 0.116, 0.088),
                  (0.370, 0.098, 0.076)], n(20), e), "body", "bacino")


def nucleo(k, y, z, superficie):
    """Spia sul petto: ghiera, anello di metallo e cupola luminosa."""
    k.metti(loft(k, "nucleo", [superficie, superficie, "metallo", "scuro"], "y",
                 [(y + 0.020, 0.056, 0.056), (y - 0.008, 0.055, 0.055), (y - 0.015, 0.048, 0.048),
                  (y - 0.015, 0.040, 0.040), (y - 0.008, 0.036, 0.036)], n(24), origine=(0, 0, z), tappi=(False, True), angolo=40),
            "body", "nucleo")
    cupola = loft(k, "cupola", "scuro", "y",
                  [(y - 0.006, 0.037, 0.037), (y - 0.017, 0.031, 0.031), (y - 0.024, 0.019, 0.019), (y - 0.027, 0.006, 0.006)],
                  n(20), origine=(0, 0, z), tappi=(False, True))
    k.luce(cupola, "body", REG_NUCLEO, uv="fronte")


# ---------------------------------------------------------------- BYTE: squadrato e ordinato
def costruisci_byte(k):
    testa(k, (0, 0, 0.845), (0.250, 0.208, 0.200), 3.0, (0.196, 0.130, 3.4, -0.010), n(56), 5, n(14))
    # cuffie-sensore ai lati (sinistra, la destra è lo specchio)
    M = lambda o, osso, parte: k.metti(o, osso, parte, True)
    M(loft(k, "orecchio", ["accento", "accento", "accento", "gomma", "scuro", "accento", "accento"], "x",
           [(0.232, 0.092, 0.092), (0.262, 0.090, 0.090), (0.276, 0.084, 0.084), (0.280, 0.070, 0.070),
            (0.268, 0.060, 0.060), (0.268, 0.046, 0.046), (0.290, 0.041, 0.041), (0.297, 0.028, 0.028)],
           n(20), origine=(0, 0, 0.835), tappi=(False, True), angolo=40), "head", "orecchio")
    luce = anello(k, "luce", "scuro", (0.2735, 0, 0.835), 0.0555, 0.0050, rot=(0, math.pi / 2, 0), lati=n(20), sezione=4)
    k.luce(luce, "head", REG_LUCI["c"], specchia=True)
    # due antennine curve con la punta accesa
    M(loft(k, "base_antenna", "gomma", "z", [(1.022, 0.026, 0.026), (1.040, 0.023, 0.023), (1.050, 0.012, 0.012)],
           n(12), origine=(0.098, 0.01, 0), tappi=(False, True)), "antenna", "base_antenna")
    M(loft(k, "antenna", "accento", "z",
           [(1.040, 0.011, 0.011, 0.000, 0), (1.070, 0.0085, 0.0085, 0.004, 0), (1.095, 0.0078, 0.0078, 0.012, 0),
            (1.112, 0.0085, 0.0085, 0.023, 0)], n(10), origine=(0.098, 0.01, 0)), "antenna", "antenna")
    punta = palla(k, "punta_antenna", "scuro", (0.127, 0.01, 1.122), 0.0185, n(10), n(6))
    k.luce(punta, "antenna", REG_LUCI["c"], specchia=True)

    # torso squadrato, colletto e zainetto tecnico
    k.metti(loft(k, "torso", "scocca", "z",
                 [(0.408, 0.078, 0.068), (0.417, 0.103, 0.088), (0.440, 0.117, 0.097), (0.500, 0.138, 0.110),
                  (0.555, 0.155, 0.116), (0.580, 0.152, 0.112), (0.597, 0.133, 0.098), (0.606, 0.095, 0.074)],
                 n(32), 3.0), "body", "torso")
    k.metti(loft(k, "colletto", "accento", "z",
                 [(0.598, 0.092, 0.076), (0.612, 0.096, 0.080), (0.622, 0.088, 0.072), (0.618, 0.060, 0.052)],
                 n(24), 2.6, tappi=(False, True)), "body", "colletto")
    nucleo(k, -0.112, 0.512, "accento")
    k.metti(loft(k, "zaino", "accento", "y",
                 [(0.085, 0.092, 0.080), (0.140, 0.092, 0.080), (0.154, 0.086, 0.074), (0.158, 0.074, 0.062)],
                 n(24), 4.0, origine=(0, 0, 0.502), tappi=(False, True)), "body", "zaino")
    collo(k)
    vita(k, False)
    braccia(k, False)
    gambe(k, False)


# ---------------------------------------------------------------- PIXEL: tondo e colorato
def costruisci_pixel(k):
    testa(k, (0, 0, 0.843), (0.248, 0.222, 0.208), 2.15, (0.188, 0.128, 2.5, -0.012), n(56), 5, n(14))
    M = lambda o, osso, parte: k.metti(o, osso, parte, True)
    # orecchie tonde da orsetto
    for s in (1, -1):
        o = loft(k, "orecchia", ["accento", "accento", "accento", "scocca", "gomma", "t1" if s > 0 else "t2", "scocca"], "y",
                 [(0.040, 0.052, 0.052), (0.028, 0.074, 0.074), (-0.006, 0.079, 0.079), (-0.024, 0.068, 0.068),
                  (-0.025, 0.050, 0.050), (-0.016, 0.045, 0.045), (-0.030, 0.033, 0.033), (-0.036, 0.010, 0.010)],
                 n(18), origine=(s * 0.172, 0.012, 1.018), angolo=40)
        k.metti(o, "head", "orecchia")
        # cuffie: cuscino di gomma, padiglione e tappo colorato
        colore = "t1" if s > 0 else "t2"
        sez = [(0.226, 0.076, 0.076), (0.244, 0.082, 0.082), (0.256, 0.072, 0.072), (0.258, 0.064, 0.064),
               (0.280, 0.060, 0.060), (0.290, 0.046, 0.046), (0.284, 0.036, 0.036), (0.296, 0.026, 0.026)]
        k.metti(loft(k, "cuffia", ["gomma", "gomma", "scuro", "scuro", "scuro", "metallo", colore], "x",
                     [(s * t, a, b) for t, a, b in sez], n(18), origine=(0, 0.01, 0.828), tappi=(False, True), angolo=40),
                "head", "cuffia")
    # ciuffo: tre quadratini accesi su steli
    for (x, z, l, reg, rot) in ((0.000, 1.092, 0.040, "c", 0.20), (0.046, 1.128, 0.030, "d", 0.65), (-0.028, 1.140, 0.022, "e", -0.45)):
        k.metti(asta(k, "stelo", "metallo", (0, 0, 1.040), (x, 0, z), 0.0050, 6), "antenna", "stelo")
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=l)
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=l * 0.2, segments=2, profile=0.6, affect="EDGES")
        bmesh.ops.transform(bm, matrix=Matrix.Translation((x, 0, z)) @ Matrix.Rotation(rot, 4, "Y") @ Matrix.Rotation(0.35, 4, "Z"),
                            verts=bm.verts)
        k.luce(_finito(f"cubo{reg}", bm, [k.mat("cubo", "t1")], angolo=30), "antenna", REG_LUCI[reg])
    k.metti(loft(k, "base_antenna", "gomma", "z", [(1.030, 0.032, 0.032), (1.050, 0.027, 0.027), (1.060, 0.012, 0.012)],
                 n(14), tappi=(False, True)), "head", "base_antenna")

    # torso a uovo
    k.metti(loft(k, "torso", "accento", "z",
                 [(0.408, 0.070, 0.062), (0.420, 0.108, 0.090), (0.450, 0.137, 0.113), (0.495, 0.152, 0.124),
                  (0.540, 0.145, 0.116), (0.575, 0.124, 0.098), (0.597, 0.098, 0.078), (0.607, 0.070, 0.058)],
                 n(32), 2.1), "body", "torso")
    k.metti(anello(k, "colletto", "t1", (0, 0, 0.606), 0.076, 0.014, lati=n(24), sezione=6), "body", "colletto")
    nucleo(k, -0.122, 0.515, "scocca")
    for x, z, sup in ((-0.040, 0.437, "t1"), (0.000, 0.431, "t3"), (0.040, 0.437, "t2")):
        p = k.punto("torso", (x, 0, z), (0, 1, 0))
        k.metti(palla(k, "bottone", sup, (p[0], p[1] - 0.001, p[2]), 0.0135, n(10), 6, scala=(1, 0.65, 1)), "body", "bottone")
    # zainetto tondo con pennello
    k.metti(loft(k, "zaino", "t1", "y",
                 [(0.092, 0.088, 0.082), (0.145, 0.090, 0.084), (0.170, 0.074, 0.068), (0.180, 0.040, 0.037)],
                 n(24), 2.3, origine=(0, 0, 0.500), tappi=(False, True)), "body", "zaino")
    a, b = Vector((0.070, 0.150, 0.405)), Vector((0.168, 0.135, 0.640))
    d = (b - a).normalized()
    k.metti(asta(k, "pennello", "t3", a, b, 0.0125, n(10)), "body", "pennello")
    k.metti(asta(k, "pennello", "metallo", b - d * 0.004, b + d * 0.040, 0.0165, n(10)), "body", "pennello")
    k.metti(asta(k, "pennello", "gomma", a - d * 0.010, a + d * 0.030, 0.0145, n(10)), "body", "pennello")
    setole = cilindro("setole", 0.0185, 0.050, b + d * 0.064, k.mat("pennello", "t2"), lati=n(10), raggio2=0.002)
    setole.rotation_mode = "QUATERNION"
    setole.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d)
    k.metti(setole, "body", "pennello")
    collo(k)
    vita(k, True)
    braccia(k, True)
    gambe(k, True)


# ---------------------------------------------------------------- dettagli dipinti (funzioni della posizione)
def liscia(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def scritta(testo_, centro, larghezza, asse=(1, 0, 0)):
    """SDF di una scritta proiettata sul piano (asse, z), leggibile guardando contro l'asse di proiezione."""
    font = ImageFont.load_default(size=96)
    l, t, r, b = font.getbbox(testo_)
    img = Image.new("L", (r - l + 16, b - t + 16), 0)
    ImageDraw.Draw(img).text((8 - l, 8 - t), testo_, fill=255, font=font, stroke_width=3, stroke_fill=255)
    m = np.array(img, dtype=np.float32) / 255
    h, w = m.shape
    passo = larghezza / w

    def f(P):
        u = ((P - centro) @ np.array(asse, float)) / passo + w / 2
        v = -(P[:, 2] - centro[2]) / passo + h / 2
        fuori = (u < 0) | (u >= w - 1) | (v < 0) | (v >= h - 1)
        u, v = np.clip(u, 0, w - 1.001), np.clip(v, 0, h - 1.001)
        iu, iv = u.astype(int), v.astype(int)
        fu, fv = u - iu, v - iv
        val = (m[iv, iu] * (1 - fu) * (1 - fv) + m[iv, iu + 1] * fu * (1 - fv)
               + m[iv + 1, iu] * (1 - fu) * fv + m[iv + 1, iu + 1] * fu * fv)
        val[fuori] = 0
        return (0.5 - val) * 0.004

    return f


def rett(cx, cz, hx, hz, r=0.006):
    """SDF di un rettangolo arrotondato nel piano (x, z)."""
    def f(P):
        qx, qz = np.abs(P[:, 0] - cx) - hx + r, np.abs(P[:, 2] - cz) - hz + r
        return np.hypot(np.maximum(qx, 0), np.maximum(qz, 0)) + np.minimum(np.maximum(qx, qz), 0) - r
    return f


def davanti(y=0.0):
    return lambda P: P[:, 1] - y


def dietro(y=0.0):
    return lambda P: y - P[:, 1]


def e_(*f):
    return lambda P: np.maximum.reduce([g(P) for g in f])


def o_(*f):
    return lambda P: np.minimum.reduce([g(P) for g in f])


class Dettagli:
    """Elenco di segni: ognuno vale per alcune parti e modifica colore, rilievo, ruvidezza, metallo."""

    def __init__(self):
        self.lista = []

    def linea(self, parti, dist, largo=0.0028, fondo=0.0016, dove=None):
        """Scanalatura di pannello: `dist(P)` = distanza con segno dalla linea."""
        self.lista.append(("linea", parti.split(), dist, dove, largo, fondo))

    def area(self, parti, sdf, superficie, bordo=True, rilievo=0.0):
        self.lista.append(("area", parti.split(), sdf, superficie, bordo, rilievo))

    def vite(self, parti, centro, r=0.0085):
        self.lista.append(("vite", parti.split(), centro, r))

    def griglia(self, parti, sdf, passo=0.015, fondo=0.0025):
        self.lista.append(("griglia", parti.split(), sdf, passo, fondo))

    def applica(self, nome, parte, P, colore, ruvido, metallo, altezza, ombra):
        sup = SUPERFICI[nome]
        rgb = lambda s: np.array([int(sup[s][0][i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
        for segno in self.lista:
            tipo, parti = segno[0], segno[1]
            sel = np.isin(parte, [PARTI.index(x) for x in parti if x in PARTI])
            if not sel.any():
                continue
            idx = np.nonzero(sel)[0]
            Q = P[idx]
            if tipo == "linea":
                _, _, dist, dove, largo, fondo = segno
                d = np.abs(dist(Q))
                m = 1 - liscia(largo * 0.35, largo, d)
                if dove is not None:
                    m *= 1 - liscia(-0.001, 0.001, dove(Q))
                altezza[idx] -= fondo * m
                ombra[idx] *= 1 - 0.42 * m
            elif tipo == "area":
                _, _, sdf, superficie, bordo, rilievo = segno
                d = sdf(Q)
                m = 1 - liscia(-0.0009, 0.0009, d)
                col, r, me = sup[superficie]
                colore[idx] += (rgb(superficie) - colore[idx]) * m[:, None]
                ruvido[idx] += (r - ruvido[idx]) * m
                metallo[idx] += (me - metallo[idx]) * m
                altezza[idx] += rilievo * (1 - liscia(-0.0030, 0.0005, d))
                if bordo:
                    g = 1 - liscia(0.0007, 0.0022, np.abs(d))
                    altezza[idx] -= 0.0012 * g
                    ombra[idx] *= 1 - 0.32 * g
            elif tipo == "vite":
                _, _, c, r = segno
                v = Q - c
                d = np.linalg.norm(v, axis=1)
                m = 1 - liscia(r * 0.9, r, d)
                colore[idx] += (rgb("metallo") - colore[idx]) * m[:, None]
                ruvido[idx] += (0.28 - ruvido[idx]) * m
                metallo[idx] += (0.5 - metallo[idx]) * m
                alone = (1 - liscia(r * 1.05, r * 1.7, d)) * (1 - m)
                ombra[idx] *= 1 - 0.35 * alone
                ax = np.abs(v[:, 0]) + 0.0
                az = np.abs(v[:, 2])
                ay = np.abs(v[:, 1])
                # intaglio a croce nel piano più frontale della vite
                croce = ((ax < r * 0.2) | (az < r * 0.2) | ((ay < r * 0.2) & (ax < r * 0.2))) & (d < r * 0.72)
                altezza[idx] += 0.0022 * (1 - liscia(r * 0.55, r * 1.05, d)) - 0.0020 * croce
                ombra[idx] *= 1 - 0.55 * croce
            elif tipo == "griglia":
                _, _, sdf, passo, fondo = segno
                m = 1 - liscia(-0.001, 0.001, sdf(Q))
                fase = np.abs((Q[:, 2] / passo) % 1.0 - 0.5) * passo
                fess = (1 - liscia(passo * 0.17, passo * 0.30, fase)) * m
                altezza[idx] -= fondo * fess
                ombra[idx] *= 1 - 0.75 * fess
                colore[idx] += (rgb("gomma") - colore[idx]) * (fess * 0.8)[:, None]


PARTI = []


def dettagli_byte(k):
    d = Dettagli()
    # testa: cresta blu dalla fronte alla nuca, giunzioni delle due valve, prese d'aria, mentoniera
    d.area("testa", e_(lambda P: np.abs(P[:, 0]) - (0.042 + 0.55 * np.clip(P[:, 2] - 0.975, 0, 0.07)
                                                    + 0.06 * np.clip(P[:, 1], 0, 0.2)),
                       lambda P: (0.976 - 0.45 * np.clip(P[:, 1] + 0.02, 0, 0.26)) - P[:, 2]), "accento", rilievo=0.0022)
    d.linea("testa", lambda P: P[:, 1] - 0.058)
    d.linea("testa", lambda P: P[:, 2] - 0.772, dove=dietro(0.058))
    d.linea("testa", lambda P: np.abs(P[:, 0]) - 0.150, dove=e_(dietro(0.058), lambda P: 0.772 - P[:, 2]))
    d.area("testa", e_(rett(0, 0.681, 0.036, 0.0075), davanti(-0.08)), "accento", rilievo=0.0015)
    d.griglia("testa", e_(rett(0, 0.842, 0.058, 0.044), dietro(0.14)))
    for s in (1, -1):
        d.vite("testa", k.punto("testa", (s * 0.105, 0, 0.695), (0, 1, 0)))
        d.vite("testa", k.punto("testa", (s * 0.110, 0, 0.945), (0, -1, 0)))
        d.vite("testa", k.punto("testa", (s * 0.110, 0, 0.740), (0, -1, 0)))
    # torso: pettorale a V, fianchi blu, viti, sigle
    d.linea("torso", lambda P: P[:, 2] - (0.444 + 0.36 * np.abs(P[:, 0])), dove=davanti(0.0))
    d.linea("torso", lambda P: P[:, 1] - 0.012)
    d.area("torso", lambda P: 0.578 - P[:, 2], "accento")
    d.area("torso", e_(lambda P: (0.132 - np.abs(P[:, 0])), lambda P: P[:, 2] - 0.545), "accento2")
    d.area("torso", e_(scritta("01", np.array((0.096, 0, 0.517)), 0.042), davanti(-0.05)), "accento2", bordo=False)
    for s in (1, -1):
        d.vite("torso", k.punto("torso", (s * 0.092, 0, 0.558), (0, 1, 0)))
        d.vite("torso", k.punto("torso", (s * 0.070, 0, 0.442), (0, 1, 0)))
    d.griglia("zaino", e_(rett(0, 0.522, 0.058, 0.034), dietro(0.145)))
    d.area("zaino", e_(scritta("BYTE", np.array((0, 0, 0.462)), 0.098, asse=(-1, 0, 0)), dietro(0.145)), "scocca", bordo=False)
    for s in (1, -1):
        d.area("zaino", e_(rett(s * 0.067, 0.546, 0.006, 0.006, 0.005), dietro(0.145)), "t1" if s > 0 else "t2")
    comuni(k, d)
    d.vite("coscia", k.punto("coscia", (0.084, 0, 0.263), (0, 1, 0)), 0.0085)
    d.area("scarpa", lambda P: P[:, 1] + 0.082, "accento")
    d.area("scarpa", e_(rett(0.088, 0.100, 0.022, 0.030, 0.008), davanti(0.0)), "accento", rilievo=0.0015)
    d.area("avambraccio", e_(lambda P: 0.585 - P[:, 2], rett(0.370, 0.60, 0.026, 0.05, 0.01),
                             lambda P: np.abs(P[:, 1]) - 0.020), "accento")
    return d


def dettagli_pixel(k):
    d = Dettagli()
    # testa arancio con mascherina crema attorno alla visiera (davanti fuori dalla mascherina + tutta la nuca)
    faccia = lambda P: (((np.abs(P[:, 0] / 0.222)) ** 2.5 + (np.abs((P[:, 2] - 0.822) / 0.170)) ** 2.5) ** 0.4 - 1) * 0.17
    d.area("testa", lambda P: np.maximum(-faccia(P), P[:, 1] - 0.005), "accento", bordo=False)
    d.area("testa", lambda P: 0.005 - P[:, 1], "accento", bordo=False)
    d.linea("testa", faccia, dove=davanti(0.005))
    d.linea("testa", lambda P: P[:, 1] - 0.070)
    d.linea("testa", lambda P: P[:, 2] - 0.782, dove=dietro(0.070))
    d.linea("testa", lambda P: np.abs(P[:, 0]) - 0.046, dove=lambda P: 0.982 - P[:, 2])
    # quadratini colorati sulla fronte e sulla nuca
    for x, z, l, sup in ((0.092, 0.998, 0.0125, "t1"), (0.119, 0.986, 0.0095, "t2"), (0.112, 1.014, 0.0070, "t3")):
        d.area("testa", e_(rett(x, z, l, l, 0.003), davanti(0.0)), sup, rilievo=0.001)
    for x, z, l, sup in ((-0.07, 0.905, 0.020, "t1"), (-0.028, 0.885, 0.014, "t2"), (-0.066, 0.860, 0.011, "t3")):
        d.area("testa", e_(rett(x, z, l, l, 0.004), dietro(0.12)), sup, rilievo=0.001)
    d.griglia("testa", e_(rett(0.02, 0.828, 0.052, 0.034), dietro(0.14)))
    for s in (1, -1):
        d.vite("testa", k.punto("testa", (s * 0.150, 0, 0.705), (0, 1, 0)))
        d.vite("testa", k.punto("testa", (s * 0.095, 0, 0.730), (0, -1, 0)))
    # pancia crema
    pancia = lambda P: (np.sqrt((P[:, 0] / 0.100) ** 2 + ((P[:, 2] - 0.492) / 0.088) ** 2) - 1) * 0.09
    d.area("torso", e_(pancia, davanti(-0.02)), "scocca", rilievo=0.0018)
    d.linea("torso", lambda P: P[:, 1] - 0.010, dove=lambda P: -pancia(P))
    for s in (1, -1):
        d.vite("torso", k.punto("torso", (s * 0.066, 0, 0.545), (0, 1, 0)), 0.0078)
    # zaino: macchie di colore e nome
    for x, z, r, sup in ((-0.040, 0.532, 0.022, "t3"), (0.010, 0.545, 0.015, "t2"), (0.040, 0.520, 0.019, "accento"),
                         (-0.052, 0.497, 0.009, "t2")):
        d.area("zaino", e_(lambda P, x=x, z=z, r=r: np.hypot(P[:, 0] - x, P[:, 2] - z) - r *
                           (1 + 0.18 * np.sin(5 * np.arctan2(P[:, 2] - z, P[:, 0] - x))), dietro(0.13)), sup, bordo=False, rilievo=0.001)
    d.area("zaino", e_(scritta("PIXEL", np.array((0, 0, 0.466)), 0.105, asse=(-1, 0, 0)), dietro(0.13)), "scocca", bordo=False)
    comuni(k, d)
    d.area("coscia", lambda P: np.abs(P[:, 2] - 0.278) - 0.007, "t1", rilievo=0.001)
    d.area("scarpa", lambda P: P[:, 1] + 0.082, "scocca")
    d.area("scarpa", e_(rett(0.088, 0.103, 0.024, 0.020, 0.012), davanti(-0.03)), "t3", rilievo=0.0015)
    d.area("braccio", lambda P: np.abs(P[:, 0] - 0.268) - 0.008, "t1")
    d.area("avambraccio", lambda P: 0.0 * P[:, 0] - 1, "accento", bordo=False)
    d.linea("avambraccio", lambda P: P[:, 0] - 0.362)
    return d


def comuni(k, d):
    """Segni uguali per le due mascotte: giunture degli arti, viti, battistrada."""
    d.linea("braccio", lambda P: P[:, 0] - 0.256, largo=0.0024)
    d.linea("avambraccio", lambda P: P[:, 0] - 0.347, largo=0.0024)
    d.linea("stinco", lambda P: P[:, 2] - 0.121, largo=0.0026)
    d.linea("coscia", lambda P: P[:, 2] - 0.236, largo=0.0024)
    d.linea("mano", lambda P: P[:, 0] - 0.447, largo=0.0022, dove=lambda P: 0.56 - P[:, 2])
    d.linea("scarpa", lambda P: P[:, 1] - 0.022)
    d.linea("scarpa", lambda P: P[:, 2] - 0.050)
    d.linea("suola", lambda P: np.abs((P[:, 1] / 0.030) % 1.0 - 0.5) * 0.030, largo=0.0045, fondo=0.003,
            dove=lambda P: P[:, 2] - 0.022)
    d.vite("avambraccio", k.punto("avambraccio", (0.368, 0, 0.56), (0, 1, 0)), 0.0075)
    d.vite("stinco", k.punto("stinco", (0.084, 0, 0.140), (0, 1, 0)), 0.0075)
    d.vite("spalla", k.punto("spalla", (0.218, 0, 0.56), (0, 1, 0)), 0.009)


# ---------------------------------------------------------------- texture
def cuoci_ao(oggetto, lato):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 96
    sc.cycles.seed = 1
    if not sc.world:
        sc.world = bpy.data.worlds.new("mondo")
    sc.world.light_settings.distance = 0.11
    img = bpy.data.images.new("ao", lato, lato, alpha=False, float_buffer=True)
    for m in oggetto.data.materials:
        nodo = m.node_tree.nodes.new("ShaderNodeTexImage")
        nodo.image = img
        m.node_tree.nodes.active = nodo
    bpy.ops.object.select_all(action="DESELECT")
    oggetto.select_set(True)
    bpy.context.view_layer.objects.active = oggetto
    bpy.ops.object.bake(type="AO", margin=8, use_clear=True)
    a = np.empty(lato * lato * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(lato, lato, 4)[::-1, :, 0].copy()


def rasterizza(o, lato):
    """Per ogni texel: posizione, normale, tangente, bitangente, indice del materiale."""
    me = o.data
    me.calc_loop_triangles()
    uv = me.uv_layers.active.data
    cn = me.corner_normals
    P = np.zeros((lato, lato, 3), np.float32)
    N = np.zeros_like(P)
    T = np.zeros_like(P)
    B = np.zeros_like(P)
    M = np.full((lato, lato), -1, np.int16)
    for tri in me.loop_triangles:
        q = np.array([[uv[i].uv.x * lato, (1 - uv[i].uv.y) * lato] for i in tri.loops])
        p = np.array([me.vertices[i].co for i in tri.vertices])
        nn = np.array([cn[i].vector for i in tri.loops])
        x0, y0 = np.floor(q.min(0) - 1).astype(int)
        x1, y1 = np.ceil(q.max(0) + 1).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, lato - 1), min(y1, lato - 1)
        e1, e2 = q[1] - q[0], q[2] - q[0]
        det = e1[0] * e2[1] - e1[1] * e2[0]
        if abs(det) < 1e-9:
            continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        dx, dy = xs - q[0, 0], ys - q[0, 1]
        b1 = (dx * e2[1] - dy * e2[0]) / det
        b2 = (e1[0] * dy - e1[1] * dx) / det
        b0 = 1 - b1 - b2
        tol = -0.02
        dentro = (b0 >= tol) & (b1 >= tol) & (b2 >= tol)
        if not dentro.any():
            continue
        yy, xx = np.nonzero(dentro)
        yy_, xx_ = yy + y0, xx + x0
        w = np.stack((b0[dentro], b1[dentro], b2[dentro]), 1)
        P[yy_, xx_] = w @ p
        N[yy_, xx_] = w @ nn
        # derivate della posizione rispetto a u (destra) e v (alto dell'immagine)
        d1, d2 = p[1] - p[0], p[2] - p[0]
        du = (d1 * e2[1] - d2 * e1[1]) / det
        dv = -(d2 * e1[0] - d1 * e2[0]) / det
        T[yy_, xx_] = du
        B[yy_, xx_] = dv
        M[yy_, xx_] = tri.material_index
    return P, N, T, B, M


def dilata(img, pieno, giri=10):
    """Allarga i colori oltre le isole UV per non avere cuciture nelle mipmap."""
    img, pieno = img.copy(), pieno.copy()
    for _ in range(giri):
        for asse, verso in ((0, 1), (0, -1), (1, 1), (1, -1)):
            sp, si = np.roll(pieno, verso, asse), np.roll(img, verso, asse)
            nuovo = sp & ~pieno
            img[nuovo] = si[nuovo]
            pieno |= nuovo
    img[~pieno] = img[pieno].mean(0)
    return img


def riduci(a, lato):
    f = a.shape[0] // lato
    return a.reshape(lato, f, lato, f, -1).mean((1, 3))


def dipingi(k, o, ao, dett):
    """Costruisce le tre texture dell'atlante e ne rende i percorsi."""
    lato = LATO_ATLANTE * 2  # sovracampionamento: linee senza scalette
    P, N, T, B, M = rasterizza(o, lato)
    pieno = M >= 0
    idx = np.nonzero(pieno)
    P, N, T, B, M = P[idx], N[idx], T[idx], B[idx], M[idx]
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    T -= N * (T * N).sum(1, keepdims=True)
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
    B -= N * (B * N).sum(1, keepdims=True)
    B /= np.linalg.norm(B, axis=1, keepdims=True) + 1e-9
    ao = np.array(Image.fromarray(ao).resize((lato, lato), Image.BILINEAR))[idx]

    nomi = [m.name.split("|") for m in o.data.materials]
    PARTI[:] = sorted({x[1] for x in nomi})
    parte = np.array([PARTI.index(x[1]) for x in nomi], np.int16)[M]
    tab = SUPERFICI[k.nome]
    colore = np.array([[int(tab[x[2]][0][i:i + 2], 16) / 255 for i in (1, 3, 5)] for x in nomi], np.float32)[M]
    ruvido = np.array([tab[x[2]][1] for x in nomi], np.float32)[M]
    metallo = np.array([tab[x[2]][2] for x in nomi], np.float32)[M]

    def segni(punti, pieni):
        col = colore.copy() if pieni else np.zeros_like(colore)
        r = ruvido.copy() if pieni else np.zeros_like(ruvido)
        me = metallo.copy() if pieni else np.zeros_like(metallo)
        h = np.zeros(len(punti), np.float32)
        omb = np.ones(len(punti), np.float32)
        dett.applica(k.nome, parte, punti, col, r, me, h, omb)
        return col, r, me, h, omb

    col, ruv, met, _, ombra = segni(P, True)
    eps = 0.0007
    h = [segni(P + s * eps * V, False)[3] for V in (T, B) for s in (1, -1)]
    du, dv = (h[0] - h[1]) / (2 * eps), (h[2] - h[3]) / (2 * eps)
    tn = np.stack((-du, -dv, np.ones_like(du)), 1)
    tn /= np.linalg.norm(tn, axis=1, keepdims=True)

    # AO cotta dentro il colore (tinta fredda nelle pieghe) e una luce morbida dall'alto
    ao = np.clip(ao, 0, 1) ** 1.15
    lin = np.where(col <= 0.04045, col / 12.92, ((col + 0.055) / 1.055) ** 2.4)
    piega = np.array((0.20, 0.23, 0.34), np.float32)
    lin *= piega + (1 - piega) * ao[:, None]
    lin *= (0.90 + 0.10 * np.clip(N[:, 2] + 0.45, 0, 1.1))[:, None]
    lin *= (ombra ** 2.0)[:, None]
    col = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.clip(lin, 0, 1) ** (1 / 2.4) - 0.055)

    def immagine(valori, finale, nome, qualita, canali=3):
        a = np.zeros((lato, lato, canali), np.float32)
        a[idx] = valori
        a = dilata(a, pieno, 14)
        a = riduci(a, lato // 2)
        im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), "RGB")
        if finale != lato // 2:
            im = im.resize((finale, finale), Image.LANCZOS)
        p = f"{TMP}/{k.nome}_{nome}.webp"
        im.save(p, "WEBP", quality=qualita, method=6)
        return p

    base = immagine(col, LATO_ATLANTE, "colore", 90)
    norm = immagine(tn * 0.5 + 0.5, LATO_ATLANTE, "normale", 90)
    orm = immagine(np.stack((ao, ruv, met), 1), 512, "orm", 82)
    return base, norm, orm


def texture_schermo(k):
    """Occhi, sorriso, riflesso del vetro, spia del petto e tinte delle luci."""
    lato = 512
    img = np.zeros((lato, lato, 3), np.float32)

    def hexa(h):
        return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)

    def stendi(dest, m, colore):
        dest += (hexa(colore) - dest) * np.clip(m, 0, 1)[..., None]

    # visiera: coordinate in metri sul piano frontale
    wx, wz = (0.196, 0.130) if k.nome == "byte" else (0.188, 0.128)
    u0, v0, u1, v1 = REG_VISIERA
    W, H = int((u1 - u0) * lato), int((v1 - v0) * lato)
    x = ((np.arange(W) + 0.5) / W - 0.5) * 2.04 * wx
    z = (0.5 - (np.arange(H) + 0.5) / H) * 2.04 * wz
    X, Z = np.meshgrid(x, z)
    px = 2.04 * wx / W
    vis = img[0:H, 0:W]
    t = np.clip(0.5 + Z / wz * 0.5, 0, 1)[..., None]
    vis[:] = hexa("#03060E") * (1 - t) + hexa("#0B1830") * t
    piano = lambda d: 1 - liscia(-px, px, d)
    occhio = "#22CFFF" if k.nome == "byte" else "#2EF0DC"
    chiaro = "#C8F8FF" if k.nome == "byte" else "#D6FFF6"
    alone = np.zeros_like(X)
    for s in (1, -1):
        cx, cz = s * 0.076, 0.016
        if k.nome == "byte":  # ovali pieni, con un riflesso in alto
            rx, rz = 0.037, 0.047
            q = np.sqrt(((X - cx) / rx) ** 2 + ((Z - cz) / rz) ** 2)
            d = (q - 1) * rx
            alone = np.maximum(alone, np.exp(-np.maximum(d, 0) / 0.013))
            stendi(vis, piano(d), "#0F9BE6")
            stendi(vis, 1 - liscia(0.45, 0.93, q), occhio)
            stendi(vis, 1 - liscia(0.0, 0.66, q), "#8FEBFF")
            d2 = np.hypot(X - cx + 0.012, Z - cz - 0.017) - 0.0105
            stendi(vis, piano(d2), "#FFFFFF")
            stendi(vis, piano(np.hypot(X - cx - 0.012, Z - cz + 0.019) - 0.0048), chiaro)
        else:  # anelli con pupilla, più grandi e tondi
            r = np.hypot(X - cx, Z - cz)
            d = r - 0.047
            alone = np.maximum(alone, np.exp(-np.maximum(d, 0) / 0.013))
            stendi(vis, piano(d), occhio)
            stendi(vis, piano(r - 0.031), "#042630")
            stendi(vis, piano(r - 0.020), "#9DFFF0")
            stendi(vis, piano(np.hypot(X - cx + 0.013, Z - cz - 0.017) - 0.0115), "#FFFFFF")
            stendi(vis, piano(np.hypot(X - cx - 0.011, Z - cz + 0.012) - 0.0044), "#FFFFFF")
    # bocca
    if k.nome == "byte":
        cur = -0.066 + 9.0 * X ** 2
        d = np.where(np.abs(X) < 0.034, np.abs(Z - cur) - 0.0052,
                     np.hypot(np.abs(X) - 0.034, Z - (-0.066 + 9.0 * 0.034 ** 2)) - 0.0052)
        alone = np.maximum(alone, 0.8 * np.exp(-np.maximum(d, 0) / 0.009))
        stendi(vis, piano(d), "#7BE7FF")
    else:  # sorriso aperto
        d = np.maximum(np.hypot(X / 1.25, Z + 0.050) - 0.031, Z + 0.054)
        alone = np.maximum(alone, 0.8 * np.exp(-np.maximum(d, 0) / 0.009))
        stendi(vis, piano(d), "#7DFBEA")
        stendi(vis, piano(np.maximum(np.hypot(X / 1.25, Z + 0.083) - 0.016, d)), "#FF7FB0")
        for s in (1, -1):
            q = np.hypot((X - s * 0.132) / 1.4, Z + 0.042)
            stendi(vis, 0.75 * (1 - liscia(0.006, 0.020, q)), "#FF4F95")
    vis += hexa(occhio) * (alone * 0.20)[..., None] * (1 - np.clip(vis.sum(-1, keepdims=True) / 1.2, 0, 1))
    # riflesso del vetro: arco morbido in alto a sinistra e un punto in basso a destra
    q = 3.4 if k.nome == "byte" else 2.5
    bordo = (np.abs(X / wx) ** q + np.abs(Z / wz) ** q) ** (1 / q)
    ang = np.arctan2(Z / wz, X / wx)
    arco = (1 - liscia(0.025, 0.060, np.abs(bordo - 0.855))) * liscia(1.45, 1.95, ang) * (1 - liscia(2.65, 3.05, ang))
    vis += hexa("#CFE6FF") * (arco * 0.55)[..., None]
    lama = (1 - liscia(0.008, 0.016, np.abs(bordo - 0.73))) * liscia(2.25, 2.5, ang) * (1 - liscia(2.75, 3.0, ang))
    vis += hexa("#9CC8FF") * (lama * 0.40)[..., None]
    basso = (1 - liscia(0.02, 0.05, np.abs(bordo - 0.90))) * liscia(-1.15, -0.85, ang) * (1 - liscia(-0.55, -0.2, ang))
    vis += hexa("#3E7BD0") * (basso * 0.45)[..., None]

    # spia del petto: lente concentrica
    U0, V0, U1, V1 = REG_NUCLEO
    s = int((U1 - U0) * lato)
    g = (np.arange(s) + 0.5) / s * 2 - 1
    gx, gy = np.meshgrid(g, -g)
    r = np.hypot(gx, gy)
    nuc = img[lato - s:lato, 0:s]
    colore = "#22CFFF" if k.nome == "byte" else "#FF9A1F"
    nuc[:] = hexa(colore) * 0.55
    stendi(nuc, 1 - liscia(0.55, 0.80, r), colore)
    stendi(nuc, 1 - liscia(0.05, 0.62, r), "#E8FCFF" if k.nome == "byte" else "#FFF1C9")
    stendi(nuc, (1 - liscia(0.03, 0.09, np.abs(r - 0.72))) * 0.8, "#FFFFFF")
    stendi(nuc, 1 - liscia(0.10, 0.16, np.hypot(gx + 0.30, gy - 0.34)), "#FFFFFF")
    tinte = {"c": "#3AD6FF", "d": "#3AD6FF", "e": "#3AD6FF"} if k.nome == "byte" else {"c": "#22D8C6", "d": "#EC3F95", "e": "#FFBE16"}
    for nome_, (a0, b0, a1, b1) in REG_LUCI.items():
        img[int((1 - b1 - 0.02) * lato):int((1 - b0 + 0.02) * lato), int((a0 - 0.02) * lato):int((a1 + 0.02) * lato)] = hexa(tinte[nome_])
    p = f"{TMP}/{k.nome}_schermo.webp"
    Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8), "RGB").save(p, "WEBP", quality=90, method=6)
    return p


def carica_immagine(percorso, dati=False):
    img = bpy.data.images.load(percorso)
    if dati:
        img.colorspace_settings.name = "Non-Color"
    return img


def materiale_atlante(nome, base, norm, orm):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]

    def tex(img):
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = img
        return t

    nt.links.new(tex(carica_immagine(base)).outputs["Color"], b.inputs["Base Color"])
    t_orm = tex(carica_immagine(orm, True))
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(t_orm.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], b.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], b.inputs["Metallic"])
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(tex(carica_immagine(norm, True)).outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    gruppo = bpy.data.node_groups.get("glTF Material Output")
    if not gruppo:
        gruppo = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        gruppo.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    g = nt.nodes.new("ShaderNodeGroup")
    g.node_tree = gruppo
    nt.links.new(sep.outputs["Red"], g.inputs["Occlusion"])
    m.use_backface_culling = True
    return m


def materiale_schermo(nome, percorso):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lineare("#05070D")
    b.inputs["Roughness"].default_value = 0.10
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = carica_immagine(percorso)
    nt.links.new(t.outputs["Color"], b.inputs["Emission Color"])
    b.inputs["Emission Strength"].default_value = 1.25
    m.use_backface_culling = True
    return m


# ---------------------------------------------------------------- montaggio
def specchiata(o, nome):
    """Copia a destra dei soli pezzi marcati `specchia`: stesse UV, ossa .r."""
    c = o.copy()
    c.data = o.data.copy()
    c.name = c.data.name = nome
    bpy.context.scene.collection.objects.link(c)
    bm = bmesh.new()
    bm.from_mesh(c.data)
    strato = bm.faces.layers.int["specchia"]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not f[strato]], context="FACES")
    for v in bm.verts:
        v.co.x = -v.co.x
    bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
    bm.to_mesh(c.data)
    bm.free()
    for g in c.vertex_groups:
        if g.name.endswith(".l"):
            g.name = g.name[:-2] + ".r"
    return c


def apri_uv(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.0035, area_weight=0.0, correct_aspect=True,
                             scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")


def mascotte(nome):
    azzera()
    k = Cantiere(nome)
    {"byte": costruisci_byte, "pixel": costruisci_pixel}[nome](k)
    dett = {"byte": dettagli_byte, "pixel": dettagli_pixel}[nome](k)
    atlante = unisci("atlante", k.opachi)
    apri_uv(atlante)
    schermo = unisci("schermo", k.schermo)
    destro = specchiata(atlante, "atlante_dx")
    schermo_dx = specchiata(schermo, "schermo_dx")
    bpy.context.view_layer.update()
    ao = cuoci_ao(atlante, LATO_ATLANTE)
    base, norm, orm = dipingi(k, atlante, ao, dett)
    finale = materiale_atlante(f"{nome}_scocca", base, norm, orm)
    vetro = materiale_schermo(f"{nome}_schermo", texture_schermo(k))
    for o, m in ((atlante, finale), (destro, finale), (schermo, vetro), (schermo_dx, vetro)):
        o.data.materials.clear()
        o.data.materials.append(m)
        for p in o.data.polygons:
            p.material_index = 0
        o.data.attributes.remove(o.data.attributes["specchia"])
    bpy.ops.object.select_all(action="DESELECT")
    corpo = unisci(nome, [atlante, destro, schermo, schermo_dx])
    tri = sum(len(p.vertices) - 2 for p in corpo.data.polygons)
    zz = [v.co.z for v in corpo.data.vertices]
    print(f"{nome}: triangoli {tri}, vertici {len(corpo.data.vertices)}, z {min(zz):.3f} {max(zz):.3f}")
    assert tri <= TRIANGOLI_MAX, f"{nome}: {tri} triangoli oltre il tetto di {TRIANGOLI_MAX}"
    arm = scheletro(f"{nome}_scheletro", OSSA)
    vesti(arm, corpo)
    animazioni(arm)
    esporta(f"{USCITA}/{nome}.glb")
    print("FATTO", nome)


def esporta(percorso):
    """Come comune.esporta (animato), tenendo le texture WebP."""
    bpy.context.view_layer.update()
    for o in bpy.data.objects:
        if o.type == "ARMATURE" and o.animation_data:
            for t in o.animation_data.nla_tracks:
                t.mute = False
    bpy.ops.export_scene.gltf(
        filepath=percorso, export_format="GLB", export_yup=True, export_apply=False,
        export_animations=True, export_animation_mode="NLA_TRACKS", export_force_sampling=True,
        export_optimize_animation_size=True, export_def_bones=False, export_extras=False,
        export_cameras=False, export_lights=False, export_image_format="AUTO", export_tangents=False,
    )


# Un giro di passi (due appoggi) in secondi, e la parte del giro in cui ogni piede sta a terra.
PASSO = {"durata": 16 / 30, "appoggio": 0.375}


def animazioni(arm):
    onda = lambda t, n_=1, fase=0: math.sin(2 * math.pi * (n_ * t + fase))
    I = Matrix.Identity(3)

    def riposo(t, extra=0.0):
        posa = {"body": (I, Vector((0, 0, 0.010 * onda(t, 1)))),
                "head": (giro("Y", 3 * onda(t, 1, 0.25)), None),
                "antenna": (giro("Y", 6 * onda(t, 2)) @ giro("X", 4 * onda(t, 1)), None)}
        for lato, s in (("l", 1), ("r", -1)):
            posa[f"upperarm.{lato}"] = (giro("Y", s * (56 + 3 * onda(t, 1, 0.1) + extra)), None)
            posa[f"lowerarm.{lato}"] = (giro("X", -14) @ giro("Y", s * 12), None)
        return posa

    def saluta(t):
        p = riposo(t)
        p["upperarm.r"] = (giro("Z", 14) @ giro("Y", 8), None)
        p["lowerarm.r"] = (giro("Y", 52 + 20 * onda(t, 3)), None)
        p["head"] = (giro("Y", -8), None)
        return p

    def parla(t):
        p = riposo(t)
        p["head"] = (giro("X", 6 * onda(t, 3)) @ giro("Z", 9 * onda(t, 1)), None)
        for lato, s, fase in (("l", 1, 0.0), ("r", -1, 0.5)):
            p[f"upperarm.{lato}"] = (giro("Z", -s * 25) @ giro("Y", s * 46), None)
            p[f"lowerarm.{lato}"] = (giro("Z", -s * (45 + 24 * (0.5 + 0.5 * onda(t, 2, fase)))), None)
        return p

    def cammina(t):
        # Trotto fatto per 1,2 m/s, il passo delle persone: il piede d'appoggio arretra a quella velocità.
        durata, appoggio, velocita, gamba, alzata = PASSO["durata"], PASSO["appoggio"], 1.2, 0.25, 0.05
        mezzo = velocita * durata * appoggio / 2
        molleggio = 0.022 * abs(onda(t, 1))
        torsione = 3 * onda(t, 1)
        p = riposo(t)
        p["body"] = (giro("Z", torsione), Vector((0, 0, molleggio)))
        for lato, s, fase in (("l", 1, 0.0), ("r", -1, 0.5)):
            u = (t + fase) % 1.0
            if u <= appoggio:
                dietro, su = mezzo * (2 * u / appoggio - 1), 0.0
            else:
                volo = (u - appoggio) / (1 - appoggio)
                # Stacca e posa alla velocità del terreno (curva di Hermite), e si alza subito.
                slancio = velocita * durata * (1 - appoggio)
                dietro = (mezzo * (1 - 3 * volo**2 + 2 * volo**3) * 2 - mezzo
                          + slancio * (2 * volo**3 - 3 * volo**2 + volo))
                su = alzata * math.sin(math.pi * volo) ** 0.6
            angolo = math.asin(dietro / gamba)
            gradi = math.degrees(angolo)
            # La gamba gira dall'anca e si allunga quanto serve; lo scarpone resta piatto.
            p[f"upperleg.{lato}"] = (giro("Z", -torsione) @ giro("X", gradi),
                                     Vector((0, 0, su - molleggio - gamba * (1 - math.cos(angolo)))))
            p[f"foot.{lato}"] = (giro("X", -gradi), None)
            p[f"upperarm.{lato}"] = (giro("X", -0.8 * gradi) @ giro("Y", s * 60), None)
        return p

    def festeggia(t):
        salto = max(0.0, onda(t, 2))
        p = riposo(t)
        p["body"] = (I, Vector((0, 0, 0.13 * salto)))
        for lato, s in (("l", 1), ("r", -1)):
            p[f"upperarm.{lato}"] = (giro("Y", -s * 28), None)
            p[f"lowerarm.{lato}"] = (giro("Y", -s * (30 + 14 * onda(t, 4))), None)
            p[f"upperleg.{lato}"] = (giro("Y", -s * 9 * salto), None)
        return p

    def lavora(t):
        p = riposo(t)
        p["head"] = (giro("X", 13 + 3 * onda(t, 2)), None)
        for lato, s, fase in (("l", 1, 0.0), ("r", -1, 0.5)):
            p[f"upperarm.{lato}"] = (giro("Z", -s * 55) @ giro("Y", s * 30), None)
            p[f"lowerarm.{lato}"] = (giro("Z", -s * (32 + 8 * onda(t, 4, fase))) @ giro("Y", s * 6 * onda(t, 4, fase)), None)
        return p

    clip(arm, "idle", 2.4, riposo)
    clip(arm, "wave", 1.6, saluta)
    clip(arm, "talk", 2.0, parla)
    clip(arm, "walk", PASSO["durata"], cammina)
    clip(arm, "cheer", 1.4, festeggia)
    clip(arm, "work", 1.8, lavora)


os.makedirs(USCITA, exist_ok=True)
for quale in ("byte", "pixel"):
    mascotte(quale)
