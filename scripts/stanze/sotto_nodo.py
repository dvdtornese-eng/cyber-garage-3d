"""Il Nodo, l'atrio del piano di sotto: modella, cuoce la luce, esporta.

python3 sotto_nodo.py -- <uscita> [conta|prova|bozza|finale]   (con il modulo bpy, oppure blender -b -P)
conta: solo i triangoli. prova: foto dal Blender. bozza: luce veloce. finale: luce pulita.

Misure del gioco: metri, x est, z sud, origine al centro del pavimento.
I varchi delle stanze che mancano sono mesh a sé (`foglio-parete-<stanza>-colori`): si possono togliere.
Le ante dell'ascensore le muove il gioco (`vertici-mobile-anta-<lato>-colori`).
"""
import math
import random
import sys
from pathlib import Path

import bpy  # va importato prima di bmesh e mathutils
import bmesh
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import officina  # noqa: E402
from officina import *  # noqa: E402,F403
import ascensore  # noqa: E402

USCITA, MODO = sys.argv[sys.argv.index("--") + 1 :]
USCITA = Path(USCITA)
USCITA.mkdir(parents=True, exist_ok=True)
LATO, CAMPIONI = {"conta": (0, 1), "prova": (0, 24), "bozza": (1024, 24), "finale": (1024, 256)}[MODO]
bpy.ops.wm.read_factory_settings(use_empty=True)
cicli(CAMPIONI)
caso = random.Random(47)

# Pianta.
X, Z, ALTO = 5.0, 7.2, 5.05
SMUSSO = 1.1  # angoli tagliati
PORTA_L, PORTA_A, PROF = 2.2, 2.9, 0.4
ASC_L, ASC_A = ascensore.LARGA, ascensore.ALTA
CORNICE = 3.15  # sopra, la parete rientra nel buio dei tubi
POZZO = 1.15  # raggio del vetro

CEMENTO, CEMENTO_2, OMBRA = "#a2937c", "#958772", "#4a4338"
ANTRACITE, NERO, FERRO, ACCIAIO = "#3d362c", "#23262b", "#4a4e54", "#a9adb2"
LEGNO, LEGNO_SCURO, PETROLIO, MATTONE, SENAPE = "#b8875a", "#77523c", "#3f5a5f", "#a5533a", "#c4a03c"
PIETRA, PIETRA_2, NOTTE = "#6f665a", "#887d6c", "#1c3148"
CHIARO_LUCE, FREDDO = "#ffe4bd", "#cdeeff"
FILO, ANIMA = "#9a7f5e", "#5d8fb0"  # cornice e colonna del Pozzo: accese ma quiete
# Un colore di luce per stanza: si sceglie dove andare senza leggere.
VARCHI = {
    "sicurezza": "#ffab1f", "indagini": "#e6f3ff", "energia": "#ffe32e",
    "radio": "#ff5a2a", "server": "#3fa9ff", "virtuale": "#b56cff",
}
APERTI = ("sicurezza", "indagini", "energia")

class Snello(Cantiere):
    """Lo smusso costa 32 triangoli a pezzo: solo dove il pezzo è abbastanza largo da mostrarlo."""

    def _unisci(self, bm, *a, **c):
        # Sotto i dieci centimetri il disegno non si legge: un punto solo del foglio, che compresso non pesa.
        minuto = max(max(v.co[i] for v in bm.verts) - min(v.co[i] for v in bm.verts) for i in range(3)) < 0.1
        prima = len(self.grandi.bm.faces), len(self.minuti.bm.faces)
        super()._unisci(bm, *a, **c)
        if minuto:
            for raccolta, da in zip((self.grandi, self.minuti), prima):
                raccolta.bm.faces.ensure_lookup_table()
                for f in raccolta.bm.faces[da:]:
                    for giro in f.loops:
                        giro[raccolta.uv].uv = (0.25, 0.25)

    def scatola(self, dove, misure, tinta, tipo="paint", r=0.006, giri=1, **come):
        super().scatola(dove, misure, tinta, tipo, r if sorted(misure)[1] >= 0.09 else 0, **come)


k = Snello("nodo")
luci = Cantiere("luci")
vicine = Cantiere("vicine")  # le stanze accanto, solo per la luce e le foto di prova: non si esportano
vetri = []


# ---------------------------------------------------------------- pareti
class Muro:
    """Una parete da A a B (x, z): `u` corre lungo il muro, `d` esce verso la stanza."""

    def __init__(self, a, b):
        self.a = a
        self.lungo = math.dist(a, b)
        self.e = ((b[0] - a[0]) / self.lungo, (b[1] - a[1]) / self.lungo)
        self.n = (-self.e[1], self.e[0])
        self.ry = math.atan2(-self.e[1], self.e[0])

    def p(self, u, y, d=0.0):
        return (self.a[0] + self.e[0] * u + self.n[0] * d, y, self.a[1] + self.e[1] * u + self.n[1] * d)

    def scatola(self, u, y, d, misure, tinta, tipo="paint", dove=None, **come):
        """Misure: lungo il muro, altezza, spessore."""
        (dove or k).scatola(self.p(u, y, d), misure, tinta, tipo, ry=self.ry, **come)

    def lastra(self, u0, u1, y0, y1, d, tinta, tipo="plaster", dove=None, **come):
        (dove or k).lastra([self.p(u0, y0, d), self.p(u1, y0, d), self.p(u1, y1, d), self.p(u0, y1, d)], tinta, tipo, **come)

    def luce(self, u, y, d, misure, potenza, tinta, fuori, giu):
        """Lampada piana lunga il muro; guarda `fuori` (verso la stanza) e `giu` (in verticale)."""
        luce(self.p(u, y, d), misure, potenza, tinta, (self.n[0] * fuori, giu, self.n[1] * fuori))


S = SMUSSO
MURI = {
    "nord": Muro((-X + S, -Z), (X - S, -Z)), "ne": Muro((X - S, -Z), (X, -Z + S)),
    "est": Muro((X, -Z + S), (X, Z - S)), "se": Muro((X, Z - S), (X - S, Z)),
    "sud": Muro((X - S, Z), (-X + S, Z)), "so": Muro((-X + S, Z), (-X, Z - S)),
    "ovest": Muro((-X, Z - S), (-X, -Z + S)), "no": Muro((-X, -Z + S), (-X + S, -Z)),
}
# stanza -> (muro, u del centro)
DOVE = {
    "server": ("nord", -2.6 + X - S), "virtuale": ("nord", 2.6 + X - S),
    "energia": ("est", -3.7 + Z - S), "radio": ("est", 3.7 + Z - S),
    "indagini": ("ovest", Z - S - 3.7), "sicurezza": ("ovest", Z - S + 3.7),
}
ASCENSORE_U = X - S
BUCHI = {nome: [] for nome in MURI}
for stanza, (muro, u) in DOVE.items():
    BUCHI[muro].append((u, PORTA_L, PORTA_A))
BUCHI["sud"].append((ASCENSORE_U, ASC_L, ASC_A))


def bugna(m, u0, u1, y0, y1, fondo, fronte, s, tinta, tipo, dove=None, **come):
    """Pannello con i bordi smussati e senza fianchi nascosti: dieci triangoli."""
    m.lastra(u0 + s, u1 - s, y0 + s, y1 - s, fronte, tinta, tipo, dove, **come)
    fuori = ((u0, y0), (u1, y0), (u1, y1), (u0, y1))
    dentro = ((u0 + s, y0 + s), (u1 - s, y0 + s), (u1 - s, y1 - s), (u0 + s, y1 - s))
    for i in range(4):
        j = (i + 1) % 4
        q = [m.p(*fuori[i], fondo), m.p(*fuori[j], fondo), m.p(*dentro[j], fronte), m.p(*dentro[i], fronte)]
        (dove or k).lastra(q, tinta, tipo, **come)


