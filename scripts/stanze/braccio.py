"""Il braccio robotico, pezzo per pezzo. Ogni pezzo nasce col suo perno nell'origine: spalla in alto, avambraccio lungo X."""
import math
import random

from mathutils import Matrix

from officina import P

ARANCIO, SCURO, ACCIAIO, NERO, LIME = "#e8820c", "#343a42", "#a9adb2", "#1d2024", "#8fdc14"
OMERO, AVAMBRACCIO, SPALLA = 0.95, 0.9, 1.05
MEZZO = math.pi / 2


def capsula(lungo, r0, r1, n=8, su=False):
    """Profilo stondato da (0, 0) a (lungo, 0), o in verticale con `su`."""
    punti = [(-r0 * math.sin(i / n * math.pi), r0 * math.cos(i / n * math.pi)) for i in range(n + 1)]
    punti += [(lungo + r1 * math.sin(i / n * math.pi), -r1 * math.cos(i / n * math.pi)) for i in range(n + 1)]
    return [(y, x) for x, y in punti][::-1] if su else punti


def perno(c, x, y, r, largo, viti=6):
    c.cilindro((x, y, 0), r, r, largo, SCURO, "metal", 32, r=0.008, rx=MEZZO)
    for s in (-1, 1):
        c.cilindro((x, y, s * (largo / 2 + 0.006)), r * 0.74, r * 0.74, 0.016, ACCIAIO, "metal", 28, r=0.003, rx=MEZZO)
        for i in range(viti):
            a = i / viti * math.tau
            c.cilindro((x + r * 0.55 * math.cos(a), y + r * 0.55 * math.sin(a), s * (largo / 2 + 0.017)), r * 0.09, r * 0.09, 0.012, NERO, "metal", 6, r=0, rx=MEZZO)


def base(c):
    c.cilindro((0, 0.03, 0), 0.44, 0.44, 0.06, SCURO, "metal", 40, r=0.008)
    for i in range(8):
        a = i / 8 * math.tau + 0.2
        c.cilindro((0.38 * math.cos(a), 0.07, 0.38 * math.sin(a)), 0.024, 0.024, 0.03, ACCIAIO, "metal", 6, r=0)
    c.cilindro((0, 0.24, 0), 0.34, 0.29, 0.36, SCURO, "paint", 40, r=0.01)
    c.scatola((-0.3, 0.2, 0), (0.18, 0.2, 0.24), NERO, r=0.014)


def torso(c):
    c.cilindro((0, 0.5 - SPALLA, 0), 0.32, 0.32, 0.13, ARANCIO, "paint", 40, r=0.014)
    c.scatola((-0.03, 0.68 - SPALLA, 0), (0.5, 0.3, 0.5), ARANCIO, r=0.07, giri=4)
    for s in (-1, 1):
        c.prisma(capsula(0.34, 0.2, 0.2, su=True), 0.075, ARANCIO, "paint", (0, -0.34, s * 0.19), r=0.012, ry=MEZZO)
    c.cilindro((-0.22, 0.86 - SPALLA, 0.0), 0.12, 0.12, 0.26, SCURO, "metal", 28, r=0.012)
    for i in range(4):
        c.cilindro((-0.22, 0.79 - SPALLA + i * 0.045, 0), 0.132, 0.132, 0.014, NERO, "metal", 28, r=0)
    perno(c, 0, 0, 0.165, 0.49)


def omero(c):
    c.prisma(capsula(OMERO, 0.175, 0.135, su=True), 0.25, ARANCIO, "paint", (0, 0, 0), r=0.022, ry=MEZZO)
    for s in (-1, 1):
        c.prisma(capsula(OMERO - 0.44, 0.075, 0.06, 6, su=True), 0.012, SCURO, "paint", (0, 0.23, s * 0.127), r=0.003, ry=MEZZO)
    c.tubo([(-0.16, 0.0, 0.05), (-0.22, 0.2, 0.05), (-0.2, 0.6, 0.05), (-0.24, 0.86, 0.05), (-0.16, 1.02, 0.05)], 0.022, NERO, "fabric", 10, curva=0.08)
    c.tubo([(-0.16, 0.0, -0.03), (-0.21, 0.2, -0.03), (-0.19, 0.6, -0.03), (-0.22, 0.84, -0.03), (-0.16, 1.0, -0.03)], 0.014, "#1f5fae", "fabric", 8, curva=0.08)
    for y in (0.28, 0.66):
        c.scatola((-0.17, y, 0.01), (0.09, 0.04, 0.15), SCURO, r=0.006)


