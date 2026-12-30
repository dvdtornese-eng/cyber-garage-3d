"""Due oggetti da smontare di Cyber Garage: il drone col suo radiocomando e la stampante 3D, un GLB ciascuno.

Uso:  python smontabili.py <cartella di uscita> [nome ...]      nomi: drone  printer
      poi si passa ottimizza.mjs sulla cartella.

Misure in metri, coordinate del GLB (Y alto, davanti +Z). Ogni parte è un nodo con nome stabile, con l'origine
nel suo perno (dove gira o si innesta); sotto c'è la maglia «<nome>-maglia». I nodi vuoti «hook-<parte>» segnano
il punto di aggancio. `userData.explode` è lo spostamento della vista esplosa. I nodi sono elencati in src/content/models.

FONTI: tutto è costruito e disegnato qui (forme, immagini, scritte). Nessun modello, texture o font di terzi,
nessun prodotto o marchio reale. Usa gli attrezzi di strumenti_banco.py e comune.py del progetto.
"""
import math
import os
import random
import shutil
import sys

QUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, QUI)
sys.dont_write_bytecode = True

import bpy  # va importato prima di mathutils
import numpy as np
from mathutils import Vector
from PIL import Image

import strumenti_banco as SB
from strumenti_banco import (DAVANTI, SOPRA, V, TAU, S, Atlante, Modello, Tela, anello, campione, curva, loft, piana,
                             tornio, tubo)
from comune import azzera

SB.LATO = LATO = 1024


# ================================================================ forme
class Pezzi:
    """Raccoglie le maglie per nodo: ogni nodo ha un nome, un perno, una vista esplosa."""

    def __init__(self, M):
        self.M, self.nodi, self.agganci, self.padri = M, {}, {}, {}

    def nodo(self, nome, perno, explode=(0, 0, 0), padre=None, **extra):
        self.nodi[nome] = dict(perno=Vector(perno), extra=dict(explode=list(explode), **extra), padre=padre)

    def p(self, nodo, ao=True, mat=0, angolo=40):
        q = self.M.parte(f"{nodo}-{len(self.M.parti)}", ao=ao, mat=mat, angolo=angolo)
        q.gruppo = nodo
        return q

    def aggancio(self, nome, punto):
        self.agganci["hook-" + nome] = Vector(punto)


def giro_xz(w, d, r, y, cx=0.0, cz=0.0, k=2):
    """Rettangolo dagli angoli tondi nel piano orizzontale, antiorario visto dall'alto."""
    return [Vector((q.x + cx, y, -q.y + cz)) for q in anello(w, d, r, 0, 0, 0, k)]


def cassa(parte, c, dim, uv, r=0.002, s=0.001, sopra=None, sotto=True, k=2):
    """Scatola smussata: angoli verticali tondi di raggio r, spigoli sopra e sotto smussati di s."""
    cx, cy, cz = c
    w, h, d = dim
    if r <= 0.0012:
        k = 1      # sui pezzi minuti un solo smusso basta
    s = min(s, h * 0.45, w * 0.3, d * 0.3)
    an = [giro_xz(w - 2 * s, d - 2 * s, max(r - s, 1e-4), cy - h / 2, cx, cz, k), giro_xz(w, d, r, cy - h / 2 + s, cx, cz, k),
          giro_xz(w, d, r, cy + h / 2 - s, cx, cz, k), giro_xz(w - 2 * s, d - 2 * s, max(r - s, 1e-4), cy + h / 2, cx, cz, k)]
    loft(an, lambda q, _: (parte, uv), chiuso_a=(parte, uv) if sotto else None, chiuso_b=(parte, sopra or uv))


def cil(parte, c, r, h, uv, n=16, asse="y", s=0.0006, sopra=None, sotto=True):
    """Cilindro smussato centrato in c."""
    s = min(s, h * 0.4, r * 0.4)
    tornio(parte, c, asse, [(r - s, -h / 2), (r, -h / 2 + s), (r, h / 2 - s), (r - s, h / 2)], n, uv,
           tappo_fine=(parte, sopra or uv), tappo_inizio=(parte, uv) if sotto else None)


def vite(parte, c, r, uv, buio, asse="y", n=6):
    """Testa di vite con la sede esagonale."""
    u = Vector({"x": (1, 0, 0), "y": (0, 1, 0), "z": (0, 0, 1)}[asse]) if isinstance(asse, str) else Vector(asse)
    c = Vector(c)
    tornio(parte, c, u, [(r, 0), (r, r * 0.45), (r * 0.72, r * 0.75)], n, uv, tappo_fine=(parte, uv))
    tornio(parte, c + u * (r * 0.76), u, [(r * 0.42, 0), (r * 0.4, r * 0.04)], 6, buio, tappo_fine=(parte, buio))


def filo(parte, punti, r, uv, passi=10, n=5):
    tubo(parte, curva(punti, passi), r, n, uv)


def asta(parte, a, b, r, uv, n=10):
    a, b = Vector(a), Vector(b)
    tornio(parte, a, (b - a).normalized(), [(r, 0), (r, (b - a).length)], n, uv, tappo_fine=(parte, uv),
           tappo_inizio=(parte, uv))


def prisma(parte, contorno, y0, y1, uv_sopra, uv_lato, s=0.0006, centro=(0, 0)):
    """Lastra con il contorno dato (x, z), antiorario visto dall'alto, stellata rispetto a `centro`."""
    cx, cz = centro

    def giro(y, dentro):
        out = []
        for x, z in contorno:
            dx, dz = x - cx, z - cz
            l = math.hypot(dx, dz) or 1
            out.append(V(x - dx / l * dentro, y, z - dz / l * dentro))
        return out
    an = [giro(y0, s), giro(y0 + s, 0), giro(y1 - s, 0), giro(y1, s)]
    loft(an, lambda q, _: (parte, uv_lato))
    for giro_, y, verso, uv in ((an[-1], y1, 1, uv_sopra), (an[0], y0, -1, uv_lato)):
        c = V(cx, y, cz)
        for i in range(len(giro_)):
            tri = [c, giro_[i], giro_[(i + 1) % len(giro_)]]
            parte.faccia(tri, uv(tri), V(0, verso, 0))


def carbonio(t, passo=0.0035):
    """Trama di fibra intrecciata."""
    na, nb = int((t.a1 - t.a0) / passo) + 1, int((t.b1 - t.b0) / passo) + 1
    for i in range(na):
        for j in range(nb):
            a, b = t.a0 + i * passo, t.b0 + j * passo
            chiaro = (i + j) % 4 < 2
            t.rett(a, b, a + passo * 0.92, b + passo * 0.92, passo * 0.2, c="#3A4048" if chiaro else "#1B1E23",
                   ru=0.3 if chiaro else 0.42, alfa=0.85, h=0.05 if chiaro else -0.05)


def pcb(t, seme, piazzole=40):
    """Piste, piazzole e fori di una schedina."""
    rnd = random.Random(seme)
    wa, hb = t.a1 - t.a0, t.b1 - t.b0
    g = min(wa, hb)
    for _ in range(26):
        a, b = t.a0 + rnd.random() * wa, t.b0 + rnd.random() * hb
        m = (a + rnd.uniform(-0.3, 0.3) * wa, b)
        t.linea([(a, b), m, (m[0] + g * 0.06, b + g * 0.06), (m[0] + g * 0.06, b + rnd.uniform(-0.3, 0.3) * hb)],
                g * 0.012, c="#2F7D63", alfa=0.8, h=0.04, ru=0.35)
    for _ in range(piazzole):
        a, b = t.a0 + rnd.random() * wa, t.b0 + rnd.random() * hb
        t.rett(a, b, a + g * 0.028, b + g * 0.018, c="#C9B36A", m=0.8, ru=0.35, h=0.08)
    for a in (t.a0 + wa * 0.09, t.a1 - wa * 0.09):
        for b in (t.b0 + hb * 0.09, t.b1 - hb * 0.09):
            t.disco(a, b, g * 0.055, c="#C9B36A", m=0.8, ru=0.35)
            t.disco(a, b, g * 0.032, c="#0B0D10", ru=0.9, h=-0.5)


def etichetta(t, fondo, righe, banda=None):
    t.rett(t.a0, t.b0, t.a1, t.b1, c=fondo, alfa=1.0)
    if banda:
        t.rett(t.a0, t.b0, t.a1, t.b0 + (t.b1 - t.b0) * 0.26, c=banda)
    for a, b, s, h, c in righe:
        t.testo(a, b, s, h, c=c)