def pannelli(m, ua, ub, giu, su):
    """Lastre di cemento gettato, con la fuga in ombra e i fori dei distanziali."""
    n = max(1, round((ub - ua) / 1.25))
    for i in range(n):
        a, b = ua + (ub - ua) * i / n, ua + (ub - ua) * (i + 1) / n
        tinta = (CEMENTO, CEMENTO_2)[(i + (giu > 1)) % 2]
        bugna(m, a + 0.007, b - 0.007, giu + 0.007, su - 0.007, 0.004, 0.036, 0.012, tinta, "concrete", peso=0.85)
        if b - a > 0.5:
            for du in (a + 0.14, b - 0.14):
                for y in (giu + 0.2, su - 0.2):
                    m.lastra(du - 0.018, du + 0.018, y - 0.018, y + 0.018, 0.038, OMBRA, "concrete")


for nome, m in MURI.items():
    da, pieni = 0.0, []
    for u, largo, alto in sorted(BUCHI[nome]):
        pieni.append((da, u - largo / 2))
        # Sopra il varco, fino alla cornice.
        m.lastra(u - largo / 2, u + largo / 2, alto, CORNICE, 0.0, CEMENTO_2, "concrete", peso=0.5)
        da = u + largo / 2
    pieni.append((da, m.lungo))
    for ua, ub in pieni:
        if ub - ua < 0.05:
            continue
        m.lastra(ua, ub, 0, CORNICE, 0.0, OMBRA, "concrete", peso=0.15)
        pannelli(m, ua, ub, 0.16, 1.62)
        pannelli(m, ua, ub, 1.62, 3.08)
        m.scatola((ua + ub) / 2, 0.08, 0.03, (ub - ua, 0.16, 0.06), NERO, "metal", r=0)
    # Sopra la cornice: fondo scuro, due tubi e le loro staffe.
    m.lastra(0, m.lungo, CORNICE, ALTO, 0.0, ANTRACITE, "concrete", peso=0.45)
    m.scatola(m.lungo / 2, CORNICE, 0.08, (m.lungo, 0.07, 0.16), NOTTE, "metal", r=0, peso=0.7)
    m.scatola(m.lungo / 2, CORNICE + 0.044, 0.1, (m.lungo - 0.2, 0.012, 0.04), FILO, dove=luci, r=0)
    for y, raggio, tinta, tipo in ((3.62, 0.075, FERRO, "metal"), (3.9, 0.04, MATTONE, "paint")):
        k.tubo([m.p(0.02, y, raggio + 0.04), m.p(m.lungo - 0.02, y, raggio + 0.04)], raggio, tinta, tipo, lati=6, peso=0.4)
    for i in range(int(m.lungo / 1.6) + 1):
        u = 0.35 + i * 1.6
        if u < m.lungo - 0.2:
            m.scatola(u, 3.74, 0.05, (0.06, 0.46, 0.05), NERO, "metal", r=0)
    # Lampade nascoste nella cornice: sotto lavano il cemento, sopra il soffitto.
    m.luce(m.lungo / 2, CORNICE - 0.08, 0.26, (m.lungo - 0.3, 0.05), 5.0 * m.lungo, "#ffc98f", -0.35, -0.94)
    m.luce(m.lungo / 2, CORNICE + 0.09, 0.22, (m.lungo - 0.3, 0.05), 2.2 * m.lungo, "#ffb878", -0.3, 0.95)


def contrafforte(m, u, largo=0.34, da=0.0):
    """Costola di cemento che sale e si piega verso il soffitto: l'ossatura del piano interrato."""
    k.prisma(
        [(0, da), (0.26, da), (0.26, 3.75), (0.95, 4.78), (0.95, ALTO), (0, ALTO)], largo, CEMENTO_2, "concrete",
        m.p(u, 0, 0), r=0.025, ry=m.ry, liscio=False, peso=0.8,
    )
    if not da:
        m.scatola(u, 0.09, 0.14, (largo + 0.05, 0.18, 0.3), NERO, "metal", r=0)
    # Fascia d'acciaio all'altezza della cornice.
    m.scatola(u, CORNICE, 0.14, (largo + 0.03, 0.12, 0.3), NOTTE, "metal", r=0)


for nome, posti in (("nord", (2.65, 5.15)), ("sud", (2.4, 5.4)), ("est", (0.95, 3.85, 6.1, 8.35, 11.25)), ("ovest", (0.95, 3.85, 6.1, 8.35, 11.25))):
    for u in posti:
        contrafforte(MURI[nome], u, da=CORNICE if (nome, u) == ("est", 6.1) else 0.0)
# Negli angoli tagliati, le grandi canne dell'aria.
for nome in ("ne", "se", "so", "no"):
    m = MURI[nome]
    x, _, z = m.p(m.lungo / 2, 0, 0.3)
    k.cilindro((x, ALTO / 2, z), 0.27, 0.27, ALTO, "#8b8f92", "metal", 14, r=0, peso=0.8)
    for y in (0.08, 1.5, CORNICE):
        k.cilindro((x, y, z), 0.31, 0.31, 0.09, NOTTE, "metal", 12, r=0, peso=0.5)
    for i in range(5):
        m.scatola(m.lungo / 2, 0.55 + i * 0.07, 0.575, (0.24, 0.028, 0.02), NERO, "metal", r=0)