def avambraccio(c):
    c.prisma(capsula(0.3, 0.19, 0.125), 0.33, ARANCIO, "paint", (0, 0, 0), r=0.022, ry=MEZZO)
    perno(c, 0, 0, 0.13, 0.36)
    c.cilindro((-0.2, 0.03, 0), 0.1, 0.1, 0.2, SCURO, "metal", 26, r=0.01, rz=MEZZO)
    c.cilindro((0.45, 0, 0), 0.115, 0.115, 0.05, SCURO, "metal", 30, r=0.006, rz=MEZZO)
    c.cilindro((0.61, 0, 0), 0.088, 0.075, 0.34, ARANCIO, "paint", 30, r=0.006, rz=-MEZZO)
    c.cilindro((0.79, 0, 0), 0.088, 0.088, 0.03, ACCIAIO, "metal", 30, r=0.004, rz=MEZZO)
    for s in (-1, 1):
        c.prisma(capsula(0.13, 0.05, 0.075, 6), 0.03, ARANCIO, "paint", (AVAMBRACCIO - 0.13, 0, s * 0.075), r=0.006, ry=MEZZO)
    c.tubo([(-0.1, 0.17, 0.05), (0.1, 0.25, 0.06), (0.4, 0.17, 0.05), (0.72, 0.14, 0.03), (0.86, 0.1, 0.03)], 0.018, NERO, "fabric", 10, curva=0.07)
    c.scatola((0.45, 0.14, 0.04), (0.04, 0.07, 0.07), SCURO, r=0.006)


def mano(c, aperta=0.0):
    """La pinza guarda in basso; stringe a 0,34 sotto il polso."""
    c.cilindro((0, 0, 0), 0.068, 0.068, 0.12, SCURO, "metal", 28, r=0.006, rx=MEZZO)
    c.cilindro((0, -0.075, 0), 0.055, 0.055, 0.08, ACCIAIO, "metal", 28, r=0.004)
    c.cilindro((0, -0.12, 0), 0.085, 0.085, 0.025, SCURO, "metal", 30, r=0.004)
    c.scatola((0, -0.165, 0), (0.24, 0.075, 0.13), ARANCIO, r=0.016, giri=2)
    c.scatola((0, -0.21, 0), (0.36, 0.022, 0.07), ACCIAIO, "metal", r=0.004)
    for s in (-1, 1):
        x = s * (0.152 + aperta)
        c.scatola((x, -0.235, 0), (0.05, 0.04, 0.1), SCURO, "metal", r=0.006)
        c.scatola((x + s * 0.008, -0.33, 0), (0.022, 0.2, 0.075), SCURO, "metal", r=0.006)
        c.scatola((x - s * 0.008, -0.375, 0), (0.012, 0.09, 0.08), LIME, "fabric", r=0.003)


GRASSO, VIVO, FONDO = "#17150f", "#8b9098", "#5a4632"


def _grasso(c, x, y, r, z):
    """Alone scuro intorno a un perno, sui due fianchi."""
    for s in (-1, 1):
        c.cilindro((x, y, s * z), r, r, 0.004, GRASSO, "fabric", 14, r=0, rx=MEZZO)


def _viti(c, punti, z):
    for s in (-1, 1):
        for x, y in punti:
            c.cilindro((x, y, s * (z + 0.004)), 0.011, 0.011, 0.008, ACCIAIO, "metal", 6, r=0, rx=MEZZO)


