"""Robotica: modella, arreda, cuoce la luce, esporta.

blender -b --factory-startup -P robotica.py -- <ridotti> <uscita> [conta|prova|bozza|finale]
"""
import json
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).parent))
import braccio  # noqa: E402
from officina import *  # noqa: E402,F403

RIDOTTI, USCITA, MODO = sys.argv[sys.argv.index("--") + 1 :]
USCITA = Path(USCITA)
USCITA.mkdir(parents=True, exist_ok=True)
ELENCO = json.loads((Path(__file__).parent / "robotica.json").read_text())["modelli"]
LATO, CAMPIONI = {"conta": (0, 1), "prova": (0, 64), "bozza": (1536, 96), "finale": (1536, 512)}[MODO]
random.seed(9)
bpy.ops.wm.read_factory_settings(use_empty=True)
cicli(CAMPIONI)

# Pianta: le stesse misure stanno in src/content/rooms/garage-robotics.ts.
X, Z, ALTO = 5.1, 4.1, 5.05
PORTA_ALTA = 2.9
FINESTRA, VERSO_RETE = 3.875, 1.6
VANI = {
    "nord": [(-FINESTRA, 2.05, 2.15, 4.1), (FINESTRA, 2.05, 2.15, 4.1)], "ovest": [],
    "est": [(VERSO_RETE, 2.0, 0, PORTA_ALTA)], "sud": [(0.0, 2.2, 0, PORTA_ALTA)],
}

NERO, FERRO, ACCIAIO, QUERCIA, GRAFITE = "#23262b", "#3a3f47", "#a9adb2", "#c08f5c", "#4c5869"
ARANCIO, LIME, CHIARO, MARE, GIALLO = "#fa9f0b", "#8fdc14", "#8792a0", "#24466e", "#d9a514"
BLU, CIANO, BIANCO = "#1f8bff", "#38d0ff", "#dfe3e6"
GRIGIO = "#979ea5"

k = Cantiere("robotica")
luci = Cantiere("luci")
m = Magazzino(RIDOTTI, ELENCO)
posati = []
posa = lambda *a, **b: posati.extend(m.posa(*a, **b))
stanza = Stanza(k, luci, X, Z, ALTO, VANI)
pezzo, sospesa = stanza.pezzo, stanza.sospesa

# ---------------------------------------------------------------- guscio
k.lastra([(-X, 0, Z), (X, 0, Z), (X, 0, -Z), (-X, 0, -Z)], "#5f646a", "concrete", peso=1.1)
k.lastra([(-X, ALTO, -Z), (X, ALTO, -Z), (X, ALTO, Z), (-X, ALTO, Z)], "#1d2126", "plaster", peso=0.3)
stanza.pareti(GRAFITE, {"nord": (MARE, "paint"), "sud": (CHIARO, "concrete"), "ovest": (CHIARO, "concrete"), "est": (CHIARO, "concrete")})
for s in (-1, 1):
    stanza.finestra("nord", s * FINESTRA, 2.05, 2.15, 4.1, 4)
stanza.portale("est", VERSO_RETE, 2.0, PORTA_ALTA)
LAMIERA, ZOCCOLO, TRAVE, TRAVE_SCURA = "#787f87", "#555b62", "#d19c16", "#a87d10"


def grecata(lato, meta, vuoti):
    """Lamiera grecata davanti al muro, da `-meta` a `meta`: salta i vani (u0, u1, y0, y1)."""
    t = stanza.lati[lato][0]
    n = round(2 * meta / 0.24)
    passo = 2 * meta / n
    profilo = ((0.0, 0.032), (0.22, 0.056), (0.58, 0.056), (0.8, 0.032), (1.0, 0.032))
    for i in range(n):
        u = -meta + i * passo
        for (qa, da), (qb, db) in zip(profilo, profilo[1:]):
            a, b = u + qa * passo, u + qb * passo
            # Il tratto si spezza ai bordi dei vani: la lamiera arriva esattamente al coprifilo.
            tagli = sorted({a, b, *(v for vuoto in vuoti for v in vuoto[:2] if a < v < b)})
            for c, d_ in zip(tagli, tagli[1:]):
                pieni = [(0.14, ALTO)]
                for u0, u1, y0, y1 in vuoti:
                    if u0 < (c + d_) / 2 < u1:
                        pieni = [(g, h) for giu, su in pieni for g, h in ((giu, min(su, y0)), (max(giu, y1), su)) if h - g > 0.02]
                dc, dd = (da + (db - da) * (v - a) / (b - a) for v in (c, d_))
                sporco = 0.34 + 0.22 * abs(math.sin(i * 2.7 + meta))
                for giu, su in pieni:
                    for g, h, tinta in ((giu, min(su, sporco), "#6f7276"), (max(giu, sporco), su, LAMIERA)):
                        if h - g > 0.02:
                            k.lastra([t(c, g, dc), t(d_, g, dd), t(d_, h, dd), t(c, h, dc)], tinta, "paint", peso=0.5)
        # Viti sulla cresta: in basso, al giunto e in cima.
        vite_u = u + 0.4 * passo
        for y in (0.24, 2.56, 2.68, ALTO - 0.4):
            if not any(u0 - 0.04 < vite_u < u1 + 0.04 and y0 - 0.04 < y < y1 + 0.04 for u0, u1, y0, y1 in vuoti):
                k.lastra([t(vite_u - 0.014, y - 0.014, 0.0575), t(vite_u + 0.014, y - 0.014, 0.0575), t(vite_u + 0.014, y + 0.014, 0.0575), t(vite_u - 0.014, y + 0.014, 0.0575)], "#3d4248", "metal", peso=0.4)


for lato, meta in (("nord", X), ("sud", X), ("est", Z), ("ovest", Z)):
    vuoti = [(u - w / 2 - 0.075, u + w / 2 + 0.075, max(0, giu - 0.075), su + 0.075) for u, w, giu, su in VANI[lato]]
    if lato == "nord":
        vuoti.append((0.2 - 2.3, 0.2 + 2.3, 2.1, 4.0))
    if lato == "sud":
        vuoti.append((3.1 - 1.4, 3.1 + 1.4, 1.32, 2.78))
    # Le colonne di vano si allargano al passo della lamiera: i coprifili scuri chiudono il taglio.
    grecata(lato, meta, vuoti)
    for u0, u1, giu, su in vuoti:
        if giu > 0:
            for y in (giu, su):
                pezzo(lato, (u0 + u1) / 2, y, 0.04, (u1 - u0, 0.05, 0.044), ZOCCOLO, "metal", r=0.004, peso=0.5)
        for u in (u0, u1):
            pezzo(lato, u, (giu + su) / 2, 0.04, (0.07, su - giu, 0.044), ZOCCOLO, "metal", r=0.004, peso=0.5)
    # Giunti fra i pannelli: quello orizzontale sormonta, quelli verticali ogni due metri e mezzo circa.
    t = stanza.lati[lato][0]

    def fuori_dai_vani(ua, ub, ya, yb):
        return not any(ua < u1 and ub > u0 and ya < y1 and yb > y0 for u0, u1, y0, y1 in vuoti)

    for i in range(round(2 * meta / 0.48)):
        ua, ub = -meta + i * 0.48, min(meta, -meta + (i + 1) * 0.48)
        if fuori_dai_vani(ua, ub, 2.6, 2.64):
            k.lastra([t(ua, 2.605, 0.058), t(ub, 2.605, 0.058), t(ub, 2.64, 0.058), t(ua, 2.64, 0.058)], "#6a7077", "metal", peso=0.4)
    for u in (v for v in (-2.35, 0.05, 2.45) if abs(v) < meta - 0.3):
        for ya, yb in ((0.14, 2.6), (2.64, ALTO)):
            if fuori_dai_vani(u - 0.012, u + 0.012, ya, yb):
                k.lastra([t(u - 0.012, ya, 0.059), t(u + 0.012, ya, 0.059), t(u + 0.012, yb, 0.059), t(u - 0.012, yb, 0.059)], "#50565d", "metal", peso=0.4)
    # Zoccolo di lamiera scura, interrotto dalle porte.
    da = -meta
    for u0, u1 in sorted((a, b) for a, b, giu, _ in vuoti if giu == 0) + [(meta, meta)]:
        if u0 - da > 0.05:
            pezzo(lato, (da + u0) / 2, 0.07, 0.034, (u0 - da, 0.14, 0.068), ZOCCOLO, "metal", r=0.006, peso=0.5)
        da = u1


