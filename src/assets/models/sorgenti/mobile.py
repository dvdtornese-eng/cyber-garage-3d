"""Il «mobile dei giochi» dell'Area pausa: un cabinato fatto in casa da cui si rigioca ciò che si è trovato.

Uso:  python mobile.py <cartella di uscita>      poi si passa ottimizza.mjs sulla cartella.

Misure in metri, coordinate del GLB (Y alto, davanti +Z, origine a terra). Nodi: «mobile» (il corpo),
«schermo» (UV 0..1, per disegnarci sopra), «tasti» (40 tasti in un solo nodo: l'attributo `_index` va da 0 a 39,
da sinistra a destra partendo dalla fila in alto), «manopola», «tasto-grande».
«schermo» e «tasti» usano il materiale «mobile-luci», senza luci di scena: si accendono cambiando i colori dei vertici.

FONTI: tutto è costruito e disegnato qui. Nessun modello, texture o font di terzi, nessun marchio.
"""
import json
import math
import os
import random
import struct
import sys

QUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, QUI)
sys.dont_write_bytecode = True

import bpy  # va importato prima di mathutils
import numpy as np
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
from PIL import Image

import strumenti_banco as SB
from strumenti_banco import SOPRA, TAU, V, Atlante, Modello, campione, piana, tornio, tubo

NOME = "prop-games-cabinet"
X_FUORI, X_DENTRO = 0.350, 0.328
# profilo del fianco nel piano (z, y), dal piede dietro in senso orario
PROFILO = [(-0.270, 0.0), (0.215, 0.0), (0.215, 0.055), (0.255, 0.070), (0.255, 0.825), (0.300, 0.872),
           (0.300, 0.925), (0.100, 1.012), (0.062, 1.470), (0.160, 1.545), (0.160, 1.615), (0.122, 1.650),
           (-0.270, 1.650)]
Z_DIETRO = -0.262


class Piano:
    """Un piano inclinato: x a destra, t risale il piano, h esce dal piano."""

    def __init__(self, basso, alto):  # (z, y)
        self.o = V(0, basso[1], basso[0])
        d = V(0, alto[1] - basso[1], alto[0] - basso[0])
        self.lungo = d.length
        self.s = d.normalized()
        self.n = V(1, 0, 0).cross(self.s).normalized()
        if self.n.z < 0:
            self.n.negate()

    def __call__(self, x, t, h=0.0):
        return self.o + V(x, 0, 0) + self.s * t + self.n * h

    def uv(self, isola):
        return lambda pts: [isola.uv(p.x, (p - self.o).dot(self.s)) for p in pts]


COMANDI = Piano((0.288, 0.905), (0.100, 0.990))
MASCHERA = Piano((0.100, 0.990), (0.056, 1.475))