def _scrostate(c, punti, z, seme):
    """Vernice saltata: schegge piatte e storte, col metallo e il fondo che affiorano."""
    caso = random.Random(seme)
    for s in (-1, 1):
        for x, y in punti:
            for tinta, k, su in ((FONDO, 1.0, 0.0009), (VIVO, 0.55, 0.0016)):
                q = [(x + caso.uniform(0.5, 1.3) * 0.022 * k * dx, y + caso.uniform(0.4, 1.2) * 0.012 * k * dy, s * (z + su)) for dx, dy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                c.lastra(q if s > 0 else q[::-1], tinta, "metal")


def _fascetta(c, x, y, z, largo, profondo):
    c.scatola((x, y, z), (largo, 0.022, profondo), ACCIAIO, "metal", r=0)


def fino_torso(c):
    _grasso(c, 0, 0, 0.188, 0.229)
    _viti(c, ((-0.1, -0.31), (0.1, -0.31)), 0.228)
    _scrostate(c, ((0.15, -0.24), (-0.16, -0.1), (0.1, -0.335)), 0.2285, 3)


def fino_omero(c):
    _grasso(c, 0, OMERO, 0.118, 0.1255)
    _viti(c, ((0.1, 0.12), (-0.1, 0.12), (0.075, 0.8)), 0.125)
    _scrostate(c, ((0.135, 0.06), (-0.14, 0.16), (0.09, 0.86), (-0.1, 0.76)), 0.126, 5)
    # Targhetta dell'asse, con la scala dei gradi a ventaglio intorno alla spalla.
    for s in (-1, 1):
        c.scatola((0, 0.5, s * 0.1345), (0.09, 0.13, 0.003), "#e4e6e0", r=0)
        for i in range(4):
            c.scatola((-0.008 if i % 2 else 0.004, 0.46 + i * 0.027, s * 0.1366), (0.05 if i % 2 else 0.066, 0.008, 0.001), NERO, r=0)
        for i in range(9):
            a = math.radians(35 + i * 13.75)
            c.scatola((0.145 * math.cos(a), 0.145 * math.sin(a), s * 0.1262), (0.03 if i % 4 == 0 else 0.018, 0.005, 0.001), "#f2f4f5", r=0, rz=a)
    for y in (0.46, 0.86):
        _fascetta(c, -0.215, y, 0.012, 0.06, 0.13)


def fino_avambraccio(c):
    _grasso(c, 0, 0, 0.152, 0.1665)
    _viti(c, ((0.27, 0.075), (0.27, -0.075)), 0.165)
    _scrostate(c, ((0.15, 0.13), (0.2, -0.12), (0.31, 0.04)), 0.166, 7)
    for x, y, z in ((0.1, 0.25, 0.06), (0.72, 0.14, 0.03)):
        c.scatola((x, y, z), (0.022, 0.05, 0.05), ACCIAIO, "metal", r=0)


FINI = {"torso": fino_torso, "omero": fino_omero, "avambraccio": fino_avambraccio}


def monta(c, dove, scala, giro, spalla, gomito, aperta=0.0):
    """Tutto il braccio in posa. `spalla` e `gomito`: angoli dei due segmenti rispetto all'orizzontale."""
    piano = lambda a: Matrix.Rotation(-a, 4, "Y")
    terra = Matrix.Translation(P(*dove)) @ Matrix.Rotation(giro, 4, "Z") @ Matrix.Scale(scala, 4)
    alto = terra @ Matrix.Translation(P(0, SPALLA, 0))
    lungo = alto @ piano(spalla - MEZZO)
    piega = lungo @ Matrix.Translation(P(0, OMERO, 0)) @ piano(gomito - spalla + MEZZO)
    polso = piega @ Matrix.Translation(P(AVAMBRACCIO, 0, 0)) @ piano(-gomito)
    for pezzo, matrice in ((base, terra), (torso, alto), (omero, lungo), (avambraccio, piega), (lambda q: mano(q, aperta), polso)):
        segno = c.segna()
        pezzo(c)
        c.trasforma(segno, matrice)
