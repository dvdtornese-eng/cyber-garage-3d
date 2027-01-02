"""Indagini digitali (piano di sotto): archivio di notte. Modella, cuoce la luce, esporta.

python3 sotto_indagini.py -- <uscita> [conta|prova|bozza|finale]   (con il modulo bpy, oppure blender -b -P)

Coordinate della stanza: x est, z sud, h altezza, origine al centro del pavimento. Gli arredi stanno negli ingombri
della pianta; le scritte e le persone non stanno qui. Non usa arredi scaricati né foto.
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
LATO, CAMPIONI = {"conta": (0, 1), "prova": (0, 64), "bozza": (1024, 48), "finale": (1024, 512)}[MODO]
caso = random.Random(12)
bpy.ops.wm.read_factory_settings(use_empty=True)
cicli(CAMPIONI)

X, Z, ALTO = 4.5, 3.5, 5.05
PORTA, PORTA_ALTA = 2.2, 2.9
IMPOSTA, MONTA = 4.18, 0.85  # dove parte la volta e quanto sale

NOCE, NOCE_CHIARO, NOCE_SCURO = "#916141", "#ac7c56", "#6a4833"
PETROLIO, PETROLIO_SCURO = "#57838b", "#3a606a"
CARTA, CARTA_SCURA, CARTONE = "#e4dac4", "#c9bb9d", "#b09068"
OTTONE, FERRO, NERO, ARANCIO, LIME, ROSSO = "#c0a062", "#4a505a", "#282b30", "#fa9f0b", "#8fdc14", "#d8322a"
# Le lampade di contorno restano più basse del piano luminoso, che è la cosa più chiara.
CALDA, FREDDA, PIANO = "#b3926a", "#aab8cc", "#c9dbe6"

k = Cantiere("archivio")
luci = Cantiere("luci")
# Le stampe e le prove stanno in due mesh a sé: il gioco le nasconde e mette le sue. Sotto, il piano è pulito.
stampe, reperti = Cantiere("foto-tavolo"), Cantiere("foto-bacheca")
stanza = Stanza(k, luci, X, Z, ALTO, {"nord": [], "sud": [], "ovest": [], "est": [(0.0, PORTA, 0, PORTA_ALTA)]})
pezzo, LATI = stanza.pezzo, stanza.lati


# ------------------------------------------------------------------ mattoni
def maglia(c, punti, facce, tinta, tipo="paint", liscio=False, **come):
    """Pezzo libero: `punti` in metri della stanza, `facce` per indice, in senso antiorario viste da fuori."""
    bm = bmesh.new()
    v = [bm.verts.new(P(*p)) for p in punti]
    for f in facce:
        bm.faces.new([v[i] for i in f])
    c._unisci(bm, tinta, tipo, (0, 0, 0), liscio=liscio, **come)


def rilievo(angoli, fuori, tinta, tipo="wood", rientro=0.008, c=k, senza=None, **come):
    """Pannello bombato: quattro angoli sul piano (antiorario visto da davanti) portati avanti di `fuori` e ristretti."""
    a = [Vector(p) for p in angoli]
    centro = sum(a, Vector()) / 4
    avanti = []
    for p in a:
        d = p - centro
        stretto = Vector([q - math.copysign(min(abs(q), rientro), q) for q in d])
        avanti.append(centro + stretto + Vector(fuori))
    lati = {"sotto": (0, 1, 5, 4), "sopra": (2, 3, 7, 6)}
    facce = [(4, 5, 6, 7), (1, 2, 6, 5), (3, 0, 4, 7), *(v for n, v in lati.items() if n != senza)]
    usati = sorted({i for f in facce for i in f})
    tutti = [*a, *avanti]
    maglia(c, [tutti[i] for i in usati], [tuple(usati.index(i) for i in f) for f in facce], tinta, tipo, **come)


def steso(x, y, z, w, d, tinta, giro=0.0, c=k, tipo="paint", **come):
    """Foglio in piano, visto dall'alto."""
    co, si = math.cos(giro), math.sin(giro)
    q = [(x + px * co + pz * si, y, z - px * si + pz * co) for px, pz in ((-w / 2, d / 2), (w / 2, d / 2), (w / 2, -d / 2), (-w / 2, -d / 2))]
    maglia(c, q, [(0, 1, 2, 3)], tinta, tipo, **come)


def appeso(lato, u, y, d, w, h, tinta, giro=0.0, c=k, tipo="paint", **come):
    """Foglio su una parete, a `d` metri dal muro."""
    t = LATI[lato][0]
    co, si = math.cos(giro), math.sin(giro)
    q = [t(u + px * co - py * si, y + px * si + py * co, d) for px, py in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))]
    maglia(c, q, [(0, 1, 2, 3)], tinta, tipo, **come)


def arco(z):
    """Quota della volta alla profondità `z`."""
    raggio = (Z * Z + MONTA * MONTA) / (2 * MONTA)
    return IMPOSTA + MONTA - raggio + math.sqrt(raggio * raggio - z * z)


ARCO = [(-Z + 2 * Z * i / 16, arco(-Z + 2 * Z * i / 16)) for i in range(17)]

# ------------------------------------------------------------------ pavimento: noce a spina di pesce
k.lastra([(-X, -0.002, Z), (X, -0.002, Z), (X, -0.002, -Z), (-X, -0.002, -Z)], "#3b2a1f", "wood", peso=0.25)


def taglia(poli, asse, limite, segno):
    """Taglia un poligono (x, z) a un bordo diritto."""
    fuori = []
    for i, p in enumerate(poli):
        q = poli[(i + 1) % len(poli)]
        dp, dq = segno * (limite - p[asse]), segno * (limite - q[asse])
        if dp >= 0:
            fuori.append(p)
        if dp * dq < 0:
            t = dp / (dp - dq)
            fuori.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return fuori


def spina(largo=0.17, volte=4):
    """Listelli lunghi `volte` larghezze, messi a scaletta e ruotati di 45 gradi."""
    lungo = largo * volte
    bordo_x, bordo_z = X - 0.34, Z - 0.34
    r = math.sqrt(0.5)
    toni = ("#8a5f41", "#7b5238", "#96694a", "#815840")
    n = int(9 / largo)
    for i in range(-n, n):
        for j in range(-n // (2 * volte) - 2, n // (2 * volte) + 3):
            for orizzontale in (True, False):
                if orizzontale:
                    u0, v0, du, dv = (i + 2 * volte * j) * largo, i * largo, lungo, largo
                else:
                    u0, v0, du, dv = (i + volte + 2 * volte * j) * largo, (i - volte + 1) * largo, largo, lungo
                poli = [((u - v) * r, (u + v) * r) for u, v in ((u0, v0), (u0 + du, v0), (u0 + du, v0 + dv), (u0, v0 + dv))]
                if all(p[0] < -bordo_x for p in poli) or all(p[0] > bordo_x for p in poli):
                    continue
                if all(p[1] < -bordo_z for p in poli) or all(p[1] > bordo_z for p in poli):
                    continue
                for asse, limite, segno in ((0, bordo_x, 1), (0, -bordo_x, -1), (1, bordo_z, 1), (1, -bordo_z, -1)):
                    poli = taglia(poli, asse, limite, segno)
                    if len(poli) < 3:
                        break
                if len(poli) < 3:
                    continue
                area = abs(sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(poli, poli[1:] + poli[:1]))) / 2
                if area < 0.012:
                    continue
                punti = [(x, 0.0005, z) for x, z in poli][::-1]
                giro = sum(p[0] * q[2] - q[0] * p[2] for p, q in zip(punti, punti[1:] + punti[:1]))
                if giro > 0:
                    punti.reverse()
                maglia(k, punti, [tuple(range(len(punti)))], toni[(i * 3 + j * 5 + orizzontale) % 4], "wood", peso=0.75)