VIA_ALTEZZA = 4.22
caso_v = random.Random(17)


def colonna(x, z, lungo_x, alta=ALTO):
    """Profilo a doppia T in piedi contro il muro. `lungo_x`: le ali corrono lungo x (pareti nord e sud)."""
    gira = lambda a, b: (a, alta, b) if lungo_x else (b, alta, a)
    nx, nz = (0, 1 if z < 0 else -1) if lungo_x else (1 if x < 0 else -1, 0)
    for d in (0.066, 0.17):
        k.scatola((x + nx * d, alta / 2, z + nz * d), gira(0.15, 0.018), TRAVE, "paint", r=0.003, peso=0.7)
    k.scatola((x + nx * 0.118, alta / 2, z + nz * 0.118), gira(0.022, 0.09), TRAVE_SCURA, "paint", r=0, peso=0.5)
    k.scatola((x + nx * 0.125, 0.012, z + nz * 0.125), (0.26, 0.024, 0.2) if lungo_x else (0.2, 0.024, 0.26), ZOCCOLO, "metal", r=0.004)
    tx, tz = (1, 0) if lungo_x else (0, 1)
    davanti = lambda lungo_, y, d=0.1802: (x + nx * d + tx * lungo_, y, z + nz * d + tz * lungo_)
    giro = (lambda q: q) if (nz > 0 or nx < 0) else (lambda q: q[::-1])
    # Schegge sugli spigoli, più fitte in basso dove passano i carrelli.
    for i in range(22):
        y = 0.08 + (abs(caso_v.gauss(0, 0.7)) if i < 16 else caso_v.uniform(1.4, 3.6))
        bordo, w, h = caso_v.choice((-1, 1)) * 0.062, caso_v.uniform(0.012, 0.028), caso_v.uniform(0.015, 0.07)
        k.lastra(giro([davanti(bordo - w / 2, y), davanti(bordo + w / 2, y + h * 0.3), davanti(bordo + w * 0.3, y + h), davanti(bordo - w * 0.4, y + h * 0.7)]), ("#55534a", "#6b5f3a")[i % 2], "metal", peso=0.4)
    for a_ in (-0.085, 0.085):
        bx_, _, bz_ = davanti(a_, 0, 0.19)
        k.cilindro((bx_, 0.035, bz_), 0.024, 0.024, 0.026, "#b9bec4", "metal", 6, r=0.002)
    # Piastra con quattro bulloni dove arrivano le travi.
    for y in (VIA_ALTEZZA, ALTO - 0.42):
        k.scatola(davanti(0, y, 0.186), (0.2, 0.22, 0.012) if lungo_x else (0.012, 0.22, 0.2), TRAVE, "paint", r=0.003, peso=0.6)
        for a_ in (-0.065, 0.065):
            for b_ in (-0.07, 0.07):
                centro = davanti(a_, y + b_, 0.2)
                k.tubo([(centro[0] - nx * 0.012, centro[1], centro[2] - nz * 0.012), centro], 0.022, "#b9bec4", "metal", 6)


for x in (-2.66, 2.66):
    colonna(x, -Z, True)
for x in (-1.5, 1.5):
    colonna(x, Z, True)
for z in (-3.9, -0.7, 3.9):
    colonna(-X, z, False)
for z in (-3.9, 0.42, 3.9):
    colonna(X, z, False)


def trave(centro, lungo, in_x, alta=0.24, ala=0.16):
    x, y, z = centro
    gira = lambda h, b: (lungo, h, b) if in_x else (b, h, lungo)
    for s in (-1, 1):
        k.scatola((x, y + s * (alta / 2 - 0.012), z), gira(0.024, ala), TRAVE, "paint", r=0.003, peso=0.7)
    k.scatola((x, y, z), gira(alta - 0.04, 0.022), TRAVE_SCURA, "paint", r=0, peso=0.5)
    # Schegge sullo spigolo dell'ala bassa.
    for _ in range(int(lungo * 2.2)):
        lungo_, w = caso_v.uniform(-0.48, 0.48) * lungo, caso_v.uniform(0.02, 0.08)
        d, yb = caso_v.choice((-1, 1)) * ala * 0.38, y - alta / 2 - 0.0006
        q = lambda a_, b_: (x + a_, yb, z + b_) if in_x else (x + b_, yb, z + a_)
        k.lastra([q(lungo_ - w / 2, d - 0.012), q(lungo_ + w / 2, d - 0.006), q(lungo_ + w * 0.3, d + 0.012), q(lungo_ - w * 0.4, d + 0.008)], "#5d584a", "metal", peso=0.4)


# Travi del tetto, canalina dei cavi.
for z in (-2.6, 0.4, 3.2):
    trave((0, ALTO - 0.18, z), 2 * X, True, 0.32, 0.2)
for dz in (-0.16, 0.16):
    k.scatola((0, 4.62, 1.9 + dz), (2 * X, 0.07, 0.02), FERRO, "metal", peso=0.4)
for i in range(17):
    k.scatola((-4.8 + i * 0.6, 4.595, 1.9), (0.03, 0.014, 0.3), FERRO, "metal", r=0, peso=0.4)
for dz, tinta in ((-0.08, NERO), (-0.03, BLU), (0.03, ARANCIO), (0.09, NERO)):
    k.tubo([(-X + i * 1.02, 4.62, 1.9 + dz + 0.012 * math.sin(i * 1.7 + dz * 40)) for i in range(11)], 0.018, tinta, lati=6, peso=0.4)

# Carroponte leggero: due vie di corsa, il ponte sopra la cella, il paranco col suo gancio e la pulsantiera.
VIA, PONTE_Z = 4.22, -1.15
for x in (-2.66, 2.66):
    trave((x, VIA, 0), 2 * Z, False, 0.2, 0.14)
    for z in (-Z + 0.1, Z - 0.1):
        k.scatola((x, VIA - 0.16, z), (0.16, 0.12, 0.2), ZOCCOLO, "metal", r=0.008)
        for a_ in (-0.05, 0.05):
            k.cilindro((x + a_, VIA - 0.23, z), 0.022, 0.022, 0.022, "#b9bec4", "metal", 6, r=0.002)
trave((0, VIA - 0.22, PONTE_Z), 5.5, True, 0.22, 0.14)
for x in (-2.66, 2.66):
    k.scatola((x, VIA - 0.16, PONTE_Z), (0.22, 0.13, 0.5), NERO, "metal", r=0.02)
    for s in (-1, 1):
        k.cilindro((x, VIA - 0.12, PONTE_Z + s * 0.17), 0.06, 0.06, 0.24, ACCIAIO, "metal", 14, r=0.004, rz=math.pi / 2)
px_, py_ = 1.0, VIA - 0.42
k.scatola((px_, py_, PONTE_Z), (0.34, 0.16, 0.24), FERRO, "metal", r=0.025, giri=2)
k.cilindro((px_ - 0.22, py_, PONTE_Z), 0.075, 0.075, 0.12, TRAVE, "paint", 18, r=0.01, rz=math.pi / 2)
for s in (-1, 1):
    k.tubo([(px_ + s * 0.035, py_ - 0.08, PONTE_Z), (px_ + s * 0.035, 3.08, PONTE_Z)], 0.007, ACCIAIO, "metal", 5)
k.scatola((px_, 3.01, PONTE_Z), (0.14, 0.15, 0.08), TRAVE, "paint", r=0.02, giri=2)
for i in (-1, 1):
    k.scatola((px_ + i * 0.03, 3.01, PONTE_Z + 0.041), (0.024, 0.11, 0.002), NERO, r=0, rz=0.6)
k.tubo([(px_, 2.94, PONTE_Z), (px_, 2.87, PONTE_Z), (px_ + 0.05, 2.82, PONTE_Z), (px_ + 0.02, 2.775, PONTE_Z), (px_ - 0.035, 2.81, PONTE_Z)], 0.014, ACCIAIO, "metal", 8, curva=0.03)
k.tubo([(px_ + 0.17, py_, PONTE_Z), (px_ + 0.62, py_ - 0.5, PONTE_Z + 0.02), (px_ + 0.74, 2.2, PONTE_Z + 0.02), (px_ + 0.74, 1.72, PONTE_Z + 0.02)], 0.009, NERO, "fabric", 6, curva=0.2)
k.scatola((px_ + 0.74, 1.6, PONTE_Z + 0.02), (0.09, 0.24, 0.06), TRAVE, "paint", r=0.016, giri=2)
for i, tinta in enumerate(("#c8241c", "#2f8f3a", NERO, NERO)):
    k.cilindro((px_ + 0.74, 1.68 - i * 0.052, PONTE_Z + 0.055), 0.017, 0.017, 0.012, tinta, lati=10, r=0, rx=math.pi / 2)