def costruisci_forme(M):
    A = M.A
    alto = 1.652
    fs = A.isola("fianco-s", -0.31, 0.31, 0, 1.66, base="#A8743F", ruvido=0.62, ao=True, dens=0.86)
    fd = A.isola("fianco-d", -0.31, 0.31, 0, 1.66, base="#A8743F", ruvido=0.62, ao=True, dens=0.86)
    davanti = A.isola("davanti", -X_DENTRO, X_DENTRO, 0.05, 0.87, base="#956434", ruvido=0.66, ao=True, dens=0.8)
    dietro = A.isola("dietro", -X_DENTRO, X_DENTRO, 0, alto, base="#7A5632", ruvido=0.72, ao=True, dens=0.55)
    lamiera = A.isola("lamiera", -X_DENTRO, X_DENTRO, 0, COMANDI.lungo, base="#9AA0A6", ruvido=0.38, metallo=0.55,
                      ao=True, dens=1.5)
    cornice = A.isola("cornice", -X_DENTRO, X_DENTRO, 0, MASCHERA.lungo, base="#1B1F26", ruvido=0.5, ao=True, dens=0.9)
    visiera = A.isola("visiera", -X_DENTRO, X_DENTRO, 1.47, alto, base="#9F6E3C", ruvido=0.62, ao=True, dens=0.9)
    cima = A.isola("cima", -X_DENTRO, X_DENTRO, -0.17, 0.28, base="#956434", ruvido=0.7, ao=True, dens=0.4)
    bordo = A.isola("bordo", 0, 0.5, 0, 0.022, base="#C9A272", ruvido=0.72, fisso=(300, 16), grana=0.02)
    scuro = A.tinta("scuro", "#15181D", 0.55)
    gomma = A.tinta("gomma", "#1C1D20", 0.8)
    cromo = A.tinta("cromo", "#C7CBD0", 0.3, 0.75)
    legno = A.tinta("legno", "#754E2C", 0.7)
    ferro = A.tinta("ferro", "#5D636A", 0.45, 0.5)
    arancio = A.tinta("arancio", "#EC6A00", 0.4, px=(24, 24))
    bianco = A.tinta("bianco", "#E8E4DA", 0.5)
    A.impacca()

    corpo = M.parte("corpo", ao=True)
    minuti = M.parte("minuti")

    # --- fianchi
    for lato, isola in ((-1, fs), (1, fd)):
        proj = (lambda p: (p.z, p.y)) if lato < 0 else (lambda p: (-p.z, p.y))
        tri = tessellate_polygon([[V(z, y, 0) for z, y in PROFILO]])
        for a, b, c in tri:
            for x, parte, uv in ((lato * X_FUORI, corpo, piana(isola, proj)),
                                 (lato * X_DENTRO, minuti, campione(legno))):
                q = [V(x, PROFILO[i][1], PROFILO[i][0]) for i in (a, b, c)]
                parte.faccia(q, uv(q), V(lato if x == lato * X_FUORI else -lato, 0, 0))
        corsa = 0.0
        centro = V(0, 0.8, 0)
        for i, (z0, y0) in enumerate(PROFILO):
            z1, y1 = PROFILO[(i + 1) % len(PROFILO)]
            lungo = math.hypot(z1 - z0, y1 - y0)
            da = corsa % 0.5
            if da + lungo > 0.5:
                da = max(0.0, 0.5 - lungo)
            a_ = min(da + lungo, 0.5)
            q = [V(lato * X_DENTRO, y0, z0), V(lato * X_FUORI, y0, z0), V(lato * X_FUORI, y1, z1), V(lato * X_DENTRO, y1, z1)]
            fuori = V(0, -(z1 - z0), (y1 - y0))  # profilo antiorario visto da +X
            if fuori.dot(V(0, (y0 + y1) / 2, (z0 + z1) / 2) - centro) < 0 and i not in (5, 7, 8):
                fuori.negate()
            minuti.faccia(q, [bordo.uv(da, 0), bordo.uv(da, 0.022), bordo.uv(a_, 0.022), bordo.uv(a_, 0)], fuori)
            corsa += lungo

    def lastra(parte, isola_uv, punti, fuori):
        parte.faccia(punti, isola_uv(punti), fuori)

    w = X_DENTRO
    fronte = lambda isola: lambda pts: [isola.uv(p.x, p.y) for p in pts]
    # davanti basso, zoccolo, labbro sotto i comandi
    lastra(corpo, fronte(davanti), [V(-w, 0.065, 0.235), V(w, 0.065, 0.235), V(w, 0.845, 0.235), V(-w, 0.845, 0.235)], V(0, 0, 1))
    lastra(minuti, campione(scuro), [V(-w, 0.0, 0.19), V(w, 0.0, 0.19), V(w, 0.065, 0.19), V(-w, 0.065, 0.19)], V(0, 0, 1))
    lastra(minuti, campione(scuro), [V(-w, 0.065, 0.19), V(w, 0.065, 0.19), V(w, 0.065, 0.235), V(-w, 0.065, 0.235)], V(0, -1, 0))
    lastra(minuti, campione(scuro), [V(-w, 0.845, 0.235), V(w, 0.845, 0.235), V(w, 0.868, 0.288), V(-w, 0.868, 0.288)], V(0, -1, 0.3))
    lastra(minuti, campione(cromo), [V(-w, 0.868, 0.288), V(w, 0.868, 0.288), V(w, 0.905, 0.288), V(-w, 0.905, 0.288)], V(0, 0, 1))
    # piano dei comandi
    q = [COMANDI(-w, 0), COMANDI(w, 0), COMANDI(w, COMANDI.lungo), COMANDI(-w, COMANDI.lungo)]
    lastra(corpo, COMANDI.uv(lamiera), q, COMANDI.n)
    # maschera con lo schermo incassato
    sw, st0, st1, fondo = 0.250, 0.075, 0.445, -0.022
    for x0, x1, t0, t1 in ((-w, w, 0, st0), (-w, w, st1, MASCHERA.lungo), (-w, -sw, st0, st1), (sw, w, st0, st1)):
        q = [MASCHERA(x0, t0), MASCHERA(x1, t0), MASCHERA(x1, t1), MASCHERA(x0, t1)]
        lastra(corpo, MASCHERA.uv(cornice), q, MASCHERA.n)
    iw, it0, it1 = 0.232, 0.092, 0.428
    fuori_ = [(-sw, st0), (sw, st0), (sw, st1), (-sw, st1)]
    dentro_ = [(-iw, it0), (iw, it0), (iw, it1), (-iw, it1)]
    for i in range(4):
        j = (i + 1) % 4
        q = [MASCHERA(*fuori_[i]), MASCHERA(*fuori_[j]), MASCHERA(*dentro_[j], fondo), MASCHERA(*dentro_[i], fondo)]
        centro = MASCHERA(0, (st0 + st1) / 2, 0.05)
        lastra(minuti, campione(scuro), q, centro - sum(q, Vector()) / 4)
    # visiera, cima, dietro
    lastra(minuti, campione(scuro), [V(-w, 1.475, 0.056), V(w, 1.475, 0.056), V(w, 1.545, 0.148), V(-w, 1.545, 0.148)], V(0, -1, 0.6))
    lastra(corpo, fronte(visiera), [V(-w, 1.545, 0.148), V(w, 1.545, 0.148), V(w, 1.612, 0.148), V(-w, 1.612, 0.148)], V(0, 0, 1))
    lastra(minuti, campione(legno), [V(-w, 1.612, 0.148), V(w, 1.612, 0.148), V(w, 1.640, 0.118), V(-w, 1.640, 0.118)], V(0, 1, 1))
    lastra(corpo, piana(cima, SOPRA), [V(-w, 1.640, 0.118), V(w, 1.640, 0.118), V(w, 1.640, Z_DIETRO), V(-w, 1.640, Z_DIETRO)], V(0, 1, 0))
    lastra(corpo, lambda pts: [dietro.uv(-p.x, p.y) for p in pts],
           [V(-w, 0.0, Z_DIETRO), V(w, 0.0, Z_DIETRO), V(w, 1.640, Z_DIETRO), V(-w, 1.640, Z_DIETRO)], V(0, 0, -1))

    def scatola(parte, x0, x1, y0, y1, z0, z1, uv, senza=("-z",)):
        facce = {"+z": ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], V(0, 0, 1)),
                 "-z": ([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], V(0, 0, -1)),
                 "+x": ([(x1, y0, z0), (x1, y0, z1), (x1, y1, z1), (x1, y1, z0)], V(1, 0, 0)),
                 "-x": ([(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], V(-1, 0, 0)),
                 "+y": ([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], V(0, 1, 0)),
                 "-y": ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], V(0, -1, 0))}
        for nome, (pts, n) in facce.items():
            if nome not in senza:
                q = [V(*p) for p in pts]
                parte.faccia(q, uv(q), n)

    # due bocche di ventilazione: telaio di lamiera, fondo nero e tre lamelle
    for cx in (-0.150, 0.150):
        x0, x1, y0, y1, z = cx - 0.095, cx + 0.095, 0.150, 0.275, 0.235
        lastra(minuti, campione(scuro), [V(x0, y0, z + 0.001), V(x1, y0, z + 0.001), V(x1, y1, z + 0.001), V(x0, y1, z + 0.001)], V(0, 0, 1))
        for a, b, c, d in ((x0 - 0.012, x1 + 0.012, y1, y1 + 0.012), (x0 - 0.012, x1 + 0.012, y0 - 0.012, y0),
                           (x0 - 0.012, x0, y0, y1), (x1, x1 + 0.012, y0, y1)):
            scatola(minuti, a, b, c, d, z, z + 0.012, campione(ferro))
        for k in range(3):
            y = y0 + 0.022 + k * 0.035
            q = [V(x0, y, z + 0.012), V(x1, y, z + 0.012), V(x1, y + 0.020, z + 0.002), V(x0, y + 0.020, z + 0.002)]
            lastra(minuti, campione(ferro), q, V(0, 1, 1))
            q = [V(x0, y, z + 0.012), V(x1, y, z + 0.012), V(x1, y, z + 0.002), V(x0, y, z + 0.002)]
            lastra(minuti, campione(scuro), q, V(0, -1, 0.1))

    # piedini di gomma
    for x in (-0.31, 0.31):
        for z in (0.17, -0.23):
            scatola(minuti, x - 0.022, x + 0.022, 0.0, 0.014, z - 0.022, z + 0.022, campione(gomma), senza=("+y",))

    # cavo che esce da dietro e corre a terra
    tubo(minuti, [(0.14, 0.235, Z_DIETRO), (0.14, 0.222, -0.292), (0.142, 0.15, -0.300), (0.150, 0.05, -0.298),
                  (0.165, 0.010, -0.292), (0.22, 0.008, -0.300), (0.30, 0.008, -0.288), (0.37, 0.008, -0.296)],
         0.008, 6, campione(gomma))
    tornio(minuti, (0.14, 0.235, Z_DIETRO), (0, 0, -1), [(0.020, 0.0), (0.017, 0.012)], 8, campione(scuro),
           tappo_fine=(minuti, campione(scuro)))

    # viti vere
    def vite(p, n):
        tornio(minuti, p, n, [(0.0085, 0.0), (0.0065, 0.0035)], 6, campione(cromo), fase=0.4,
               tappo_fine=(minuti, campione(cromo)))

    for x in (-0.308, 0.308):
        for t in (0.020, COMANDI.lungo - 0.020):
            vite(COMANDI(x, t), COMANDI.n)
        for t in (0.028, MASCHERA.lungo - 0.028):
            vite(MASCHERA(x, t), MASCHERA.n)

    # manopola e tasto grande, ciascuno un nodo col suo perno
    manopola = M.parte("manopola")
    p = COMANDI(-0.252, 0.100)
    tornio(minuti, p, COMANDI.n, [(0.040, 0.0), (0.038, 0.004)], 14, campione(scuro), tappo_fine=(minuti, campione(scuro)))
    tornio(manopola, p + COMANDI.n * 0.004, COMANDI.n, [(0.030, 0.0), (0.030, 0.022), (0.025, 0.030)], 16,
           campione(gomma), scanalo=(0, 1), passo=0.9, tappo_fine=(manopola, campione(cromo)))
    tacca = [p + COMANDI.n * 0.0345 + COMANDI.s * t + V(x, 0, 0) for x, t in ((-0.003, 0.004), (0.003, 0.004), (0.003, 0.022), (-0.003, 0.022))]
    manopola.faccia(tacca, campione(bianco)(tacca), COMANDI.n)

    grande = M.parte("tasto-grande")
    g = COMANDI(0.252, 0.100)
    tornio(minuti, g, COMANDI.n, [(0.050, 0.0), (0.047, 0.010), (0.040, 0.010)], 18, campione(cromo))
    tornio(grande, g + COMANDI.n * 0.006, COMANDI.n, [(0.039, 0.0), (0.037, 0.014), (0.028, 0.020)], 18,
           campione(arancio), tappo_fine=(grande, campione(arancio)))

    centri = [COMANDI(-0.1645 + c * 0.047, 0.170 - r * 0.031) for r in range(5) for c in range(8)]

    def pittura():
        rnd = random.Random(5)

        def venature(T, n, forza=0.40):
            """Venature del multistrato: linee lunghe, appena ondulate, e qualche nodo."""
            for _ in range(n):
                a = rnd.uniform(T.a0, T.a1)
                fase, amp = rnd.uniform(0, 6), rnd.uniform(0.002, 0.012)
                b0 = rnd.uniform(T.b0 - 0.2, T.b1)
                lung = rnd.uniform(0.25, 1.1)
                punti = [(a + amp * math.sin(fase + (b0 + lung * i / 14) * 5), b0 + lung * i / 14) for i in range(15)]
                chiaro = rnd.random() < 0.3
                T.linea(punti, rnd.uniform(0.0016, 0.0075), c="#D3A269" if chiaro else "#5E3A1C",
                        alfa=forza * rnd.uniform(0.5, 1.4))
            for _ in range(14):
                T.sporco(rnd.uniform(T.a0, T.a1), rnd.uniform(T.b0, T.b1), rnd.uniform(0.04, 0.13), rnd.uniform(0.08, 0.2),
                         c="#6B421F" if rnd.random() < 0.6 else "#E0B478")
            for _ in range(3):
                a, b = rnd.uniform(T.a0 + 0.05, T.a1 - 0.05), rnd.uniform(T.b0 + 0.1, T.b1 - 0.1)
                for k in range(4, 0, -1):
                    r = 0.0045 * k
                    T.linea([(a + r * 0.6 * math.cos(t * TAU / 12), b + r * 1.7 * math.sin(t * TAU / 12)) for t in range(13)],
                            0.0016, c="#6A4426", alfa=0.35)
                T.disco(a, b, 0.004, c="#573520", alfa=0.8)

        def adesivo(T, a, b, r, giro, disegno):
            def R(x, y):
                return (a + (x * math.cos(giro) - y * math.sin(giro)) * r, b + (x * math.sin(giro) + y * math.cos(giro)) * r)
            tondo = [R(math.cos(k * TAU / 20), math.sin(k * TAU / 20)) for k in range(20)]
            ombra = [(x + 0.002, y - 0.003) for x, y in tondo]
            T.poligono(ombra, c="#000000", alfa=0.22)
            fondo, segno = {"lampo": ("#1F2A33", "#BDF25A"), "stella": ("#E8862A", "#FFF3D8"),
                            "onde": ("#E8E4DA", "#2E7F8C"), "occhi": ("#2E7F8C", "#F4F0E4")}[disegno]
            T.poligono(tondo, c="#F1EDE2", ru=0.35)
            T.poligono([R(0.86 * math.cos(k * TAU / 20), 0.86 * math.sin(k * TAU / 20)) for k in range(20)], c=fondo, ru=0.35)
            if disegno == "lampo":
                T.poligono([R(0.12, 0.72), R(-0.42, -0.06), R(-0.04, -0.06), R(-0.18, -0.72), R(0.42, 0.14), R(0.02, 0.14)], c=segno)
            elif disegno == "stella":
                T.poligono([R((0.66 if k % 2 == 0 else 0.28) * math.sin(k * math.pi / 5),
                              (0.66 if k % 2 == 0 else 0.28) * math.cos(k * math.pi / 5)) for k in range(10)], c=segno)
            elif disegno == "onde":
                for q in (-0.32, 0.0, 0.32):
                    T.linea([R(-0.6 + i * 0.1, q + 0.13 * math.sin(i * 1.05)) for i in range(13)], r * 0.13, c=segno)
            else:
                for x in (-0.28, 0.28):
                    T.disco(*R(x, 0.1), r * 0.2, c=segno)
                    T.disco(*R(x + 0.05, 0.08), r * 0.09, c="#15181D")
                T.linea([R(-0.4, -0.3), R(0, -0.46), R(0.4, -0.3)], r * 0.12, c=segno)

        for T, seme in ((fs, 11), (fd, 12), (davanti, 13), (visiera, 14), (cima, 15), (dietro, 16)):
            venature(T, 70 if T in (fs, fd) else 40)
        # due bande dipinte a mano sui fianchi, un po' consumate
        for T, verso in ((fs, 1), (fd, -1)):
            for basso, alto_, tinta in ((0.47, 0.60, "#C4562B"), (0.61, 0.66, "#2E6E78")):
                T.poligono([(-0.31 * verso, basso - 0.10), (0.31 * verso, basso + 0.12), (0.31 * verso, alto_ + 0.12),
                            (-0.31 * verso, alto_ - 0.10)], c=tinta, alfa=0.86, ru=0.5)
            for _ in range(70):
                a, b = rnd.uniform(-0.3, 0.3), rnd.uniform(0.38, 0.74)
                T.linea([(a, b), (a + rnd.uniform(-0.006, 0.006), b + rnd.uniform(0.004, 0.03))], 0.0012, c="#C49A68", alfa=0.5)
            T.sporco(0.0, 0.03, 0.2, 0.28)
            T.sporco(0.22 * verso, 0.95, 0.07, 0.16)
            T.usura_bordi(260, seme=21 + verso, c="#E3C596", bordi="lrtb", metallo=0.0)
            T.graffi(38, seme=31 + verso, chiaro="#E8CFA4", forza=0.35)
        adesivo(fd, -0.06, 1.30, 0.062, 0.25, "lampo")
        adesivo(fd, 0.07, 1.17, 0.045, -0.3, "occhi")
        adesivo(fd, -0.10, 0.28, 0.052, -0.15, "onde")
        adesivo(fs, 0.05, 1.22, 0.058, -0.2, "stella")
        adesivo(fs, -0.11, 0.86, 0.040, 0.4, "onde")
        adesivo(davanti, 0.22, 0.70, 0.045, 0.18, "stella")
        adesivo(davanti, -0.20, 0.44, 0.060, -0.22, "occhi")
        davanti.sporco(0, 0.07, 0.25, 0.3)
        davanti.usura_bordi(120, seme=41, c="#D9B887", bordi="b", metallo=0.0)
        davanti.graffi(40, seme=42, chiaro="#E8CFA4", forza=0.3)
        for y in (0.79, 0.11):
            for x in (-0.30, 0.30):
                davanti.vite(x, y, 0.007)
        # multistrato visto di taglio: cinque strati
        for i in range(5):
            bordo.rett(0, i * 0.0044, 0.5, (i + 1) * 0.0044, c="#D8B483" if i % 2 == 0 else "#9C7148")
        for _ in range(60):
            a = rnd.uniform(0, 0.5)
            bordo.rett(a, 0, a + rnd.uniform(0.004, 0.018), 0.022, c="#E9CFA2", alfa=rnd.uniform(0.15, 0.55))
        for _ in range(25):
            bordo.disco(rnd.uniform(0, 0.5), rnd.uniform(0, 0.022), rnd.uniform(0.001, 0.003), c="#5A4128", alfa=0.4)
        # lamiera spazzolata: sede dei tasti, aloni dove si appoggiano le mani
        lamiera.spazzolato(0.085, 8)
        lamiera.rett(-0.19, 0.030, 0.19, 0.188, 0.012, c="#22272E", ru=0.45, m=0.2, h=-0.4)
        lamiera.cornice(-0.19, 0.030, 0.19, 0.188, 0.0022, 0.012, c="#D7DBDF", alfa=0.7, h=0.2)
        for c in centri:
            t = (c - COMANDI.o).dot(COMANDI.s)
            lamiera.disco(c.x, t, 0.0168, c="#080A0D", h=-0.5, ru=0.6)
        for x in (-0.252, 0.252):
            lamiera.sporco(x, 0.085, 0.07, 0.22)
        lamiera.graffi(70, seme=9, forza=0.3)
        lamiera.usura_bordi(60, seme=10, c="#E4E7EA", bordi="b")
        # maschera: cornice scura, filetto arancione, griglia sotto lo schermo
        cornice.cornice(-0.268, 0.058, 0.268, 0.462, 0.007, 0.014, c="#E8862A", alfa=0.95, ru=0.4)
        cornice.cornice(-0.256, 0.069, 0.256, 0.451, 0.005, 0.008, c="#05070A", h=-0.4)
        for i in range(9):
            cornice.feritoia(-0.09 + i * 0.022, 0.018, -0.082 + i * 0.022, 0.044)
        for x in (0.19, 0.215, 0.24):
            cornice.disco(x, 0.030, 0.0055, c="#BDF25A" if x == 0.19 else "#3A4048", ru=0.3)
        cornice.sporco(-0.27, 0.01, 0.12, 0.2, c="#8A8F96")
        cornice.graffi(30, seme=12, forza=0.12)
        # visiera con la griglia dell'altoparlante
        for i in range(15):
            for j in range(3):
                visiera.disco(-0.115 + i * 0.0165, 1.563 + j * 0.0165, 0.0048, c="#140F0A", h=-0.5, ru=0.8)
        visiera.cornice(-0.135, 1.552, 0.135, 1.606, 0.003, 0.012, c="#6A4A2C", h=-0.3)
        for x in (-0.29, 0.29):
            visiera.vite(x, 1.578, 0.007)
        visiera.usura_bordi(50, seme=14, c="#E3C596", bordi="tb", metallo=0.0)
        # dietro: sfiati e sportello avvitato
        for i in range(7):
            dietro.feritoia(-0.16, 1.18 + i * 0.035, 0.16, 1.197 + i * 0.035)
        dietro.cornice(-0.25, 0.14, 0.25, 0.78, 0.004, 0.006, c="#4A321C", h=-0.6)
        for x in (-0.22, 0.22):
            for y in (0.17, 0.75):
                dietro.vite(x, y, 0.009)
        arancio.disco((arancio.a0 + arancio.a1) / 2, (arancio.b0 + arancio.b1) / 2, 0.006, c="#FF9A3C", alfa=0.7)

    return pittura, centri