spina()
# Fascia di bordo con il filetto d'ottone.
for lato, (t, meta) in LATI.items():
    fondo = Z if lato in ("nord", "sud") else X
    for d, largo, tinta, h in ((0.15, 0.3, NOCE_SCURO, 0.001), (0.32, 0.018, OTTONE, 0.002)):
        a, b = -meta + d, meta - d
        pezzo(lato, (a + b) / 2, h, d, (b - a, 0.002, largo), tinta, "wood" if largo > 0.1 else "metal", r=0, peso=0.5)
# Tappeto petrolio sotto il tavolo e passatoia dalla porta.
for cx, cz, w, d in ((-0.6, 0.2, 3.5, 2.5), (2.98, 0.0, 3.04, 1.35)):
    alto = 0.012 if w > d * 1.5 and cx > 0 else 0.016
    k.scatola((cx, alto / 2, cz), (w, alto, d), "#2d5661", "fabric", r=0.004, peso=1.0)
    for s in (-1, 1):
        steso(cx, alto + 0.001, cz + s * (d / 2 - 0.12), w - 0.24, 0.035, CARTA_SCURA, peso=0.4, tipo="fabric")
        steso(cx + s * (w / 2 - 0.12), alto + 0.001, cz, 0.035, d - 0.24, CARTA_SCURA, peso=0.4, tipo="fabric")

# ------------------------------------------------------------------ pareti, zoccolatura, cornice
PARTI = {"nord": [(-X, X)], "ovest": [(-Z, Z)], "est": [(-Z, -PORTA / 2), (PORTA / 2, Z)], "sud": [(-X, -1.5), (4.3, X)]}
for lato, parti in PARTI.items():
    t = LATI[lato][0]
    for a, b in parti:
        k.lastra([t(a, 0), t(b, 0), t(b, 1.12), t(a, 1.12)], NOCE_SCURO, "wood", peso=0.6)
        k.lastra([t(a, 1.12), t(b, 1.12), t(b, IMPOSTA), t(a, IMPOSTA)], PETROLIO, "plaster", peso=0.85)
        pezzo(lato, (a + b) / 2, 0.08, 0.018, (b - a, 0.16, 0.036), NOCE_SCURO, "wood", r=0.006)
        pezzo(lato, (a + b) / 2, 1.14, 0.028, (b - a, 0.05, 0.056), NOCE_CHIARO, "wood", r=0.01)
        quanti = max(1, round((b - a) / 0.75))
        passo = (b - a) / quanti
        for i in range(quanti):
            u0, u1 = a + i * passo + 0.07, a + (i + 1) * passo - 0.07
            if u1 - u0 > 0.15:
                fuori = Vector(t(0, 0, 0.022)) - Vector(t(0, 0, 0))
                rilievo([t(u0, 0.24, 0.002), t(u1, 0.24, 0.002), t(u1, 1.03, 0.002), t(u0, 1.03, 0.002)], fuori, NOCE, rientro=0.025, peso=0.9)
# Sopra la porta e sopra i cassetti.
t = LATI["est"][0]
k.lastra([t(-PORTA / 2, PORTA_ALTA), t(PORTA / 2, PORTA_ALTA), t(PORTA / 2, IMPOSTA), t(-PORTA / 2, IMPOSTA)], PETROLIO, "plaster", peso=0.85)
# Cornice a tre gradini tutto attorno, con la gola di luce verso la volta sui lati lunghi.
for lato, (t, meta) in LATI.items():
    for y, h, s, tinta in ((IMPOSTA - 0.13, 0.08, 0.05, NOCE), (IMPOSTA - 0.06, 0.06, 0.1, NOCE_CHIARO), (IMPOSTA, 0.05, 0.17, NOCE)):
        if lato == "sud" and s < 0.15:
            continue
        a, b = -meta, meta
        pezzo(lato, (a + b) / 2, y, s / 2, (b - a, h, s), tinta, "wood", r=0.008, peso=0.6)
    if lato in ("nord", "sud"):
        pezzo(lato, 0, IMPOSTA + 0.032, 0.085, (2 * meta - 0.3, 0.008, 0.03), "#b58a58", dove=luci, r=0)
# Lesene sotto gli archi.
# Sul lato sud (u = -x) solo dove non c'è il mobile dei cassetti.
for lato, dove_u in (("nord", (-4.41, -1.5, 1.5, 4.41)), ("sud", (-4.41, -1.6, 4.41))):
    for u in dove_u:
        pezzo(lato, u, (IMPOSTA - 0.16) / 2, 0.035, (0.17, IMPOSTA - 0.16, 0.07), NOCE, "wood", r=0.012, peso=0.9)
        pezzo(lato, u, IMPOSTA - 0.22, 0.055, (0.24, 0.07, 0.11), OTTONE, r=0.012)
        pezzo(lato, u, 0.13, 0.05, (0.22, 0.26, 0.1), NOCE_SCURO, "wood", r=0.012)

# ------------------------------------------------------------------ volta a botte con gli archi di noce
bm = bmesh.new()
giri = [[bm.verts.new(P(x, y, z)) for x in (-X, -1.5, 1.5, X)] for z, y in ARCO]
for a, b in zip(giri, giri[1:]):
    for i in range(3):
        bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
k._unisci(bm, "#c4b79e", "plaster", (0, 0, 0), peso=0.55)
for x in (-4.43, -1.5, 1.5, 4.43):
    punti = []
    for z, y in ARCO:
        z2 = max(-Z + 0.02, min(Z - 0.02, z))
        punti += [(x - 0.08, y + 0.01, z2), (x - 0.08, y - 0.13, z2), (x + 0.08, y - 0.13, z2), (x + 0.08, y + 0.01, z2)]
    facce = []
    for i in range(16):
        a, b = i * 4, i * 4 + 4
        facce += [(a + 1, a + 2, b + 2, b + 1), (a, a + 1, b + 1, b), (a + 2, a + 3, b + 3, b + 2)]
    maglia(k, punti, facce, NOCE, "wood", peso=0.6)
# Lunette delle due testate.
for x, verso in ((-X, 1), (X, -1)):
    giro = [(x, y, z) for z, y in ARCO]
    base = [(x, IMPOSTA, Z), (x, IMPOSTA, -Z)] if verso > 0 else [(x, IMPOSTA, -Z), (x, IMPOSTA, Z)]
    sopra = giro[1:-1] if verso > 0 else giro[1:-1][::-1]
    punti = base + sopra
    maglia(k, punti, [tuple(range(len(punti)))], PETROLIO, "plaster", peso=0.6)
# Rosone d'aerazione nella lunetta di ovest.
k.cilindro((-X + 0.02, 4.6, 0), 0.3, 0.3, 0.04, OTTONE, "metal", 24, r=0, rz=math.pi / 2)
k.cilindro((-X + 0.04, 4.6, 0), 0.25, 0.25, 0.02, NERO, "metal", 24, r=0, rz=math.pi / 2)
for i in range(-3, 4):
    k.scatola((-X + 0.06, 4.6, i * 0.065), (0.012, 2 * math.sqrt(0.25**2 - (i * 0.065) ** 2) - 0.02, 0.016), OTTONE, "metal", r=0)

# ------------------------------------------------------------------ porta
t = LATI["est"][0]
for s in (-1, 1):
    pezzo("est", s * (PORTA / 2 + 0.07), PORTA_ALTA / 2, -0.1, (0.18, PORTA_ALTA, 0.4), NOCE, "wood", r=0.014)
    pezzo("est", s * (PORTA / 2 + 0.07), 0.16, 0.12, (0.22, 0.32, 0.05), OTTONE, r=0.012)
    for d in (0.104, -0.304):
        pezzo("est", s * (PORTA / 2 + 0.07), PORTA_ALTA / 2 + 0.1, d, (0.03, PORTA_ALTA - 0.5, 0.008), FREDDA, dove=luci, r=0)