# ---------------------------------------------------------------- varchi
def portale(stanza):
    """Portale spesso con gli angoli alti tagliati: il profilo del piano di sotto. La luce dice la stanza."""
    nome, u = DOVE[stanza]
    m, tinta = MURI[nome], VARCHI[stanza]
    mezzo = PORTA_L / 2
    for s in (-1, 1):
        m.scatola(u + s * (mezzo + 0.09), PORTA_A / 2, -0.12, (0.22, PORTA_A, 0.56), NOTTE, "metal", r=0.03)
        m.scatola(u + s * (mezzo + 0.09), 0.16, -0.12, (0.26, 0.32, 0.6), NERO, "metal", r=0)
        m.scatola(u + s * (mezzo + 0.085), PORTA_A / 2 + 0.02, 0.165, (0.05, PORTA_A - 0.72, 0.012), tinta, dove=luci, r=0)
        m.scatola(u + s * (mezzo - 0.024), PORTA_A / 2 - 0.2, -0.06, (0.012, PORTA_A - 0.6, 0.06), tinta, dove=luci, r=0)
        # L'angolo tagliato: un fazzoletto triangolare, con il suo filo di luce di sbieco.
        bordo = u + s * mezzo
        punti = [(bordo, PORTA_A - 0.46), (bordo, PORTA_A), (bordo - s * 0.46, PORTA_A)]
        bm = bmesh.new()
        base = bm.faces.new([bm.verts.new(P(*m.p(a, y, 0.14))) for a, y in punti])
        fuori = bmesh.ops.extrude_face_region(bm, geom=[base])
        bmesh.ops.translate(bm, verts=[v for v in fuori["geom"] if isinstance(v, bmesh.types.BMVert)], vec=P(-m.n[0] * 0.3, 0, -m.n[1] * 0.3))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        k._unisci(bm, NOTTE, "metal", (0, 0, 0), liscio=False)
        k.tubo([m.p(bordo - s * 0.012, PORTA_A - 0.5, 0.15), m.p(bordo - s * 0.5, PORTA_A - 0.012, 0.15)], 0.016, NERO, "metal", lati=6)
        luci.tubo([m.p(bordo - s * 0.03, PORTA_A - 0.5, 0.165), m.p(bordo - s * 0.5, PORTA_A - 0.03, 0.165)], 0.012, tinta, lati=5)
        # Bulloni sul telaio.
        for y in (0.5, 1.5, 2.3):
            m.lastra(u + s * (mezzo + 0.16) - 0.018, u + s * (mezzo + 0.16) + 0.018, y - 0.018, y + 0.018, 0.162, ACCIAIO, "metal")
    m.scatola(u, PORTA_A + 0.11, -0.12, (PORTA_L + 0.44, 0.22, 0.6), NOTTE, "metal", r=0.03)
    # Il segnale alto, che si vede da tutta la sala.
    m.scatola(u, PORTA_A + 0.11, 0.19, (1.3, 0.1, 0.03), NERO, "metal", r=0.008)
    m.scatola(u, PORTA_A + 0.11, 0.21, (1.18, 0.05, 0.012), tinta, dove=luci, r=0)
    m.scatola(u, 0.008, -0.16, (PORTA_L, 0.016, 0.5), FERRO, "metal", r=0)
    m.scatola(u, 0.018, 0.04, (PORTA_L - 0.2, 0.006, 0.05), tinta, dove=luci, r=0)
    m.luce(u, PORTA_A - 0.05, 0.3, (PORTA_L - 0.5, 0.08), 14, tinta, -0.25, -0.97)
    # Il soffitto della nicchia e i fianchi, sopra il telaio.
    if stanza in APERTI:
        m.luce(u, 1.5, -0.42, (PORTA_L - 0.3, 2.4), 26, tinta, 1.0, -0.15)
        fondo = "#" + "".join(f"{int(tinta[i:i + 2], 16) // 3:02x}" for i in (1, 3, 5))
        m.lastra(u - mezzo - 0.5, u + mezzo + 0.5, -0.02, PORTA_A + 0.4, -1.1, fondo, "paint", dove=vicine)
        for s in (-1, 1):
            m.scatola(u + s * (mezzo + 0.5), PORTA_A / 2, -0.75, (0.02, PORTA_A, 0.7), "#6a625a", dove=vicine, r=0)
        m.scatola(u, -0.02, -0.75, (PORTA_L + 1, 0.02, 0.7), "#6a625a", dove=vicine, r=0)


def parete_da_aprire(stanza):
    """Il varco di una stanza che manca: pannelli d'acciaio avvitati, in una mesh sola."""
    nome, u = DOVE[stanza]
    m = MURI[nome]
    c = Snello(f"parete-{stanza}")
    mezzo = PORTA_L / 2
    m.scatola(u, PORTA_A / 2, -0.16, (PORTA_L, PORTA_A, 0.03), NERO, "metal", dove=c, r=0, peso=0.25)
    righe = ((0.02, 0.98), (0.98, 1.94), (1.94, PORTA_A - 0.01))
    for i, (giu, su) in enumerate(righe):
        for j in range(2):
            x = u - mezzo / 2 + j * mezzo
            bugna(m, x - mezzo / 2 + 0.009, x + mezzo / 2 - 0.009, giu + 0.009, su - 0.009, -0.14, -0.09, 0.014, ("#8d877c", "#807a70")[(i + j) % 2], "metal", c)
            # La bugna centrale, che prende la luce di taglio.
            bugna(m, x - mezzo / 2 + 0.12, x + mezzo / 2 - 0.12, giu + 0.12, su - 0.12, -0.09, -0.072, 0.016, "#756f66", "metal", c)
            for du in (-1, 1):
                for dv in (-1, 1):
                    bx, by = x + du * (mezzo / 2 - 0.065), (giu + su) / 2 + dv * ((su - giu) / 2 - 0.065)
                    m.lastra(bx - 0.018, bx + 0.018, by - 0.018, by + 0.018, -0.088, ACCIAIO, "metal", c)
    for dv in (-0.05, 0.05):
        m.scatola(u + dv, 1.22, -0.07, (0.028, 0.18, 0.03), NERO, "metal", dove=c, r=0.006)
    return c


pareti_chiuse = {}
for stanza in VARCHI:
    portale(stanza)
    if stanza not in APERTI:
        pareti_chiuse[stanza] = parete_da_aprire(stanza)

# ---------------------------------------------------------------- ascensore, sulla parete sud
m, u = MURI["sud"], ASCENSORE_U


def porta(u, y, d, misure, tinta, tipo="metal", dove=None, **come):
    m.scatola(u, y, d, misure, tinta, tipo, dove=dove, **come)


ascensore.telaio(porta, u, luci, dietro=-0.24)
# La cabina, dietro le ante.
CAB = 1.5
m.lastra(u - ASC_L / 2 - 0.15, u + ASC_L / 2 + 0.15, 0, ASC_A, -CAB, "#8d877c", "metal", peso=0.35)
for s in (-1, 1):
    x = u + s * (ASC_L / 2 + 0.15)
    q = [m.p(x, 0, -CAB), m.p(x, 0, -0.26), m.p(x, ASC_A, -0.26), m.p(x, ASC_A, -CAB)]
    k.lastra(q[::-1] if s < 0 else q, LEGNO_SCURO, "wood", peso=0.35)
m.scatola(u, -0.005, -0.8, (ASC_L + 0.3, 0.012, CAB - 0.1), "#55504a", "metal", r=0, peso=0.4)
m.scatola(u, ASC_A + 0.01, -0.8, (ASC_L + 0.3, 0.02, CAB - 0.1), ANTRACITE, r=0, peso=0.2)
m.scatola(u, ASC_A - 0.006, -0.85, (1.0, 0.01, 0.5), CHIARO_LUCE, dove=luci, r=0)
m.scatola(u, 1.0, -CAB + 0.07, (1.5, 0.05, 0.05), ACCIAIO, "metal", r=0.014)
m.luce(u, ASC_A - 0.05, -0.85, (1.0, 0.5), 16, "#ffd9ae", -0.05, -1.0)


def anta(lato, s):
    """Mezza porta, che il gioco può far scorrere."""
    c = Cantiere(f"anta-{lato}")
    ascensore.anta(porta, u, s, -0.1, dove=c)
    return c


# Guardando la porta dalla sala la sinistra è a ovest, dove `u` cresce.
ante = [anta("sinistra", 1), anta("destra", -1)]

# ---------------------------------------------------------------- pavimento
k.lastra([(-X, -0.004, Z), (X, -0.004, Z), (X, -0.004, -Z), (-X, -0.004, -Z)], OMBRA, "concrete", peso=0.1)
NX, NZ = 8, 12
for i in range(NX):
    for j in range(NZ):
        xa, xb = -X + 2 * X * i / NX, -X + 2 * X * (i + 1) / NX
        za, zb = -Z + 2 * Z * j / NZ, -Z + 2 * Z * (j + 1) / NZ
        if max(math.hypot(x, z) for x in (xa, xb) for z in (za, zb)) < 2.5:
            continue
        f = 0.005
        tinta = (PIETRA, "#675f54", "#736a5e")[(i * 7 + j * 3) % 3]
        k.lastra([(xa + f, 0, zb - f), (xb - f, 0, zb - f), (xb - f, 0, za + f), (xa + f, 0, za + f)], tinta, "stone", peso=1.0)