# Faretti freddi sul ponte e sulle vie, puntati sulla cella: la luce della stanza sta lì.
for fx, fz, fy, bersaglio, forza in (
    (-1.6, PONTE_Z + 0.12, VIA - 0.46, (-1.05, 0.7, -1.4), 120), (2.0, PONTE_Z + 0.12, VIA - 0.46, (1.45, 0.7, -1.4), 120),
    (-2.5, -3.0, VIA - 0.26, (0.0, 1.0, -1.7), 70), (2.5, -2.9, VIA - 0.26, (0.4, 1.0, -1.7), 70), (-2.5, 0.5, VIA - 0.26, (0.2, 0.9, -1.5), 90),
):
    mira = (bersaglio[0] - fx, bersaglio[1] - fy, bersaglio[2] - fz)
    lungo = math.sqrt(sum(v * v for v in mira))
    verso = tuple(v / lungo for v in mira)
    lungo_la = lambda q: (fx + verso[0] * q, fy + verso[1] * q, fz + verso[2] * q)
    k.tubo([(fx, fy + 0.16, fz), (fx, fy + 0.02, fz)], 0.012, NERO, "metal", 6)
    k.tubo([lungo_la(-0.07), lungo_la(0.1)], 0.085, NERO, "metal", 14)
    luci.tubo([lungo_la(0.101), lungo_la(0.108)], 0.062, "#eaf4ff", lati=14)
    # Fascio stretto: la luce cade sulla cella e non sbava sui muri.
    luce(lungo_la(0.14), (0.14, 0.14), forza * 0.62, "#d2e5ff", verso).data.spread = math.radians(52)
sospesa((-1.8, 2.5), (1.8, 2.5), 3.5, 15)
sospesa((-4.5, -2.75), (-3.0, -2.75), 3.2, 13)
sospesa((3.3, 2.9), (4.5, 2.9), 3.2, 7)

# Pavimento usato: segni di ruote, macchie e segnaletica mangiata.
caso = random.Random(41)


stese = []  # (rettangolo, strato) di ciò che è già dipinto a terra


def a_terra(x, y, z, w, d, tinta, giro=0.0, tipo="concrete", storto=0.0):
    """`storto`: quanto gli angoli si spostano, perché una macchia non sia un rettangolo."""
    c, s = math.cos(giro), math.sin(giro)
    angoli = [(-w / 2, d / 2), (w / 2, d / 2), (w / 2, -d / 2), (-w / 2, -d / 2)]
    angoli = [(px * (1 + caso.uniform(-storto, storto)), pz * (1 + caso.uniform(-storto, storto))) for px, pz in angoli]
    angoli = [(x + px * c + pz * s, z - px * s + pz * c) for px, pz in angoli]
    if y < 0.01:
        # Sul pavimento ogni pennellata sta un millimetro sopra quelle che copre: a filo, nel gioco sfarfallano.
        box = (min(a for a, _ in angoli), max(a for a, _ in angoli), min(b for _, b in angoli), max(b for _, b in angoli))
        strato = 1 + max((n for o, n in stese if box[0] < o[1] and o[0] < box[1] and box[2] < o[3] and o[2] < box[3]), default=0)
        stese.append((box, strato))
        y = 0.0008 + strato * 0.0007
    k.lastra([(a, y, b) for a, b in angoli], tinta, tipo, peso=0.5)


def striscia(da, a, largo=0.085, y=0.0014):
    """Segnaletica gialla a tratti, mangiata dal passaggio."""
    dx, dz = a[0] - da[0], a[1] - da[1]
    lungo = math.hypot(dx, dz)
    giro, n = -math.atan2(dz, dx), max(1, round(lungo / 0.34))
    for i in range(n):
        q = (i + 0.5) / n
        resta = caso.random()
        if resta < 0.08:
            continue
        x_, z_ = da[0] + dx * q, da[1] + dz * q
        a_terra(x_, y, z_, lungo / n * (1.0 if resta > 0.3 else caso.uniform(0.55, 0.85)), largo * caso.uniform(0.85, 1.0),
                ("#c99a1c", "#b38c2a", "#9d8238")[caso.randrange(3)], giro, "paint", storto=0.12)
        # Sopra, la resina che riaffiora: morsi sui bordi e qualche graffio di traverso.
        for _ in range(3):
            lato_ = caso.choice((-1, 1)) * largo * caso.uniform(0.3, 0.55)
            lungo_ = caso.uniform(-0.45, 0.45) * lungo / n
            a_terra(x_ + lungo_ * dx / lungo - lato_ * dz / lungo, y + 0.0003, z_ + lungo_ * dz / lungo + lato_ * dx / lungo,
                    caso.uniform(0.03, 0.11), caso.uniform(0.015, 0.035), "#5f646a", giro + caso.uniform(-0.5, 0.5), storto=0.5)


# Graffi attorno alla cella e macchie d'olio opache.
for i in range(70):
    lato_ = i % 3
    x = caso.uniform(-2.6, 3.0) if lato_ == 0 else (-2.35 if lato_ == 1 else 2.75) + caso.uniform(-0.35, 0.35)
    z = caso.uniform(0.15, 0.9) if lato_ == 0 else caso.uniform(-3.2, 0.2)
    a_terra(x, 0.0019 + i * 0.000002, z, caso.uniform(0.08, 0.38), caso.uniform(0.004, 0.009), ("#8b9197", "#3f4348", "#7c8288")[i % 3], caso.uniform(0, 3.1))
for x, z, r in ((-2.35, -0.5, 0.22), (2.85, -2.4, 0.16), (-2.9, -2.3, 0.12), (1.9, 1.0, 0.1), (-1.7, 1.5, 0.07)):
    for j in range(5):
        a_terra(x + caso.uniform(-r, r) * 0.6, 0.0022 + j * 0.000004, z + caso.uniform(-r, r) * 0.6, r * caso.uniform(0.7, 1.5), r * caso.uniform(0.5, 1.0),
                ("#35383b", "#3d3e3c", "#2f3235")[j % 3], caso.uniform(0, 3.1), storto=0.55)
for x in (-0.72, 0.72):
    striscia((x, Z - 0.05), (x, 0.55))
for z in (VERSO_RETE - 0.72, VERSO_RETE + 0.72):
    striscia((X - 0.05, z), (1.35, z))
striscia((-0.72, 0.55), (-3.4, 0.55))
striscia((-3.4, 0.55), (-3.4, -2.6))
# Davanti alla porta est: zona da lasciare libera, a righe.
for i in range(6):
    a_terra(X - 0.75, 0.0016 + i * 0.00001, VERSO_RETE - 0.62 + i * 0.25, 1.2, 0.06, "#c49a2a", 0.6, "paint")
for cx_g, cz_g, r, da_, fino in ((-2.0, 1.9, 1.1, 0.3, 2.4), (1.2, 2.2, 0.8, 3.5, 5.4), (3.2, 0.2, 0.9, 1.6, 3.6)):
    for raggio in (r, r + 0.2):
        punti = [(cx_g + raggio * math.cos(q), cz_g - raggio * math.sin(q)) for q in (da_ + (fino - da_) * i / 12 for i in range(13))]
        for i, ((xa, za), (xb, zb)) in enumerate(zip(punti, punti[1:])):
            a_terra((xa + xb) / 2, 0.0011 + i * 0.000003, (za + zb) / 2, math.hypot(xb - xa, zb - za), 0.03 + 0.015 * math.sin(i / 12 * math.pi), "#41454a", -math.atan2(zb - za, xb - xa))
# Segni delle ruote dei robottini, dalla ricarica verso il centro.
for x0 in (2.35, 3.4):
    for s in (-1, 1):
        punti = [(x0 + s * 0.22 - 1.5 * t * t, 2.9 - 2.0 * t + 0.6 * t * t) for t in (i / 10 for i in range(11))]
        for (xa, za), (xb, zb) in zip(punti, punti[1:]):
            a_terra((xa + xb) / 2, 0.001, (za + zb) / 2, math.hypot(xb - xa, zb - za), 0.045, "#383b3f", -math.atan2(zb - za, xb - xa))