pezzo("est", 0, PORTA_ALTA + 0.11, -0.1, (PORTA + 0.4, 0.22, 0.42), NOCE, "wood", r=0.014)
pezzo("est", 0, PORTA_ALTA + 0.25, 0.04, (PORTA + 0.52, 0.06, 0.18), NOCE_CHIARO, "wood", r=0.012)
pezzo("est", 0, PORTA_ALTA - 0.006, -0.1, (PORTA - 0.2, 0.01, 0.06), FREDDA, dove=luci, r=0)
pezzo("est", 0, 0.005, -0.1, (PORTA, 0.008, 0.42), OTTONE, r=0)
# Tre orologi, tre ore diverse.
for u, ora, minuti in ((-0.72, 5, 10), (0.0, 6, 12), (0.72, 5, 55)):
    y, x = 3.62, X - 0.04
    k.cilindro((x, y, u), 0.23, 0.23, 0.07, OTTONE, "metal", 18, r=0.012, rz=math.pi / 2)
    k.cilindro((x - 0.038, y, u), 0.195, 0.195, 0.008, CARTA, "paint", 18, r=0, rz=math.pi / 2)
    for i in range(4):
        a = i / 4 * math.tau
        k.scatola((x - 0.044, y + 0.165 * math.cos(a), u + 0.165 * math.sin(a)), (0.004, 0.024, 0.008), NERO, r=0, rx=a)
    for a, lungo, largo, fuori in (((ora + minuti / 60) / 12 * math.tau, 0.1, 0.018, 0.047), (minuti / 60 * math.tau, 0.15, 0.01, 0.051)):
        k.scatola((x - fuori, y + lungo / 2 * math.cos(a), u + lungo / 2 * math.sin(a)), (0.004, lungo, largo), NERO, r=0, rx=a)
    pezzo("est", u, y - 0.33, 0.014, (0.18, 0.06, 0.02), OTTONE, r=0.004)

# ------------------------------------------------------------------ parete dei cassetti (sud)
CX0, CX1 = -4.3, 1.5
CM, LARGA = (CX0 + CX1) / 2, CX1 - CX0
FRONTE = 3.0  # z del mobile; i frontali sporgono verso la stanza
k.scatola((CM, 2.04, (FRONTE + Z) / 2), (LARGA, 4.08, Z - FRONTE), NOCE_SCURO, "wood", r=0.006, peso=0.7)
k.scatola((CM, 0.07, FRONTE - 0.012), (LARGA, 0.14, 0.03), NERO, "paint", r=0.004)


def frontale(x0, x1, y0, y1, tinta):
    base = FRONTE - 0.002
    # Chi guarda dall'alto non vede il fianco di sotto dei cassetti bassi, né quello di sopra dei più alti.
    senza = "sotto" if y1 < 1.6 else "sopra" if y0 > 2.4 else None
    rilievo([(x1, y0, base), (x0, y0, base), (x0, y1, base), (x1, y1, base)], (0, 0, -0.028), tinta, rientro=0.009, senza=senza, peso=1.0)
    xm, h = (x0 + x1) / 2, y1 - y0
    appeso("sud", -xm, y0 + h * 0.64, Z - FRONTE + 0.032, min(0.11, x1 - x0 - 0.08), 0.052, CARTA, peso=1.2)
    # Maniglia a conchiglia: bastano il davanti e il sopra.
    a, b, su, giu, avanti = xm - 0.04, xm + 0.04, y0 + h * 0.32, y0 + h * 0.22, FRONTE - 0.05
    maglia(k, [(b, giu, avanti), (a, giu, avanti), (a, su, avanti), (b, su, avanti), (a, su, FRONTE - 0.03), (b, su, FRONTE - 0.03)],
           [(0, 1, 2, 3), (3, 2, 4, 5)], OTTONE, "metal")