def corona(r0, r1, y, tinta, tipo, n=48, dove=None, **come):
    """Anello piatto sul pavimento."""
    for i in range(n):
        a, b = i / n * math.tau, (i + 1) / n * math.tau
        punto = lambda r, q: (r * math.cos(q), y, r * math.sin(q))
        (dove or k).lastra([punto(r1, a), punto(r0, a), punto(r0, b), punto(r1, b)], tinta, tipo, **come)


corona(1.1, 2.02, 0.001, "#17191d", "metal", 40, peso=0.3)
for i in range(56):
    a = i / 56 * math.tau
    e, n = (math.cos(a), math.sin(a)), (-math.sin(a) * 0.028, math.cos(a) * 0.028)
    k.lastra([(e[0] * r + n[0] * q, 0.012, e[1] * r + n[1] * q) for r, q in ((1.96, -1), (1.44, -1), (1.44, 1), (1.96, 1))], FERRO, "metal", peso=0.3)
corona(2.0, 2.1, 0.014, ACCIAIO, "metal", peso=0.5)
corona(2.1, 2.62, 0.006, PIETRA_2, "paving", peso=1.2)
corona(2.62, 2.68, 0.008, NOTTE, "metal", peso=0.4)


def pista(punti, tinta):
    """Filo di luce incassato nel pavimento, dal Pozzo al varco."""
    for (ax, az), (bx, bz) in zip(punti, punti[1:]):
        lungo, giro = math.dist((ax, az), (bx, bz)), -math.atan2(bz - az, bx - ax)
        centro = ((ax + bx) / 2, (az + bz) / 2)
        k.scatola((centro[0], 0.006, centro[1]), (lungo + 0.11, 0.008, 0.14), NERO, "metal", r=0, ry=giro, peso=0.5)
        luci.scatola((centro[0], 0.012, centro[1]), (lungo + 0.04, 0.006, 0.05), tinta, r=0, ry=giro)
    x, z = punti[0]
    k.cilindro((x, 0.008, z), 0.14, 0.14, 0.012, NERO, "metal", 10, r=0)
    luci.cilindro((x, 0.016, z), 0.075, 0.075, 0.006, tinta, lati=10, r=0)


def dall_anello(x, z, r=2.34):
    d = math.hypot(x, z)
    return (x / d * r, z / d * r)


for stanza, (nome, u) in DOVE.items():
    m = MURI[nome]
    davanti, soglia = m.p(u, 0, 1.4), m.p(u, 0, 0.12)
    gomito = (davanti[0], davanti[2])
    pista([dall_anello(*gomito), gomito, (soglia[0], soglia[2])], VARCHI[stanza])
for dx in (-0.55, 0.55):
    k.scatola((dx, 0.006, (2.68 + Z - 0.35) / 2), (0.07, 0.008, Z - 0.35 - 2.68), ACCIAIO, "metal", r=0, peso=0.5)

# ---------------------------------------------------------------- il Pozzo
k.tornio((0, 0, 0), [(1.46, 0.002), (1.46, 0.09), (1.34, 0.13), (1.26, 0.4), (1.25, 0.46), (1.08, 0.47), (1.02, 0.4)], NOTTE, "metal", lati=32, peso=1.0)
k.cilindro((0, 0.405, 0), 1.02, 1.02, 0.02, "#14171c", "metal", 32, r=0, peso=0.5)


def cerchio(y, raggio, spessore, tinta, tipo="metal", dove=None, n=24, lati=4, **come):
    (dove or k).tubo([(raggio * math.cos(i / n * math.tau), y, raggio * math.sin(i / n * math.tau)) for i in range(n + 1)], spessore, tinta, tipo, lati=lati, **come)


cerchio(0.27, 1.335, 0.016, ANIMA, "paint", luci, 32, 3)
for i in range(16):
    a = (i + 0.5) / 16 * math.tau
    k.scatola((1.34 * math.cos(a), 0.2, 1.34 * math.sin(a)), (0.03, 0.14, 0.2), NERO, "metal", r=0, ry=-a)
cerchio(0.475, POZZO + 0.01, 0.035, ACCIAIO)
cerchio(CORNICE, POZZO + 0.02, 0.028, ACCIAIO)
cerchio(4.36, POZZO + 0.02, 0.045, ACCIAIO)
for i in range(8):
    a = (i + 0.5) / 8 * math.tau
    x, z = (POZZO + 0.025) * math.cos(a), (POZZO + 0.025) * math.sin(a)
    k.scatola((x, 2.42, z), (0.04, 3.9, 0.05), FERRO, "metal", r=0.012, ry=-a, peso=0.6)
    for y in (0.52, CORNICE, 4.3):
        k.scatola((x * 1.015, y, z * 1.015), (0.08, 0.14, 0.11), NERO, "metal", r=0, ry=-a)
# Il collare in alto, da dove escono i cavi di tutto il Garage.
k.tornio((0, 0, 0), [(1.14, 4.34), (1.3, 4.36), (1.47, 4.5), (1.47, 4.74), (1.3, 4.8), (1.3, ALTO)], NOTTE, "metal", lati=28, peso=0.8)
cerchio(4.62, 1.48, 0.014, ANIMA, "paint", luci, 28, 3)
for a0 in range(32):
    a = math.tau * a0 / 32
    n = 32
    da, b = a, a + math.tau / n
    vetri.append([(POZZO * math.cos(q), y, POZZO * math.sin(q)) for q, y in ((b, 0.47), (da, 0.47), (da, 4.36), (b, 4.36))])
# La colonna di luce.
luci.cilindro((0, 2.42, 0), 0.11, 0.11, 3.95, ANIMA, lati=12, r=0)
for y in (0.8, 2.25, 3.7):
    k.cilindro((0, y, 0), 0.15, 0.15, 0.07, NOTTE, "metal", 12, r=0)
    for i in range(3):
        a = i * math.tau / 3 + y
        k.tubo([(0, y, 0), (1.14 * math.cos(a), y, 1.14 * math.sin(a))], 0.012, FERRO, "metal", lati=4, peso=0.3)