# ---------------------------------------------------------------- cella del braccio grande
cx, cz, cw, cd = 0.2, -1.6, 4.2, 3.0
RX, RZ, LATO_CELLA = cx, cz, 1.25
# Fascia gialla e nera attorno alla pedana.
k.scatola((cx, 0.004, cz), (cw + 0.44, 0.008, cd + 0.44), NERO, "paint", r=0, peso=0.8)
for lato, lungo in ((0, cw + 0.44), (1, cd + 0.44)):
    n = round(lungo / 0.3)
    for i in range(n):
        a = -lungo / 2 + (i + 0.5) * lungo / n
        for s in (-1, 1):
            f = s * ((cd if lato == 0 else cw) / 2 + 0.11)
            q = [(a - 0.12, f + 0.09), (a - 0.0, f + 0.09), (a + 0.12, f - 0.09), (a - 0.0, f - 0.09)]
            if lato:
                q = [(v, u) for u, v in q][::-1]
            k.lastra([(cx + u, 0.0095, cz + v) for u, v in q], GIALLO, "paint", peso=0.6)
k.scatola((cx, 0.05, cz), (cw, 0.1, cd), "#525d6b", "metal", r=0.01, peso=1.2)
for s in (-1, 1):
    luci.scatola((cx, 0.05, cz + s * (cd / 2 + 0.002)), (cw - 0.1, 0.016, 0.006), CIANO, r=0)
    luci.scatola((cx + s * (cw / 2 + 0.002), 0.05, cz), (0.006, 0.016, cd - 0.1), CIANO, r=0)
for i in range(1, 7):
    k.scatola((cx - cw / 2 + i * 0.6, 0.1005, cz), (0.008, 0.001, cd - 0.1), NERO, r=0, peso=0.3)
for i in range(1, 5):
    k.scatola((cx, 0.1005, cz - cd / 2 + i * 0.6), (cw - 0.1, 0.001, 0.008), NERO, r=0, peso=0.3)
# Zona di lavoro disegnata a terra: fin dove arriva la pinza.
for i in range(48):
    a, b = i / 48 * math.tau, (i + 0.62) / 48 * math.tau
    p = lambda r, q: (RX + r * math.cos(q), 0.103, RZ - r * math.sin(q))
    luci.lastra([p(1.36, a), p(1.39, a), p(1.39, b), p(1.36, b)], ARANCIO, "paint")
# Barriera su tre lati, davanti i raggi di sicurezza.
for sx in (-1, 1):
    for z in (-1, 0, 1):
        k.scatola((cx + sx * (cw / 2 - 0.05), 1.0, cz + z * (cd / 2 - 0.05)), (0.06, 1.8, 0.06), NERO, "metal", r=0.008)
    k.scatola((cx + sx * (cw / 2 - 0.05), 0.42, cz), (0.03, 0.56, cd - 0.16), GRAFITE, "paint", r=0.006)
    luci.scatola((cx + sx * (cw / 2 - 0.05), 0.715, cz), (0.034, 0.012, cd - 0.2), BLU, r=0)
    for y in (0.74, 1.3, 1.87):
        k.scatola((cx + sx * (cw / 2 - 0.05), y, cz), (0.045, 0.045, cd - 0.1), NERO, "metal", r=0.006)
for x in (-1, 0, 1):
    k.scatola((cx + x * (cw / 2 - 0.05), 1.0, cz - cd / 2 + 0.05), (0.06, 1.8, 0.06), NERO, "metal", r=0.008)
k.scatola((cx, 0.42, cz - cd / 2 + 0.05), (cw - 0.16, 0.56, 0.03), GRAFITE, "paint", r=0.006)
for y in (0.74, 1.3, 1.87):
    k.scatola((cx, y, cz - cd / 2 + 0.05), (cw - 0.1, 0.045, 0.045), NERO, "metal", r=0.006)
for s in (-1, 1):
    x, z = cx + s * (cw / 2 - 0.05), cz + cd / 2 - 0.05
    k.scatola((x - s * 0.05, 0.98, z), (0.05, 1.5, 0.09), GIALLO, "paint", r=0.008)
    for i in range(5):
        luci.scatola((x - s * 0.078, 0.42 + i * 0.29, z), (0.006, 0.05, 0.03), LIME, r=0)
for i in range(5):
    luci.scatola((cx, 0.42 + i * 0.29, cz + cd / 2 - 0.05), (cw - 0.26, 0.005, 0.005), "#3f7a10", r=0)
# Colonnina delle luci di stato.
for i, tinta in enumerate(("#35a02c", "#5a3b08", "#5c1210")):
    (luci if i == 0 else k).cilindro((cx + cw / 2 - 0.05, 1.96 + i * 0.075, cz + cd / 2 - 0.05), 0.035, 0.035, 0.066, LIME if i == 0 else tinta, lati=20, r=0)
k.cilindro((cx + cw / 2 - 0.05, 2.19, cz + cd / 2 - 0.05), 0.037, 0.03, 0.02, NERO, lati=20, r=0)

# Il piedistallo resta fermo; il resto del braccio lo muove il gioco.
segno = k.segna()
braccio.base(k)
k.trasforma(segno, Matrix.Translation(P(RX, 0.1, RZ)))
luci.cilindro((RX, 0.532, RZ), 0.305, 0.305, 0.014, CIANO, lati=40, r=0)
SPALLA = 0.1 + braccio.SPALLA
mobili = []
if MODO != "conta":
    for nome, fai, dove in (
        ("torso", braccio.torso, (0, 0)), ("omero", braccio.omero, (0, 0)), ("avambraccio", braccio.avambraccio, (0, braccio.OMERO)),
        ("mano", braccio.mano, (braccio.AVAMBRACCIO, braccio.OMERO)),
    ):
        c = Cantiere(nome)
        fai(c)
        if nome in braccio.FINI:
            braccio.FINI[nome](c)
        c.trasforma((0, 0), Matrix.Translation(P(RX + dove[0], SPALLA + dove[1], RZ)))
        mobili.append(c.oggetto(materiale_colori(f"m-{nome}")))
        mobili[-1].name = nome


def collo(c, x, y, z, lato, tinta, ry=0.0):
    """Cassetta da spostare, con coperchio, maniglie ed etichetta."""
    c.scatola((x, y + lato / 2, z), (lato, lato, lato), tinta, r=0.012, giri=2, ry=ry)
    co, si = math.cos(ry), math.sin(ry)
    q = lambda px, py, pz: (x + px * co + pz * si, y + py, z - px * si + pz * co)
    c.scatola((x, y + lato * 0.86, z), (lato + 0.014, 0.03, lato + 0.014), NERO, r=0.006, ry=ry)
    # Bordo rialzato del coperchio e zoccolino.
    for s_ in (-1, 1):
        c.scatola(q(0, lato + 0.004, s_ * (lato / 2 - 0.009)), (lato, 0.01, 0.014), tinta, r=0, ry=ry)
        c.scatola(q(s_ * (lato / 2 - 0.009), lato + 0.004, 0), (0.014, 0.01, lato - 0.036), tinta, r=0, ry=ry)
    c.scatola(q(0, 0.012, 0), (lato + 0.01, 0.024, lato + 0.01), tinta, r=0, ry=ry)
    # Nervature agli spigoli di ogni faccia, maniglia a tacca sui fianchi.
    for s_ in (-1, 1):
        for t_ in (-0.36, 0.36):
            c.scatola(q(t_ * lato, lato * 0.42, s_ * (lato / 2 + 0.004)), (lato * 0.08, lato * 0.74, 0.01), tinta, r=0, ry=ry)
            c.scatola(q(s_ * (lato / 2 + 0.004), lato * 0.42, t_ * lato), (0.01, lato * 0.74, lato * 0.08), tinta, r=0, ry=ry)
        c.scatola(q(s_ * (lato / 2 + 0.002), lato * 0.62, 0), (0.008, lato * 0.13, lato * 0.4), "#1c1f23", r=0, ry=ry)
        c.scatola(q(s_ * (lato / 2 + 0.009), lato * 0.7, 0), (0.012, lato * 0.045, lato * 0.46), tinta, r=0, ry=ry)
    c.scatola((x, y + lato * 0.45, z), (lato * 0.5, lato * 0.36, lato + 0.006), BIANCO, r=0, ry=ry)
    c.scatola((x, y + lato * 0.5, z), (lato * 0.36, 0.014, lato + 0.01), NERO, r=0, ry=ry)
    c.scatola((x, y + lato * 0.4, z), (lato * 0.36, 0.014, lato + 0.01), NERO, r=0, ry=ry)