TONI = (NOCE, NOCE, NOCE_CHIARO, "#8e5f41", "#9c6d4a")
MODULI, MONTANTE, RIGHE, passo_y = 5, 0.05, 10, 0.225
passo_x = (LARGA - (MODULI + 1) * MONTANTE) / (MODULI * 4)
sinistra = lambda c: CX0 + MONTANTE * (c // 4 + 1) + c * passo_x
APERTO = (13, 4)
for c in range(MODULI * 4):
    for r in range(RIGHE):
        x0, y0 = sinistra(c), 0.17 + r * passo_y
        if (c, r) != APERTO:
            frontale(x0 + 0.008, x0 + passo_x - 0.008, y0 + 0.007, y0 + passo_y - 0.007, caso.choice(TONI))
# Il cassetto rimasto aperto, con le schede dentro.
x0, y0 = sinistra(APERTO[0]), 0.17 + APERTO[1] * passo_y
xm = x0 + passo_x / 2
appeso("sud", -xm, y0 + passo_y / 2, Z - FRONTE + 0.003, passo_x - 0.02, passo_y - 0.02, NERO)
for s_ in (-1, 1):
    k.scatola((xm + s_ * (passo_x / 2 - 0.02), y0 + 0.07, 2.955), (0.012, 0.11, 0.09), NOCE_CHIARO, "wood", r=0)
k.scatola((xm, y0 + 0.02, 2.955), (passo_x - 0.03, 0.012, 0.09), NOCE_CHIARO, "wood", r=0)
k.scatola((xm, y0 + passo_y / 2 - 0.01, 2.91), (passo_x - 0.014, passo_y - 0.03, 0.022), NOCE_CHIARO, "wood", r=0.006)
k.scatola((xm, y0 + passo_y * 0.34, 2.894), (0.08, 0.022, 0.012), OTTONE, "metal", r=0)
for i in range(6):
    k.scatola((xm + caso.uniform(-0.006, 0.006), y0 + 0.13 + (i == 3) * 0.05, 2.93 + i * 0.012), (passo_x - 0.07, 0.11, 0.003), (CARTA, CARTA_SCURA)[i % 2], r=0)
# Mensola d'ottone con la luce nascosta, binario della scala e sportelli in alto.
k.scatola((CM, 2.445, FRONTE - 0.03), (LARGA, 0.035, 0.07), NOCE_CHIARO, "wood", r=0.008)
luci.scatola((CM, 2.422, FRONTE - 0.035), (LARGA - 0.2, 0.008, 0.02), CALDA, r=0)
luce((CM, 2.4, FRONTE - 0.14), (LARGA - 0.2, 0.05), 8.7, "#ffd9a8", (0, -1, 0.22))
k.tubo([(CX0, 2.62, 2.92), (CX1, 2.62, 2.92)], 0.016, OTTONE, "metal", 6)
for x in (CX0 + 0.1, -2.35, -0.45, CX1 - 0.1):
    k.scatola((x, 2.62, 2.96), (0.03, 0.03, 0.08), OTTONE, "metal", r=0)
largo_m = 4 * passo_x
for c in range(MODULI * 2):
    for r in range(4):
        x0 = CX0 + MONTANTE + (c // 2) * (largo_m + MONTANTE) + (c % 2) * largo_m / 2
        y0 = 2.49 + r * 0.39
        frontale(x0 + 0.014, x0 + largo_m / 2 - 0.014, y0 + 0.014, y0 + 0.376, caso.choice(TONI))
for i in range(MODULI + 1):
    k.scatola((CX0 + MONTANTE / 2 + i * (largo_m + MONTANTE), 2.07, FRONTE - 0.008), (MONTANTE - 0.004, 3.98, 0.02), NOCE, "wood", r=0.004, peso=0.7)
# Scala da biblioteca appesa al binario.
for s in (-1, 1):
    k.tubo([(0.55 + s * 0.2, 0.06, 2.92), (0.55 + s * 0.2, 2.72, 2.92)], 0.018, NOCE_CHIARO, "wood", 6)
    k.cilindro((0.55 + s * 0.2, 0.04, 2.92), 0.04, 0.04, 0.03, NERO, "metal", 10, r=0, rx=math.pi / 2)
for i in range(9):
    k.scatola((0.55, 0.3 + i * 0.27, 2.92), (0.4, 0.026, 0.035), NOCE_CHIARO, "wood", r=0)
# Due lampade a braccio dalla cornice, che lavano i cassetti.
for x in (-2.9, -0.2):
    for s in (-1, 1):
        k.tubo([(x + s * 0.4, IMPOSTA - 0.1, 2.97), (x + s * 0.4, IMPOSTA - 0.06, 2.72), (x + s * 0.4, IMPOSTA - 0.13, 2.64)], 0.01, OTTONE, "metal", 5)
    k.scatola((x, IMPOSTA - 0.16, 2.63), (1.2, 0.07, 0.09), OTTONE, "metal", r=0.016)
    luci.scatola((x, IMPOSTA - 0.2, 2.63), (1.14, 0.01, 0.05), CALDA, r=0)
    luce((x, IMPOSTA - 0.22, 2.55), (1.14, 0.08), 12, "#ffd9a8", (0, -1, 0.35))

# ------------------------------------------------------------------ tavolo luminoso (il pezzo forte)
TX, TZ, TH = -0.6, 0.2, 0.9
for sx in (-1, 1):
    for sz in (-1, 1):
        x, z = TX + sx * 0.99, TZ + sz * 0.49
        k.scatola((x, 0.4, z), (0.11, 0.8, 0.11), NOCE, "wood", r=0.018, peso=1.6)
        k.scatola((x, 0.045, z), (0.13, 0.09, 0.13), OTTONE, "metal", r=0.012)
        k.scatola((TX + sx * 1.07, TH + 0.004, TZ + sz * 0.57), (0.07, 0.05, 0.07), OTTONE, "metal", r=0.006)
# Il cassone della luce: fondo, quattro sponde e il piano opalino.
k.scatola((TX, 0.765, TZ), (2.12, 0.09, 1.12), NOCE_SCURO, "wood", r=0.012, peso=1.4)
for s in (-1, 1):
    k.scatola((TX, 0.855, TZ + s * 0.55), (2.2, 0.11, 0.1), NOCE_CHIARO, "wood", r=0.016, peso=2)
    k.scatola((TX + s * 1.05, 0.855, TZ), (0.1, 0.11, 1.0), NOCE_CHIARO, "wood", r=0.016, peso=2)
    for x in (-0.62, 0.0, 0.62):
        k.scatola((TX + x, 0.855, TZ + s * 0.602), (0.16, 0.022, 0.012), OTTONE, "metal", r=0.003)
luci.scatola((TX, 0.871, TZ), (2.0, 0.018, 1.0), "#62747f", r=0)
steso(TX, 0.8815, TZ, 1.86, 0.86, PIANO, c=luci)
PT = 0.8835
for sx in (-1, 1):
    k.scatola((TX + sx * 0.99, 0.24, TZ), (0.06, 0.05, 0.9), NOCE, "wood", r=0.006)
k.scatola((TX, 0.27, TZ), (1.94, 0.03, 0.72), NOCE, "wood", r=0.006, peso=1.4)
# Rotoli di carte e scatole sul ripiano basso.
for i in range(5):
    k.cilindro((TX - 0.35, 0.33 + (i > 2) * 0.08, TZ - 0.22 + (i % 3) * 0.13 + (i > 2) * 0.06), 0.045, 0.045, 0.85, (CARTA, CARTA_SCURA)[i % 2], "paint", 10, r=0, rz=math.pi / 2, ry=caso.uniform(-0.05, 0.05))
for x, tinta in ((0.45, CARTONE), (0.78, PETROLIO_SCURO)):
    k.scatola((TX + x, 0.4, TZ), (0.28, 0.23, 0.5), tinta, "fabric", r=0.012)
    appeso("sud", -TX - x, 0.4, Z - TZ + 0.253, 0.12, 0.06, CARTA)


def foto(x, z, giro, scena, w=0.24, d=0.18):
    """Stampa sul piano luminoso: bordo bianco e dentro poche macchie che si leggono come una stanza."""
    muro, suolo, cosa = scena
    giro += math.pi  # si leggono da nord
    s = w / 0.21
    co, si = math.cos(giro), math.sin(giro)
    q = lambda px, pz: (x + px * co + pz * si, z - px * si + pz * co)
    y = PT + caso.uniform(0.0015, 0.003)
    steso(x, y, z, w, d, CARTA, giro, stampe)
    for (px, pz, ww, dd, tinta, su) in (
        (0, -0.018, w - 0.024, d * 0.5, muro, 0.0012), (0, d * 0.25 - 0.009, w - 0.024, d * 0.26, suolo, 0.0012),
        (-w * 0.16, 0.008, 0.038 * s, 0.056 * s, cosa, 0.0024), (w * 0.2, -0.012, 0.05 * s, 0.03 * s, "#3b3430", 0.0024), (w * 0.2, 0.022, 0.012 * s, 0.05 * s, "#3b3430", 0.0024),
    ):
        a, b = q(px, pz)
        steso(a, y + su, b, ww, dd, tinta, giro, stampe)


SCENE = (("#6f8f98", "#8a6a4c", "#c9573d"), ("#a89a7c", "#5c4636", "#3f6a78"), ("#55737f", "#9a8468", "#d9a23c"), ("#8c7f70", "#6a5240", "#e6e0d0"))
for i, (x, z, giro) in enumerate((
    (-1.38, -0.04, 0.12), (-1.1, 0.14, -0.18), (-0.84, -0.12, 0.05), (-0.52, 0.06, 0.24), (-0.22, -0.1, -0.1), (0.08, 0.1, 0.16),
    (0.28, -0.14, -0.3), (-1.32, 0.4, -0.08), (-0.76, 0.34, 0.4), (-0.3, 0.38, -0.22), (0.24, 0.38, 0.06),
)):
    foto(x, z, giro, SCENE[i % 4])
# Quattro già in fila sulla guida di legno.
k.scatola((TX, TH + 0.022, TZ - 0.545), (1.5, 0.016, 0.07), NOCE, "wood", r=0.005, peso=1.6)
for i in range(4):
    x = TX - 0.52 + i * 0.27
    stampe.scatola((x, TH + 0.033, TZ - 0.545), (0.22, 0.006, 0.1), CARTA, r=0)
    steso(x, TH + 0.037, TZ - 0.538, 0.196, 0.062, SCENE[i % 4][0], c=stampe)
    steso(x + 0.03, TH + 0.038, TZ - 0.544, 0.032, 0.04, SCENE[i % 4][2], c=stampe)
# Strisce di carta con le righe scritte.
for x, z, giro, w in ((-1.18, -0.3, 0.06, 0.38), (-0.36, -0.31, -0.08, 0.42), (-0.9, 0.57 - 0.07, 0.03, 0.3), (0.1, 0.22, 1.45, 0.3), (-0.62, 0.2, -0.5, 0.26)):
    y = PT + 0.007
    steso(x, y, z, w, 0.052, CARTA, giro, stampe)
    co, si = math.cos(giro), math.sin(giro)
    for a, lungo in ((-w * 0.22, w * 0.42), (w * 0.22, w * 0.3)):
        steso(x + a * co, y + 0.0015, z - a * si, lungo, 0.008, "#4a4238", giro, stampe)
# Campanello, lente, matita e la tazza di Elio sulle sponde.
k.cilindro((TX + 0.95, TH + 0.022, TZ + 0.55), 0.05, 0.05, 0.016, NOCE_SCURO, "wood", 14, r=0)
k.tornio((TX + 0.95, TH + 0.03, TZ + 0.55), [(0.046, 0), (0.044, 0.018), (0.033, 0.035), (0.01, 0.044)], OTTONE, "metal", 14)
k.cilindro((TX + 0.95, TH + 0.082, TZ + 0.55), 0.01, 0.01, 0.02, OTTONE, "metal", 8, r=0)
k.tubo([(TX - 1.05 + 0.042 * math.cos(q / 10 * math.tau), TH + 0.02, TZ + 0.16 + 0.042 * math.sin(q / 10 * math.tau)) for q in range(11)], 0.007, OTTONE, "metal", 5)
k.cilindro((TX - 1.05, TH + 0.022, TZ + 0.27), 0.011, 0.013, 0.12, NERO, "paint", 7, r=0, rx=math.pi / 2)
k.cilindro((TX - 1.045, TH + 0.06, TZ - 0.3), 0.042, 0.037, 0.1, "#a5533a", "paint", 14, r=0.004)
k.cilindro((TX - 1.045, TH + 0.108, TZ - 0.3), 0.034, 0.034, 0.006, "#3a2216", "paint", 14, r=0)
k.tubo([(TX - 1.085, TH + 0.085, TZ - 0.3), (TX - 1.115, TH + 0.08, TZ - 0.3), (TX - 1.115, TH + 0.045, TZ - 0.3), (TX - 1.08, TH + 0.035, TZ - 0.3)], 0.007, "#a5533a", lati=5, curva=0.015)
k.tubo([(TX + 0.35, TH + 0.018, TZ + 0.545), (TX + 0.52, TH + 0.018, TZ + 0.555)], 0.005, "#e3b413", lati=5)
# Due fogli caduti.
for x, z, giro in ((0.95, 0.95, 0.5), (0.72, 1.18, -0.3)):
    steso(x, 0.02, z, 0.21, 0.297, CARTA, giro)
    for i in range(4):
        steso(x - math.sin(giro) * (i * 0.045 - 0.07), 0.022, z - math.cos(giro) * (i * 0.045 - 0.07), 0.15, 0.007, "#5a5248", giro)

# ------------------------------------------------------------------ bacheca delle prove (ovest)
BY, BH, BW = 1.95, 1.6, 3.9
pezzo("ovest", 0, BY, 0.09, (BW, BH, 0.03), "#b48a60", "fabric", r=0, peso=1.4)
for s in (-1, 1):
    pezzo("ovest", 0, BY + s * (BH / 2 + 0.035), 0.11, (BW + 0.14, 0.08, 0.08), NOCE, "wood", r=0.016, peso=1.2)
    pezzo("ovest", s * (BW / 2 + 0.035), BY, 0.11, (0.08, BH - 0.01, 0.08), NOCE, "wood", r=0.016, peso=1.2)
pezzo("ovest", 0, BY - BH / 2 - 0.12, 0.11, (BW - 0.3, 0.025, 0.08), NOCE_CHIARO, "wood", r=0.008)
D = 0.108
puntine = []


def prova(u, y, w, h, tipo, giro):
    co, si = math.cos(giro), math.sin(giro)
    su = lambda px, py: (u + px * co - py * si, y + px * si + py * co)
    strato = D + caso.uniform(0.0, 0.004)
    if tipo == "foto":
        appeso("ovest", u, y, strato, w, h, CARTA, giro, reperti)
        for px, py, ww, hh, tinta, d in (
            (0, h * 0.14, w - 0.03, h * 0.46, caso.choice(("#6f8f98", "#a89a7c", "#55737f")), 0.002),
            (0, -h * 0.2, w - 0.03, h * 0.22, "#75563e", 0.002), (-w * 0.15, -h * 0.06, w * 0.16, h * 0.34, caso.choice(("#c9573d", "#d9a23c", "#35505c")), 0.004),
        ):
            a, b = su(px, py)
            appeso("ovest", a, b, strato + d, ww, hh, tinta, giro, reperti)
    else:
        appeso("ovest", u, y, strato, w, h, {"nota": CARTA, "gialla": "#e6cd7c", "blu": "#9fc0cc"}[tipo], giro, reperti)
        for i in range(3):
            a, b = su(-w * 0.06 * (i % 2), h * (0.2 - i * 0.2))
            appeso("ovest", a, b, strato + 0.002, w * (0.72 - 0.12 * (i % 2)), 0.014, "#4a4238", giro, reperti)
    a, b = su(0, h / 2 - 0.025)
    puntine.append((a, b))
    reperti.cilindro(LATI["ovest"][0](a, b, strato + 0.014), 0.014, 0.01, 0.022, ROSSO if len(puntine) % 3 else OTTONE, "paint", 7, r=0, rz=math.pi / 2)


for u, y, w, h, tipo, giro in (
    (-1.68, 2.42, 0.34, 0.25, "foto", 0.06), (-1.66, 1.98, 0.2, 0.2, "gialla", -0.1), (-1.58, 1.52, 0.32, 0.23, "foto", -0.05),
    (-1.15, 2.2, 0.24, 0.3, "nota", -0.03), (-1.08, 1.62, 0.2, 0.14, "blu", 0.12), (-0.68, 2.44, 0.3, 0.22, "foto", -0.08),
    (-0.6, 1.9, 0.33, 0.25, "foto", 0.04), (-0.72, 1.4, 0.24, 0.17, "nota", 0.07), (0.68, 2.38, 0.22, 0.28, "nota", 0.05),
    (0.6, 1.5, 0.34, 0.24, "foto", -0.07), (1.08, 1.96, 0.32, 0.24, "foto", 0.1), (1.16, 2.45, 0.2, 0.18, "gialla", -0.06),
    (1.62, 2.28, 0.3, 0.22, "foto", -0.04), (1.6, 1.78, 0.22, 0.3, "nota", 0.08), (1.55, 1.34, 0.22, 0.14, "blu", -0.12),
):
    prova(u, y, w, h, tipo, giro)
# Al centro la piantina del Garage.
appeso("ovest", 0, 1.96, D, 0.78, 0.62, CARTA_SCURA, c=reperti, tipo="fabric")
for px, py, ww, hh in ((-0.2, 0.14, 0.26, 0.22), (0.12, 0.14, 0.3, 0.22), (-0.2, -0.13, 0.26, 0.24), (0.17, -0.1, 0.2, 0.3), (-0.02, -0.17, 0.1, 0.12)):
    for sx, sy, a, b in ((0, 1, ww, 0.012), (0, -1, ww, 0.012), (1, 0, 0.012, hh), (-1, 0, 0.012, hh)):
        appeso("ovest", px + sx * ww / 2, 1.96 + py + sy * hh / 2, D + 0.003, a, b, "#35505c", c=reperti)
# Il filo arancione che lega le prove, e uno che non arriva da nessuna parte.
for giro_filo in ((1, 4, 6, 8), (13, 11, 10, 9), (6, 3, 0)):
    reperti.tubo([LATI["ovest"][0](*puntine[i], D + 0.028) for i in giro_filo], 0.004, ARANCIO, lati=4)
reperti.tubo([LATI["ovest"][0](*puntine[8], D + 0.028), LATI["ovest"][0](0.35, 2.1, D + 0.03), LATI["ovest"][0](0.28, 1.4, D + 0.05), LATI["ovest"][0](0.32, 1.02, D + 0.06)], 0.004, ARANCIO, lati=4, curva=0.08)
# Lampada da quadro.
for u in (-1.2, 1.2):
    k.tubo([LATI["ovest"][0](u, 2.86, 0.01), LATI["ovest"][0](u, 3.06, 0.2), LATI["ovest"][0](u, 3.0, 0.3)], 0.012, OTTONE, "metal", 6)
pezzo("ovest", 0, 2.97, 0.31, (3.3, 0.07, 0.09), OTTONE, r=0.018)
pezzo("ovest", 0, 2.93, 0.31, (3.22, 0.01, 0.05), CALDA, dove=luci, r=0)
luce((-X + 0.34, 2.91, 0), (0.05, 3.22), 8, "#ffd9a8", (-0.28, -1, 0))

# ------------------------------------------------------------------ banco delle copie (nord)
BX, BZ, PIANA = -1.5, -2.95, 0.92
k.scatola((BX, 0.06, BZ - 0.02), (2.88, 0.12, 0.68), NERO, "paint", r=0.006)
k.scatola((BX, 0.49, BZ), (2.94, 0.76, 0.76), NOCE, "wood", r=0.01, peso=1.2)
k.scatola((BX, PIANA - 0.025, BZ), (3.0, 0.05, 0.8), NOCE_CHIARO, "wood", r=0.012, peso=2)
for i in range(6):
    x0 = BX - 1.44 + i * 0.48
    rilievo([(x0 + 0.03, 0.17, BZ + 0.38), (x0 + 0.45, 0.17, BZ + 0.38), (x0 + 0.45, 0.81, BZ + 0.38), (x0 + 0.03, 0.81, BZ + 0.38)], (0, 0, 0.018), NOCE_CHIARO, rientro=0.03)
    k.scatola((x0 + (0.4 if i % 2 == 0 else 0.08), 0.6, BZ + 0.41), (0.022, 0.11, 0.022), OTTONE, "metal", r=0.004)
k.scatola((BX, PIANA + 0.004, BZ + 0.08), (2.2, 0.008, 0.52), "#2f525a", "fabric", r=0.002, peso=2)
PB = PIANA + 0.008
# Due basi per i dischi e, fra loro, il blocco che impedisce di scriverci.
for x, led in ((-2.05, ROSSO), (-1.35, LIME)):
    k.scatola((x, PB + 0.04, BZ), (0.3, 0.08, 0.22), FERRO, "metal", r=0.016, giri=2)
    k.scatola((x, PB + 0.13, BZ - 0.02), (0.13, 0.15, 0.035), "#9aa2ac", "metal", r=0.006)
    appeso("nord", x, PB + 0.15, BZ + Z, 0.09, 0.05, CARTA)
    luci.scatola((x + 0.1, PB + 0.045, BZ + 0.113), (0.022, 0.012, 0.004), led, r=0)
    for i in range(4):
        k.scatola((x - 0.09 + i * 0.03, PB + 0.04, BZ + 0.112), (0.012, 0.03, 0.004), NERO, r=0)
k.scatola((-1.7, PB + 0.022, BZ + 0.16), (0.18, 0.044, 0.11), ARANCIO, "paint", r=0.01, giri=2)
luci.scatola((-1.66, PB + 0.047, BZ + 0.16), (0.018, 0.005, 0.018), LIME, r=0)
for a, b, c in (((-1.9, BZ + 0.06), (-1.86, BZ + 0.24), (-1.79, BZ + 0.17)), ((-1.61, BZ + 0.17), (-1.52, BZ + 0.25), (-1.47, BZ + 0.07))):
    k.tubo([(a[0], PB + 0.01, a[1]), (b[0], PB + 0.008, b[1]), (c[0], PB + 0.02, c[1])], 0.008, NERO, lati=5, curva=0.05)
# Portatile aperto.
lx, lz = -0.62, BZ + 0.02
k.scatola((lx, PB + 0.011, lz + 0.07), (0.44, 0.022, 0.3), "#6a727e", "metal", r=0.006)
for r in range(4):
    k.scatola((lx, PB + 0.024, lz + 0.005 + r * 0.036), (0.38, 0.005, 0.026), NERO, r=0)
k.scatola((lx, PB + 0.17, lz - 0.115), (0.44, 0.3, 0.016), "#6a727e", "metal", r=0.006, rx=0.22)
maglia(luci, [(lx - 0.2, PB + 0.046, lz - 0.078), (lx + 0.2, PB + 0.046, lz - 0.078), (lx + 0.2, PB + 0.296, lz - 0.134), (lx - 0.2, PB + 0.296, lz - 0.134)], [(0, 1, 2, 3)], "#1c3a52")
for i, w in enumerate((0.22, 0.3, 0.16, 0.26, 0.2, 0.12)):
    h = PB + 0.262 - i * 0.034
    zz = lz - 0.134 + (PB + 0.296 - h) * 0.224 + 0.002
    maglia(luci, [(lx - 0.17, h, zz + 0.002), (lx - 0.17 + w, h, zz + 0.002), (lx - 0.17 + w, h + 0.012, zz - 0.0007), (lx - 0.17, h + 0.012, zz - 0.0007)], [(0, 1, 2, 3)], "#6fb7d6" if i != 3 else "#c9dc8a")
# Buste sigillate e la scatola dell'originale.
for i in range(5):
    k.scatola((-2.68 + caso.uniform(-0.02, 0.02), PB + 0.008 + i * 0.014, BZ + 0.1), (0.26, 0.012, 0.34), (CARTONE, CARTA_SCURA)[i % 2], "fabric", r=0, ry=caso.uniform(-0.12, 0.12))
k.cilindro((-2.65, PB + 0.082, BZ + 0.14), 0.03, 0.03, 0.006, ROSSO, "paint", 10, r=0)
k.scatola((-0.22, PB + 0.06, BZ - 0.06), (0.26, 0.12, 0.28), CARTONE, "fabric", r=0.012)
k.scatola((-0.22, PB + 0.122, BZ - 0.06), (0.05, 0.004, 0.282), ROSSO, r=0)
appeso("nord", -0.22, PB + 0.06, BZ + Z + 0.082, 0.14, 0.06, CARTA)


def ministeriale(x, z):
    """Lampada da archivio: base e stelo d'ottone, paralume verde petrolio lungo."""
    k.cilindro((x, PB + 0.012, z), 0.085, 0.075, 0.024, OTTONE, "metal", 14, r=0.004)
    k.cilindro((x, PB + 0.17, z), 0.011, 0.011, 0.3, OTTONE, "metal", 8, r=0)
    paralume = [(0.07 * math.cos(a), PB + 0.31 + 0.065 * math.sin(a)) for a in [i * math.pi / 6 for i in range(7)]]
    punti = [(x + s * 0.17, y, z + 0.04 + dz) for s in (-1, 1) for dz, y in paralume]
    facce = [(i + 7, i, i + 1, i + 8) for i in range(6)] + [tuple(range(7))[::-1], tuple(range(7, 14))]
    maglia(k, punti, [f[::-1] for f in facce], "#2f6a5c", "paint", peso=1.4)
    luci.scatola((x, PB + 0.305, z + 0.04), (0.31, 0.008, 0.1), CALDA, r=0)
    luce((x, PB + 0.295, z + 0.04), (0.3, 0.09), 3.2, "#ffd29a")


ministeriale(-2.37, BZ - 0.12)
ministeriale(-0.98, BZ - 0.18)
# Mensole alte con i faldoni, in due tratti.
for x0, x1 in ((-3.0, -1.64), (-1.36, 0.02)):
    for y in (1.92, 2.5, 3.08):
        k.scatola(((x0 + x1) / 2, y, -Z + 0.16), (x1 - x0, 0.035, 0.3), NOCE, "wood", r=0.006, peso=0.9)
        for x in (x0 + 0.1, x1 - 0.1):
            k.scatola((x, y - 0.07, -Z + 0.08), (0.025, 0.11, 0.14), OTTONE, "metal", r=0)
        x = x0 + 0.04
        while x < x1 - 0.12:
            largo = caso.uniform(0.085, 0.15)
            alto = caso.uniform(0.3, 0.38)
            if caso.random() < 0.1:
                x += 0.08
                continue
            tinta = caso.choice((CARTONE, CARTONE, CARTA_SCURA, PETROLIO_SCURO, "#8c5a42", CARTA))
            k.scatola((x + largo / 2, y + 0.018 + alto / 2, -Z + 0.16), (largo, alto, 0.23), tinta, "fabric", r=0)
            appeso("nord", x + largo / 2, y + 0.018 + alto * 0.68, 0.285, largo * 0.68, 0.06, CARTA if tinta != CARTA else "#9fc0cc")
            x += largo + 0.008
# Sopra il banco, una riga di luce sotto la prima mensola.
for x0, x1 in ((-3.0, -1.64), (-1.36, 0.02)):
    luci.scatola(((x0 + x1) / 2, 1.897, -Z + 0.26), (x1 - x0 - 0.1, 0.008, 0.016), CALDA, r=0)
    luce(((x0 + x1) / 2, 1.88, -Z + 0.22), (x1 - x0 - 0.1, 0.04), 2.5, "#ffd29a")

# ------------------------------------------------------------------ scrivania della carta (nord-est)
SX, SZ, SH = 3.2, -2.7, 0.78
k.scatola((SX, SH - 0.022, SZ), (1.6, 0.044, 0.8), NOCE_CHIARO, "wood", r=0.012, peso=2)
k.scatola((SX, SH - 0.1, SZ - 0.02), (1.44, 0.11, 0.66), NOCE, "wood", r=0.008, peso=1.2)
for sx in (-1, 1):
    for sz in (-1, 1):
        k.cilindro((SX + sx * 0.7, 0.34, SZ + sz * 0.32), 0.026, 0.042, 0.68, NOCE, "wood", 10, r=0.004)
        k.cilindro((SX + sx * 0.7, 0.035, SZ + sz * 0.32), 0.034, 0.03, 0.07, OTTONE, "metal", 10, r=0)
rilievo([(SX - 0.3, SH - 0.145, SZ + 0.31), (SX + 0.3, SH - 0.145, SZ + 0.31), (SX + 0.3, SH - 0.06, SZ + 0.31), (SX - 0.3, SH - 0.06, SZ + 0.31)], (0, 0, 0.018), NOCE_CHIARO, rientro=0.012)
k.scatola((SX, SH - 0.1, SZ + 0.336), (0.11, 0.022, 0.02), OTTONE, "metal", r=0.004)
k.scatola((SX - 0.02, SH + 0.004, SZ + 0.06), (0.9, 0.008, 0.54), "#2f525a", "fabric", r=0.002, peso=2)
PS = SH + 0.01
# La pagina strappata: pezzi dai bordi storti, alcuni già accostati.
for i, (x, z, giro) in enumerate((
    (-0.22, -0.04, 0.02), (-0.1, -0.045, 0.06), (-0.215, 0.085, -0.04), (0.14, 0.0, 0.7), (0.24, 0.14, -0.5), (0.03, 0.18, 1.9), (-0.36, 0.19, -1.1), (0.3, -0.09, 0.3),
)):
    # Due lati diritti, quelli della pagina, e due strappati a denti.
    forma = [(-0.075, 0.075), (0.07, 0.075), (0.052, 0.046), (0.078, 0.024), (0.048, -0.004), (0.068, -0.032), (0.04, -0.07),
             (0.014, -0.046), (-0.012, -0.076), (-0.036, -0.05), (-0.075, -0.068)]
    forma = [(px + caso.uniform(-0.006, 0.006), pz + caso.uniform(-0.006, 0.006)) for px, pz in forma]
    co, si = math.cos(giro), math.sin(giro)
    punti = [(SX + x + px * co + pz * si, PS + 0.001 + i * 0.0004, SZ + 0.06 + z - px * si + pz * co) for px, pz in forma]
    maglia(k, punti, [tuple(range(len(punti)))], CARTA, peso=1.4)
    for j in (-1, 0, 1):
        steso(SX + x + j * 0.022 * si, PS + 0.0025 + i * 0.0004, SZ + 0.06 + z + j * 0.022 * co, 0.075, 0.006, "#57504a", giro)
for s in (-1, 1):
    k.tubo([(SX + 0.46, PS + 0.006, SZ + 0.24), (SX + 0.5 + s * 0.012, PS + 0.012, SZ + 0.14), (SX + 0.52 + s * 0.004, PS + 0.006, SZ + 0.06)], 0.004, "#9aa2ac", "metal", 5)
k.cilindro((SX + 0.56, PS + 0.035, SZ - 0.1), 0.032, 0.032, 0.07, PETROLIO_SCURO, "paint", 12, r=0.004)
k.cilindro((SX + 0.56, PS + 0.082, SZ - 0.1), 0.024, 0.02, 0.028, ARANCIO, "paint", 10, r=0)
k.scatola((SX - 0.58, PS + 0.035, SZ - 0.12), (0.24, 0.07, 0.3), NOCE_SCURO, "wood", r=0.008)
for i in range(5):
    k.scatola((SX - 0.58, PS + 0.075 + i * 0.006, SZ - 0.12), (0.2, 0.005, 0.26), (CARTA, CARTA_SCURA)[i % 2], r=0, ry=caso.uniform(-0.1, 0.1))
# Lampada a braccio della scrivania.
LX, LZ = SX + 0.42, SZ - 0.27
k.cilindro((LX, SH + 0.012, LZ), 0.075, 0.065, 0.024, OTTONE, "metal", 12, r=0)
k.tubo([(LX, SH + 0.02, LZ), (LX + 0.06, SH + 0.34, LZ - 0.04), (LX - 0.13, SH + 0.5, LZ + 0.13)], 0.012, OTTONE, "metal", 5)
k.cilindro((LX - 0.15, SH + 0.47, LZ + 0.15), 0.085, 0.03, 0.11, OTTONE, "metal", 12, r=0)
luci.cilindro((LX - 0.15, SH + 0.412, LZ + 0.15), 0.062, 0.062, 0.006, CALDA, lati=10, r=0)
luce((LX - 0.15, SH + 0.4, LZ + 0.15), (0.14, 0.14), 12, "#ffd29a", (0, -1, 0.1))
# Sgabello sotto il piano e cestino delle strisce.
k.cilindro((SX - 0.25, 0.48, SZ + 0.14), 0.19, 0.19, 0.06, "#7a4434", "fabric", 18, r=0.018)
for i in range(3):
    a = i * math.tau / 3
    k.tubo([(SX - 0.25 + 0.1 * math.cos(a), 0.45, SZ + 0.14 + 0.1 * math.sin(a)), (SX - 0.25 + 0.17 * math.cos(a), 0.01, SZ + 0.14 + 0.17 * math.sin(a))], 0.018, NOCE_SCURO, "wood", 6)
k.cilindro((SX + 0.45, 0.16, SZ + 0.05), 0.13, 0.16, 0.32, FERRO, "metal", 14, r=0.006)
for i in range(10):
    x, z = SX + 0.45 + caso.uniform(-0.09, 0.09), SZ + 0.05 + caso.uniform(-0.09, 0.09)
    k.scatola((x, 0.345 + caso.uniform(-0.01, 0.02), z), (0.018, 0.09, 0.003), CARTA, r=0, ry=caso.uniform(0, 3), rz=caso.uniform(-0.7, 0.7))

# ------------------------------------------------------------------ il resto delle pareti


def quadro(lato, u, y, w, h, disegno):
    pezzo(lato, u, y, 0.016, (w, h, 0.022), NOCE_SCURO, "wood", r=0.004)
    appeso(lato, u, y, 0.031, w - 0.09, h - 0.09, CARTA_SCURA)
    for px, py, ww, hh, tinta in disegno:
        appeso(lato, u + px, y + py, 0.034, ww, hh, tinta)


# Una grande pianta e due documenti accanto alla porta.
quadro("est", 2.3, 2.05, 1.3, 1.0, [(-0.25, 0.14, 0.45, 0.012, "#35505c"), (-0.25, -0.18, 0.45, 0.012, "#35505c"), (-0.47, -0.02, 0.012, 0.32, "#35505c"), (-0.02, -0.02, 0.012, 0.32, "#35505c"),
                                     (0.27, 0.0, 0.36, 0.012, "#35505c"), (0.09, 0.0, 0.012, 0.56, "#35505c"), (0.45, 0.0, 0.012, 0.56, "#35505c"), (0.27, 0.28, 0.36, 0.012, "#35505c"), (0.27, -0.28, 0.36, 0.012, "#35505c"), (0.15, -0.14, 0.1, 0.1, "#a5533a")])
for i, u in enumerate((-2.9, -2.25, -1.62)):
    quadro("sud", u - 0.65, 1.9 + (i % 2) * 0.16, 0.46, 0.6, [(0, 0.14 - j * 0.07, 0.25 - (j % 2) * 0.05, 0.012, "#4a4238") for j in range(5)])
# Rastrelliera dei disegni arrotolati vicino alla scrivania.
for y in (1.55, 1.95, 2.35):
    pezzo("est", -2.35, y, 0.07, (1.3, 0.03, 0.14), NOCE, "wood", r=0.006)
    # Rotoli coricati lungo la mensola, con il nastro che li lega.
    for u, lungo, su, d in ((-2.68, 0.55, 0.055, 0.07), (-2.04, 0.5, 0.055, 0.08), (-2.38, 0.62, 0.115, 0.05)):
        u += caso.uniform(-0.04, 0.04)
        x, _, z = LATI["est"][0](u, 0, d)
        k.cilindro((x, y + su, z), 0.04, 0.04, lungo, caso.choice((CARTA, CARTA_SCURA, "#9fc0cc")), "paint", 8, r=0, rx=math.pi / 2)
        k.cilindro((x, y + su, z + caso.uniform(-0.1, 0.1)), 0.043, 0.043, 0.025, "#a5533a", "paint", 8, r=0, rx=math.pi / 2)
# Tra il banco e la scrivania: lo schedario a fessure e una lampada a muro.
quadro("nord", 0.95, 2.05, 0.75, 0.95, [(px, py, 0.14, 0.18, t) for px, py, t in ((-0.17, 0.22, "#6f8f98"), (0.15, 0.2, "#a89a7c"), (-0.15, -0.08, "#a5533a"), (0.16, -0.12, "#55737f"), (-0.02, -0.31, "#8c7f70"))])
for lato, u in (("nord", 1.5), ("nord", 4.41), ("sud", -4.41), ("nord", -4.41)):
    pezzo(lato, u, 2.86, 0.1, (0.07, 0.16, 0.08), OTTONE, r=0.01)
    pezzo(lato, u, 2.98, 0.14, (0.2, 0.07, 0.14), "#2f6a5c", "paint", r=0.022)
    pezzo(lato, u, 2.94, 0.14, (0.17, 0.008, 0.11), CALDA, dove=luci, r=0)
    x, _, z = LATI[lato][0](u, 0, 0.17)
    luce((x, 2.92, z), (0.16, 0.1), 6, "#ffd29a")
# Due lampade da quadro sulla parete della porta: sugli orologi e sulla pianta.
for u, y, largo, forza in ((0.0, 4.0, 1.7, 6), (2.3, 2.74, 0.9, 6)):
    pezzo("est", u, y, 0.15, (largo, 0.05, 0.07), OTTONE, r=0.012)
    pezzo("est", u, y - 0.028, 0.15, (largo - 0.06, 0.008, 0.04), CALDA, dove=luci, r=0)
    x, _, z = LATI["est"][0](u, 0, 0.2)
    for s in (-1, 1):
        pezzo("est", u + s * largo * 0.35, y, 0.07, (0.02, 0.02, 0.14), OTTONE, r=0)
    luce((x, y - 0.05, z), (0.05, largo - 0.1), forza, "#ffd9a8", (0.45, -1, 0))
# Faldoni sulle mensole alte di sud-est.
for y in (2.45, 3.05):
    pezzo("sud", -3.0, y, 0.15, (2.5, 0.035, 0.3), NOCE, "wood", r=0.006, peso=0.8)
    u = -4.2
    while u < -1.85:
        largo, alto = caso.uniform(0.1, 0.17), caso.uniform(0.28, 0.4)
        tinta = caso.choice((CARTONE, CARTONE, CARTA_SCURA, PETROLIO_SCURO, "#8c5a42"))
        pezzo("sud", u + largo / 2, y + 0.018 + alto / 2, 0.15, (largo - 0.008, alto, 0.24), tinta, "fabric", r=0)
        appeso("sud", u + largo / 2, y + alto * 0.7, 0.275, largo * 0.65, 0.06, CARTA)
        u += largo

# ------------------------------------------------------------------ unione e luce
pezzi = unisci(k, luci, [])
mobili = [c.oggetto(bpy.data.materials["colori"]) for c in (stampe, reperti)]
# Coordinate delle superfici arrotondate a pochi centimetri: il file si comprime molto meglio.
for passi, ob in ((32, pezzi[0]), (16, pezzi[1])):
    strato = ob.data.uv_layers[0].uv
    uv = np.empty(len(strato) * 2, np.float32)
    strato.foreach_get("vector", uv)
    strato.foreach_set("vector", np.round(uv * passi) / passi)
if MODO == "conta":
    sys.exit()

mondo = bpy.data.worlds.new("buio")
bpy.context.scene.world = mondo
mondo.use_nodes = True
sfondo = next(n for n in mondo.node_tree.nodes if n.type == "BACKGROUND")
sfondo.inputs[0].default_value = (0, 0, 0, 1)
# La volta prende la luce dalle gole sopra la cornice.
for z in (-Z + 0.14, Z - 0.14):
    luce((0, IMPOSTA + 0.06, z), (2 * X - 0.4, 0.06), 7, "#ffd9ae", (0, 1, -0.5 * z / abs(z)))
# Il bagliore del piano sale verso chi ci lavora.
su = luce((TX, PT + 0.02, TZ), (1.9, 0.9), 28, "#d8e8ff", (0, 1, 0))
su.data.spread = math.radians(95)  # raccolto: sul soffitto si legge la macchia del tavolo
# Lo stesso bagliore arriva di sbieco alla bacheca delle prove.
alla_bacheca = luce((TX - 1.15, 1.02, TZ), (1.0, 0.12), 12, "#d8e8ff", (-1, 0.34, -0.07))
alla_bacheca.data.spread = math.radians(75)
# Un riempimento freddo e debole dall'alto, perché nessun angolo resti nero.
luce((0.2, 4.4, 0), (5.4, 3.0), 36, "#c0d0ea")
# Dalla porta entra la luce bianca del Nodo.
luce((X + 0.6, 1.7, 0), (2.0, 2.6), 26, "#e6f0ff", (-1, -0.15, 0))
fuori = Cantiere("vicine")
pezzo("est", 0, 1.5, -0.95, (3.8, 3.8, 0.02), "#d5e2f2", "paint", dove=fuori, r=0)
for s in (-1, 1):
    pezzo("est", s * 1.9, 1.5, -0.65, (0.02, 3.8, 0.6), "#707070", "paint", dove=fuori, r=0)
pezzo("est", 0, 3.4, -0.65, (3.8, 0.02, 0.6), "#303030", "paint", dove=fuori, r=0)
pezzo("est", 0, -0.02, -0.65, (3.8, 0.02, 0.6), "#8a8d90", "paint", dove=fuori, r=0)
fuori.oggetto(materiale_luce("vicine", 0.5))

if MODO == "prova":
    fotografa(USCITA, (
        ("porta", (4.25, 1.75, 0.55), (-1.5, 1.35, -0.1), 17), ("quarti", (3.7, 2.5, -1.5), (-1.5, 1.1, 1.3), 18),
        ("tavolo", (0.75, 2.05, -1.65), (-0.95, 1.05, 1.0), 22),
    ))
    sys.exit()

for ob in mobili:
    # Non lasciano ombre né impronte di luce su ciò che hanno sotto.
    ob.visible_shadow = ob.visible_diffuse = False

stendi_di_serie, cotta_di_serie = officina.stendi, officina.cuoci_vertici


def stendi_a_passi(*a):
    """Le coordinate del foglio su una griglia di un punto immagine: occupano meno."""
    stendi_di_serie(*a)
    strato = pezzi[0].data.uv_layers["Luce"].uv
    uv = np.empty(len(strato) * 2, np.float32)
    strato.foreach_get("vector", uv)
    strato.foreach_set("vector", np.round(uv * LATO) / LATO)


def cotta_a_gradini(ob):
    valori = cotta_di_serie(ob)
    if ob is mobili[0]:
        # Stampe su un piano luminoso: chiare per trasparenza, non per la luce che arriva da sopra.
        valori = np.full_like(valori, 0.72)
    # Gradini fitti nelle ombre e radi nelle luci: l'occhio non li vede e il file si dimezza in quella colonna.
    return (np.round(np.sqrt(valori) * 32) / 32) ** 2


officina.stendi, officina.cuoci_vertici = stendi_a_passi, cotta_a_gradini
cuoci_stanza(*pezzi, USCITA, LATO, CAMPIONI, mobili)