# I cavi: fasci neri e, per ogni stanza, uno del suo colore.
guaine = ["#17191d", "#2b2f36", "#5a5f66", "#17191d", "#3d362c"]
colorati = [(s, "#{:02x}{:02x}{:02x}".format(*(int(int(VARCHI[s][i : i + 2], 16) * 0.78) for i in (1, 3, 5)))) for s in VARCHI]
for i in range(18):
    a = i / 18 * math.tau + caso.uniform(-0.1, 0.1)
    tinta = colorati[i // 4][1] if i % 4 == 1 else guaine[i % 5]
    r0, r1 = caso.uniform(0.45, 0.95), caso.uniform(0.35, 0.9)
    torce, pancia, fase = caso.uniform(0.35, 1.1), caso.uniform(0.03, 0.14), caso.uniform(0, 6)
    punti = []
    for j in range(8):
        q = j / 7
        r = r0 + (r1 - r0) * q + pancia * math.sin(q * math.pi * 2 + fase) * math.sin(q * math.pi)
        giro = a + torce * math.sin(q * math.pi * 0.5)
        punti.append((r * math.cos(giro), 4.4 - q * 3.98, r * math.sin(giro)))
    raggio = caso.choice((0.022, 0.028, 0.04)) if i % 4 != 1 else 0.034
    k.tubo(punti, raggio, tinta, "paint", lati=4, peso=0.5)
    for punto, y in ((punti[0], 4.33), (punti[-1], 0.46)):
        k.cilindro((punto[0], y, punto[2]), raggio + 0.022, raggio + 0.022, 0.09, ACCIAIO, "metal", 6, r=0)
for a, y in ((0.7, 1.5), (2.9, 2.45), (4.8, 1.5), (5.9, 3.4), (1.9, 3.4)):
    x, z = 0.66 * math.cos(a), 0.66 * math.sin(a)
    k.scatola((x, y, z), (0.2, 0.3, 0.13), PETROLIO, "metal", r=0.02, ry=-a)
    luci.scatola((x * 1.11, y + 0.07, z * 1.11), (0.012, 0.022, 0.05), "#8fdc14" if y < 3 else FREDDO, r=0, ry=-a)
for i in range(4):
    a = i * math.tau / 4 + math.pi / 4
    luce((0.22 * math.cos(a), 2.4, 0.22 * math.sin(a)), (0.2, 3.4), 11, "#bfe6ff", (math.cos(a), 0, math.sin(a)))

# ---------------------------------------------------------------- soffitto
k.lastra([(-X, ALTO, -Z), (X, ALTO, -Z), (X, ALTO, Z), (-X, ALTO, Z)], "#6a6156", "concrete", peso=0.35)
GHIERA = 2.75
for i in range(8):
    a = (i + 0.5) / 8 * math.tau
    b = (i + 1.5) / 8 * math.tau
    pa, pb = (GHIERA * math.cos(a), GHIERA * math.sin(a)), (GHIERA * math.cos(b), GHIERA * math.sin(b))
    centro = ((pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2)
    lungo, giro = math.dist(pa, pb), -math.atan2(pb[1] - pa[1], pb[0] - pa[0])
    k.scatola((centro[0], 4.86, centro[1]), (lungo + 0.16, 0.38, 0.3), CEMENTO_2, "concrete", r=0.03, ry=giro, peso=0.7)
    k.scatola((centro[0], 4.66, centro[1]), (lungo + 0.08, 0.04, 0.2), NOTTE, "metal", r=0.008, ry=giro)
    luci.scatola((centro[0], 4.636, centro[1]), (lungo - 0.5, 0.012, 0.05), "#a88662", r=0, ry=giro)
    luce((centro[0], 4.6, centro[1]), (lungo - 0.3, 0.1), 17, "#ffd2a0").rotation_euler = (0, 0, giro)
# Travi dalla ghiera alle pareti.
for xa, za, xb, zb in ((0, -2.65, 0, -Z), (0, 2.65, 0, Z), (2.6, 0, X, 0), (-2.6, 0, -X, 0)):
    misure = (0.26, 0.3, abs(zb - za)) if xa == xb else (abs(xb - xa), 0.3, 0.26)
    k.scatola(((xa + xb) / 2, 4.9, (za + zb) / 2), misure, CEMENTO_2, "concrete", r=0.025, peso=0.6)
# Plafoniera sotto la trave del primo tratto, dall'ascensore al Pozzo.
k.scatola((0, 4.71, 4.4), (0.62, 0.09, 1.5), NOTTE, "metal", r=0.012, peso=0.4)
luci.scatola((0, 4.66, 4.4), (0.46, 0.012, 1.3), FILO, r=0)
luce((0, 4.62, 4.4), (0.55, 1.4), 55, "#ffe0bd")
# Passerelle dei cavi, dal collare a ogni varco, con la luce del suo colore sotto.
for stanza, (nome, u) in DOVE.items():
    m, tinta = MURI[nome], VARCHI[stanza]
    arrivo = m.p(u, 4.42, 0.14)
    d = math.hypot(arrivo[0], arrivo[2])
    via = (arrivo[0] / d * 1.46, 4.42, arrivo[2] / d * 1.46)
    lungo = math.dist((via[0], via[2]), (arrivo[0], arrivo[2]))
    ex, ez = (arrivo[0] - via[0]) / lungo, (arrivo[2] - via[2]) / lungo
    giro = -math.atan2(ez, ex)
    for s in (-1, 1):
        k.scatola(((via[0] + arrivo[0]) / 2 - ez * s * 0.15, 4.44, (via[2] + arrivo[2]) / 2 + ex * s * 0.15), (lungo, 0.07, 0.022), FERRO, "metal", r=0, ry=giro, peso=0.4)
    for i in range(int(lungo / 0.7)):
        q = 0.35 + i * 0.7
        k.lastra([(via[0] + ex * (q + a * 0.018) - ez * b * 0.15, 4.404, via[2] + ez * (q + a * 0.018) + ex * b * 0.15) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], FERRO, "metal", peso=0.3)
    for s, guaina, raggio in ((-1, "#17191d", 0.035), (1, "#2b2f36", 0.028)):
        k.tubo([(via[0] - ez * s * 0.07, 4.45, via[2] + ex * s * 0.07), (arrivo[0] - ez * s * 0.07, 4.45, arrivo[2] + ex * s * 0.07)], raggio, guaina, lati=5, peso=0.3)
        # Alla parete il cavo scende nel portale.
        k.tubo([m.p(u + s * 0.08, 4.45, 0.12), m.p(u + s * 0.08, PORTA_A + 0.2, 0.12)], raggio, guaina, lati=5, peso=0.3)
    luci.scatola(((via[0] + arrivo[0]) / 2, 4.392, (via[2] + arrivo[2]) / 2), (lungo - 0.1, 0.012, 0.05), tinta, r=0, ry=giro)

# ---------------------------------------------------------------- panche curve attorno al Pozzo
for centro_a in (0.0, math.pi):
    for i in range(7):
        a = centro_a + (i - 3) * 0.15
        giro = math.atan2(-math.cos(a), -math.sin(a))
        for r, largo in ((2.9, 0.41), (3.11, 0.44)):
            k.scatola((r * math.cos(a), 0.46, r * math.sin(a)), (largo, 0.055, 0.195), "#9c7653" if (i + int(r * 10)) % 3 else "#8d6a4b", "wood", r=0.012, ry=giro, peso=1.5)
        if i % 2 == 0:
            x, z = 3.0 * math.cos(a), 3.0 * math.sin(a)
            k.scatola((x, 0.22, z), (0.07, 0.43, 0.38), NOTTE, "metal", r=0, ry=giro)
            k.scatola((x, 0.022, z), (0.11, 0.03, 0.46), NERO, "metal", r=0, ry=giro)
    luci.tubo([(2.9 * math.cos(centro_a + t * 0.07), 0.41, 2.9 * math.sin(centro_a + t * 0.07)) for t in range(-6, 7)], 0.008, FILO, lati=4)


def tazza(x, y, z, tinta):
    k.cilindro((x, y + 0.05, z), 0.04, 0.045, 0.1, tinta, "paint", 12, r=0.006, peso=1.5)
    k.cilindro((x, y + 0.101, z), 0.033, 0.033, 0.003, "#2a1a10", "paint", 10, r=0)
    k.tubo([(x + 0.04, y + 0.075, z), (x + 0.07, y + 0.07, z), (x + 0.07, y + 0.035, z), (x + 0.04, y + 0.025, z)], 0.007, tinta, lati=4)


tazza(2.95, 0.49, -0.75, "#e9e4d8")
tazza(-3.05, 0.49, 0.9, MATTONE)
appunti(k, (3.02, 0.49, -0.35), ry=1.3, peso=1.5)

# ---------------------------------------------------------------- quadro di derivazione, al centro della parete nord
m, u = MURI["nord"], MURI["nord"].lungo / 2
m.scatola(u, 0.07, 0.2, (2.0, 0.14, 0.34), NERO, "metal", r=0.008)
m.scatola(u, 1.2, 0.06, (2.06, 2.12, 0.08), PETROLIO, "metal", r=0.014)
for dx in (-0.67, 0.67):
    m.scatola(u + dx, 1.2, 0.2, (0.66, 2.06, 0.22), PETROLIO, "metal", r=0.022, giri=2)
    m.scatola(u + dx + (0.24 if dx < 0 else -0.24), 1.15, 0.325, (0.03, 0.2, 0.03), ACCIAIO, "metal", r=0.006)
    for i in range(6):
        m.scatola(u + dx, 0.38 + i * 0.05, 0.313, (0.4, 0.018, 0.008), NERO, "metal", r=0)
    for i, tinta in enumerate(("#8fdc14", "#8fdc14", "#d8322a")):
        m.scatola(u + dx - 0.12 + i * 0.12, 1.98, 0.316, (0.035, 0.035, 0.01), tinta if (i < 2 or dx > 0) else "#4b5442", dove=luci, r=0)
    m.scatola(u + dx, 1.72, 0.314, (0.42, 0.22, 0.008), NERO, r=0.004)
    for i in range(3):
        m.scatola(u + dx - 0.03 * i, 1.78 - i * 0.055, 0.32, (0.3 - 0.06 * i, 0.012, 0.004), "#6fd0e8", dove=luci, r=0)
# Lo scomparto aperto: guide, interruttori e cavi.
m.scatola(u, 1.2, 0.11, (0.62, 2.0, 0.02), "#1a1d22", "metal", r=0)
for s in (-1, 1):
    m.scatola(u + s * 0.32, 1.2, 0.21, (0.025, 2.06, 0.2), PETROLIO, "metal", r=0.006)
for r_, y in enumerate((1.78, 1.38, 0.98)):
    m.scatola(u, y, 0.135, (0.58, 0.035, 0.02), ACCIAIO, "metal", r=0)
    for i in range(8):
        m.scatola(u - 0.245 + i * 0.07, y, 0.175, (0.055, 0.13, 0.06), "#d9d5cb", "paint", r=0.006)
        m.scatola(u - 0.245 + i * 0.07, y + (0.015 if (i + r_) % 3 else -0.02), 0.215, (0.022, 0.035, 0.022), NERO, r=0)
for i in range(8):
    du = -0.24 + i * 0.069
    tinta = colorati[i % 6][1] if i % 2 == 0 else guaine[i % 5]
    k.tubo([m.p(u + du, 0.9, 0.18), m.p(u + du * 0.9, 0.68, 0.24 + (i % 3) * 0.02), m.p(u + du * 0.4, 0.42, 0.18), m.p(u + du * 0.35, 0.16, 0.16)], 0.008, tinta, lati=3)
# La scala dei cavi, dal quadro alla cornice.
for s in (-1, 1):
    m.scatola(u + s * 0.28, 2.7, 0.07, (0.035, 0.84, 0.05), FERRO, "metal", r=0)
for i in range(5):
    m.scatola(u, 2.34 + i * 0.17, 0.06, (0.56, 0.025, 0.02), FERRO, "metal", r=0)
for i in range(8):
    du = -0.22 + i * 0.063
    k.tubo([m.p(u + du, 2.28, 0.14), m.p(u + du, 3.12, 0.11)], 0.018, guaine[i % 5] if i % 3 else colorati[i % 6][1], lati=5, peso=0.4)
m.luce(u, 2.55, 0.75, (1.4, 0.05), 5, "#ffd9ae", -0.5, -0.85)

# ---------------------------------------------------------------- parete ovest: armadietti e attrezzatura
m = MURI["ovest"]
for i in range(4):
    x = m.lungo / 2 - 0.84 + i * 0.56 - (0.35 if i < 2 else -0.35)
    m.scatola(x, 1.05, 0.23, (0.53, 1.9, 0.4), ("#57696c", PETROLIO)[i % 2], "metal", r=0.02, peso=0.9)
    m.scatola(x, 0.06, 0.22, (0.5, 0.12, 0.36), NERO, "metal", r=0)
    m.scatola(x + 0.17, 1.12, 0.445, (0.03, 0.14, 0.025), ACCIAIO, "metal", r=0.006)
    for j in range(5):
        m.scatola(x - 0.02, 1.7 + j * 0.045, 0.434, (0.3, 0.016, 0.006), NERO, "metal", r=0)
    m.scatola(x - 0.04, 1.5, 0.434, (0.16, 0.075, 0.006), "#e4ddcc", "paint", r=0)
# Sopra: due caschi e una matassa.
for x, tinta in ((m.lungo / 2 - 1.1, SENAPE), (m.lungo / 2 - 0.65, "#e9e4d8")):
    base = m.p(x, 2.0, 0.24)
    k.tornio(base, [(0.14, 0.0), (0.145, 0.02), (0.12, 0.04), (0.105, 0.11), (0.06, 0.15)], tinta, lati=16, peso=1.3)
for i in range(2):
    centro = m.p(m.lungo / 2 + 0.85, 2.04 + i * 0.035, 0.24)
    k.tubo([(centro[0] + 0.16 * math.cos(q / 16 * math.tau), centro[1], centro[2] + 0.16 * math.sin(q / 16 * math.tau)) for q in range(17)], 0.018, MATTONE, lati=5)
# Estintore.
base = m.p(m.lungo / 2 + 1.85, 0.4, 0.14)
k.cilindro(base, 0.09, 0.09, 0.56, "#b8261d", "paint", 16, r=0.03, peso=1.2)
k.cilindro((base[0], 0.72, base[2]), 0.03, 0.03, 0.08, NERO, "metal", 10, r=0)
k.tubo([(base[0], 0.74, base[2]), (base[0] + 0.07, 0.7, base[2] + 0.06), (base[0] + 0.08, 0.35, base[2] + 0.08)], 0.012, NERO, lati=5, curva=0.05)

# ---------------------------------------------------------------- parete est: lo schema dei cavi e le casse
m = MURI["est"]
x = m.lungo / 2
# Vista da chi guarda il muro: in alto l'est, a destra il sud, come la sala che ha davanti.
m.scatola(x, 1.97, 0.06, (3.8, 1.98, 0.05), NOTTE, "metal", r=0.016)
m.scatola(x, 1.97, 0.09, (3.66, 1.84, 0.012), "#222d38", "paint", r=0, peso=1.2)


def tratto(pa, pb, spesso, tinta, d=0.106):
    """Segmento piatto sulla pianta, da `pa` a `pb` (destra, alto)."""
    dx, dy = pb[0] - pa[0], pb[1] - pa[1]
    lungo = math.hypot(dx, dy)
    nx, ny = -dy / lungo * spesso / 2, dx / lungo * spesso / 2
    q = ((pa[0] - nx, pa[1] - ny), (pb[0] - nx, pb[1] - ny), (pb[0] + nx, pb[1] + ny), (pa[0] + nx, pa[1] + ny))
    k.lastra([m.p(x + a, b, d) for a, b in q], tinta, "paint", peso=0.6)


def cerchio_piatto(c, raggio, spesso, tinta, n=14, da=0.0, fino=math.tau, d=0.106):
    for i in range(n):
        g, h = da + (fino - da) * i / n, da + (fino - da) * (i + 1) / n
        q = ((raggio + spesso / 2, g), (raggio + spesso / 2, h), (raggio - spesso / 2, h), (raggio - spesso / 2, g))
        k.lastra([m.p(x + c[0] + r * math.cos(t), c[1] + r * math.sin(t), d) for r, t in q], tinta, "paint", peso=0.6)


def sagoma(punti, tinta, d=0.106):
    """Poligono pieno, in senso antiorario."""
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(P(*m.p(x + a, b, d))) for a, b in punti])
    k._unisci(bm, tinta, "paint", (0, 0, 0), liscio=False, peso=0.6)