COLLO, PIANO_CELLA = 0.26, 0.76
c = Cantiere("collo")
collo(c, RX + LATO_CELLA, PIANO_CELLA, RZ, COLLO, "#2d6cb0")
if MODO != "conta":
    mobili.append(c.oggetto(materiale_colori("m-collo")))
    mobili[-1].name = "collo"
# Nastro a rulli a sinistra.
nx = RX - LATO_CELLA
for s in (-1, 1):
    k.scatola((nx + s * 0.24, PIANO_CELLA - 0.05, cz), (0.03, 0.12, 2.6), GRAFITE, "metal", r=0.006)
    luci.scatola((nx + s * 0.257, PIANO_CELLA - 0.05, cz), (0.004, 0.012, 2.5), BLU, r=0)
    for z in (-1.1, 0, 1.1):
        k.scatola((nx + s * 0.22, 0.38, cz + z), (0.05, 0.56, 0.05), NERO, "metal", r=0.006)
for i in range(22):
    k.cilindro((nx, PIANO_CELLA - 0.03, cz - 1.22 + i * 0.116), 0.03, 0.03, 0.45, ACCIAIO, "metal", 10, r=0, rz=math.pi / 2)
collo(k, nx, PIANO_CELLA, cz - 0.62, COLLO, ARANCIO, 0.06)
collo(k, nx, PIANO_CELLA, cz - 1.02, COLLO, "#2d6cb0", -0.05)
collo(k, nx, PIANO_CELLA, cz + 0.72, COLLO, "#6f8f3a", 0.04)
# Tavolo d'arrivo a destra.
ax = RX + LATO_CELLA
k.scatola((ax, PIANO_CELLA - 0.02, cz), (0.72, 0.04, 2.1), "#6d7883", "metal", r=0.006, peso=1.3)
for sx in (-1, 1):
    for z in (-0.95, 0.95):
        k.scatola((ax + sx * 0.3, 0.42, cz + z), (0.05, 0.64, 0.05), NERO, "metal", r=0.006)
    k.scatola((ax + sx * 0.3, 0.3, cz), (0.04, 0.04, 1.9), NERO, "metal", r=0.004)
for z, tinta, a in ((-0.76, "#2d6cb0", 0.0), (-0.44, ARANCIO, 0.05), (0.5, ARANCIO, -0.04), (0.82, "#6f8f3a", 0.03)):
    collo(k, ax, PIANO_CELLA, cz + z, COLLO, tinta, a)
collo(k, ax + 0.01, PIANO_CELLA + COLLO, cz - 0.6, COLLO, "#6f8f3a", 0.1)
for s in (-1, 1):
    for u in (-1, 1):
        luci.scatola((ax + s * 0.17, PIANO_CELLA + 0.001, cz + u * 0.15), (0.03, 0.002, 0.08), LIME, r=0)
        luci.scatola((ax + s * 0.15, PIANO_CELLA + 0.001, cz + u * 0.18), (0.07, 0.002, 0.02), LIME, r=0)

# ---------------------------------------------------------------- schermo e quadro sul muro nord
pezzo("nord", cx, 3.05, 0.06, (4.5, 1.86, 0.1), NERO, r=0.014)
for s in (-1, 1):
    pezzo("nord", cx + s * 2.27, 3.05, 0.07, (0.02, 1.86, 0.06), BLU, dove=luci, r=0)
luce((cx, 3.05, -Z + 0.2), (4.2, 1.6), 14, "#5fb4ff", (0, -0.15, 1))
k.scatola((3.15, 1.0, -3.78), (0.9, 1.9, 0.5), "#5d6b7c", "paint", r=0.014, giri=2, peso=1.2)
k.scatola((3.15, 0.05, -3.78), (0.92, 0.1, 0.52), NERO, r=0.006)
k.scatola((3.15, 1.0, -3.525), (0.8, 1.74, 0.016), "#687789", "paint", r=0.006, peso=1.4)
k.scatola((3.15, 1.52, -3.512), (0.42, 0.3, 0.02), NERO, r=0.006)
luci.scatola((3.15, 1.52, -3.5), (0.38, 0.26, 0.004), "#124a80", r=0)
for i in range(7):
    luci.scatola((3.0 + i * 0.05, 1.42 + 0.02 * ((i * 5) % 7), -3.496), (0.03, 0.04 * ((i * 5) % 7) + 0.03, 0.002), CIANO if i % 3 else LIME, r=0)
for i, tinta in enumerate((LIME, CIANO, ARANCIO)):
    luci.cilindro((2.95 + i * 0.13, 1.24, -3.508), 0.018, 0.018, 0.01, tinta, lati=18, r=0, rx=math.pi / 2)
k.cilindro((3.38, 1.24, -3.505), 0.045, 0.045, 0.02, GIALLO, lati=26, r=0.003, rx=math.pi / 2)
k.cilindro((3.38, 1.24, -3.485), 0.032, 0.036, 0.03, "#c8241c", lati=26, r=0.005, rx=math.pi / 2)
for i in range(6):
    k.scatola((3.15, 0.4 + i * 0.035, -3.514), (0.5, 0.012, 0.006), NERO, r=0)
k.tubo([(2.9, 1.95, -3.8), (2.9, 4.3, -3.8), (2.9, 4.3, 1.8)], 0.024, NERO, "fabric", 8, curva=0.2, peso=0.5)
k.tubo([(2.7, 0.06, -3.7), (2.45, 0.02, -3.5), (2.3, 0.02, -3.0), (1.4, 0.13, -2.4), (RX + 0.4, 0.13, RZ - 0.2)], 0.028, NERO, "fabric", 8, curva=0.15, peso=0.6)



def piano_acciaio(x, alto, z, w, d):
    """Lamiera d'acciaio sul banco: graffi, aloni e il bordo dove la mano ha tolto la finitura."""
    k.scatola((x, alto - 0.022, z), (w, 0.044, d), "#878d94", "metal", r=0.008, peso=1.8)
    y = alto + 0.0004
    for i in range(int(w * d * 22)):
        lungo, giro = caso.uniform(0.05, 0.22), caso.uniform(-0.35, 0.35) + (0 if w > d else math.pi / 2)
        a_terra(x + caso.uniform(-0.5, 0.5) * (w - 0.24), y + i * 0.000004, z + caso.uniform(-0.5, 0.5) * (d - 0.24), lungo, 0.0035,
                ("#b4bac1", "#6c7279", "#a6acb3")[i % 3], giro, "metal")
    for lato_ in range(4):
        lungo = w if lato_ < 2 else d
        for i in range(int(lungo * 9)):
            q, s_ = caso.uniform(-0.48, 0.48) * lungo, -1 if lato_ % 2 else 1
            px, pz = (x + q, z + s_ * (d / 2 - 0.017)) if lato_ < 2 else (x + s_ * (w / 2 - 0.017), z + q)
            a_terra(px, y + 0.0008 + i * 0.000004, pz, caso.uniform(0.03, 0.1), caso.uniform(0.008, 0.018), ("#c2c7cd", "#b3b8bf")[i % 2], 0 if lato_ < 2 else math.pi / 2, "metal", storto=0.5)


# ---------------------------------------------------------------- banco di prova con il braccio piccolo
PIANO = 0.9
bx, bz, bw, bd = -3.45, -3.4, 2.4, 1.0
piano_acciaio(bx, PIANO, bz, bw, bd)
for sx in (-1, 1):
    for sz in (-1, 1):
        k.scatola((bx + sx * (bw / 2 - 0.06), (PIANO - 0.044) / 2, bz + sz * (bd / 2 - 0.06)), (0.06, PIANO - 0.044, 0.06), NERO, "metal", r=0.006)
    k.scatola((bx + sx * (bw / 2 - 0.06), 0.16, bz), (0.05, 0.05, bd - 0.16), NERO, "metal", r=0.004)
    k.scatola((bx + sx * (bw / 2 - 0.03), 1.5, bz - bd / 2 + 0.06), (0.045, 1.2, 0.045), NERO, "metal", r=0.006)
    k.scatola((bx + sx * (bw / 2 - 0.03), 2.08, bz - 0.18), (0.045, 0.045, 0.6), NERO, "metal", r=0.006)