# ---------------------------------------------------------------- schermo e tasti: colori sui vertici
def _luci():
    m = bpy.data.materials.new("mobile-luci")
    m.use_nodes = True
    m.use_backface_culling = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (1, 1, 1, 1)
    b.inputs["Roughness"].default_value = 1.0
    b.inputs["Metallic"].default_value = 0.0
    return m


def _maglia(nome, verts, facce, colori, mat, uv=None, indice=None, liscio=True):
    me = bpy.data.meshes.new(nome)
    me.from_pydata([(p.x, -p.z, p.y) for p in verts], [], facce)
    me.update()
    me.materials.append(mat)
    strato = me.uv_layers.new(name="UVMap")
    att = me.color_attributes.new("Color", "BYTE_COLOR", "CORNER")
    k = 0
    for poly in me.polygons:
        poly.use_smooth = liscio
        for i in poly.vertices:
            att.data[k].color_srgb = (*colori[i], 1.0)
            strato.data[k].uv = uv[i] if uv else (0.0, 0.0)
            k += 1
    me.color_attributes.active_color = att
    if indice is not None:
        a = me.attributes.new("_INDEX", "FLOAT", "POINT")
        a.data.foreach_set("value", np.array(indice, np.float32))
    o = bpy.data.objects.new(nome, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def schermo(mat):
    """Vetro spento: scuro, con un riflesso di traverso e gli angoli in ombra."""
    nx, ny = 9, 7
    verts, facce, colori, uv = [], [], [], []
    for j in range(ny):
        for i in range(nx):
            u, v = i / (nx - 1), j / (ny - 1)
            bombe = 0.006 * (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2)
            verts.append(MASCHERA(-0.232 + 0.464 * u, 0.092 + 0.336 * v, -0.022 + bombe))
            riflesso = math.exp(-((u * 0.8 + v - 1.25) / 0.16) ** 2) + 0.45 * math.exp(-((u * 0.8 + v - 0.88) / 0.07) ** 2)
            bordo = max(abs(2 * u - 1), abs(2 * v - 1)) ** 4
            base = np.array((0.045, 0.075, 0.115)) * (1 - 0.55 * bordo) + np.array((0.02, 0.05, 0.08)) * v
            colori.append(tuple((base + np.array((0.075, 0.095, 0.115)) * riflesso).clip(0, 1)))
            uv.append((u, v))
    for j in range(ny - 1):
        for i in range(nx - 1):
            a = j * nx + i
            facce.append([a, a + 1, a + nx + 1, a + nx])
    return _maglia("schermo", verts, facce, colori, mat, uv=uv)


def tasti(centri, mat):
    """40 cupolette in un solo nodo: ognuna porta il suo numero nell'attributo `_INDEX`."""
    lati = 8
    giri = ((0.0132, 0.000, (0.085, 0.095, 0.115)), (0.0122, 0.0065, (0.200, 0.225, 0.270)),
            (0.0075, 0.0092, (0.300, 0.335, 0.390)))
    verts, facce, colori, indice = [], [], [], []
    u, v = V(1, 0, 0), COMANDI.s
    for k, c in enumerate(centri):
        n0 = len(verts)
        for r, h, col in giri:
            for i in range(lati):
                g = TAU * i / lati + TAU / 16
                verts.append(c + u * (r * math.cos(g)) + v * (r * math.sin(g)) + COMANDI.n * h)
                colori.append(col)
                indice.append(k)
        for giro in range(len(giri) - 1):
            for i in range(lati):
                j = (i + 1) % lati
                a, b = n0 + giro * lati, n0 + (giro + 1) * lati
                facce.append([a + i, a + j, b + j, b + i])
        facce.append([n0 + (len(giri) - 1) * lati + i for i in range(lati)])
        indice_cima = n0 + (len(giri) - 1) * lati
        colori[indice_cima + 2] = colori[indice_cima + 3] = (0.40, 0.44, 0.50)  # il colpo di luce
    return _maglia("tasti", verts, facce, colori, mat, indice=indice)


def _senza_luci(percorso):
    """Segna «mobile-luci» come materiale che non risente delle luci (KHR_materials_unlit)."""
    dati = open(percorso, "rb").read()
    n = struct.unpack("<I", dati[12:16])[0]
    j = json.loads(dati[20:20 + n])
    for m in j["materials"]:
        if m["name"] == "mobile-luci":
            m.setdefault("extensions", {})["KHR_materials_unlit"] = {}
    j.setdefault("extensionsUsed", [])
    if "KHR_materials_unlit" not in j["extensionsUsed"]:
        j["extensionsUsed"].append("KHR_materials_unlit")
    testo = json.dumps(j, separators=(",", ":")).encode()
    testo += b" " * (-len(testo) % 4)
    resto = dati[20 + n:]
    open(percorso, "wb").write(struct.pack("<4sII", b"glTF", 2, 20 + len(testo) + len(resto))
                               + struct.pack("<I4s", len(testo), b"JSON") + testo + resto)


def main():
    uscita = os.path.abspath(sys.argv[1])
    os.makedirs(uscita, exist_ok=True)
    SB.azzera()
    random.seed(1)
    M = Modello(NOME, Atlante())
    pittura, centri = costruisci_forme(M)
    M.A.apri()
    pittura()
    ao = SB.cuoci_ombre(M, distanza=0.07)
    col, orm, nor = M.A.componi(ao)
    p_col = SB._salva(col, NOME + "-col", 78)
    riduci = lambda a, lato: Image.fromarray((a.clip(0, 1) * 255 + 0.5).astype(np.uint8), "RGB").resize((lato, lato), Image.LANCZOS)
    p_orm = SB._salva(riduci(orm, 128), NOME + "-orm", 70)
    p_nor = SB._salva(riduci(nor, 256), NOME + "-nor", 80)
    corpo_mat, scarto = SB._materiali("mobile", p_col, p_orm, p_nor, p_col, 0.0)
    corpo_mat.name = "mobile-superficie"
    bpy.data.materials.remove(scarto)
    ombre = SB.ombre_vertice(M, raggi=32, portata=0.03)

    nodi = {"mobile": (("corpo", "minuti"), V(0, 0, 0)),
            "manopola": (("manopola",), COMANDI(-0.252, 0.100)),
            "tasto-grande": (("tasto-grande",), COMANDI(0.252, 0.100))}
    for nome, (parti, perno) in nodi.items():
        maglie = []
        for p in (q for q in M.parti if q.nome in parti):
            p.f = [(f, [(u / SB.LATO, 1 - v / SB.LATO) for u, v in uvs]) for f, uvs in p.f]
            vals = ombre[p]
            p.v = [q - perno for q in p.v]
            o = SB._oggetto_blender(p)
            o.data.materials.append(corpo_mat)
            att = o.data.color_attributes.new("Color", "BYTE_COLOR", "CORNER")
            for i, a in enumerate(vals):
                att.data[i].color = (a, a, a, 1.0)
            o.data.color_attributes.active_color = att
            maglie.append(o)
        bpy.ops.object.select_all(action="DESELECT")
        for m in maglie:
            m.select_set(True)
        bpy.context.view_layer.objects.active = maglie[0]
        if len(maglie) > 1:
            bpy.ops.object.join()
        o = maglie[0]
        o.name = nome
        o.data.name = nome + "-maglia"
        o.location = (perno.x, -perno.z, perno.y)

    mat = _luci()
    schermo(mat)
    tasti(centri, mat)
    for o in bpy.context.scene.collection.objects:
        if o.type == "MESH" and o.name in ("schermo", "tasti"):
            o.data.name = o.name + "-maglia"

    percorso = os.path.join(uscita, NOME + ".glb")
    bpy.ops.export_scene.gltf(filepath=percorso, export_format="GLB", export_yup=True, export_apply=False,
                              export_animations=False, export_extras=True, export_cameras=False, export_lights=False,
                              export_image_format="AUTO", export_vertex_color="ACTIVE", export_all_vertex_colors=False,
                              export_attributes=True)
    _senza_luci(percorso)
    tri = sum(len(p.vertices) - 2 for o in bpy.context.scene.collection.objects if o.type == "MESH" for p in o.data.polygons)
    print(f"RISULTATO {NOME} triangoli {tri} KB {math.ceil(os.path.getsize(percorso) / 1024)}", flush=True)


if __name__ == "__main__":
    main()