def chiave(a, b, t):
    cerchio_piatto((a - 0.11, b), 0.075, 0.042, t)
    tratto((a - 0.05, b), (a + 0.18, b), 0.044, t)
    for dx in (0.09, 0.16):
        tratto((a + dx, b), (a + dx, b - 0.09), 0.036, t)


def lente(a, b, t):
    cerchio_piatto((a - 0.035, b + 0.035), 0.1, 0.038, t, 18)
    tratto((a + 0.04, b - 0.04), (a + 0.16, b - 0.16), 0.06, t)


def armadio(a, b, t):
    for dx in (-0.11, 0.11):
        tratto((a + dx, b - 0.17), (a + dx, b + 0.17), 0.03, t)
    for dy in (-0.155, -0.052, 0.052, 0.155):
        tratto((a - 0.11, b + dy), (a + 0.11, b + dy), 0.03, t)
    for dy in (-0.104, 0.0, 0.104):
        tratto((a - 0.065, b + dy), (a - 0.02, b + dy), 0.036, t)


def antenna(a, b, t):
    tratto((a, b - 0.15), (a, b + 0.07), 0.03, t)
    for s in (-1, 1):
        tratto((a, b), (a + s * 0.085, b - 0.16), 0.028, t)
        for raggio in (0.09, 0.16):
            mezzo = 0.0 if s > 0 else math.pi
            cerchio_piatto((a, b + 0.08), raggio, 0.028, t, 6, mezzo - 0.7, mezzo + 0.7)
    sagoma([(a + 0.036 * math.cos(i / 8 * math.tau), b + 0.08 + 0.036 * math.sin(i / 8 * math.tau)) for i in range(8)], t)