k.scatola((bx, 2.08, bz + 0.12), (bw - 0.02, 0.05, 0.07), NERO, "metal", r=0.008)
luci.scatola((bx, 2.052, bz + 0.12), (bw - 0.12, 0.008, 0.045), "#f3f7ff", r=0)
luce((bx, 2.04, bz + 0.12), (bw - 0.12, 0.05), 12, "#f1f5ff")
k.scatola((bx, PIANO - 0.07, bz + bd / 2 - 0.05), (bw - 0.18, 0.05, 0.03), NERO, "metal", r=0.004)
luci.scatola((bx, PIANO - 0.07, bz + bd / 2 - 0.032), (bw - 0.24, 0.014, 0.006), LIME, r=0)
k.scatola((bx, 0.2, bz - 0.1), (bw - 0.1, 0.03, bd - 0.36), "#6b7077", "metal", r=0.006, peso=1.1)
k.scatola((bx, 0.006, bz + 1.0), (2.1, 0.012, 0.85), "#2c3034", "fabric", r=0.004, peso=1.1)
P0 = PIANO + 0.001
# Piastra millimetrata, braccio, divisorio, vassoio.
k.scatola((bx - 0.15, P0 + 0.006, bz + 0.05), (1.5, 0.012, 0.74), "#2b323a", "metal", r=0.003, peso=1.6)
for i in range(1, 15):
    k.scatola((bx - 0.9 + i * 0.1, P0 + 0.0125, bz + 0.05), (0.003, 0.001, 0.72), "#5d6a78", r=0)
for i in range(1, 8):
    k.scatola((bx - 0.15, P0 + 0.0125, bz - 0.35 + i * 0.1), (1.48, 0.001, 0.003), "#5d6a78", r=0)
braccio.monta(k, (bx - 0.55, P0 + 0.012, bz + 0.05), 0.42, 0.0, math.radians(78), math.radians(-14), 0.02)
collo(k, bx + 0.05, P0 + 0.012, bz + 0.05, 0.1, ARANCIO)
k.scatola((bx + 0.24, P0 + 0.09, bz + 0.05), (0.02, 0.16, 0.36), GIALLO, "paint", r=0.004)
for i in range(3):
    k.scatola((bx + 0.24, P0 + 0.04 + i * 0.05, bz + 0.05), (0.022, 0.018, 0.362), NERO, r=0)
k.scatola((bx + 0.43, P0 + 0.018, bz + 0.05), (0.2, 0.012, 0.24), "#3f8f2f", r=0.003)
for s in (-1, 1):
    k.scatola((bx + 0.43 + s * 0.1, P0 + 0.032, bz + 0.05), (0.01, 0.04, 0.24), "#3f8f2f", r=0.002)
    k.scatola((bx + 0.43, P0 + 0.032, bz + 0.05 + s * 0.12), (0.21, 0.04, 0.01), "#3f8f2f", r=0.002)