# ================================================================ drone
def drone(M):
    A = M.A
    P = Pezzi(M)
    T = lambda *a, **k: campione(A.tinta(*a, **k))
    nero = T("nero", "#15171B", 0.55)
    gomma = T("gomma", "#1D2026", 0.85, 0.0, (40, 40), grana=0.07)
    buio = T("buio", "#08090B", 0.7)
    acciaio = T("acciaio", "#C3C9D1", 0.26, 0.95, grana=0.05)
    canna = T("canna", "#565D68", 0.34, 0.85, grana=0.04)
    rame = T("rame", "#C47A3D", 0.38, 0.9)
    arancio = T("arancio", "#F59A12", 0.42)
    fumo = T("fumo", "#2B2F36", 0.3)
    avorio = T("avorio", "#E6E0D2", 0.55)
    rosso = T("rosso", "#C9302A", 0.45)
    giallo = T("giallo", "#E8B820", 0.45)
    vetro = T("vetro", "#0A1220", 0.06, 0.1)
    anod = T("anodizzato", "#B8341F", 0.3, 0.8)
    chip = T("chip", "#121317", 0.38)
    verde = T("verde", "#15483A", 0.42)

    tcarb = A.isola("carbonio", -0.11, 0.11, -0.11, 0.11, base="#22262C", ruvido=0.36, metallo=0.15, dens=0.9, ao=False)
    tsopra = A.isola("piastra", -0.028, 0.028, -0.05, 0.05, base="#22262C", ruvido=0.36, metallo=0.15, dens=1.2, ao=False)
    tfc = A.isola("scheda-volo", -0.019, 0.019, -0.019, 0.019, base="#10262B", ruvido=0.4, dens=3.0, ao=False)
    tesc = A.isola("regolatore", -0.007, 0.007, -0.012, 0.012, base="#10262B", ruvido=0.4, dens=3.0, ao=False)
    tbat = A.isola("batteria", -0.019, 0.019, -0.040, 0.040, base="#2A2D33", ruvido=0.45, dens=2.0, ao=False)
    tlato = A.isola("batteria-lato", -0.040, 0.040, -0.014, 0.014, base="#2A2D33", ruvido=0.45, dens=1.6, ao=False)
    trad = A.isola("radio", -0.095, 0.095, -0.065, 0.065, base="#2E3238", ruvido=0.5, dens=1.0, ao=True)

    A.impacca()
    R = 0.080   # motori in (±R, ±R)
    MOTORI = {"front-left": (R, R, "cw"), "front-right": (-R, R, "ccw"), "rear-left": (R, -R, "ccw"), "rear-right": (-R, -R, "cw")}

    # --- telaio
    P.nodo("frame", (0, 0.014, 0))
    contorno = []
    for i in range(4):
        a = math.radians(45 + 90 * i)
        d, n = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
        L = R * math.sqrt(2)
        interno = a - math.radians(45)
        contorno.append((0.034 * math.cos(interno), 0.034 * math.sin(interno)))
        contorno.append((d[0] * 0.042 - n[0] * 0.0095, d[1] * 0.042 - n[1] * 0.0095))
        contorno.append((d[0] * (L - 0.020) - n[0] * 0.0075, d[1] * (L - 0.020) - n[1] * 0.0075))
        for g in (-130, -85, -40, 0, 40, 85, 130):
            h = a + math.radians(g)
            contorno.append((d[0] * L + math.cos(h) * 0.0165, d[1] * L + math.sin(h) * 0.0165))
        contorno.append((d[0] * (L - 0.020) + n[0] * 0.0075, d[1] * (L - 0.020) + n[1] * 0.0075))
        contorno.append((d[0] * 0.042 + n[0] * 0.0095, d[1] * 0.042 + n[1] * 0.0095))
    # il contorno gira da x verso z: visto dall'alto è orario, si rovescia
    contorno.reverse()
    lastra = P.p("frame", angolo=35)
    prisma(lastra, contorno, 0.012, 0.016, piana(tcarb, SOPRA), nero)
    alto = P.p("frame", angolo=35)
    prisma(alto, [(0.022, -0.046), (-0.022, -0.046), (-0.026, -0.020), (-0.026, 0.020), (-0.020, 0.046), (0.020, 0.046),
                  (0.026, 0.020), (0.026, -0.020)], 0.0385, 0.0415, piana(tsopra, SOPRA), nero)
    ferr = P.p("frame", ao=False)
    for x in (-0.020, 0.020):
        for z in (-0.036, 0.036):
            cil(ferr, (x, 0.02725, z), 0.0028, 0.0225, anod, n=10)
            vite(ferr, (x, 0.0415, z), 0.0027, acciaio, buio)
    for x, z, _ in MOTORI.values():
        cil(ferr, (x, 0.0085, z), 0.008, 0.007, gomma, n=12)       # appoggi
        cil(ferr, (x, 0.0035, z), 0.0055, 0.004, gomma, n=12)

    # --- motori, eliche, regolatori
    for nome, (x, z, verso) in MOTORI.items():
        sx, sz = (1 if x > 0 else -1), (1 if z > 0 else -1)
        m = "motor-" + nome
        P.nodo(m, (x, 0.016, z), (sx * 0.035, 0.035, sz * 0.035))
        q = P.p(m, ao=False)
        cil(q, (x, 0.0185, z), 0.0138, 0.005, nero, n=20)
        cil(q, (x, 0.0225, z), 0.0115, 0.003, rame, n=20, sotto=False)          # avvolgimenti a vista
        for k in range(10):
            a = TAU * k / 10
            cassa(q, (x + 0.0118 * math.cos(a), 0.0225, z + 0.0118 * math.sin(a)), (0.0022, 0.003, 0.0022), buio, 0.0005, 0.0003)
        tornio(q, (x, 0.0240, z), "y", [(0.0134, 0), (0.0142, 0.001), (0.0142, 0.0115), (0.0122, 0.0145), (0.0062, 0.0152)],
               24, canna, tappo_fine=(q, canna))
        cil(q, (x, 0.0262, z), 0.01445, 0.0016, arancio, n=24, sotto=False)
        for k in range(6):
            a = TAU * k / 6 + 0.3
            cil(q, (x + 0.0092 * math.cos(a), 0.0391, z + 0.0092 * math.sin(a)), 0.0022, 0.0006, buio, n=8)
        cil(q, (x, 0.0435, z), 0.0025, 0.009, acciaio, n=10)
        for k, c in enumerate((nero, nero, nero)):
            o = (k - 1) * 0.0028
            filo(q, [(x - sx * 0.010 - sz * o * 0.7, 0.019, z - sz * 0.010 + sx * o * 0.7),
                     (x - sx * 0.024 - sz * o * 0.7, 0.0178, z - sz * 0.024 + sx * o * 0.7),
                     (x - sx * 0.040 - sz * o * 0.7, 0.0172, z - sz * 0.040 + sx * o * 0.7)], 0.0009, c, passi=5, n=4)
        P.aggancio(m, (x, 0.016, z))

        e = "propeller-" + nome
        P.nodo(e, (x, 0.0435, z), (sx * 0.035, 0.085, sz * 0.035), giro=verso)
        q = P.p(e, ao=False, angolo=45)
        tinta = arancio if verso == "cw" else fumo
        cil(q, (x, 0.0435, z), 0.0064, 0.0062, tinta, n=16)
        cil(q, (x, 0.0486, z), 0.0042, 0.0044, acciaio, n=6)        # dado
        cil(q, (x, 0.0515, z), 0.0022, 0.0018, acciaio, n=10)
        s = 1 if verso == "ccw" else -1
        for pala in range(3):
            th = TAU * pala / 3 + (0.35 if verso == "cw" else 1.4)
            rad = Vector((math.cos(th), 0, -math.sin(th)))
            vel = Vector((-math.sin(th), 0, -math.cos(th))) * s
            sez = []
            for r, corda, passo, avanti in ((0.0052, 0.007, 34, 0.0), (0.014, 0.0130, 31, 0.0008), (0.028, 0.0150, 24, 0.0018),
                                            (0.043, 0.0130, 18, 0.0012), (0.055, 0.0095, 14, -0.0006), (0.0615, 0.0058, 12, -0.0022),
                                            (0.0635, 0.0024, 11, -0.0030)):
                beta = math.radians(passo)
                lungo = vel * math.cos(beta) + Vector((0, 1, 0)) * math.sin(beta)      # dal bordo d'uscita a quello d'attacco
                su = Vector((0, 1, 0)) * math.cos(beta) - vel * math.sin(beta)
                o = Vector((x, 0.0435, z)) + rad * r + vel * avanti
                sp = max(corda * 0.085, 0.0005)
                sez.append([o + lungo * corda * 0.5, o + lungo * corda * 0.18 + su * sp, o - lungo * corda * 0.5,
                            o - lungo * corda * 0.05 - su * sp * 0.25])
            colore = [tinta] * (len(sez) - 1)
            colore[-1] = colore[-2] = avorio if verso == "cw" else arancio
            prima = len(q.f)
            loft(sez, lambda pts, k: (q, colore[k]), chiuso_b=(q, colore[-1]))
            # le pale hanno due mani opposte: le facce vanno sempre in fuori
            if s > 0:
                q.f[prima:] = [(list(reversed(i)), list(reversed(u))) for i, u in q.f[prima:]]
        P.aggancio(e, (x, 0.0435, z))

        r_ = "esc-" + nome
        cx, cz = x * 0.56, z * 0.56
        P.nodo(r_, (cx, 0.016, cz), (sx * 0.028, 0.050, sz * 0.028))
        q = P.p(r_, ao=False)
        def gira(dx, dz, cx=cx, cz=cz, ang=math.atan2(z, x)):
            return (cx + dx * math.cos(ang) - dz * math.sin(ang), cz + dx * math.sin(ang) + dz * math.cos(ang))
        lastra_ = [gira(-0.012, -0.007), gira(0.012, -0.007), gira(0.012, 0.007), gira(-0.012, 0.007)]
        lastra_.reverse()

        def uv_esc(pts, cx=cx, cz=cz, ang=math.atan2(z, x)):
            out = []
            for p in pts:
                dx, dz = p.x - cx, p.z - cz
                out.append(tesc.uv(-dx * math.sin(ang) + dz * math.cos(ang), dx * math.cos(ang) + dz * math.sin(ang)))
            return out
        prisma(q, lastra_, 0.016, 0.0176, uv_esc, verde, 0.0002, (cx, cz))
        for dx, dz, w in ((-0.004, -0.003, 0.0045), (-0.004, 0.003, 0.0045), (0.003, 0.0, 0.0055)):
            gx, gz = gira(dx, dz)
            cassa(q, (gx, 0.0186, gz), (w, 0.002, w), chip, 0.0004, 0.0003, sotto=False)
        gx, gz = gira(-0.0095, 0.0)
        cil(q, (gx, 0.0205, gz), 0.0028, 0.0058, fumo, n=10, sopra=acciaio)
        P.aggancio(r_, (cx, 0.016, cz))

    # --- scheda di volo
    P.nodo("flight-controller", (0, 0.016, 0), (0, 0.095, 0))
    q = P.p("flight-controller", ao=False)
    for x in (-0.0145, 0.0145):
        for z in (-0.0145, 0.0145):
            cil(q, (x, 0.019, z), 0.0024, 0.006, gomma, n=8)
            vite(q, (x, 0.0238, z), 0.0022, acciaio, buio)
    cassa(q, (0, 0.023, 0), (0.036, 0.0016, 0.036), verde, 0.003, 0.0002, sopra=piana(tfc, SOPRA))
    cassa(q, (0, 0.0250, 0.001), (0.0105, 0.0025, 0.0105), chip, 0.0006, 0.0004, sotto=False)
    cassa(q, (-0.0085, 0.0246, -0.008), (0.0046, 0.0017, 0.0046), chip, 0.0004, 0.0003, sotto=False)
    cassa(q, (0.0165, 0.0258, 0.0), (0.0055, 0.004, 0.0095), acciaio, 0.0012, 0.0006, sotto=False)
    cassa(q, (0.0192, 0.0258, 0.0), (0.0008, 0.0016, 0.0062), buio, 0.0003, 0.0002)
    for x, z, w, d in ((0.0, -0.0153, 0.016, 0.0042), (0.0, 0.0153, 0.016, 0.0042), (-0.0153, 0.002, 0.0042, 0.012)):
        cassa(q, (x, 0.0256, z), (w, 0.0036, d), avorio, 0.0004, 0.0004, sotto=False)
        cassa(q, (x, 0.0276, z), (w * 0.82, 0.0006, d * 0.5), buio, 0.0002, 0.0001)
    for i in range(12):
        rnd = random.Random(40 + i)
        cassa(q, (rnd.uniform(-0.011, 0.011), 0.0243, rnd.choice((-1, 1)) * rnd.uniform(0.0075, 0.011)),
              (0.002, 0.001, 0.0011), chip if i % 3 else canna, 0.0002, 0.0002, sotto=False)
    P.p("flight-controller", mat=1).faccia(q_ := [V(0.007, 0.0239, 0.009), V(0.009, 0.0239, 0.009), V(0.009, 0.0239, 0.007),
                                                 V(0.007, 0.0239, 0.007)], [(8, 136)] * 4, V(0, 1, 0))
    P.aggancio("flight-controller", (0, 0.016, 0))

    # --- batteria
    P.nodo("battery", (0, 0.0415, -0.004), (0, 0.150, -0.020))
    q = P.p("battery", ao=False)
    def lati(pts):
        if max(p.z for p in pts) - min(p.z for p in pts) < 1e-4:     # testate
            return gomma(pts)
        verso = -1 if sum(p.x for p in pts) > 0 else 1
        return [tlato.uv(verso * (p.z + 0.004), p.y - 0.056) for p in pts]
    cassa(q, (0, 0.0560, -0.004), (0.036, 0.027, 0.076), lati, 0.004, 0.0025,
          sopra=lambda pts: [tbat.uv(p.x, -(p.z + 0.004)) for p in pts])
    for z in (-0.030, 0.022):
        cassa(q, (0, 0.0562, z), (0.0378, 0.0288, 0.009), gomma, 0.0045, 0.0026)      # fascette a strappo
    for x, c in ((0.007, rosso), (-0.007, nero)):
        filo(q, [(x, 0.056, -0.042), (x * 1.3, 0.058, -0.052), (x * 1.1, 0.045, -0.060), (x * 0.5, 0.030, -0.058)], 0.0022, c, passi=10, n=6)
    cassa(q, (0, 0.027, -0.0575), (0.016, 0.009, 0.011), giallo, 0.002, 0.001)
    P.aggancio("battery", (0, 0.0415, -0.004))

    # --- telecamera
    P.nodo("camera", (0, 0.027, 0.047), (0, 0.010, 0.075))
    q = P.p("camera", ao=False)
    for x in (-0.0125, 0.0125):
        cassa(q, (x, 0.027, 0.048), (0.0025, 0.022, 0.016), anod, 0.001, 0.0006)
        vite(q, (x + math.copysign(0.0013, x), 0.027, 0.049), 0.0024, acciaio, buio, asse=(math.copysign(1, x), 0, 0))
    cassa(q, (0, 0.027, 0.049), (0.021, 0.019, 0.015), nero, 0.003, 0.0015)
    tornio(q, (0, 0.027, 0.0565), "z", [(0.0086, 0), (0.0086, 0.004), (0.0078, 0.0045), (0.0078, 0.0085), (0.0070, 0.0095)], 20, nero)
    tornio(q, (0, 0.027, 0.0660), "z", [(0.0070, 0), (0.0056, 0.0001)], 20, canna)
    tornio(q, (0, 0.027, 0.0661), "z", [(0.0056, 0), (0.0036, 0.0016), (0.0010, 0.0024)], 20, vetro, tappo_fine=(q, vetro))
    filo(q, [(0.004, 0.022, 0.042), (0.006, 0.020, 0.030), (0.004, 0.0245, 0.017)], 0.0008, giallo, passi=6, n=4)
    P.aggancio("camera", (0, 0.027, 0.047))

    # --- ricevitore con la sua antenna
    P.nodo("receiver", (0, 0.016, -0.031), (0, 0.035, -0.085))
    q = P.p("receiver", ao=False)
    cassa(q, (0, 0.0180, -0.031), (0.018, 0.0035, 0.012), verde, 0.001, 0.0004)
    cassa(q, (-0.002, 0.0206, -0.031), (0.007, 0.0017, 0.007), acciaio, 0.0006, 0.0004, sotto=False)
    for s in (-1, 1):
        filo(q, [(s * 0.008, 0.019, -0.033), (s * 0.013, 0.024, -0.052), (s * 0.028, 0.047, -0.068), (s * 0.040, 0.058, -0.074)], 0.0007, nero, passi=8, n=4)
        cil(q, (s * 0.0435, 0.0605, -0.0755), 0.0014, 0.009, avorio, n=6, asse=(s * 0.75, 0.6, -0.3))
    P.aggancio("receiver", (0, 0.016, -0.031))

    # --- radiocomando, appoggiato accanto
    cx, cz = 0.275, 0.020
    P.nodo("radio", (cx, 0, cz), (0.075, 0, 0))
    q = P.p("radio", ao=True)
    su = lambda pts: [trad.uv(p.x - cx, -(p.z - cz)) for p in pts]
    cassa(q, (cx, 0.0200, cz), (0.176, 0.030, 0.112), nero, 0.024, 0.008, sopra=su, k=4)
    for s in (-1, 1):
        cassa(q, (cx + s * 0.066, 0.0165, cz + 0.040), (0.050, 0.029, 0.066), gomma, 0.019, 0.009, k=4)     # impugnature
    q2 = P.p("radio", ao=False)
    for s in (-1, 1):
        gx, gz = cx + s * 0.046, cz - 0.006
        tornio(q2, (gx, 0.035, gz), "y", [(0.027, 0), (0.026, 0.003), (0.022, 0.0036), (0.020, 0.0005)], 28, canna)
        cil(q2, (gx, 0.0352, gz), 0.0195, 0.001, buio, n=28)
        x_, z_ = cx + s * 0.076, cz - 0.026      # interruttori
        cil(q2, (x_, 0.0355, z_), 0.0050, 0.003, acciaio, n=10)
        asta(q2, (x_, 0.036, z_), (x_, 0.050, z_ - 0.006 * s), 0.0019, acciaio, n=8)
        cil(q2, (x_, 0.0505, z_ - 0.0062 * s), 0.0027, 0.004, arancio if s > 0 else avorio, n=8)
        tornio(q2, (cx + s * 0.072, 0.035, cz - 0.040), "y", [(0.0085, 0), (0.0085, 0.008), (0.0068, 0.010)], 14, gomma,
               scanalo=(0, 1), passo=0.86, tappo_fine=(q2, canna))
    for k in range(4):
        cassa(q2, (cx - 0.020 + k * 0.0133, 0.0355, cz + 0.030), (0.0095, 0.0025, 0.006), avorio if k else arancio, 0.002, 0.0008)
    cil(q2, (cx - 0.050, 0.033, cz - 0.058), 0.0075, 0.016, canna, n=12, asse="z")
    asta(q2, (cx - 0.050, 0.033, cz - 0.064), (cx - 0.056, 0.048, cz - 0.105), 0.0042, nero, n=10)
    cil(q2, (cx - 0.0563, 0.0487, cz - 0.1068), 0.0055, 0.006, gomma, n=10, asse=(-0.14, 0.34, -0.93))
    cassa(q2, (cx, 0.0353, cz - 0.030), (0.052, 0.002, 0.032), buio, 0.003, 0.0006)
    sch = P.p("radio", mat=1)
    qs = [V(cx - 0.0235, 0.0365, cz - 0.0165), V(cx + 0.0235, 0.0365, cz - 0.0165), V(cx + 0.0235, 0.0365, cz - 0.0435),
          V(cx - 0.0235, 0.0365, cz - 0.0435)]
    sch.faccia(qs, [(0, 128), (256, 128), (256, 0), (0, 0)], V(0, 1, 0))
    for s, nome in ((-1, "radio-stick-left"), (1, "radio-stick-right")):     # la sinistra di chi lo tiene è a -X
        gx, gz = cx + s * 0.046, cz - 0.006
        P.nodo(nome, (gx, 0.036, gz), padre="radio")
        q3 = P.p(nome, ao=False)
        tornio(q3, (gx, 0.0352, gz), "y", [(0.0115, 0), (0.0105, 0.004), (0.0055, 0.0062)], 18, gomma, tappo_fine=(q3, gomma))
        cil(q3, (gx, 0.047, gz), 0.0032, 0.014, acciaio, n=10)
        tornio(q3, (gx, 0.053, gz), "y", [(0.0060, 0), (0.0082, 0.002), (0.0082, 0.007), (0.0062, 0.0085)], 16, canna,
               scanalo=(1, 2), passo=0.86, tappo_fine=(q3, canna))

    def pittura():
        carbonio(tcarb)
        carbonio(tsopra)
        for x, z, n in ((R, R, "M4"), (-R, R, "M2"), (R, -R, "M3"), (-R, -R, "M1")):
            for dx in (-0.006, 0.006):
                for dz in (-0.006, 0.006):
                    tcarb.disco(x + dx, -z + dz, 0.0019, c="#0A0B0D", h=-0.4, ru=0.8)
            tcarb.testo(x * 0.73 + math.copysign(0.001, x), -z * 0.73, n, 0.0062, c="#E6E0D2")
        tsopra.cornice(-0.024, -0.044, 0.024, 0.044, 0.0006, 0.006, c="#5A626C", alfa=0.7)
        tsopra.poligono([(-0.006, -0.036), (0.006, -0.036), (0, -0.046)], c="#F59A12")
        tfc.rett(tfc.a0, tfc.b0, tfc.a1, tfc.b1, c="#10262B")
        pcb(tfc, 5, 55)
        tfc.testo(0, -0.0105, "FC", 0.0042, c="#E6E0D2")
        tfc.poligono([(0.0095, 0.007), (0.0135, 0.007), (0.0115, 0.012)], c="#E6E0D2")
        pcb(tesc, 9, 24)
        tesc.testo(0, -0.0095, "ESC", 0.0028, c="#E6E0D2")
        etichetta(tbat, "#2A2D33", [(0, 0.009, "3S 1500", 0.0062, "#F4F1E8"), (0, -0.002, "11.1 V LI-PO", 0.0034, "#C9CDD2"),
                                    (-0.010, -0.034, "+", 0.006, "#E2453C"), (0.010, -0.034, "-", 0.006, "#C9CDD2")])
        tbat.rett(-0.019, -0.017, 0.019, -0.010, c="#F59A12")
        etichetta(tlato, "#2A2D33", [(0.0, 0.0015, "3S 1500 mAh", 0.0048, "#F4F1E8")], banda="#F59A12")
        trad.graffi(30, 3, forza=0.10)
        for s in (-1, 1):
            trad.disco(s * 0.046, 0.006, 0.031, c="#22252A", h=-0.4)
            trad.arco(s * 0.046, 0.006, 0.0315, 0, 360, 0.0006, c="#5A626C", alfa=0.8)
        trad.testo(0, -0.012, "RC  2.4 GHz", 0.0052, c="#C9CDD2")
        trad.testo(0, -0.040, "MODO 2", 0.0042, c="#8A929C")

    def schermo(t):
        t.rett(0, 0, 256, 128, c="#06140F")
        t.testo(52, 106, "VOLO", 17, c="#8FDC14")
        t.testo(204, 106, "11.6 V", 17, c="#8FDC14")
        t.linea([(12, 88), (244, 88)], 1.5, c="#2C6B3A")
        t.arco(128, 40, 34, 0, 180, 2.4, c="#8FDC14")
        t.linea([(94, 40), (162, 40)], 2.0, c="#8FDC14")
        t.linea([(128, 40), (150, 62)], 3.0, c="#FA9F0B")
        for k in range(4):
            t.rett(14 + k * 13, 14, 22 + k * 13, 22 + k * 9, c="#8FDC14")
            t.rett(206 + k * 10, 14, 213 + k * 10, 60 - k * 0, c="#8FDC14" if k < 3 else "#1F3B24")
        t.rett(-16, -16, 16, 0, c="#8FDC14")

    return P, pittura, {"schermo": (256, 128), "striscia": 16, "disegna": schermo, "led": "#8FDC14", "forza": 1.3}