def fulmine(a, b, t):
    sagoma([(a + px, b + py) for px, py in ((-0.035, -0.19), (0.0, -0.035), (-0.1, -0.035), (0.035, 0.19), (0.01, 0.035), (0.11, 0.035))][::-1], t)


def visore(a, b, t):
    sagoma([(a + px, b + py) for px, py in (
        (-0.18, -0.06), (-0.14, -0.095), (-0.055, -0.095), (0.0, -0.035), (0.055, -0.095),
        (0.14, -0.095), (0.18, -0.06), (0.18, 0.065), (0.15, 0.095), (-0.15, 0.095), (-0.18, 0.065))], t)
    for dx in (-0.085, 0.085):
        cerchio_piatto((a + dx, b), 0.04, 0.024, "#222d38", 10, d=0.11)
    cerchio_piatto((a, b + 0.05), 0.17, 0.028, t, 10, 0.5, math.pi - 0.5)


# stanza -> riquadro (sinistra, destra, basso, alto) e il suo segno
PIANTA = {
    "sicurezza": ((-0.85, 0.33, 1.07, 1.61), chiave), "indagini": ((0.37, 1.55, 1.07, 1.61), lente),
    "energia": ((-0.85, 0.33, 2.33, 2.87), fulmine), "radio": ((0.37, 1.55, 2.33, 2.87), antenna),
    "server": ((-1.75, -0.89, 1.4, 1.95), armadio), "virtuale": ((-1.75, -0.89, 1.99, 2.54), visore),
}
for stanza, ((sx, dx, giu, su), segno) in PIANTA.items():
    tinta = VARCHI[stanza]
    fondo = "#" + "".join(f"{(int(tinta[i:i + 2], 16) + 3 * int('222d38'[i - 1:i + 1], 16)) // 4:02x}" for i in (1, 3, 5))
    sagoma([(sx, giu), (dx, giu), (dx, su), (sx, su)], fondo, 0.099)
    for pa, pb in (((sx, giu), (dx, giu)), ((sx, su), (dx, su)), ((sx, giu + 0.012), (sx, su - 0.012)), ((dx, giu + 0.012), (dx, su - 0.012))):
        tratto(pa, pb, 0.024, tinta, 0.103)
    segno((sx + dx) / 2, (giu + su) / 2, tinta)
# L'atrio, con il Pozzo al centro, e l'ascensore a destra con le due frecce.
sagoma([(-0.85, 1.65), (1.55, 1.65), (1.55, 2.29), (-0.85, 2.29)], "#6f665a", 0.099)
cerchio_piatto((0.35, 1.97), 0.17, 0.035, ACCIAIO, 18)
cerchio_piatto((0.35, 1.97), 0.055, 0.05, FREDDO, 10)
# «Sei qui»: la punta arancione, dal lato di chi guarda.
sagoma([(0.25, 2.17), (0.45, 2.17), (0.35, 2.27)], "#fa9f0b")
for base, verso in ((2.02, 1), (1.92, -1)):
    sagoma([(1.62, base), (1.76, base), (1.69, base + 0.08 * verso)][::verso], "#e9e4d8")
m.luce(x, 3.04, 0.6, (2.6, 0.04), 8, "#ffe0b8", -0.55, -0.83)
m.scatola(x, 3.04, 0.15, (2.2, 0.035, 0.08), NERO, "metal", r=0)
m.scatola(x, 3.019, 0.15, (2.1, 0.008, 0.05), FILO, dove=luci, r=0)
for dx, y, largo, alto, tinta in ((-1.6, 0.26, 0.8, 0.5, "#5c6a54"), (-0.75, 0.2, 0.7, 0.38, "#6a5a48"), (-1.55, 0.68, 0.55, 0.32, "#6a5a48")):
    m.scatola(x + dx, y, 0.34, (largo, alto, 0.44), tinta, "paint", r=0.03, peso=1.2)
    m.scatola(x + dx, y + alto / 2 - 0.07, 0.565, (largo - 0.06, 0.018, 0.012), NERO, "metal", r=0)
    for s in (-1, 1):
        m.scatola(x + dx + s * largo * 0.3, y + alto / 2 - 0.08, 0.575, (0.07, 0.1, 0.02), ACCIAIO, "metal", r=0.006)

# ---------------------------------------------------------------- il cablaggio non è finito
# Bobina di cavo davanti al varco della radio, con il capo che passa sotto i pannelli.
BX, BZ = 3.65, 5.35
for dz in (-0.2, 0.2):
    k.cilindro((BX, 0.34, BZ + dz), 0.34, 0.34, 0.04, LEGNO, "wood", 24, r=0.008, rx=math.pi / 2, peso=1.3)
    k.cilindro((BX, 0.34, BZ + dz * 1.13), 0.07, 0.07, 0.02, NERO, "metal", 10, r=0, rx=math.pi / 2)
k.cilindro((BX, 0.34, BZ), 0.22, 0.22, 0.36, "#1d2025", "paint", 20, r=0, rx=math.pi / 2)
for i in range(3):
    k.tubo([(BX + 0.228 * math.cos(q / 14 * math.tau), 0.34 + 0.228 * math.sin(q / 14 * math.tau), BZ - 0.1 + i * 0.1) for q in range(15)], 0.03, "#15171b", lati=4)