# Arresto di emergenza e pulsantiera.
k.scatola((bx + 0.78, P0 + 0.035, bz + 0.3), (0.13, 0.07, 0.13), GIALLO, r=0.01, giri=2)
k.cilindro((bx + 0.78, P0 + 0.082, bz + 0.3), 0.026, 0.026, 0.03, ACCIAIO, "metal", 20, r=0)
k.cilindro((bx + 0.78, P0 + 0.108, bz + 0.3), 0.046, 0.05, 0.03, "#c8241c", lati=30, r=0.008)
k.scatola((bx + 0.98, P0 + 0.018, bz + 0.27), (0.17, 0.03, 0.26), NERO, r=0.01, giri=2, ry=-0.15)
luci.scatola((bx + 0.985, P0 + 0.035, bz + 0.22), (0.13, 0.003, 0.11), "#1b5f9e", r=0, ry=-0.15)
for i in range(6):
    k.cilindro((bx + 0.93 + (i % 3) * 0.045, P0 + 0.037, bz + 0.31 + (i // 3) * 0.045), 0.013, 0.013, 0.012, (LIME, ARANCIO, BIANCO)[i % 3], lati=14, r=0)
k.tubo([(bx + 0.98, P0 + 0.02, bz + 0.14), (bx + 0.95, P0 + 0.01, bz - 0.1), (bx + 0.6, P0 + 0.01, bz - 0.36), (bx - 0.3, P0 + 0.01, bz - 0.36), (bx - 0.62, P0 + 0.03, bz - 0.06)], 0.008, NERO, "fabric", 6, curva=0.06)
# Schermo del programma: la figura la mette il gioco (robotics/index.ts).
mx, mz, mg = bx + 0.72, bz - 0.24, -0.3
q = lambda px, py, pz: (mx + px * math.cos(mg) + pz * math.sin(mg), 1.32 + py, mz - px * math.sin(mg) + pz * math.cos(mg))
k.scatola(q(0, 0, 0), (0.62, 0.38, 0.026), NERO, r=0.008, giri=2, ry=mg)
k.scatola(q(0, 0, -0.026), (0.3, 0.18, 0.03), FERRO, r=0.01, ry=mg)
k.scatola(q(0, -0.24, -0.045), (0.045, 0.36, 0.016), FERRO, "metal", r=0.004, ry=mg)
k.scatola(q(0, P0 + 0.006 - 1.32, -0.02), (0.24, 0.012, 0.17), FERRO, "metal", r=0.004, ry=mg)
posa("metal_stool_02", (-1.95, 0, -3.35), ry=0.4, peso=1.4)

# ---------------------------------------------------------------- due lampade vere sui lati
# Una sul banco col braccio smontato, appesa; una davanti alle pinze, su un braccio che esce dal muro.
for (ax, ay, az), (lx, ly, lz), appesa, potenza in (
    ((4.14, 2.18, -0.95), (4.6, 0.92, -0.95), (4.14, 5.04, -0.95), 45),
    ((-4.1, 2.74, -1.9), (-5.0, 1.78, -1.9), (-5.09, 2.95, -1.9), 25),
):
    lungo = math.dist((ax, ay, az), (lx, ly, lz))
    asse = ((lx - ax) / lungo, (ly - ay) / lungo, (lz - az) / lungo)
    lungo_asse = lambda q: (ax + asse[0] * q, ay + asse[1] * q, az + asse[2] * q)
    giro = math.atan2(asse[0], -asse[1])
    k.cilindro(lungo_asse(-0.065), 0.16, 0.05, 0.13, "#2b2f36", "metal", 12, r=0, rz=giro)
    luci.cilindro(lungo_asse(0.004), 0.158, 0.158, 0.012, "#ffc27a", lati=12, r=0, rz=giro)
    k.tubo([lungo_asse(-0.14), appesa], 0.012, NERO, "metal", 4)
    luce(lungo_asse(0.03), (0.22, 0.22), potenza, "#ffb45a", asse)

# ---------------------------------------------------------------- pinze appese accanto alla porta
px = -3.1
pezzo("sud", -px, 2.05, 0.03, (2.7, 1.35, 0.03), "#59626e", "paint", r=0.006, peso=1.2)
for y in (1.36, 2.74):
    pezzo("sud", -px, y, 0.05, (2.76, 0.05, 0.08), NERO, r=0.006)
pezzo("sud", -px, 2.705, 0.075, (2.6, 0.01, 0.03), BIANCO, dove=luci, r=0)
luce((px, 2.69, Z - 0.11), (2.6, 0.03), 13, "#f4f6ff", (0, -1, -0.35))
for i in range(4):
    segno = k.segna()
    braccio.mano(k, (0, 0.03, -0.03, 0.05)[i])
    k.trasforma(segno, Matrix.Translation(P(px - 0.98 + i * 0.6, 2.42, Z - 0.13)) @ Matrix.Scale(1.15, 4))
    k.scatola((px - 0.98 + i * 0.6, 2.44, Z - 0.06), (0.16, 0.06, 0.06), NERO, "metal", r=0.006)
    k.scatola((px - 0.98 + i * 0.6, 1.72, Z - 0.05), (0.26, 0.07, 0.008), BIANCO, r=0)
    k.scatola((px - 1.02 + i * 0.6, 1.72, Z - 0.055), (0.14, 0.014, 0.004), NERO, r=0)
for i, x in enumerate((1.05, 1.15, 1.25)):
    posa("screwdrivers_02", (px + x, 2.35, Z - 0.05), solo=["screwdrivers_02_a" if i % 2 else "screwdrivers_02_b"], centro=(0, 0, 0) if i % 2 else (-0.075, 0, 0), rx=math.pi / 2, scala=1.25, peso=2)


# ---------------------------------------------------------------- pinze di ricambio a ovest
RU = 1.9  # lungo il muro ovest: z = -RU
pezzo("ovest", RU, 1.75, 0.075, (1.9, 1.05, 0.026), "#868d95", "metal", r=0.008, peso=1.1)
for y in (1.2, 2.3):
    pezzo("ovest", RU, y, 0.085, (1.96, 0.045, 0.05), TRAVE, "paint", r=0.006)
for i in range(5):
    u = RU - 0.72 + i * 0.36
    x, z = -X + 0.2, -u
    pezzo("ovest", u, 2.06, 0.115, (0.07, 0.06, 0.08), NERO, r=0.006)
    k.cilindro((x, 1.97, z), 0.06, 0.06, 0.07, ACCIAIO, "metal", 18, r=0.006)
    k.cilindro((x, 1.9, z), 0.046, 0.046, 0.07, (ARANCIO, NERO, ACCIAIO, ARANCIO, GRAFITE)[i], "metal", 18, r=0.004)
    if i == 0:  # pinza parallela
        k.scatola((x, 1.835, z), (0.07, 0.05, 0.17), NERO, "metal", r=0.008)
        for s_ in (-1, 1):
            k.scatola((x, 1.74, z + s_ * 0.06), (0.03, 0.15, 0.022), ACCIAIO, "metal", r=0.004)
            k.scatola((x, 1.685, z + s_ * 0.046), (0.032, 0.04, 0.012), "#2b2f34", r=0.003)
    elif i == 1:  # tre dita
        for j in range(3):
            a = j / 3 * math.tau + 0.5
            k.tubo([(x + 0.035 * math.cos(a), 1.87, z + 0.035 * math.sin(a)), (x + 0.085 * math.cos(a), 1.78, z + 0.085 * math.sin(a)), (x + 0.04 * math.cos(a), 1.69, z + 0.04 * math.sin(a))], 0.012, ACCIAIO, "metal", 7, curva=0.03)
    elif i == 2:  # ventose
        k.scatola((x, 1.845, z), (0.09, 0.022, 0.22), GRAFITE, "metal", r=0.006)
        for s_ in (-1, 0, 1):
            k.cilindro((x, 1.805, z + s_ * 0.08), 0.008, 0.008, 0.06, ACCIAIO, "metal", 8, r=0)
            k.cilindro((x, 1.765, z + s_ * 0.08), 0.018, 0.034, 0.028, "#25282c", "fabric", 14, r=0.003)
        k.tubo([(x, 1.856, z - 0.09), (x + 0.07, 1.9, z - 0.04), (x, 1.94, z)], 0.008, BLU, "fabric", 6, curva=0.03)
    elif i == 3:  # saldatore
        k.tubo([(x, 1.87, z), (x, 1.79, z), (x, 1.715, z + 0.05), (x, 1.68, z + 0.11)], 0.018, "#b7793a", "metal", 10, curva=0.05)
        k.tubo([(x, 1.68, z + 0.11), (x, 1.662, z + 0.14)], 0.009, ACCIAIO, "metal", 8)
    else:  # elettromagnete
        k.cilindro((x, 1.835, z), 0.075, 0.075, 0.06, "#8d5a2b", "metal", 22, r=0.006)
        k.cilindro((x, 1.795, z), 0.085, 0.085, 0.022, ACCIAIO, "metal", 22, r=0.004)
        k.tubo([(x + 0.06, 1.86, z), (x + 0.1, 1.95, z), (x + 0.02, 2.0, z)], 0.007, NERO, "fabric", 6, curva=0.03)
    pezzo("ovest", u, 1.46, 0.092, (0.22, 0.07, 0.006), BIANCO, r=0)
    pezzo("ovest", u - 0.03, 1.46, 0.096, (0.11, 0.014, 0.002), NERO, r=0)
# Canalina a scaletta: due sponde, i pioli e quattro cavi che scendono nel quadro.
CU = 3.05
for s_ in (-1, 1):
    pezzo("ovest", CU + s_ * 0.17, (ALTO + 1.5) / 2, 0.1, (0.022, ALTO - 1.5, 0.07), "#aab0b6", "metal", r=0.003, peso=0.6)
for i in range(11):
    pezzo("ovest", CU, 1.6 + i * 0.32, 0.08, (0.34, 0.022, 0.012), "#8d939a", "metal", r=0, peso=0.4)
for j, tinta in enumerate((NERO, BLU, ARANCIO, NERO)):
    z = -CU - 0.09 + j * 0.06
    k.tubo([(-X + 0.105, ALTO, z), (-X + 0.1, 3.4, z + 0.012 * (j % 2)), (-X + 0.11, 2.3, z - 0.008), (-X + 0.1, 1.45, z)], 0.017, tinta, "fabric", 6, curva=0.2, peso=0.5)
pezzo("ovest", CU, 1.28, 0.13, (0.46, 0.38, 0.15), "#5d6b7c", "paint", r=0.016, peso=1.0)
pezzo("ovest", CU + 0.12, 1.34, 0.208, (0.05, 0.05, 0.01), LIME, dove=luci, r=0)

# ---------------------------------------------------------------- ricarica dei robottini
def robottino(x, z, giro, tinta, occhi):
    c, s = math.cos(giro), math.sin(giro)
    q = lambda px, py, pz: (x + px * c + pz * s, py, z - px * s + pz * c)
    k.scatola(q(0, 0.36, 0), (0.44, 0.36, 0.56), GRIGIO, r=0.07, giri=4, ry=giro, peso=1.5)
    k.scatola(q(0, 0.175, 0), (0.38, 0.09, 0.5), NERO, r=0.02, giri=2, ry=giro)
    k.scatola(q(0, 0.555, -0.03), (0.4, 0.05, 0.46), tinta, r=0.022, giri=3, ry=giro)
    k.scatola(q(0, 0.4, 0.262), (0.33, 0.2, 0.05), NERO, r=0.022, giri=3, ry=giro)
    for sx in (-1, 1):
        luci.scatola(q(sx * 0.07, 0.42, 0.289), (0.045, 0.07, 0.004), occhi, r=0, ry=giro)
        for pz in (-0.19, 0.0, 0.19):
            k.cilindro(q(sx * 0.225, 0.1, pz), 0.1, 0.1, 0.07, "#2b2f34", "fabric", 22, r=0.014, rz=math.pi / 2, ry=giro)
            k.cilindro(q(sx * 0.262, 0.1, pz), 0.05, 0.046, 0.01, ACCIAIO, "metal", 18, rz=math.pi / 2, ry=giro)
        k.scatola(q(sx * 0.222, 0.4, -0.05), (0.012, 0.05, 0.3), tinta, r=0.004, ry=giro)
    luci.scatola(q(0, 0.33, 0.289), (0.09, 0.012, 0.004), occhi, r=0, ry=giro)
    k.tubo([q(0.14, 0.57, -0.2), q(0.14, 0.86, -0.22)], 0.006, NERO, lati=6)
    luci.cilindro(q(0.14, 0.87, -0.22), 0.016, 0.016, 0.02, tinta, lati=12, r=0)


for x, tinta, giro in ((2.35, ARANCIO, math.pi + 0.12), (3.4, BLU, math.pi - 0.1)):
    k.scatola((x, 0.012, 3.4), (0.8, 0.024, 1.0), NERO, "metal", r=0.006)
    for s in (-1, 1):
        luci.scatola((x + s * 0.385, 0.026, 3.4), (0.014, 0.004, 0.94), LIME, r=0)
    k.scatola((x, 0.62, Z - 0.09), (0.62, 1.1, 0.16), "#5d6b7c", "paint", r=0.02, giri=2)
    luci.scatola((x, 0.95, Z - 0.173), (0.3, 0.24, 0.004), "#17406b", r=0)
    # Batteria che si riempie.
    for i in range(4):
        luci.scatola((x - 0.09 + i * 0.06, 0.95, Z - 0.177), (0.04, 0.12, 0.002), LIME if i < (3 if x < 3 else 2) else "#2b5a86", r=0)
    k.tubo([(x + 0.2, 0.7, Z - 0.17), (x + 0.24, 0.6, Z - 0.26), (x + 0.2, 0.3, Z - 0.28), (x + 0.1, 0.35, Z - 0.42)], 0.012, NERO, "fabric", 8, curva=0.05)
    robottino(x, 3.36, giro, tinta, CIANO)

# ---------------------------------------------------------------- piano dei pezzi a est
wx, wz, wl, wd = 4.66, -1.5, 3.6, 0.75
piano_acciaio(wx, PIANO, wz, wd, wl)
for i in range(4):
    z = wz - wl / 2 + 0.45 + i * 0.9
    if i == 2:
        k.scatola((wx + 0.1, 0.4, z), (0.5, 0.03, 0.88), "#6b7077", "metal", r=0.004)
        continue
    k.scatola((wx + 0.02, 0.46, z), (wd - 0.12, 0.8, 0.88), "#5d6b7c", "paint", r=0.008)
    for j, h in enumerate((0.16, 0.16, 0.2, 0.2)):
        y = 0.84 - sum((0.16, 0.16, 0.2, 0.2)[:j]) - h / 2
        k.scatola((wx - 0.318, y, z), (0.02, h - 0.012, 0.85), "#687789", "paint", r=0.005)
        k.scatola((wx - 0.335, y + h / 2 - 0.04, z), (0.018, 0.016, 0.4), ACCIAIO, "metal", r=0.004)
k.scatola((wx + 0.02, 0.04, wz), (wd - 0.16, 0.08, wl - 0.04), NERO, r=0.004)


def ruota(x, y, z, r, denti, spesso, tinta):
    k.cilindro((x, y + spesso / 2, z), r, r, spesso, tinta, "metal", 28, r=0.002)
    for i in range(denti):
        a = i / denti * math.tau
        k.scatola((x + (r + 0.008) * math.cos(a), y + spesso / 2, z - (r + 0.008) * math.sin(a)), (0.022, spesso, 0.016), tinta, "metal", r=0, ry=a)
    k.cilindro((x, y + spesso + 0.002, z), r * 0.36, r * 0.36, 0.012, NERO, "metal", 20, r=0.002)


ruota(4.5, P0, -1.7, 0.09, 18, 0.03, ACCIAIO)
ruota(4.6, P0, -1.52, 0.06, 13, 0.03, "#b58a2c")
ruota(4.72, P0, -1.77, 0.045, 10, 0.05, ACCIAIO)
for i in range(3):
    z = -1.22 + i * 0.2
    k.cilindro((4.62, P0 + 0.055, z), 0.055, 0.055, 0.15, (NERO, "#1f5fae", ARANCIO)[i], "metal", 26, r=0.006, rz=math.pi / 2)
    k.cilindro((4.52, P0 + 0.055, z), 0.04, 0.04, 0.05, ACCIAIO, "metal", 22, r=0.003, rz=math.pi / 2)
    k.cilindro((4.47, P0 + 0.055, z), 0.009, 0.009, 0.07, ACCIAIO, "metal", 12, r=0, rz=math.pi / 2)
# Avambraccio smontato sul suo cavalletto.
for z in (-0.48, 0.04):
    k.scatola((4.62, P0 + 0.07, z), (0.2, 0.14, 0.03), NERO, "metal", r=0.004)
segno = k.segna()
braccio.avambraccio(k)
k.trasforma(segno, Matrix.Translation(P(4.62, P0 + 0.23, -0.56)) @ Matrix.Rotation(-math.pi / 2, 4, "Z") @ Matrix.Scale(0.75, 4))
posa("classic_laptop", (4.6, P0, -2.25), ry=-math.pi / 2 + 0.15, scala=0.72, peso=2)
posa("metal_tool_chest", (4.68, P0, -2.92), ry=-math.pi / 2, scala=0.9, peso=1.5)
posa("pliers", (4.42, P0 + 0.012, -1.98), ry=0.5, scala=1.1, peso=2)
cassetta(k, (4.72, 0.42, -1.05), ry=math.pi / 2, scala=0.9, peso=1.1)

# ---------------------------------------------------------------- scaffale a ovest
for dz in (-0.7, 0.7):
    posa("steel_frame_shelves_01", (-4.7, 0, 1.1 + dz), ry=math.pi / 2, scala=0.115, peso=1.0)
for j, y in enumerate((0.153, 0.734, 1.317, 1.899, 2.449)):
    z = -0.05
    while z < 2.2:
        scelta = random.random()
        if j in (2, 3) and scelta < 0.45:
            collo(k, -4.68, y, z, 0.24, (ARANCIO, "#2d6cb0", "#6f8f3a")[random.randrange(3)], random.uniform(-0.1, 0.1))
            z += 0.33
        elif scelta < 0.55 and j < 4:
            cassetta(k, (-4.7, y, z + 0.1), ry=math.pi / 2, scala=0.95, peso=1.1)
            z += 0.56
        elif scelta < 0.85:
            posa("cardboard_box_01", (-4.7, y, z + 0.08), ry=random.uniform(-0.12, 0.12), scala=0.85, peso=1.1)
            z += 0.5
        else:
            z += 0.3
# In un capannone, al posto delle piante: estintore col suo cartello e scala a libro.
ex, ez = -4.72, 3.35
k.cilindro((ex, 0.33, ez), 0.11, 0.11, 0.56, "#b8261d", "paint", 20, r=0.04, peso=1.5)
k.cilindro((ex, 0.65, ez), 0.035, 0.035, 0.08, NERO, "metal", 14, r=0.006)
k.scatola((ex + 0.04, 0.71, ez), (0.13, 0.02, 0.035), NERO, "metal", r=0.006)
k.tubo([(ex, 0.66, ez + 0.04), (ex + 0.06, 0.6, ez + 0.13), (ex + 0.08, 0.34, ez + 0.125), (ex + 0.05, 0.22, ez + 0.115)], 0.016, NERO, "fabric", 8, curva=0.06)
k.scatola((ex + 0.106, 0.36, ez), (0.012, 0.2, 0.11), BIANCO, r=0.004)
pezzo("ovest", -ez, 1.25, 0.064, (0.24, 0.24, 0.012), "#b8261d", r=0.006)
pezzo("ovest", -ez, 1.25, 0.072, (0.07, 0.16, 0.002), BIANCO, r=0)
sx_, sz_ = 4.62, 3.55
for lato_ in (-1, 1):
    for s in (-1, 1):
        k.tubo([(sx_ + lato_ * 0.34, 0.02, sz_ + s * 0.2), (sx_ + lato_ * 0.04, 1.5, sz_ + s * 0.17)], 0.02, "#b4b9bf", "metal", 6)
for i in range(4):
    y = 0.28 + i * 0.3
    k.scatola((sx_ - 0.34 + 0.3 * (y / 1.5), y, sz_), (0.09, 0.025, 0.4 - 0.03 * (y / 1.5)), "#b4b9bf", "metal", r=0.004)
k.scatola((sx_, 1.52, sz_), (0.2, 0.05, 0.4), ARANCIO, "paint", r=0.012)

# ---------------------------------------------------------------- unione
pezzi = unisci(k, luci, posati)
if MODO == "conta":
    sys.exit()
for ob in mobili:
    # Si muovono: la loro ombra non può restare sul pavimento.
    ob.visible_shadow = ob.visible_diffuse = False

stanza.cielo((0.3, -0.62, 0.72), 1.5)
# Di giorno pieno fuori la stanza si appiattisce: dalle finestre entra poco.
next(n for n in bpy.context.scene.world.node_tree.nodes if n.type == "BACKGROUND").inputs[1].default_value = 1.1

if MODO == "prova":
    fotografa(USCITA, (
        ("porta", (0.3, 1.9, 3.9), (0.1, 1.8, -2), 17), ("banco", (-2.5, 1.75, -1.2), (-3.5, 1.05, -3.5), 24),
        ("robottini", (0.2, 1.8, 0.6), (3.6, 0.6, 3.4), 18), ("finestra", (-2.6, 2.0, 2.4), (4.8, 1.2, 0.2), 18),
        ("ovest", (2.6, 1.9, 0.9), (-4.2, 1.2, 2.4), 18), ("cella", (-1.2, 1.7, 1.0), (0.6, 1.2, -1.6), 22),
    ))
    sys.exit()

cuoci_stanza(*pezzi, USCITA, LATO, CAMPIONI, mobili, vetri={"vetro": stanza.vetri})