# ================================================================ stampante 3D
def stampante(M):
    A = M.A
    P = Pezzi(M)
    T = lambda *a, **k: campione(A.tinta(*a, **k))
    nero = T("nero", "#17191D", 0.5)
    gomma = T("gomma", "#1D2026", 0.85, 0.0, (40, 40), grana=0.07)
    buio = T("buio", "#08090B", 0.7)
    profilo = T("profilo", "#262A31", 0.36, 0.75, grana=0.04)
    acciaio = T("acciaio", "#C3C9D1", 0.24, 0.95, grana=0.05)
    alluminio = T("alluminio", "#A9B0BA", 0.34, 0.9, grana=0.05)
    ottone = T("ottone", "#C99A3E", 0.3, 0.95)
    arancio = T("arancio", "#F59A12", 0.42)
    avorio = T("avorio", "#E6E0D2", 0.55)
    rosso = T("rosso", "#C9302A", 0.45)
    filamento = T("filamento", "#2C9DB0", 0.38)
    chip = T("chip", "#121317", 0.38)
    verde = T("verde", "#15483A", 0.42)
    canna = T("canna", "#4C525C", 0.4, 0.8)

    tpiano = A.isola("lastra", -0.11, 0.11, -0.11, 0.11, base="#6E5C35", ruvido=0.62, metallo=0.55, dens=1.0, grana=0.09)
    tscheda = A.isola("madre", -0.062, 0.062, -0.036, 0.036, base="#10262B", ruvido=0.4, dens=1.6)
    tpann = A.isola("pannello", -0.062, 0.062, -0.028, 0.028, base="#22252A", ruvido=0.45, dens=1.4, ao=True)

    A.impacca()

    def estruso(q, a, b, lato=(0.02, 0.02)):
        """Profilato di alluminio fra due punti lungo un asse, con le cave sui quattro lati."""
        a, b = Vector(a), Vector(b)
        d = b - a
        asse = max(range(3), key=lambda i: abs(d[i]))
        dim = [lato[0], lato[0], lato[0]]
        dim[asse] = d.length
        u, v = [i for i in range(3) if i != asse]
        dim[u], dim[v] = lato
        c = (a + b) / 2
        cassa(q, tuple(c), tuple(dim), profilo, 0.0012, 0.0012)
        for i, j in ((u, v), (v, u)):
            n = max(1, round(dim[j] / 0.02))
            for sg in (-1, 1):
                for k in range(n):
                    centro = Vector(c)
                    centro[i] += sg * (dim[i] / 2 + 0.00015)
                    centro[j] += (k - (n - 1) / 2) * 0.02
                    largo, lungo = Vector((0, 0, 0)), Vector((0, 0, 0))
                    largo[j], lungo[asse] = 0.0029, dim[asse] * 0.492
                    fuori = Vector((0, 0, 0))
                    fuori[i] = sg
                    pts = [centro - largo - lungo, centro + largo - lungo, centro + largo + lungo, centro - largo + lungo]
                    q.faccia(pts, buio(pts), fuori)

    def nema(q, c, asse, lato=0.034, lungo=0.032, puleggia=True):
        """Motore passo passo: pacco, flange, viti, albero."""
        c, u = Vector(c), Vector(asse)
        dim = [lato, lato, lato]
        i = max(range(3), key=lambda k: abs(u[k]))
        for quota, sp, colore, dl in ((-lungo * 0.36, lungo * 0.28, alluminio, 0), (0, lungo * 0.44, nero, 0.0012),
                                      (lungo * 0.36, lungo * 0.28, alluminio, 0)):
            d = [lato - dl * 2] * 3
            d[i] = sp
            cassa(q, tuple(c + u * quota), tuple(d), colore, 0.003, 0.0008)
        cil(q, tuple(c + u * (lungo / 2 + 0.0012)), lato * 0.33, 0.0024, alluminio, n=14, asse=tuple(u))
        cil(q, tuple(c + u * (lungo / 2 + 0.0095)), 0.0026, 0.017, acciaio, n=8, asse=tuple(u))
        if puleggia:
            tornio(q, tuple(c + u * (lungo / 2 + 0.006)), tuple(u), [(0.0062, 0), (0.0062, 0.0015), (0.0050, 0.0018), (0.0050, 0.008),
                                                                    (0.0062, 0.0083), (0.0062, 0.0098)], 18, alluminio,
                   scanalo=(2, 3), passo=0.9, tappo_fine=(q, alluminio))

    def cinghia(q, x0, x1, y, z, largo=0.006):
        for dz in (-0.0055, 0.0055):
            cassa(q, ((x0 + x1) / 2, y + dz, z), (abs(x1 - x0), 0.0015, largo), gomma, 0.0003, 0.0003)

    BW, BD = 0.30, 0.36          # base
    XU, ZU = 0.140, -0.040       # montanti
    Y_PIANO = 0.098              # sopra la lastra
    N_STRATI, H_STRATO = 20, 0.0025
    Y_UGELLO = Y_PIANO + N_STRATI * H_STRATO + 0.0012
    Y_X = Y_UGELLO + 0.062       # centro della trave X
    Z_UG = 0.012

    # --- telaio
    P.nodo("frame", (0, 0, 0))
    q = P.p("frame", ao=False)
    for x in (-BW / 2 + 0.01, BW / 2 - 0.01):
        estruso(q, (x, 0.030, -BD / 2), (x, 0.030, BD / 2), (0.04, 0.02))
    for z in (-BD / 2 + 0.01, ZU, BD / 2 - 0.01):
        estruso(q, (-BW / 2 + 0.04, 0.030, z), (BW / 2 - 0.04, 0.030, z), (0.02, 0.02))
    for x in (-XU, XU):
        estruso(q, (x, 0.040, ZU), (x, 0.385, ZU), (0.02, 0.02))
    estruso(q, (-XU - 0.01, 0.395, ZU), (XU + 0.01, 0.395, ZU), (0.02, 0.02))
    for x in (-BW / 2 + 0.022, BW / 2 - 0.022):
        for z in (-BD / 2 + 0.022, BD / 2 - 0.022):
            cil(q, (x, 0.0045, z), 0.014, 0.009, gomma, n=10)
            cil(q, (x, 0.0125, z), 0.008, 0.007, canna, n=8)
    for x in (-XU, XU):
        s = 1 if x > 0 else -1
        for dz in (-0.011, 0.011):     # squadrette
            pts = [V(x - s * 0.010, 0.050, ZU + dz), V(x - s * 0.044, 0.050, ZU + dz), V(x - s * 0.010, 0.088, ZU + dz)]
            q.faccia(pts, canna(pts), V(0, 0, math.copysign(1, dz)))
            q.faccia(pts[::-1], canna(pts[::-1]), V(0, 0, -math.copysign(1, dz)))
            for px, py in ((x - s * 0.032, 0.0505), (x - s * 0.0105, 0.074)):
                vite(q, (px, py, ZU + dz), 0.0035, acciaio, buio, asse="y" if py < 0.06 else (-s, 0, 0))
        for y in (0.385, 0.050):
            vite(q, (x, y, ZU + 0.0101), 0.0037, acciaio, buio, asse="z")

    # --- asse Y: guide, motore, cinghia e carrello
    P.nodo("axis-y", (0, 0.055, 0), (0, 0.045, 0.02))
    q = P.p("axis-y", ao=False)
    for x in (-0.075, 0.075):
        asta(q, (x, 0.058, -BD / 2 + 0.012), (x, 0.058, BD / 2 - 0.012), 0.005, acciaio, n=8)
        for z in (-BD / 2 + 0.012, BD / 2 - 0.012):
            cassa(q, (x, 0.050, z), (0.022, 0.024, 0.014), arancio, 0.003, 0.0012)
            vite(q, (x, 0.062, z), 0.0035, acciaio, buio)
        for z in (-0.045, 0.060):
            cil(q, (x, 0.058, z), 0.0095, 0.028, alluminio, n=12, asse="z")
    cassa(q, (0, 0.0700, 0.008), (0.180, 0.006, 0.150), alluminio, 0.012, 0.0012)
    for x in (-0.075, 0.075):
        for z in (-0.045, 0.060):
            vite(q, (x, 0.073, z), 0.0034, acciaio, buio)
    nema(q, (0, 0.048, -BD / 2 + 0.028), (1, 0, 0), 0.030, 0.028)
    for dy in (-0.0055, 0.0055):
        cassa(q, (0.0205, 0.048 + dy, 0.0), (0.006, 0.0015, BD - 0.05), gomma, 0.0003, 0.0003)
    tornio(q, (0.016, 0.048, BD / 2 - 0.020), "x", [(0.0062, 0), (0.0050, 0.001), (0.0050, 0.008), (0.0062, 0.009)], 16, alluminio,
           tappo_fine=(q, alluminio), tappo_inizio=(q, alluminio))

    # --- piano riscaldato con la lastra
    P.nodo("bed", (0, 0.090, 0.008), (0, 0.065, 0.135))
    q = P.p("bed", ao=False)
    cassa(q, (0, 0.0920, 0.008), (0.228, 0.006, 0.228), nero, 0.006, 0.0012)
    cassa(q, (0, 0.0965, 0.008), (0.220, 0.003, 0.220), alluminio, 0.004, 0.0006,
          sopra=lambda pts: [tpiano.uv(p.x, -(p.z - 0.008)) for p in pts])
    for x in (-0.095, 0.095):
        for z in (-0.087, 0.103):
            cil(q, (x, 0.0815, z), 0.0035, 0.018, acciaio, n=10)
            tornio(q, (x, 0.0760, z), "y", [(0.010, 0), (0.0112, 0.0015), (0.0112, 0.0065), (0.010, 0.008)], 16, arancio,
                   scanalo=(1, 2), passo=0.88, tappo_fine=(q, arancio), tappo_inizio=(q, arancio))
    for x in (-0.108, 0.108):
        cassa(q, (x, 0.0995, 0.008), (0.010, 0.003, 0.026), canna, 0.002, 0.0008)    # mollette della lastra
    filo(q, [(0.06, 0.090, -0.108), (0.09, 0.070, -0.150), (0.10, 0.040, -0.160)], 0.004, nero, passi=8, n=6)
    P.aggancio("bed", (0, 0.090, 0.008))

    # --- asse Z: due viti senza fine con i loro motori
    P.nodo("axis-z", (0, 0.058, ZU), (0, 0, -0.130))
    q = P.p("axis-z", ao=False)
    for s in (-1, 1):
        x = s * (XU - 0.030)
        nema(q, (x, 0.056, ZU - 0.001), (0, 1, 0), 0.030, 0.030, puleggia=False)
        cil(q, (x, 0.079, ZU - 0.001), 0.0065, 0.016, canna, n=12)        # giunto
        tornio(q, (x, 0.086, ZU - 0.001), "y", [(0.0039 if k % 2 else 0.0035, k * 0.0070) for k in range(42)], 6, acciaio,
               tappo_fine=(q, acciaio))
        cassa(q, (x, 0.376, ZU - 0.001), (0.026, 0.012, 0.022), arancio, 0.004, 0.0012)
        asta(q, (s * (XU - 0.014), 0.050, ZU - 0.014), (s * (XU - 0.014), 0.380, ZU - 0.014), 0.004, acciaio, n=8)

    # --- asse X: trave, guida, motore, cinghia e i due carrelli di Z
    P.nodo("axis-x", (0, Y_X, ZU + 0.022), (0, 0.120, -0.050))
    q = P.p("axis-x", ao=False)
    estruso(q, (-XU + 0.008, Y_X, ZU + 0.022), (XU - 0.008, Y_X, ZU + 0.022), (0.02, 0.02))
    cassa(q, (0, Y_X + 0.0115, ZU + 0.022), (2 * XU - 0.050, 0.004, 0.009), acciaio, 0.001, 0.0006)       # guida
    for s in (-1, 1):
        x = s * (XU - 0.008)
        cassa(q, (x, Y_X, ZU + 0.014), (0.036, 0.050, 0.028), arancio, 0.006, 0.002)
        cil(q, (s * (XU - 0.030), Y_X - 0.030, ZU - 0.001), 0.0085, 0.012, ottone, n=14)
        cassa(q, (s * (XU - 0.026), Y_X - 0.022, ZU + 0.006), (0.020, 0.008, 0.026), arancio, 0.003, 0.001)
        for dy in (-0.017, 0.017):
            vite(q, (x, Y_X + dy, ZU + 0.0281), 0.0035, acciaio, buio, asse="z")
    nema(q, (-XU - 0.004, Y_X, ZU + 0.045), (0, 0, -1), 0.032, 0.028)
    cil(q, (XU - 0.004, Y_X, ZU + 0.034), 0.0065, 0.009, alluminio, n=18, asse="z")
    cinghia(q, -XU - 0.004, XU - 0.004, Y_X, ZU + 0.035)

    # --- estrusore: carrello, motorino, ruote dentate, ventola
    XC = 0.024
    P.nodo("extruder", (XC, Y_X, Z_UG), (0.010, 0.135, 0.085))
    q = P.p("extruder", ao=False)
    cassa(q, (XC, Y_X + 0.002, ZU + 0.040), (0.062, 0.062, 0.008), nero, 0.006, 0.0015)
    cassa(q, (XC, Y_X + 0.014, ZU + 0.0345), (0.030, 0.010, 0.005), acciaio, 0.001, 0.0006)
    cassa(q, (XC - 0.006, Y_X + 0.010, Z_UG), (0.040, 0.040, 0.026), arancio, 0.007, 0.0022)
    nema(q, (XC - 0.006, Y_X + 0.012, Z_UG - 0.020), (0, 0, 1), 0.030, 0.018, puleggia=False)
    for k, (dx, dy, r) in enumerate(((-0.012, 0.014, 0.0095), (0.004, 0.015, 0.0068))):     # ruote dentate
        tornio(q, (XC + dx, Y_X + dy, Z_UG + 0.0135), "z", [(r, 0), (r, 0.0045)], 18, ottone if k else acciaio,
               scanalo=(0, 1), passo=0.82, tappo_fine=(q, ottone if k else acciaio))
        cil(q, (XC + dx, Y_X + dy, Z_UG + 0.0190), 0.0028, 0.0022, canna, n=6, asse="z")
    fx, fy, fz = XC + 0.024, Y_X - 0.016, Z_UG + 0.008
    cornice_ = P.p("extruder", ao=False, angolo=55)
    SB.cornice(M, cornice_, 0.028, 0.028, 0.005, fz - 0.006, fz + 0.006, 0.0032, 0.0008, fy, nero, cx=fx, ri=0.011)
    cassa(q, (fx, fy, fz - 0.0055), (0.028, 0.028, 0.002), buio, 0.005, 0.0004)
    for k in range(7):     # pale
        a = TAU * k / 7
        pts = [V(fx, fy, fz), V(fx + 0.0108 * math.cos(a), fy + 0.0108 * math.sin(a), fz - 0.002),
               V(fx + 0.0108 * math.cos(a + 0.55), fy + 0.0108 * math.sin(a + 0.55), fz + 0.002)]
        q.faccia(pts, canna(pts), V(0, 0, 1))
    cil(q, (fx, fy, fz + 0.001), 0.0042, 0.006, nero, n=14, asse="z")
    for a in (0.4, 0.4 + math.pi / 2):
        asta(q, (fx - 0.013 * math.cos(a), fy - 0.013 * math.sin(a), fz + 0.0063),
             (fx + 0.013 * math.cos(a), fy + 0.013 * math.sin(a), fz + 0.0063), 0.0006, acciaio, n=5)
    for dx in (-0.024, 0.012):
        for dy in (-0.006, 0.026):
            vite(q, (XC + dx, Y_X + dy, Z_UG + 0.0131), 0.0025, acciaio, buio, asse="z")
    filo(q, [(XC - 0.02, Y_X + 0.030, Z_UG - 0.012), (XC - 0.07, Y_X + 0.090, ZU - 0.010), (-XU + 0.03, Y_X + 0.070, ZU - 0.025),
             (-XU + 0.012, Y_X + 0.01, ZU - 0.016)], 0.0035, nero, passi=11, n=5)
    P.aggancio("extruder", (XC, Y_X, ZU + 0.044))

    # --- ugello: dissipatore, gola, blocco caldo, punta
    nx = XC - 0.006
    P.nodo("nozzle", (nx, Y_UGELLO, Z_UG), (0.180, -0.010, 0.140))
    q = P.p("nozzle", ao=False)
    base = Y_UGELLO
    tornio(q, (nx, base, Z_UG), "y", [(0.0006, 0), (0.0022, 0.0030), (0.0046, 0.0052)], 12, ottone, tappo_inizio=(q, buio))
    cil(q, (nx, base + 0.0068, Z_UG), 0.0050, 0.0033, ottone, n=6)
    cassa(q, (nx + 0.003, base + 0.0140, Z_UG), (0.022, 0.011, 0.015), alluminio, 0.002, 0.001)
    cil(q, (nx + 0.0115, base + 0.0140, Z_UG + 0.0078), 0.0033, 0.004, rosso, n=10, asse="z")
    cil(q, (nx, base + 0.0215, Z_UG), 0.0030, 0.004, acciaio, n=10)
    tornio(q, (nx, base + 0.0235, Z_UG), "y", [(r, t) for k in range(6) for r, t in ((0.0050, k * 0.0036), (0.0112, k * 0.0036 + 0.0002),
                                                                                 (0.0112, k * 0.0036 + 0.0018), (0.0050, k * 0.0036 + 0.0020))],
           14, alluminio, tappo_fine=(q, alluminio), tappo_inizio=(q, alluminio))
    for dz, c in ((0.004, rosso), (-0.002, avorio)):
        filo(q, [(nx + 0.013, base + 0.015, Z_UG + dz), (nx + 0.022, base + 0.030, Z_UG + dz), (nx + 0.010, base + 0.046, Z_UG - 0.012)],
             0.0009, c, passi=6, n=4)
    P.aggancio("nozzle", (nx, base + 0.046, Z_UG))

    # --- bobina sul suo braccio, in cima
    BX, BY, BZ = 0.070, 0.470, ZU
    P.nodo("spool", (BX, BY, BZ), (0.075, 0.095, 0))
    q = P.p("spool", ao=False)
    for s in (-1, 1):
        x = BX + s * 0.026
        tornio(q, (x - 0.0018, BY, BZ), "x", [(0.020, 0), (0.060, 0.0002), (0.062, 0.0018), (0.060, 0.0034), (0.020, 0.0036)], 22, nero)
        for k in range(5):
            a = TAU * k / 5 + 0.2
            cil(q, (x + s * 0.0021, BY + 0.040 * math.cos(a), BZ + 0.040 * math.sin(a)), 0.0115, 0.0008, buio, n=10, asse="x")
    tornio(q, (BX - 0.024, BY, BZ), "x", [(0.020, 0), (0.050, 0.001)] + [(0.0505 if k % 2 else 0.0490, 0.002 + k * 0.0044) for k in range(11)]
           + [(0.050, 0.047), (0.020, 0.048)], 22, filamento)
    tornio(q, (BX - 0.028, BY, BZ), "x", [(0.020, 0), (0.020, 0.056)], 16, canna, tappo_fine=(q, canna), tappo_inizio=(q, canna))
    cil(q, (BX + 0.0302, BY, BZ), 0.014, 0.002, arancio, n=16, asse="x")
    P.aggancio("spool", (BX, BY, BZ))
    s_ = P.p("frame", ao=False)
    cil(s_, (BX - 0.003, BY, BZ), 0.0075, 0.080, canna, n=14, asse="x")
    cassa(s_, (BX - 0.040, (BY + 0.405) / 2, BZ), (0.010, BY - 0.400, 0.018), profilo, 0.002, 0.001)
    cil(s_, (BX - 0.040, BY, BZ), 0.012, 0.012, canna, n=16, asse="x")
    cassa(s_, (BX - 0.040, 0.408, BZ), (0.034, 0.007, 0.024), canna, 0.003, 0.001)

    # --- filamento: dalla bobina all'estrusore
    P.nodo("filament", (BX, BY, BZ), (0.0, 0.060, 0.060))
    q = P.p("filament", ao=False)
    filo(q, [(BX - 0.006, BY - 0.050, BZ + 0.004), (BX - 0.020, BY - 0.105, BZ + 0.055), (XC + 0.010, Y_X + 0.110, Z_UG + 0.030),
             (XC - 0.002, Y_X + 0.052, Z_UG + 0.004), (XC - 0.004, Y_X + 0.026, Z_UG + 0.004)], 0.0016, filamento, passi=22, n=5)

    # --- scheda di controllo, in una vaschetta davanti a sinistra
    mx, mz = -0.070, BD / 2 - 0.066
    P.nodo("mainboard", (mx, 0.012, mz), (-0.110, 0.030, 0.070))
    q = P.p("mainboard", ao=False)
    cassa(q, (mx, 0.0135, mz), (0.134, 0.003, 0.082), canna, 0.004, 0.0008)
    cassa(q, (mx, 0.0180, mz), (0.124, 0.0018, 0.072), verde, 0.003, 0.0002, sopra=lambda pts: [tscheda.uv(p.x - mx, -(p.z - mz)) for p in pts])
    cassa(q, (mx - 0.008, 0.0215, mz + 0.004), (0.017, 0.004, 0.017), chip, 0.001, 0.0005, sotto=False)
    for k in range(4):
        x = mx - 0.040 + k * 0.019
        cassa(q, (x, 0.0203, mz - 0.017), (0.010, 0.0024, 0.010), chip, 0.0006, 0.0004, sotto=False)
        for i in range(3):
            cassa(q, (x - 0.0040 + i * 0.0040, 0.0240, mz - 0.017), (0.0012, 0.0052, 0.010), alluminio, 0.0002, 0.0002)
        cassa(q, (x, 0.0230, mz - 0.031), (0.013, 0.008, 0.006), avorio, 0.0006, 0.0006, sotto=False)
    for k in range(5):
        cil(q, (mx + 0.020 + (k % 3) * 0.010, 0.0240, mz + 0.008 + (k // 3) * 0.013), 0.0038, 0.010, nero, n=8, sopra=acciaio)
    cassa(q, (mx - 0.047, 0.0232, mz + 0.026), (0.020, 0.0085, 0.010), verde, 0.001, 0.0008, sotto=False)
    for i in range(3):
        vite(q, (mx - 0.0535 + i * 0.0065, 0.0276, mz + 0.026), 0.002, acciaio, buio)
    cassa(q, (mx + 0.052, 0.0228, mz + 0.022), (0.014, 0.008, 0.012), acciaio, 0.001, 0.0008, sotto=False)
    P.aggancio("mainboard", (mx, 0.012, mz))

    # --- pannello con schermo e manopola, davanti a destra
    px, py, pz = 0.070, 0.040, BD / 2 + 0.014
    P.nodo("display", (px, py, pz), (0.060, 0.030, 0.090))
    q = P.p("display", ao=True)
    cassa(q, (px, py, pz - 0.004), (0.128, 0.058, 0.024), nero, 0.006, 0.003)
    davanti = [V(px - 0.060, py - 0.026, pz + 0.0082), V(px + 0.060, py - 0.026, pz + 0.0082), V(px + 0.060, py + 0.026, pz + 0.0082),
               V(px - 0.060, py + 0.026, pz + 0.0082)]
    q.faccia(davanti, [tpann.uv(p.x - px, p.y - py) for p in davanti], V(0, 0, 1))
    q2 = P.p("display", ao=False)
    tornio(q2, (px + 0.042, py - 0.002, pz + 0.008), "z", [(0.0105, 0), (0.0105, 0.010), (0.0086, 0.0125)], 24, canna,
           scanalo=(0, 1), passo=0.9, tappo_fine=(q2, alluminio))
    cil(q2, (px + 0.042, py - 0.020, pz + 0.0095), 0.0030, 0.003, arancio, n=10, asse="z")
    sch = P.p("display", mat=1)
    qs = [V(px - 0.052, py - 0.018, pz + 0.0089), V(px + 0.022, py - 0.018, pz + 0.0089), V(px + 0.022, py + 0.019, pz + 0.0089),
          V(px - 0.052, py + 0.019, pz + 0.0089)]
    sch.faccia(qs, [(0, 128), (256, 128), (256, 0), (0, 0)], V(0, 0, 1))
    P.aggancio("display", (px, py, BD / 2))

    # --- il pezzo che cresce: un vaso ritorto, uno strato per nodo
    P.nodo("print", (0, Y_PIANO, Z_UG), (-0.230, 0.060, 0.120))
    L = 17

    def bordo(t, dentro):
        r0 = 0.024 + 0.010 * math.sin(math.pi * min(t * 1.15, 1.0)) - 0.006 * max(t - 0.7, 0) / 0.3
        out = []
        for i in range(L):
            a = TAU * i / L
            r = r0 * (1 + 0.085 * math.cos(7 * (a + t * 0.9))) - dentro
            out.append((r * math.cos(a), -r * math.sin(a)))
        return out

    for k in range(N_STRATI):
        nome = f"layer-{k + 1:02d}"
        y0 = Y_PIANO + k * H_STRATO
        P.nodo(nome, (nx, y0, Z_UG), padre="print")
        q = P.p(nome, ao=True, angolo=60)
        fuori = bordo((k + 0.5) / N_STRATI, 0.0)
        dentro = bordo((k + 0.5) / N_STRATI, 0.0026)
        v3 = lambda c, y, g=0.0: [V(nx + x * (1 - g), y, Z_UG + z * (1 - g)) for x, z in c]
        # il bordo un poco tondo di ogni strato fa vedere le righe della stampa
        an = [v3(fuori, y0, 0.022), v3(fuori, y0 + H_STRATO * 0.5), v3(fuori, y0 + H_STRATO, 0.022),
              v3(dentro, y0 + H_STRATO), v3(dentro, y0)]
        loft(an, lambda pts, i: (q, filamento))
        if k == 0:     # il fondo del vaso
            c = V(nx, y0 + H_STRATO, Z_UG)
            giro = v3(dentro, y0 + H_STRATO)
            for i in range(L):
                tri = [c, giro[i], giro[(i + 1) % L]]
                q.faccia(tri, filamento(tri), V(0, 1, 0))
    P.aggancio("print", (nx, Y_PIANO, Z_UG))

    def pittura():
        rnd = random.Random(4)
        for _ in range(2600):     # grana della lastra
            a, b = rnd.uniform(-0.11, 0.11), rnd.uniform(-0.11, 0.11)
            tpiano.disco(a, b, rnd.uniform(0.0004, 0.0011), c=rnd.choice(("#8C7646", "#4F4126", "#A38C55")), alfa=0.7,
                         h=rnd.uniform(-0.12, 0.12), ru=rnd.uniform(0.45, 0.75))
        tpiano.cornice(-0.100, -0.100, 0.100, 0.100, 0.0007, 0.004, c="#E6E0D2", alfa=0.55)
        for k in range(-4, 5):
            tpiano.linea([(k * 0.02, -0.103), (k * 0.02, -0.097)], 0.0006, c="#E6E0D2", alfa=0.7)
        tpiano.testo(0, -0.092, "220 x 220", 0.0055, c="#E6E0D2")
        tpiano.graffi(24, 5, forza=0.14)
        pcb(tscheda, 21, 70)
        tscheda.testo(0.028, -0.029, "SCHEDA 4 ASSI", 0.0045, c="#E6E0D2")
        for k, n in enumerate(("X", "Y", "Z", "E")):
            tscheda.testo(-0.040 + k * 0.019, 0.0065, n, 0.005, c="#E6E0D2")
        tpann.cornice(-0.055, -0.0205, 0.0245, 0.0215, 0.0022, 0.004, c="#0A0B0D", h=-0.3)
        tpann.testo(0.042, 0.020, "MENU", 0.0042, c="#C9CDD2")
        tpann.graffi(8, 9, forza=0.10)

    def schermo(t):
        t.rett(0, 0, 256, 128, c="#06140F")
        t.testo(128, 106, "IN STAMPA", 17, c="#8FDC14")
        t.linea([(12, 90), (244, 90)], 1.5, c="#2C6B3A")
        t.testo(62, 68, "UGELLO 210", 13, c="#E6E0D2")
        t.testo(194, 68, "PIANO 60", 13, c="#E6E0D2")
        t.cornice(16, 30, 240, 48, 2, c="#8FDC14")
        t.rett(20, 34, 20 + 216 * 0.62, 44, c="#8FDC14")
        t.testo(128, 14, "VASO 20 STRATI", 12, c="#8FDC14")
        t.rett(-16, -16, 16, 0, c="#8FDC14")

    return P, pittura, {"schermo": (256, 128), "striscia": 16, "disegna": schermo, "led": "#8FDC14", "forza": 1.3}


# ================================================================ cottura ed esportazione
def costruisci(nome, funzione, uscita):
    azzera()
    random.seed(1)
    M = Modello(nome, Atlante())
    P, pittura, info = funzione(M)
    n_tri = sum(len(f) - 2 for q in M.parti for f, _ in q.f)

    print(f"{nome}: {n_tri} triangoli, densità atlante {M.A.k:.0f} px/m", flush=True)
    M.A.apri()
    pittura()
    ao_tex = SB.cuoci_ombre(M)
    col, orm, nor = M.A.componi(ao_tex)
    salva = SB._salva
    p_col = salva(col, nome + "-col", 86)
    p_orm = salva(Image.fromarray((orm.clip(0, 1) * 255).astype(np.uint8), "RGB").resize((512, 512), Image.LANCZOS), nome + "-orm", 80)
    p_nor = salva(Image.fromarray((nor.clip(0, 1) * 255 + 0.5).astype(np.uint8), "RGB").resize((768, 768), Image.LANCZOS), nome + "-nor", 88)
    sw, sh = info["schermo"]
    striscia = info["striscia"]
    T = Tela("schermo", 0, sw, -striscia, sh, base="#000000", grana=0)
    T.apri(sw * S, (sh + striscia) * S)
    info["disegna"](T)
    sim = Image.fromarray((T.col.clip(0, 1) * 255 + 0.5).astype(np.uint8), "RGB").resize((sw, sh + striscia), Image.LANCZOS)
    p_sch = salva(sim, nome + "-schermo", 92)

    ombre = SB.ombre_vertice(M, raggi=32, portata=0.016)
    mats = SB._materiali(nome, p_col, p_orm, p_nor, p_sch, info["forza"])

    def vuoto(n, pos, padre=None):
        o = bpy.data.objects.new(n, None)
        bpy.context.scene.collection.objects.link(o)
        base = P.nodi[padre]["perno"] if padre else Vector((0, 0, 0))
        d = pos - base
        o.location = (d.x, -d.z, d.y)
        if padre:
            o.parent = bpy.data.objects[padre]
        return o

    ordine = sorted(P.nodi, key=lambda n: P.nodi[n]["padre"] is not None)
    for n in ordine:
        info_n = P.nodi[n]
        o = vuoto(n, info_n["perno"], info_n["padre"])
        for k, v in info_n["extra"].items():
            o[k] = v
        parti = [p for p in M.parti if p.gruppo == n and p.f]
        if not parti:
            continue
        maglie = []
        for p in parti:
            lw, lh = (sw, sh + striscia) if p.mat == 1 else (LATO, LATO)
            p.f = [(f, [(u / lw, 1 - v / lh) for u, v in uvs]) for f, uvs in p.f]
            vals = ombre[p]
            p.v = [q - info_n["perno"] for q in p.v]
            m = SB._oggetto_blender(p)
            me = m.data
            for mat in mats:
                me.materials.append(mat)
            for poly in me.polygons:
                poly.material_index = p.mat
            att = me.color_attributes.new("Color", "BYTE_COLOR", "CORNER")
            for i, a in enumerate(vals):
                att.data[i].color = (a, a, a, 1.0)
            me.color_attributes.active_color = att
            maglie.append(m)
        bpy.ops.object.select_all(action="DESELECT")
        for m in maglie:
            m.select_set(True)
        bpy.context.view_layer.objects.active = maglie[0]
        if len(maglie) > 1:
            bpy.ops.object.join()
        m = maglie[0]
        m.name = m.data.name = n + "-maglia"
        mod = m.modifiers.new("n", "WEIGHTED_NORMAL")
        mod.keep_sharp, mod.weight = True, 50
        bpy.ops.object.modifier_apply(modifier="n")
        m.parent = o
    for n, pos in P.agganci.items():
        vuoto(n, pos)

    percorso = os.path.join(uscita, nome + ".glb")
    bpy.ops.export_scene.gltf(filepath=percorso, export_format="GLB", export_yup=True, export_apply=False,
                              export_animations=False, export_extras=True, export_cameras=False, export_lights=False,
                              export_image_format="AUTO", export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    print(f"RISULTATO {nome} triangoli {n_tri} KB {math.ceil(os.path.getsize(percorso) / 1024)} nodi {len(P.nodi)} agganci {len(P.agganci)}", flush=True)
    if os.environ.get("IMMAGINI"):
        for p in (p_col, p_nor, p_sch):
            shutil.copy(p, os.environ["IMMAGINI"])


OGGETTI = {"drone": drone, "printer": stampante}


def main():
    uscita = os.path.abspath(sys.argv[1])
    os.makedirs(uscita, exist_ok=True)
    for nome in sys.argv[2:] or list(OGGETTI):
        costruisci(nome, OGGETTI[nome], uscita)


if __name__ == "__main__":
    main()