radio = MURI["est"].p(DOVE["radio"][1] + 0.45, 0.03, 0.0)
k.tubo([(BX, 0.12, BZ + 0.06), (3.25, 0.028, 5.15), (3.35, 0.028, 4.55), (4.25, 0.028, 4.5), (4.7, 0.028, radio[2]), (X + 0.08, 0.028, radio[2])], 0.026, "#15171b", lati=6, curva=0.28)


def cassetta_attrezzi(x, z, giro):
    k.scatola((x, 0.1, z), (0.52, 0.2, 0.24), MATTONE, "metal", r=0.025, ry=giro, peso=1.4)
    k.scatola((x, 0.215, z), (0.53, 0.03, 0.25), NERO, "metal", r=0.008, ry=giro)
    co, si = math.cos(giro), math.sin(giro)
    k.tubo([(x - 0.13 * co, 0.23, z + 0.13 * si), (x - 0.11 * co, 0.31, z + 0.11 * si), (x + 0.11 * co, 0.31, z - 0.11 * si), (x + 0.13 * co, 0.23, z - 0.13 * si)], 0.012, ACCIAIO, "metal", lati=6, curva=0.03)


cassetta_attrezzi(2.9, 5.9, 0.5)
cacciavite(k, (3.25, 0.0, 5.85), ry=2.0, peso=1.5)
# Scala a libretto vicino al varco del server.
SX, SZ = -3.55, -5.75
for sz in (-1, 1):
    for sx in (-1, 1):
        k.tubo([(SX + sx * 0.25, 0.02, SZ + sz * 0.4), (SX + sx * 0.18, 1.55, SZ + sz * 0.04)], 0.022, ACCIAIO, "metal", lati=6)
for i in range(5):
    q = (i + 1) / 6
    k.scatola((SX, 0.02 + 1.53 * q, SZ + 0.4 - 0.36 * q), (0.5 - 0.13 * q, 0.028, 0.09), ACCIAIO, "metal", r=0.006)
k.scatola((SX, 1.57, SZ), (0.44, 0.05, 0.2), SENAPE, "paint", r=0.012)

# ---------------------------------------------------------------- unione
grande, minuti, larghi, accese = unisci(k, luci, [])
for materiale in accese.data.materials:
    next(n for n in materiale.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Emission Strength"].default_value = 2.2
chiuse = [c.oggetto(materiale_colori(f"parete-{stanza}-colori")) for stanza, c in pareti_chiuse.items()]
mobili = []
for c in ante:
    ob = c.oggetto(materiale_colori(f"m-{c.nome}"))
    ob.name = c.nome
    mobili.append(ob)


def triangoli(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


pezzi = (grande, minuti, accese, *chiuse, *mobili)


def togli_nascoste(ob):
    """Le facce che nessuno può guardare: contro un muro, sul pavimento, o rivolte in su sopra la testa."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.normal_update()
    via = []
    for f in bm.faces:
        c, n = f.calc_center_median(), f.normal
        x, y, z = c.x, c.z, -c.y  # dalle coordinate di Blender a quelle del gioco
        nascosta = (n.z < -0.95 and y <= 0.016) or (n.z > 0.95 and y > 3.15)
        for m in MURI.values():
            dx, dz = x - m.a[0], z - m.a[1]
            u, d = dx * m.e[0] + dz * m.e[1], dx * m.n[0] + dz * m.n[1]
            contro = -(n.x * m.n[0] - n.y * m.n[1])
            if -0.1 < u < m.lungo + 0.1 and (contro > 0.6 and d < 0.12 or contro > 0.95 and d < 0.2):
                nascosta = True
        if nascosta:
            via.append(f)
    bmesh.ops.delete(bm, geom=via, context="FACES")
    bm.to_mesh(ob.data)
    bm.free()
    return len(via)


print("## facce nascoste tolte", togli_nascoste(grande) + togli_nascoste(minuti))
print("## nel modello", sum(map(triangoli, pezzi)) + 2 * len(vetri), {ob.name: triangoli(ob) for ob in pezzi}, "vetro", 2 * len(vetri))
if MODO == "conta":
    sys.exit()

# Sotto terra non c'è cielo: la luce è solo quella delle lampade e delle stanze accanto.
mondo = bpy.data.worlds.new("buio")
bpy.context.scene.world = mondo
mondo.use_nodes = True
sfondo = next(n for n in mondo.node_tree.nodes if n.type == "BACKGROUND")
sfondo.inputs[0].default_value = (0.012, 0.012, 0.014, 1)
vicine.oggetto(materiale_luce("vicine", 0.12))

if MODO == "prova":
    # Il vetro del Pozzo, solo per le foto: nel gioco il materiale lo mette il motore.
    vetro = lastre_di_vetro("vetro", vetri)
    mat = bpy.data.materials.new("vetro")
    mat.use_nodes = True
    nodi, fili = mat.node_tree.nodes, mat.node_tree.links
    nodi.remove(next(n for n in nodi if n.type == "BSDF_PRINCIPLED"))
    passa, specchio, mischia = (nodi.new(t) for t in ("ShaderNodeBsdfTransparent", "ShaderNodeBsdfGlossy", "ShaderNodeMixShader"))
    passa.inputs[0].default_value = (0.9, 0.97, 1.0, 1)
    specchio.inputs["Roughness"].default_value = 0.08
    mischia.inputs[0].default_value = 0.07
    fili.new(passa.outputs[0], mischia.inputs[1])
    fili.new(specchio.outputs[0], mischia.inputs[2])
    fili.new(mischia.outputs[0], next(n for n in nodi if n.type == "OUTPUT_MATERIAL").inputs[0])
    vetro.data.materials.append(mat)
    bpy.context.scene.render.resolution_percentage = 75
    fotografa(USCITA, (
        ("1", (0.35, 1.9, 6.75), (0.0, 1.95, 0.0), 17), ("2", (-3.7, 2.6, 5.7), (1.3, 1.15, -0.9), 17),
        ("3", (-2.9, 1.65, 3.6), (0.2, 2.15, -0.1), 19), ("4", (1.15, 1.8, 2.0), (5.0, 1.9, -0.15), 20),
    ))
    sys.exit()

# La cottura comune: le pareti da aprire entrano nello stesso foglio ma restano mesh a sé.
attiva(grande, *chiuse)
bpy.ops.object.join()
_spoglia = officina.spoglia
officina.spoglia = lambda ob, *tieni: _spoglia(ob, *tieni, *(("Color", "_SURFACE") if ob.name.startswith("foglio-parete") else ()))
_esporta = officina.esporta


def esporta_leggera(glb, qualita=78):
    """Coordinate arrotondate a passi che non si vedono: compresse pesano la metà. Le lampade non hanno disegno."""
    for ob in bpy.context.selected_objects:
        for i, strato in enumerate(ob.data.uv_layers):
            passo = 512 if strato.name == "Luce" else 32
            uv = np.empty(len(ob.data.loops) * 2, np.float32)
            strato.uv.foreach_get("vector", uv)
            uv = np.zeros_like(uv) if ob.name.startswith("luci") else np.round(uv * passo) / passo
            strato.uv.foreach_set("vector", uv)
        cotta = ob.data.attributes.get("_LUCE")
        if cotta:
            dati = np.empty(len(cotta.data) * 3, np.float32)
            cotta.data.foreach_get("vector", dati)
            cotta.data.foreach_set("vector", np.round(dati * 48) / 48)
    _esporta(glb, 72)


officina.esporta = esporta_leggera
cuoci_stanza(grande, minuti, larghi, accese, USCITA, LATO, CAMPIONI, mobili, vetri={"vetro": vetri})
