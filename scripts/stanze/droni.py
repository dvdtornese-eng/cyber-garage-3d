"""Droni: modella, arreda, cuoce la luce, esporta.

blender -b --factory-startup -P droni.py -- <ridotti> <uscita> [conta|prova|bozza|finale]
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
ELENCO = json.loads((Path(__file__).parent / "droni.json").read_text())["modelli"]
LATO, CAMPIONI = {"conta": (0, 1), "prova": (0, 64), "bozza": (1536, 96), "finale": (1536, 512)}[MODO]
random.seed(6)
bpy.ops.wm.read_factory_settings(use_empty=True)
cicli(CAMPIONI)

# Pianta: le stesse misure stanno in src/content/rooms/garage-drones.ts.
X, Z, ALTO = 7.1, 3.6, 5.05
PORTA_ALTA = 2.9
VERSO_STAMPA = 1.5  # lungo la parete sud `u` cresce verso ovest
VANI = {
    "nord": [(2.75, 2.5, 1.3, 4.3), (5.55, 2.5, 1.3, 4.3)], "ovest": [],
    "sud": [(VERSO_STAMPA, 2.0, 0, PORTA_ALTA)],
    "est": [(0.0, 4.6, 1.3, 4.3)],
}

NERO, FERRO, ACCIAIO, QUERCIA, GRAFITE = "#23262b", "#3a3f47", "#a9adb2", "#c08f5c", "#46556b"
ARANCIO = "#fa9f0b"
BLU, CIANO, BIANCO, CALCE = "#1f8bff", "#38d0ff", "#dfe3e6", "#c9ced4"
PETROLIO, ARDESIA, TELA, GHIACCIO = "#2f6673", "#6d767d", "#3d5560", "#bfe4ec"

k = Cantiere("droni")
luci = Cantiere("luci")
m = Magazzino(RIDOTTI, ELENCO)
posati = []
posa = lambda *a, **b: posati.extend(m.posa(*a, **b))
stanza = Stanza(k, luci, X, Z, ALTO, VANI)
pezzo = stanza.pezzo

# ---------------------------------------------------------------- guscio
RETE = 0.7  # x della rete: a est si vola, a ovest si costruisce
TRALICCIO, FUGA = "#eef1f3", "#47606f"
GOMMA_OFFICINA, GOMMA_VOLO = ("#7a858b", "#687279"), ("#4f6b74", "#496470")
CAMMINO = ((-1.5, 3.6), (-2.3, 1.1), (-4.0, -1.9))  # dalla porta al banco
passi = random.Random(31)


def dal_cammino(x, z):
    lontano = []
    for (ax, az), (bx_, bz_) in zip(CAMMINO, CAMMINO[1:]):
        dx, dz = bx_ - ax, bz_ - az
        q = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
        lontano.append(math.hypot(x - ax - q * dx, z - az - q * dz))
    return min(lontano)


def consumata(tinta, x, z):
    """La gomma dove si cammina: più spenta e scura, a chiazze."""
    quanto = max(0, min(1, (0.95 - dal_cammino(x, z)) / 0.75)) * 0.85
    if not quanto:
        return tinta
    quanto *= passi.uniform(0.9, 1.0)
    return "#" + "".join(f"{round(int(tinta[i:i + 2], 16) * (1 - quanto) + v * quanto):02x}" for i, v in zip((1, 3, 5), (0x5a, 0x5f, 0x61)))
# Gomma a piastre: due toni appena diversi, con la fuga.
for x0, x1, toni in ((-X, RETE, GOMMA_OFFICINA), (RETE, X, GOMMA_VOLO)):
    nx = round((x1 - x0) / 1.2)
    for i in range(nx):
        for j in range(6):
            xa, xb = x0 + (x1 - x0) * i / nx, x0 + (x1 - x0) * (i + 1) / nx
            za, zb = -Z + 1.2 * j, -Z + 1.2 * (j + 1)
            tinta = toni[(i + j) % 2]
            fette = 7 if x1 <= RETE and dal_cammino((xa + xb) / 2, (za + zb) / 2) < 1.5 else 1
            for a in range(fette):
                for b in range(fette):
                    xc, xd = xa + (xb - xa) * a / fette, xa + (xb - xa) * (a + 1) / fette
                    zc, zd = za + (zb - za) * b / fette, za + (zb - za) * (b + 1) / fette
                    k.lastra([(xc, 0, zd), (xd, 0, zd), (xd, 0, zc), (xc, 0, zc)], consumata(tinta, (xc + xd) / 2, (zc + zd) / 2) if fette > 1 else tinta, "fabric", peso=1.1)
    for i in range(1, nx):
        x = x0 + (x1 - x0) * i / nx
        k.lastra([(x - 0.006, 0.0004, Z), (x + 0.006, 0.0004, Z), (x + 0.006, 0.0004, -Z), (x - 0.006, 0.0004, -Z)], FUGA, "fabric", peso=0.3)
    for j in range(1, 6):
        z = -Z + 1.2 * j
        k.lastra([(x0, 0.0005, z + 0.006), (x1, 0.0005, z + 0.006), (x1, 0.0005, z - 0.006), (x0, 0.0005, z - 0.006)], FUGA, "fabric", peso=0.3)
k.lastra([(-X, ALTO, -Z), (X, ALTO, -Z), (X, ALTO, Z), (-X, ALTO, Z)], "#b9c0c6", "plaster", peso=0.3)
stanza.pareti("#7d8d9a", {lato: ("#dde2e6", "paint") for lato in ("nord", "sud", "est", "ovest")})


def policarbonato(lato, ua, ub, ya=3.05, yb=ALTO - 0.04):
    """Lastre alveolari chiare: strisce appena in rilievo a due toni, con i profili di alluminio."""
    t = stanza.lati[lato][0]
    n = round((ub - ua) / 0.16)
    for i in range(n):
        a, b = ua + (ub - ua) * i / n, ua + (ub - ua) * (i + 1) / n
        k.lastra([t(a, ya, 0.024), t(b, ya, 0.024), t(b, yb, 0.024), t(a, yb, 0.024)], ("#e8f2f7", "#d3e4ee")[i % 2], "paint", peso=0.4)
    for i in range(round((ub - ua) / 1.3) + 1):
        u = ua + (ub - ua) * i / round((ub - ua) / 1.3)
        pezzo(lato, u, (ya + yb) / 2, 0.035, (0.035, yb - ya, 0.022), "#aeb6bd", "metal", r=0, peso=0.4)
    for y in (ya, yb):
        pezzo(lato, (ua + ub) / 2, y, 0.035, (ub - ua, 0.045, 0.026), "#aeb6bd", "metal", r=0.004, peso=0.4)


policarbonato("ovest", -Z + 0.2, Z - 0.2)
policarbonato("sud", -1.5 + 2.9, X - 0.2)
policarbonato("sud", -X + 0.2, -0.9)
policarbonato("nord", -X + 0.2, X - 0.2, 4.4)


def traliccio(a, b, alto, passo=0.5, r=0.026):
    """Due correnti tondi e le aste a zig zag, da `a` a `b` (punti bassi)."""
    su = lambda p: (p[0], p[1] + alto, p[2])
    k.tubo([a, b], r, TRALICCIO, "paint", 8, peso=0.6)
    k.tubo([su(a), su(b)], r, TRALICCIO, "paint", 8, peso=0.6)
    n = max(1, round(math.dist(a, b) / passo))
    punto = lambda q: tuple(a[i] + (b[i] - a[i]) * q for i in range(3))
    zig = [su(punto(i / n)) if i % 2 else punto(i / n) for i in range(n + 1)]
    for da, fino in zip(zig, zig[1:]):
        k.tubo([da, fino], r * 0.45, TRALICCIO, "paint", 5, peso=0.4)


for z in (-2.2, 0.2, 2.6):
    traliccio((-X, ALTO - 0.52, z), (X, ALTO - 0.52, z), 0.4)
for u, w, sotto, sopra in VANI["nord"]:
    stanza.finestra("nord", u, w, sotto, sopra, 4)
for u, w, sotto, sopra in VANI["est"]:
    stanza.finestra("est", u, w, sotto, sopra, 6)
stanza.portale("sud", VERSO_STAMPA, 2.0, PORTA_ALTA)
# La stanza più chiara: pannelli grandi e piatti, alti, su tutta la pianta.
for x in (-5.2, -2.2, 2.2, 5.2):
    for z in (-1.0, 1.4):
        k.scatola((x, 4.4, z), (1.35, 0.05, 0.7), "#d8dde1", "metal", r=0.008, peso=0.5)
        luci.scatola((x, 4.372, z), (1.25, 0.006, 0.6), "#f6f9ff", r=0)
        luce((x, 4.35, z), (1.25, 0.6), 62, "#f4f8ff")
        for s_ in (-0.55, 0.55):
            k.tubo([(x + s_, 4.42, z), (x + s_, ALTO - 0.52, z)], 0.004, "#8d949b", lati=4, peso=0.3)


# ---------------------------------------------------------------- droni
def drone(c, x, y, z, lato, tinta, giro=0.0, bracci=4, eliche=True, luce_di=luci):
    """Drone a bracci; `y` è dove appoggiano le zampe, `lato` la distanza dal centro ai motori."""
    co, si = math.cos(giro), math.sin(giro)
    q = lambda px, py, pz: (x + (px * co + pz * si) * lato, y + py * lato, z + (-px * si + pz * co) * lato)
    d = lambda *v: tuple(n * lato for n in v)
    c.scatola(q(0, 0.42, 0), d(0.5, 0.13, 0.72), tinta, r=0.05 * lato, giri=3, ry=giro)
    c.scatola(q(0, 0.51, 0.06), d(0.3, 0.09, 0.44), NERO, r=0.035 * lato, giri=2, ry=giro)
    # Occhio davanti, spia dietro.
    c.scatola(q(0, 0.35, -0.36), d(0.2, 0.18, 0.12), NERO, r=0.02 * lato, giri=2, ry=giro)
    c.cilindro(q(0, 0.35, -0.44), 0.065 * lato, 0.055 * lato, 0.06 * lato, "#15181c", "paint", 14, r=0, rx=math.pi / 2, ry=giro)
    (luce_di or c).scatola(q(0, 0.43, 0.366), d(0.26, 0.03, 0.01), CIANO, r=0, ry=giro)
    for i in range(bracci):
        a = (i + 0.5) / bracci * math.tau
        px, pz = math.cos(a), math.sin(a)
        c.scatola(q(px * 0.58, 0.44, pz * 0.58), d(0.84, 0.06, 0.09), NERO, "paint", r=0.012 * lato, ry=giro - a)
        c.cilindro(q(px, 0.47, pz), 0.085 * lato, 0.085 * lato, 0.16 * lato, ACCIAIO, "metal", 14, r=0)
        c.cilindro(q(px, 0.57, pz), 0.05 * lato, 0.03 * lato, 0.05 * lato, tinta, "paint", 10, r=0)
        if eliche:
            for s in (-1, 1):
                b = a * 2 + 0.6
                c.scatola(q(px + s * 0.21 * math.cos(b), 0.575, pz + s * 0.21 * math.sin(b)), d(0.4, 0.014, 0.07), tinta if i % 2 else "#e9e4d8", r=0, ry=giro - b, rx=s * 0.12)
    for s in (-1, 1):
        for t in (-1, 1):
            c.tubo([q(s * 0.2, 0.38, t * 0.2), q(s * 0.34, 0.03, t * 0.24)], 0.02 * lato, NERO, lati=6)
        c.tubo([q(s * 0.34, 0.025, -0.42), q(s * 0.34, 0.025, 0.42)], 0.024 * lato, NERO, lati=6)


# ---------------------------------------------------------------- gabbia di volo
MAGLIA = 0.42
for z in (-Z + 0.08, -1.2, 1.2, Z - 0.08):
    # Montante a traliccio: due tubi affiancati e le aste.
    for d in (-0.07, 0.07):
        k.tubo([(RETE + d, 0.02, z), (RETE + d, 4.2, z)], 0.024, TRALICCIO, "paint", 8, peso=0.6)
    for i in range(12):
        k.tubo([(RETE + (0.046 if i % 2 else -0.046), 0.05 + i * 0.345, z), (RETE + (-0.046 if i % 2 else 0.046), 0.05 + (i + 1) * 0.345, z)], 0.01, TRALICCIO, "paint", 4, peso=0.4)
    k.cilindro((RETE, 0.014, z), 0.14, 0.14, 0.028, NERO, "metal", 16, r=0.004)
traliccio((RETE, 4.2, -Z), (RETE, 4.2, Z), 0.22, 0.42, 0.024)


POSTI = (-Z + 0.08, -1.2, 1.2, Z - 0.08)


def pancia(y, z):
    """Quanto la rete cede fra un montante e l'altro."""
    for a, b in zip(POSTI, POSTI[1:]):
        if a <= z <= b:
            return 0.13 * math.sin(math.pi * (z - a) / (b - a)) * math.sin(math.pi * min(1.0, max(0.0, y / 4.2)))
    return 0.0


def filo(a, b, largo=0.005):
    """Un filo della rete, a tratti che seguono la pancia: due facce, una per parte."""
    n_tratti = max(1, round(math.dist(a, b) / 0.4))
    punti = [tuple(a[i] + (b[i] - a[i]) * q / n_tratti for i in range(3)) for q in range(n_tratti + 1)]
    punti = [(x - pancia(y, z), y, z) for x, y, z in punti]
    n = (0, largo / 2, 0) if abs(b[1] - a[1]) < 1e-6 else (0, 0, largo / 2)
    for da, fino in zip(punti, punti[1:]):
        q = [tuple(da[i] - n[i] for i in range(3)), tuple(fino[i] - n[i] for i in range(3)), tuple(fino[i] + n[i] for i in range(3)), tuple(da[i] + n[i] for i in range(3))]
        # Le due facce staccate di un millimetro: sovrapposte, la cottura le farebbe nere.
        for lato_, faccia in ((-0.001, q), (0.001, q[::-1])):
            k.lastra([(x + lato_, y, z) for x, y, z in faccia], "#e4e9ed", "paint", peso=0.2)


for i in range(1, int(Z * 2 / MAGLIA)):
    filo((RETE, 0.08, -Z + i * MAGLIA), (RETE, 4.2, -Z + i * MAGLIA))
for i in range(1, int(4.2 / MAGLIA) + 1):
    filo((RETE, i * MAGLIA - 0.06, -Z), (RETE, i * MAGLIA - 0.06, Z))
# L'orlo in basso, appesantito dalla catena.
filo((RETE, 0.09, -Z), (RETE, 0.09, Z), 0.04)
for i in range(int(Z * 2 / 0.11)):
    z = -Z + 0.06 + i * 0.11
    k.scatola((RETE - pancia(0.07, z), 0.055, z), (0.016, 0.034 if i % 2 else 0.014, 0.085), "#8b9097", "metal", r=0)
# Rete anche sopra la gabbia, tesa sotto i tralicci.
for i in range(1, 14):
    z = -Z + i * 2 * Z / 14
    k.lastra([(RETE, 4.36, z - 0.003), (X, 4.36, z - 0.003), (X, 4.36, z + 0.003), (RETE, 4.36, z + 0.003)], "#e4e9ed", "paint", peso=0.2)
for i in range(1, 12):
    x = RETE + i * (X - RETE) / 12
    k.lastra([(x - 0.003, 4.361, -Z), (x + 0.003, 4.361, -Z), (x + 0.003, 4.361, Z), (x - 0.003, 4.361, Z)], "#e4e9ed", "paint", peso=0.2)


SETTE = {1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc"}


def numero(cifra, centro, avanti, normale, alto=0.14, tinta=NERO):
    """Una cifra a barrette su una targa verticale. `avanti`: direzione di lettura (x, z); `normale`: dove guarda."""
    w, h, sp = alto * 0.55, alto / 2, alto * 0.13
    barre = {"a": (0, h, w, sp), "g": (0, 0, w, sp), "d": (0, -h, w, sp), "b": (w / 2, h / 2, sp, h), "c": (w / 2, -h / 2, sp, h), "f": (-w / 2, h / 2, sp, h), "e": (-w / 2, -h / 2, sp, h)}
    giro = math.atan2(-avanti[1], avanti[0])
    for nome in SETTE[cifra]:
        u, v, du, dv = barre[nome]
        k.scatola((centro[0] + avanti[0] * u + normale[0] * 0.004, centro[1] + v, centro[2] + avanti[1] * u + normale[1] * 0.004), (du, dv, 0.006), tinta, r=0, ry=giro)


def montante(x, z, h):
    for d in (-0.05, 0.05):
        k.tubo([(x, 0.02, z + d), (x, h, z + d)], 0.018, TRALICCIO, "paint", 6, peso=0.6)
    for i in range(int(h / 0.22)):
        k.tubo([(x, 0.05 + i * 0.22, z + (0.032 if i % 2 else -0.032)), (x, 0.27 + i * 0.22, z + (-0.032 if i % 2 else 0.032))], 0.008, TRALICCIO, "paint", 4, peso=0.4)


# Il varco della gabbia: un portale a traliccio con il telo teso.
for z in (-0.05, 1.23):
    montante(RETE - 0.18, z, 2.6)
    k.cilindro((RETE - 0.18, 0.012, z), 0.16, 0.16, 0.024, NERO, "metal", 16, r=0)
for y in (2.14, 2.6):
    k.tubo([(RETE - 0.18, y, -0.1), (RETE - 0.18, y, 1.28)], 0.018, TRALICCIO, "paint", 6)
for lato_, x in ((-1, RETE - 0.2), (1, RETE - 0.16)):
    q = [(x, 2.18, 0.04), (x, 2.18, 1.14), (x, 2.56, 1.14), (x, 2.56, 0.04)]
    k.lastra(q[::-1] if lato_ > 0 else q, TELA, "fabric", peso=0.6)
    k.scatola((x + lato_ * 0.003, 2.205, 0.59), (0.004, 0.035, 1.1), ARANCIO, r=0)
    numero(1, (x + lato_ * 0.004, 2.39, 0.59), (0, 1 if lato_ < 0 else -1), (lato_, 0), 0.24, "#f2f4f5")
k.scatola((RETE - 0.23, 1.05, -0.05), (0.06, 0.16, 0.08), NERO, r=0.008)
luci.scatola((RETE - 0.263, 1.09, -0.05), (0.004, 0.03, 0.03), GHIACCIO, r=0)
# Nastro a strisce oblique davanti al varco, con un angolo che si alza.
xa, xb = RETE - 0.52, RETE - 0.36
k.lastra([(xa, 0.009, 3.35), (xb, 0.009, 3.35), (xb, 0.009, -3.35), (xa, 0.009, -3.35)], ARANCIO, "fabric", peso=0.5)
for i in range(33):
    z = -3.33 + i * 0.2
    k.lastra([(xa, 0.0105, z + 0.1), (xb, 0.0105, z + 0.18), (xb, 0.0105, z + 0.08), (xa, 0.0105, z)], NERO, "fabric", peso=0.3)
k.lastra([(xa, 0.009, -3.35), (xb, 0.009, -3.35), (xb - 0.01, 0.045, -3.47), (xa + 0.02, 0.06, -3.45)], ARANCIO, "fabric")
# Strisciate sulla gomma, dove si atterra e si cammina.
for _ in range(70):
    x, z = random.uniform(RETE + 0.4, X - 0.4) if random.random() < 0.7 else random.uniform(-3.6, RETE - 0.9), random.uniform(-2.9, 2.9)
    a, lungo_, largo_ = random.uniform(-0.6, 0.6), random.uniform(0.08, 0.34), random.uniform(0.006, 0.016)
    dx, dz = math.cos(a) * lungo_ / 2, math.sin(a) * lungo_ / 2
    k.lastra([(x - dx, 0.0022, z - dz + largo_), (x + dx, 0.0022, z + dz), (x + dx, 0.0022, z + dz - largo_ * 0.4), (x - dx, 0.0022, z - dz)], random.choice(("#39474e", "#41525a", "#839097")), "fabric", peso=0.3)
# Linee di volo dipinte sulla gomma.


def linea(punti, tinta, largo=0.07, y=0.004):
    for i, ((xa, za), (xb, zb)) in enumerate(zip(punti, punti[1:])):
        dx, dz = xb - xa, zb - za
        d = math.hypot(dx, dz) or 1
        nx, nz = -dz / d * largo / 2, dx / d * largo / 2
        q = [(xa + nx, y, za + nz), (xb + nx, y, zb + nz), (xb - nx, y, zb - nz), (xa - nx, y, za - nz)]
        k.lastra(q if (q[1][2] - q[0][2]) * (q[2][0] - q[0][0]) - (q[1][0] - q[0][0]) * (q[2][2] - q[0][2]) > 0 else q[::-1], tinta, "paint", peso=0.4)


def stadio(cx, cz, mezzo, r, n=10):
    """Circuito ovale: due rettilinei e due curve."""
    destra = [(cx + mezzo + r * math.cos(q), cz + r * math.sin(q)) for q in (-math.pi / 2 + math.pi * i / n for i in range(n + 1))]
    sinistra = [(cx - mezzo + r * math.cos(q), cz + r * math.sin(q)) for q in (math.pi / 2 + math.pi * i / n for i in range(n + 1))]
    return destra + sinistra + destra[:1]


linea(stadio(3.9, 0, 1.55, 2.55, 36), "#f2f4f5", 0.08, 0.004)
linea(stadio(3.9, 0, 1.55, 1.75, 30), ARANCIO, 0.05, 0.0055)
for x in (2.35, 3.9, 5.45):
    linea([(x, -2.55), (x, -1.75)], "#f2f4f5", 0.05, 0.0085)
    linea([(x, 1.75), (x, 2.55)], "#f2f4f5", 0.05, 0.0085)
linea([(RETE + 0.35, -Z + 0.35), (X - 0.35, -Z + 0.35), (X - 0.35, Z - 0.35), (RETE + 0.35, Z - 0.35), (RETE + 0.35, -Z + 0.35)], PETROLIO, 0.05, 0.007)


def piazzola(x, z, r, tinta):
    k.cilindro((x, 0.03, z), r, r * 0.96, 0.06, NERO, "metal", 40, r=0.008)
    luci.cilindro((x, 0.063, z), r * 0.9, r * 0.9, 0.006, tinta, lati=40, r=0)
    k.cilindro((x, 0.067, z), r * 0.8, r * 0.8, 0.008, "#2f3742", "paint", 40, r=0)
    for s in (-1, 1):
        k.scatola((x + s * r * 0.26, 0.0725, z), (r * 0.12, 0.003, r * 0.8), BIANCO, r=0)
    k.scatola((x, 0.0725, z), (r * 0.45, 0.003, r * 0.12), BIANCO, r=0)


# Le piazzole e gli anelli stanno anche nella rotta di drones/flight.ts.
PIAZZOLE = [(1.75, 2.45, GHIACCIO), (6.1, -2.55, ARANCIO)]
for x, z, tinta in PIAZZOLE:
    piazzola(x, z, 0.62, tinta)
ANELLI = [(3.0, 1.75, 1.7, 0.35, ARANCIO), (5.5, 2.5, 1.2, 1.35, GHIACCIO), (4.9, 1.6, -1.7, 2.75, ARANCIO), (2.4, 2.75, -1.5, 3.75, GHIACCIO)]
def zavorra(x, z, giro):
    k.scatola((x, 0.06, z), (0.3, 0.1, 0.17), "#57534a", "fabric", r=0.045, giri=2, ry=giro, peso=1.2)
    k.scatola((x, 0.113, z), (0.22, 0.008, 0.02), NERO, r=0, ry=giro)


for cifra, (x, y, z, giro, tinta) in enumerate(ANELLI, 1):
    # Anello verticale: `giro` è la direzione in cui lo si attraversa, da x verso -z.
    lato = (math.sin(giro), math.cos(giro))
    normale = (lato[1], -lato[0])
    r = 0.62
    arco = lambda a, b, n: [(x + r * math.cos(a + (b - a) * i / n) * lato[0], y + r * math.sin(a + (b - a) * i / n), z + r * math.cos(a + (b - a) * i / n) * lato[1]) for i in range(n + 1)]
    punti = arco(0, math.tau, 40)
    # Tubo di alluminio a tratti, con i manicotti di giunzione.
    k.tubo(punti, 0.032, ACCIAIO, "metal", 8)
    for q in range(4):
        a = q * math.pi / 2 + 0.5
        k.tubo(arco(a - 0.07, a + 0.07, 2), 0.045, FERRO, "metal", 8)
    dentro = [(x + (p[0] - x) * 0.9, y + (p[1] - y) * 0.9, z + (p[2] - z) * 0.9) for p in punti]
    # Il canale del nastro LED: il colore viene da lì.
    k.tubo(dentro, 0.022, NERO, "paint", 6)
    luci.tubo([(x + (p[0] - x) * 0.855, y + (p[1] - y) * 0.855, z + (p[2] - z) * 0.855) for p in punti], 0.012, tinta, lati=5)
    # Manica di tela sulla parte bassa, chiusa a strappo, e targa col numero in cima.
    k.tubo(arco(math.pi * 1.18, math.pi * 1.82, 12), 0.056, TELA, "fabric", 10)
    for a in (math.pi * 1.24, math.pi * 1.5, math.pi * 1.76):
        k.tubo(arco(a - 0.035, a + 0.035, 2), 0.061, NERO, "fabric", 8)
    alto_ = (x, y + r + 0.13, z)
    k.scatola(alto_, (0.24, 0.2, 0.016), "#eef0f1", r=0.006, ry=giro - math.pi / 2)
    for s in (-1, 1):
        numero(cifra, (alto_[0] + s * normale[0] * 0.008, alto_[1], alto_[2] + s * normale[1] * 0.008), (-s * lato[0], -s * lato[1]), (s * normale[0], s * normale[1]), 0.13)
    # Asta e treppiede con il sacchetto di sabbia.
    k.cilindro((x, (y - r) / 2 + 0.1, z), 0.022, 0.022, y - r - 0.2, ACCIAIO, "metal", 10, r=0)
    k.cilindro((x, 0.34, z), 0.035, 0.035, 0.08, NERO, lati=10, r=0)
    for q in range(3):
        a = q * math.tau / 3 + 0.4
        k.tubo([(x, 0.34, z), (x + 0.33 * math.cos(a), 0.02, z + 0.33 * math.sin(a))], 0.016, ACCIAIO, "metal", 6)
    zavorra(x + 0.14, z + 0.12, giro)


def tirante(a, b):
    k.tubo([a, b], 0.004, "#aab0b5", lati=3, peso=0.3)
    k.scatola((b[0], 0.01, b[2]), (0.05, 0.02, 0.05), NERO, r=0)


def pilone(x, z, piegato=False):
    """Pilone da gara in tela gonfiata: cuciture, fascia riflettente, zavorra e tiranti."""
    k.cilindro((x, 0.025, z), 0.3, 0.28, 0.05, NERO, "fabric", 20, r=0.008)
    asse = [(x, 0.05, z), (x, 0.75, z), (x, 1.25, z), ((x + 0.28) if piegato else x, 1.62 if piegato else 1.9, z + (0.08 if piegato else 0))]
    if piegato:
        asse.append((x + 0.62, 1.68, z + 0.17))
    raggi = (0.17, 0.15, 0.13, 0.11, 0.08)
    for i, (da, fino) in enumerate(zip(asse, asse[1:])):
        k.tubo([da, fino], raggi[i], TELA, "fabric", 14, peso=1.1)
        k.tubo([tuple(fino[j] - (fino[j] - da[j]) * 0.035 for j in range(3)), fino], raggi[i] + 0.006, "#2b3d45", "fabric", 14)
    for da, fino, raggio in (((x, 0.52, z), (x, 0.68, z), 0.176), ((x, 1.02, z), (x, 1.1, z), 0.156)):
        k.tubo([da, fino], raggio, "#d9dde0", "metal", 14)
    k.tubo([(x, 1.1, z), (x, 1.15, z)], 0.155, ARANCIO, "fabric", 14)
    punta = asse[-1]
    k.cilindro((punta[0], punta[1] + 0.05, punta[2]), 0.08 if piegato else 0.11, 0.03, 0.1, ARANCIO, "fabric", 14, r=0.01)
    for q in range(3):
        a = q * math.tau / 3 + 0.9
        tirante((x, 1.2, z), (x + 0.62 * math.cos(a), 0.01, z + 0.62 * math.sin(a)))
    zavorra(x - 0.24, z + 0.12, 0.5)
    zavorra(x + 0.18, z - 0.24, 2.2)


pilone(3.75, -0.1)
pilone(6.35, 0.5, True)
drone(k, 6.1, 0.074, -2.55, 0.3, PETROLIO, 0.7)

# Imbottiture di protezione lungo la parete sud: cucite, segnate dagli urti.
for i in range(6):
    u = -(RETE + 0.62 + i * 1.045)
    tinta = ARANCIO if i == 3 else ("#6d767d", "#626b72")[i % 2]
    pezzo("sud", u, 1.98, 0.07, (1.0, 1.5, 0.12), tinta, "fabric", r=0.05, giri=3, peso=0.9)
    for y in (1.6, 2.36):
        pezzo("sud", u, y, 0.131, (0.92, 0.008, 0.004), "#3b434a", "fabric", r=0)
    for du in (-0.44, 0.44):
        pezzo("sud", u + du, 1.98, 0.131, (0.008, 1.36, 0.004), "#3b434a", "fabric", r=0)
    for _ in range(5):
        du, y, a = random.uniform(-0.35, 0.35), random.uniform(1.4, 2.6), random.uniform(-0.8, 0.8)
        w = random.uniform(0.05, 0.18)
        k.scatola((-(u + du), y, Z - 0.133), (w, 0.007, 0.002), "#3a4046" if i != 3 else "#8a5a10", r=0, rz=a)

# ---------------------------------------------------------------- banco di montaggio, contro la parete nord
BX, BZ, BL, BD, BH = -4.1, -3.05, 4.2, 0.95, 0.92
k.scatola((BX, BH - 0.022, BZ), (BL, 0.044, BD), QUERCIA, "wood", r=0.008, peso=1.8)
for sx in (-1, 1):
    k.scatola((BX + sx * (BL / 2 - 0.45), 0.43, BZ), (0.72, 0.78, BD - 0.16), GRAFITE, "paint", r=0.01)
    k.scatola((BX + sx * (BL / 2 - 0.45), 0.04, BZ), (0.68, 0.08, BD - 0.2), NERO, r=0.004)
    # Fronti staccati, col buio dietro le fughe, portaetichetta e spigoli graffiati; un cassetto resta aperto di due dita.
    cx_, davanti = BX + sx * (BL / 2 - 0.45), BZ + BD / 2
    k.scatola((cx_, 0.45, davanti - 0.0785), (0.69, 0.76, 0.003), "#12161b", "fabric", r=0)
    for j in range(3):
        y, fuori = 0.2 + j * 0.25, 0.042 if (sx, j) == (1, 2) else 0.0
        k.scatola((cx_, y, davanti - 0.067 + fuori), (0.67, 0.222, 0.02), "#5d6b7c", "paint", r=0.006)
        k.scatola((cx_, y + 0.07, davanti - 0.05 + fuori), (0.24, 0.018, 0.018), ACCIAIO, "metal", r=0)
        k.scatola((cx_ - 0.22, y + 0.01, davanti - 0.0555 + fuori), (0.11, 0.046, 0.004), ACCIAIO, "metal", r=0)
        k.scatola((cx_ - 0.22, y + 0.01, davanti - 0.0528 + fuori), (0.096, 0.032, 0.002), "#eef1f3", r=0)
        k.scatola((cx_ - 0.235, y + 0.01, davanti - 0.0512 + fuori), (0.044, 0.008, 0.001), NERO, r=0)
        for i in range(4):
            lungo_ = passi.uniform(0.025, 0.1)
            x = cx_ + passi.uniform(-0.28, 0.28)
            k.scatola((x, y + passi.choice((-0.108, 0.108)) + passi.uniform(-0.002, 0.002), davanti - 0.0558 + fuori), (lungo_, 0.004, 0.001), "#aeb9c4", "metal", r=0, rz=passi.uniform(-0.08, 0.08))
        if fuori:
            for s_ in (-1, 1):
                k.scatola((cx_ + s_ * 0.31, y - 0.015, davanti - 0.08 + fuori / 2), (0.012, 0.16, fuori + 0.004), ACCIAIO, "metal", r=0)
            k.scatola((cx_, y - 0.08, davanti - 0.08 + fuori / 2), (0.61, 0.008, fuori + 0.004), "#2a3038", "metal", r=0)
            for i, tinta in enumerate((ARANCIO, "#c0392b", PETROLIO)):
                k.cilindro((cx_ - 0.15 + i * 0.14, y + 0.075, davanti - 0.08 + fuori / 2), 0.012, 0.012, 0.09, tinta, "paint", 8, r=0, rz=math.pi / 2)
luci.scatola((BX, BH - 0.06, BZ + BD / 2 - 0.01), (BL - 0.2, 0.014, 0.008), GHIACCIO, r=0)
k.scatola((BX, 0.006, BZ + 1.05), (2.6, 0.012, 0.85), "#2c3034", "fabric", r=0.004, peso=1.1)
# Sul tappetino il drone dell'attività, smontato a metà: due eliche montate, due a fianco, la batteria fuori.
k.scatola((BX, BH + 0.005, BZ), (1.3, 0.008, 0.72), "#232a33", "fabric", r=0.003, peso=1.5)
for s in (-1, 1):
    luci.scatola((BX + s * 0.66, BH + 0.006, BZ), (0.012, 0.008, 0.72), ARANCIO, r=0)
drone(k, BX - 1.45, BH, BZ - 0.05, 0.23, ARANCIO, 0.5, eliche=False)
drone(k, BX - 0.02, BH + 0.009, BZ - 0.04, 0.24, PETROLIO, 0.25, eliche=False)


def elica(x, y, z, giro, tinta):
    k.cilindro((x, y, z), 0.012, 0.012, 0.012, tinta, lati=12, r=0)
    for s in (-1, 1):
        k.scatola((x + s * 0.055 * math.cos(giro), y, z - s * 0.055 * math.sin(giro)), (0.1, 0.004, 0.02), tinta, r=0, ry=giro, rx=s * 0.15)


for i, tinta in ((0, PETROLIO), (2, PETROLIO)):
    a = (i + 0.5) / 4 * math.tau - 0.25
    elica(BX - 0.02 + 0.24 * math.cos(a), BH + 0.154, BZ - 0.04 + 0.24 * math.sin(a), 0.8 + i, tinta)
elica(BX + 0.36, BH + 0.017, BZ + 0.22, 0.5, "#e9e4d8")
elica(BX + 0.5, BH + 0.017, BZ + 0.12, 1.4, "#e9e4d8")
appunti(k, (BX - 0.46, BH + 0.009, BZ + 0.16), ry=0.2)
cacciavite(k, (BX + 0.08, BH + 0.009, BZ + 0.28), ry=1.3)
# Batteria con il suo filo, e la scheda di volo.
k.scatola((BX + 0.45, BH + 0.03, BZ - 0.16), (0.075, 0.042, 0.14), ARDESIA, r=0.006, ry=0.3, peso=2.2)
k.tubo([(BX + 0.42, BH + 0.03, BZ - 0.09), (BX + 0.39, BH + 0.02, BZ - 0.03), (BX + 0.44, BH + 0.016, BZ + 0.02)], 0.005, "#d64545", lati=6, curva=0.02, peso=2.2)
k.scatola((BX - 0.47, BH + 0.014, BZ - 0.2), (0.09, 0.006, 0.09), "#1f7a4d", r=0, ry=0.3, peso=2.2)
for px, pz, w, d in ((0, 0, 0.03, 0.03), (0.028, -0.025, 0.014, 0.01), (-0.028, 0.024, 0.012, 0.016), (-0.026, -0.024, 0.01, 0.01)):
    k.scatola((BX - 0.47 + px, BH + 0.02, BZ - 0.2 + pz), (w, 0.006, d), NERO, r=0, ry=0.3, peso=2.2)
for i in range(4):
    # Motori in fila, pronti da avvitare.
    x = BX + 0.85 + i * 0.13
    k.cilindro((x, BH + 0.03, BZ + 0.2), 0.036, 0.036, 0.06, ACCIAIO, "metal", 18, r=0)
    k.cilindro((x, BH + 0.066, BZ + 0.2), 0.03, 0.036, 0.014, ARANCIO if i % 2 else PETROLIO, lati=18, r=0)
    k.cilindro((x, BH + 0.085, BZ + 0.2), 0.008, 0.008, 0.03, ACCIAIO, "metal", 8, r=0)


def radiocomando(x, y, z, giro):
    co, si = math.cos(giro), math.sin(giro)
    q = lambda px, py, pz: (x + px * co + pz * si, y + py, z - px * si + pz * co)
    k.scatola(q(0, 0.03, 0), (0.24, 0.05, 0.15), "#4d5661", r=0.018, giri=3, ry=giro)
    for s in (-1, 1):
        k.scatola(q(s * 0.1, 0.025, 0.07), (0.06, 0.045, 0.1), "#4d5661", r=0.018, giri=3, ry=giro)
        k.cilindro(q(s * 0.065, 0.058, -0.01), 0.026, 0.026, 0.008, NERO, lati=18, r=0)
        k.cilindro(q(s * 0.065, 0.075, -0.01), 0.005, 0.007, 0.034, ACCIAIO, "metal", 8, r=0)
        k.cilindro(q(s * 0.065, 0.095, -0.01), 0.013, 0.011, 0.01, ARANCIO, lati=12, r=0)
        k.tubo([q(s * 0.08, 0.04, -0.07), q(s * 0.11, 0.17, -0.12)], 0.005, NERO, lati=6)
    luci.scatola(q(0, 0.0565, 0.035), (0.07, 0.003, 0.035), CIANO, r=0, ry=giro)


radiocomando(BX + 1.65, BH, BZ + 0.05, -0.3)
# Il drone di sinistra è aperto: la scheda in vista e i fili fuori.
k.scatola((BX - 1.45, BH + 0.135, BZ - 0.05), (0.1, 0.008, 0.13), "#1f6a52", r=0, ry=0.5)
for i, tinta in enumerate(("#c0392b", NERO, ARANCIO, "#e9e4d8")):
    d = -0.045 + i * 0.03
    k.tubo([(BX - 1.45 + d, BH + 0.14, BZ - 0.05), (BX - 1.45 + d * 2.6, BH + 0.17, BZ + 0.05 + i * 0.012), (BX - 1.28 + d * 3, BH + 0.012, BZ + 0.22)], 0.0035, tinta, lati=4, curva=0.05, peso=2)
k.scatola((BX - 1.2, BH + 0.03, BZ + 0.26), (0.13, 0.05, 0.22), "#e9e4d8", r=0.014, ry=0.9)
# Caricabatterie con tre batterie in carica.
k.scatola((BX - 1.86, BH + 0.03, BZ + 0.22), (0.34, 0.06, 0.2), "#3a3f45", "metal", r=0.008)
for i in range(3):
    x = BX - 1.97 + i * 0.11
    k.scatola((x, BH + 0.082, BZ + 0.2), (0.08, 0.042, 0.13), (ARDESIA, PETROLIO, ARDESIA)[i], r=0.006)
    k.scatola((x, BH + 0.105, BZ + 0.2), (0.05, 0.003, 0.08), ARANCIO, r=0)
    k.tubo([(x, BH + 0.08, BZ + 0.13), (x + 0.01, BH + 0.07, BZ + 0.1), (x, BH + 0.06, BZ + 0.14)], 0.004, "#c0392b", lati=4, peso=2)
    luci.scatola((x, BH + 0.04, BZ + 0.322), (0.016, 0.012, 0.003), ARANCIO if i == 2 else GHIACCIO, r=0)
# Saldatore sul suo supporto, con la spugna.
sx_, sz_ = BX + 0.72, BZ - 0.18
k.scatola((sx_, BH + 0.012, sz_), (0.16, 0.024, 0.1), NERO, "metal", r=0.004)
k.scatola((sx_ + 0.04, BH + 0.03, sz_), (0.06, 0.012, 0.06), "#c9a227", "fabric", r=0)
k.tubo([(sx_ - 0.04, BH + 0.03, sz_), (sx_ - 0.08, BH + 0.09, sz_)], 0.018, ACCIAIO, "metal", 8)
k.tubo([(sx_ - 0.08, BH + 0.09, sz_), (sx_ - 0.13, BH + 0.155, sz_ + 0.01)], 0.013, ARANCIO, "paint", 10)
k.tubo([(sx_ - 0.13, BH + 0.155, sz_ + 0.01), (sx_ - 0.17, BH + 0.2, sz_ + 0.02), (sx_ - 0.28, BH + 0.06, sz_ - 0.1), (sx_ - 0.3, BH + 0.01, sz_ - 0.24)], 0.005, NERO, lati=5, curva=0.07)
for i in range(3):
    k.scatola((BX + 1.05 + i * 0.12, BH + 0.02, BZ - 0.28), (0.09, 0.04, 0.16), (ARDESIA, PETROLIO, ARANCIO)[i], r=0.006)
    k.scatola((BX + 1.05 + i * 0.12, BH + 0.02, BZ - 0.19), (0.04, 0.02, 0.03), "#d64545", r=0)
posa("metal_stool_02", (BX - 0.95, 0, BZ + 1.05), ry=0.5, peso=1.3)
# Sopra il banco: eliche di tutte le misure, poi lo schermo della rotta.
pezzo("nord", BX, 1.68, 0.03, (4.0, 0.92, 0.03), "#34414f", "paint", r=0.006, peso=1.1)
pezzo("nord", BX, 2.13, 0.075, (3.8, 0.01, 0.03), BIANCO, dove=luci, r=0)
luce((BX, 2.12, -Z + 0.12), (3.8, 0.03), 16, "#f4f6ff", (0, -1, 0.35))
def pala(x, y, z, r, a, tinta, scheggiata=False):
    """Una pala di profilo, svergolata: la radice guarda da una parte, la punta dall'altra."""
    c, s = math.cos(a), math.sin(a)
    punto = lambda lungo_, largo_, fuori: (x + c * lungo_ - s * largo_, y + s * lungo_ + c * largo_, z + fuori)
    mezzo = r * 0.5
    radice = (punto(0.018, -r * 0.07, 0.022), punto(0.018, r * 0.07, -0.004))
    centro = (punto(mezzo, -r * 0.17, 0.008), punto(mezzo, r * 0.13, 0.008))
    punta = (punto(r * (0.72 if scheggiata else 1), -r * 0.08, -0.006), punto(r * (0.88 if scheggiata else 1), r * 0.06, 0.018))
    for (a0, a1), (b0, b1) in ((radice, centro), (centro, punta)):
        k.lastra([a0, b0, b1, a1], tinta, "paint", peso=0.8)


for i in range(9):
    x, y, r = BX - 1.72 + i * 0.43, 1.7, (0.11, 0.15, 0.2)[i % 3]
    tinta = (ARANCIO, "#e9e4d8", ARDESIA, PETROLIO, "#e9e4d8")[i % 5]
    n = 2 + i % 2
    k.cilindro((x, y, -Z + 0.075), 0.024, 0.024, 0.05, NERO, lati=14, r=0, rx=math.pi / 2)
    k.cilindro((x, y, -Z + 0.105), 0.009, 0.009, 0.012, ACCIAIO, "metal", 8, r=0, rx=math.pi / 2)
    for j in range(n):
        pala(x, y, -Z + 0.075, r, j / n * math.tau + 0.5 + i * 0.3, tinta, scheggiata=(i, j) in ((2, 0), (6, 1)))
SY = 3.2
pezzo("nord", BX, SY, 0.06, (3.8, 1.72, 0.1), NERO, r=0.014)
for s in (-1, 1):
    pezzo("nord", BX + s * 1.92, SY, 0.07, (0.02, 1.72, 0.06), BLU, dove=luci, r=0)
luce((BX, SY, -Z + 0.2), (3.5, 1.5), 28, "#5fb4ff", (0, -0.15, 1))

# La parete accanto allo schermo: pannelli avvitati, canalina dei cavi, estintore, casco e segni ad altezza di mano.
for x in (-1.75, -0.55, 0.65):
    pezzo("nord", x, 2.75, 0.0025, (0.009, 3.15, 0.003), "#9aa3aa", "paint", r=0)
    for y in (1.35, 2.4, 3.45, 4.22):
        for s_ in (-0.05, 0.05):
            k.cilindro((x + s_, y, -Z + 0.006), 0.011, 0.011, 0.008, "#8d949b", "metal", 6, r=0, rx=math.pi / 2)
for y in (2.4, 3.45):
    pezzo("nord", -0.55, y, 0.0025, (2.4, 0.007, 0.003), "#aab2b8", "paint", r=0)
pezzo("nord", -1.9, 1.86, 0.022, (0.07, 1.5, 0.04), "#b9c0c5", "paint", r=0.006)
pezzo("nord", -2.05, 2.62, 0.022, (0.31, 0.07, 0.04), "#b9c0c5", "paint", r=0.006)
for y in (1.3, 1.85, 2.4):
    pezzo("nord", -1.9, y, 0.045, (0.09, 0.022, 0.008), FERRO, r=0)
pezzo("nord", -1.9, 1.06, 0.03, (0.13, 0.1, 0.055), "#dfe3e6", "paint", r=0.01)
luci.scatola((-1.9, 1.07, -Z + 0.06), (0.018, 0.018, 0.003), "#8fdc14", r=0)
ex_ = -1.1
k.scatola((ex_, 1.34, -Z + 0.012), (0.17, 0.4, 0.02), FERRO, "metal", r=0.004)
k.cilindro((ex_, 1.28, -Z + 0.11), 0.085, 0.085, 0.44, "#b8261d", "paint", 18, r=0.03, peso=1.5)
k.cilindro((ex_, 1.53, -Z + 0.11), 0.028, 0.028, 0.06, NERO, "metal", 12, r=0)
k.scatola((ex_ + 0.035, 1.575, -Z + 0.11), (0.11, 0.018, 0.03), NERO, "metal", r=0.004)
k.tubo([(ex_, 1.54, -Z + 0.14), (ex_ + 0.09, 1.48, -Z + 0.19), (ex_ + 0.1, 1.24, -Z + 0.18), (ex_ + 0.07, 1.12, -Z + 0.18)], 0.013, NERO, "fabric", 7, curva=0.05)
k.scatola((ex_, 1.3, -Z + 0.197), (0.09, 0.12, 0.002), "#eef1f3", r=0)
pezzo("nord", ex_, 1.88, 0.006, (0.2, 0.2, 0.006), "#b8261d", "paint", r=0)
pezzo("nord", ex_, 1.88, 0.0105, (0.05, 0.12, 0.002), "#eef1f3", "paint", r=0)
hx_ = -0.2
pezzo("nord", hx_, 1.86, 0.04, (0.035, 0.035, 0.08), FERRO, r=0.004)
k.cilindro((hx_, 1.72, -Z + 0.14), 0.15, 0.142, 0.07, ARANCIO, "paint", 20, r=0.014)
k.cilindro((hx_, 1.79, -Z + 0.14), 0.142, 0.095, 0.07, ARANCIO, "paint", 20, r=0.012)
k.cilindro((hx_, 1.843, -Z + 0.14), 0.095, 0.03, 0.036, ARANCIO, "paint", 20, r=0.006)
k.scatola((hx_, 1.695, -Z + 0.27), (0.19, 0.016, 0.07), "#2a2f35", "paint", r=0.006)
k.tubo([(hx_ - 0.12, 1.69, -Z + 0.12), (hx_ - 0.06, 1.54, -Z + 0.06), (hx_ + 0.06, 1.54, -Z + 0.06), (hx_ + 0.12, 1.69, -Z + 0.12)], 0.006, NERO, "fabric", 5, curva=0.05)
for i in range(38):
    x, y = passi.uniform(-1.8, 0.55), passi.gauss(1.28, 0.11)
    pezzo("nord", x, y, 0.0018 + i % 3 * 0.0007, (passi.uniform(0.02, 0.11), passi.uniform(0.002, 0.007), 0.001), ("#b7bcbf", "#a9aeb2", "#c3c7c9")[i % 3], "paint", r=0, rz=passi.uniform(-0.35, 0.35))

# ---------------------------------------------------------------- parete ovest: ricarica e collezione
RX = -X + 0.36
k.scatola((RX, 1.05, 0.55), (0.6, 2.1, 1.5), "#39424e", "paint", r=0.014, giri=2, peso=1.1)
k.scatola((RX, 0.05, 0.55), (0.62, 0.1, 1.52), NERO, r=0.004)
for riga in range(4):
    y = 0.42 + riga * 0.42
    k.scatola((RX + 0.29, y, 0.55), (0.04, 0.34, 1.36), "#171a1f", r=0.006)
    for i in range(5):
        z = 0.55 - 0.52 + i * 0.26
        piena = (riga * 3 + i * 2) % 5
        k.scatola((RX + 0.33, y, z), (0.06, 0.26, 0.19), "#5d6b7c", "paint", r=0.012, giri=2)
        k.scatola((RX + 0.365, y - 0.06, z), (0.012, 0.03, 0.1), ACCIAIO, "metal", r=0)
        for j in range(4):
            luci.scatola((RX + 0.362, y + 0.075, z - 0.054 + j * 0.036), (0.004, 0.03, 0.022), (GHIACCIO if piena > 1 else ARANCIO) if j <= piena else "#22303d", r=0)
pezzo("ovest", -0.55, 2.2, 0.36, (1.5, 0.06, 0.66), NERO, r=0.008)
drone(k, RX, 2.23, 0.55, 0.36, "#e9e4d8", 0.4, bracci=6)
for y in (1.35, 1.95, 2.55):
    pezzo("ovest", 1.75, y, 0.2, (2.1, 0.04, 0.4), QUERCIA, "wood", r=0.005, peso=1.4)
    pezzo("ovest", 1.75, y - 0.026, 0.39, (2.0, 0.008, 0.012), CIANO, dove=luci, r=0)
    for u in (0.88, 1.75, 2.62):
        pezzo("ovest", u, y - 0.14, 0.012, (0.035, 0.24, 0.012), FERRO, r=0)
        pezzo("ovest", u, y - 0.036, 0.17, (0.035, 0.012, 0.32), FERRO, r=0)
        k.tubo([(-X + 0.016, y - 0.245, -u), (-X + 0.31, y - 0.044, -u)], 0.009, FERRO, "metal", 6)
    for i in range(11):
        u, lungo_ = 0.8 + i * 0.18 + passi.uniform(-0.05, 0.05), passi.uniform(0.03, 0.14)
        pezzo("ovest", u, y + passi.uniform(0.008, 0.017), 0.4015, (lungo_, passi.uniform(0.004, 0.011), 0.002), ("#e2c39a", "#d6ae7e", "#8f673f")[i % 3], "wood", r=0)
for y, z, lato, tinta, bracci in ((1.37, -1.25, 0.2, ARDESIA, 4), (1.37, -2.2, 0.17, ARANCIO, 4), (1.97, -1.7, 0.24, "#e9e4d8", 6), (2.57, -1.3, 0.17, PETROLIO, 4), (2.57, -2.15, 0.2, ARDESIA, 4)):
    drone(k, -X + 0.22, y, z, lato, tinta, 1.1, bracci)
cassetta(k, (-X + 0.4, 0, -1.55), ry=math.pi / 2, peso=1.2)
cassetta(k, (-X + 0.4, 0, -0.75), ry=math.pi / 2 + 0.08, peso=1.2)
# Coni da allenamento impilati, al posto della pianta.
for i in range(5):
    y = i * 0.075
    k.scatola((-6.55, 0.012 + y, 3.05), (0.34, 0.024, 0.34), ARANCIO, "paint", r=0.006)
    k.cilindro((-6.55, 0.18 + y, 3.05), 0.03, 0.13, 0.32, ARANCIO, "paint", 18, r=0.004)
k.cilindro((-6.55, 0.52, 3.05), 0.052, 0.072, 0.06, BIANCO, "paint", 18, r=0)

# ---------------------------------------------------------------- pulpito del pilota, davanti alla rete
PX, PZ = -0.75, -1.3
k.scatola((PX, 0.45, PZ), (0.44, 0.84, 1.1), "#353c43", "paint", r=0.012, peso=1.3)
for y in (0.06, 0.62, 0.86):
    k.scatola((PX, y, PZ), (0.455, 0.035, 1.115), "#a4abb1", "metal", r=0)
for sx in (-1, 1):
    for sz in (-1, 1):
        k.scatola((PX + sx * 0.222, 0.45, PZ + sz * 0.552), (0.03, 0.86, 0.03), "#a4abb1", "metal", r=0.004)
        for y in (0.05, 0.86):
            k.scatola((PX + sx * 0.214, y, PZ + sz * 0.544), (0.06, 0.07, 0.06), "#c3c8cc", "metal", r=0.014)
for dz in (-0.3, 0.3):
    # Chiusure a farfalla.
    k.scatola((PX - 0.224, 0.62, PZ + dz), (0.012, 0.11, 0.1), "#c3c8cc", "metal", r=0.004)
    k.cilindro((PX - 0.235, 0.62, PZ + dz), 0.022, 0.022, 0.016, NERO, "metal", 12, r=0, rz=math.pi / 2)
    k.scatola((PX - 0.246, 0.62, PZ + dz), (0.006, 0.012, 0.06), "#c3c8cc", "metal", r=0)
for sz in (-1, 1):
    k.tubo([(PX - 0.1, 0.5, PZ + sz * 0.555), (PX - 0.1, 0.5, PZ + sz * 0.6), (PX + 0.1, 0.5, PZ + sz * 0.6), (PX + 0.1, 0.5, PZ + sz * 0.555)], 0.012, NERO, "metal", 8, curva=0.02)
k.scatola((PX - 0.15, 0.4, PZ), (0.004, 0.14, 0.34), ARANCIO, r=0, peso=0.8)
numero(1, (PX - 0.224, 0.3, PZ), (0, 1), (-1, 0), 0.16, "#eef0f1")
# Il piano, e il coperchio alzato con due schermi.
k.scatola((PX - 0.02, 0.9, PZ), (0.5, 0.04, 1.14), "#262b30", "metal", r=0.008, peso=1.4)
for s in (-1, 1):
    z = PZ + s * 0.28
    k.scatola((PX + 0.2, 1.13, z), (0.04, 0.38, 0.52), NERO, r=0.01, rz=-0.16)
    luci.scatola((PX + 0.176, 1.127, z), (0.004, 0.31, 0.45), "#163544", r=0, rz=-0.16)
    for i in range(5):
        y = 1.02 + i * 0.05
        largo_ = (0.3, 0.16, 0.36, 0.22, 0.1)[(i + (s > 0) * 2) % 5]
        luci.scatola((PX + 0.171 + (y - 1.127) * 0.16, y, z - 0.18 + largo_ / 2), (0.003, 0.012, largo_), ARANCIO if i == 4 else "#8fd8e6", r=0, rz=-0.16)
    k.tubo([(PX + 0.23, 1.3, z + s * 0.2), (PX + 0.27, 1.55, z + s * 0.23)], 0.006, NERO, lati=6)
    k.cilindro((PX + 0.27, 1.56, z + s * 0.23), 0.01, 0.01, 0.03, ARANCIO, lati=8, r=0)
radiocomando(PX - 0.12, 0.92, PZ, math.pi / 2)
k.scatola((PX - 0.1, 0.94, PZ + 0.42), (0.16, 0.04, 0.2), PETROLIO, r=0.008, ry=0.2)
for da, fino in ((PZ + 0.5, PZ + 0.9), (PZ - 0.45, PZ - 0.75)):
    k.tubo([(PX + 0.2, 0.95, da), (PX + 0.3, 0.75, da), (PX + 0.34, 0.03, da + 0.1), (PX + 0.1, 0.015, fino)], 0.012, NERO, lati=6, curva=0.14)

# ---------------------------------------------------------------- parete sud: casse, manica a vento, tabelloni
for u, tinta in ((4.3, ARANCIO), (5.35, PETROLIO)):
    # Valigette dei droni, in piedi contro la parete.
    pezzo("sud", u, 0.36, 0.24, (0.9, 0.7, 0.32), "#2f3640", "paint", r=0.03, giri=3, peso=1.1)
    pezzo("sud", u, 0.36, 0.405, (0.7, 0.46, 0.012), tinta, "paint", r=0.006)
    pezzo("sud", u, 0.74, 0.24, (0.26, 0.05, 0.05), NERO, r=0.01)
    for s in (-1, 1):
        pezzo("sud", u + s * 0.3, 0.62, 0.41, (0.08, 0.1, 0.03), ACCIAIO, "metal", r=0.004)
for i, tinta in enumerate((ARANCIO, PETROLIO, ARDESIA)):
    u = 3.7 + i * 1.05
    pezzo("sud", u, 2.3, 0.025, (0.88, 1.2, 0.03), NERO, r=0.006)
    pezzo("sud", u, 2.3, 0.043, (0.8, 1.12, 0.008), "#e4ddcc", "paint", r=0)
    x = -u
    if i == 0:
        for j in range(4):
            a = (j + 0.5) / 4 * math.tau
            k.scatola((x + 0.14 * math.cos(a), 2.4 + 0.14 * math.sin(a), Z - 0.052), (0.26, 0.035, 0.006), NERO, r=0, rz=a)
            k.cilindro((x + 0.25 * math.cos(a), 2.4 + 0.25 * math.sin(a), Z - 0.054), 0.1, 0.1, 0.006, tinta, lati=24, r=0, rx=math.pi / 2)
        k.scatola((x, 2.4, Z - 0.056), (0.16, 0.16, 0.008), NERO, r=0)
    elif i == 1:
        for j in range(4):
            k.scatola((x, 2.02 + j * 0.2, Z - 0.054), (0.56 - j * 0.12, 0.09, 0.006), tinta if j % 2 else NERO, r=0)
    else:
        for j in range(5):
            k.cilindro((x - 0.24 + j * 0.12, 2.1 + 0.3 * math.sin(j * 0.8), Z - 0.054), 0.035, 0.035, 0.006, NERO if j < 4 else tinta, lati=16, r=0, rx=math.pi / 2)
    for j in range(2):
        k.scatola((x, 1.88 - j * 0.05, Z - 0.054), (0.5 - j * 0.16, 0.018, 0.004), "#6b7480", r=0)
luce((-4.75, 3.2, Z - 0.5), (3.0, 0.06), 20, "#fff1dc", (0, -1, 0.5))

# ---------------------------------------------------------------- il drone in volo, mosso dal gioco
mobili = []
if MODO != "conta":
    c = Cantiere("volante")
    drone(c, 0, 0, 0, 0.34, ARANCIO, 0, eliche=False, luce_di=None)
    c.trasforma((0, 0), Matrix.Translation(P(3.0, 1.65, 1.7)))
    mobili.append(c.oggetto(materiale_colori("m-volante")))
    mobili[-1].name = "volante"

# ---------------------------------------------------------------- percorsi dipinti in officina
linea([(-VERSO_STAMPA - 0.7, 3.55), (-VERSO_STAMPA - 0.7, 1.0), (BX + 0.25, -1.0), (BX + 0.25, -1.45)], "#f2f4f5", 0.06, 0.004)
linea([(-VERSO_STAMPA + 0.65, 3.55), (-VERSO_STAMPA + 0.65, 0.4), (-1.5, 0.05), (-1.5, -0.9)], "#f2f4f5", 0.06, 0.0055)
for i in range(7):
    linea([(-VERSO_STAMPA - 0.62 + i * 0.2, 3.1), (-VERSO_STAMPA - 0.52 + i * 0.2, 2.75)], ARANCIO, 0.05, 0.007)

# ---------------------------------------------------------------- sul banco: pezzi fitti ed eliche tutte diverse
caso = random.Random(23)
for i, (dx, dz, pale, r, tinta) in enumerate((
    (-1.9, 0.22, 2, 0.11, ARANCIO), (-1.72, -0.28, 3, 0.085, ARDESIA), (0.72, -0.24, 4, 0.07, PETROLIO), (0.95, -0.12, 2, 0.13, "#e9e4d8"),
    (1.35, 0.28, 5, 0.06, "#e9e4d8"), (-0.75, 0.3, 3, 0.06, ARANCIO), (1.95, -0.25, 2, 0.08, PETROLIO), (-0.95, -0.3, 4, 0.055, ARDESIA),
)):
    x, y, z = BX + dx, BH + 0.012 + i * 0.0006, BZ + dz
    k.cilindro((x, y + 0.004, z), 0.014, 0.014, 0.014, tinta, lati=12, r=0)
    for j in range(pale):
        a = j / pale * math.tau + i
        punta = (x + r * math.cos(a), y, z - r * math.sin(a))
        fianco = lambda d, q: (x + q * r * math.cos(a) - d * math.sin(a), y + d * 0.25, z - q * r * math.sin(a) - d * math.cos(a))
        quad = [(x, y + 0.002, z), fianco(0.017, 0.5), punta, fianco(-0.012, 0.55)]
        su = (quad[1][2] - quad[0][2]) * (quad[2][0] - quad[0][0]) - (quad[1][0] - quad[0][0]) * (quad[2][2] - quad[0][2])
        k.lastra(quad if su > 0 else quad[::-1], tinta, "paint", peso=2.2)
# Vaschetta delle viti, fascette, bobina di filo e due regolatori.
k.scatola((BX + 0.64, BH + 0.012, BZ + 0.24), (0.2, 0.024, 0.13), "#2f3640", r=0.004, peso=2)
for i in range(30):
    k.cilindro((BX + 0.64 + caso.uniform(-0.08, 0.08), BH + 0.028, BZ + 0.24 + caso.uniform(-0.05, 0.05)), 0.006, 0.006, 0.006, ACCIAIO, "metal", 6, r=0)
for i in range(9):
    x, z, a = BX - 0.75 + caso.uniform(-0.12, 0.12), BZ - 0.22 + caso.uniform(-0.06, 0.06), caso.uniform(0, 3.1)
    k.tubo([(x, BH + 0.01, z), (x + 0.12 * math.cos(a), BH + 0.01, z - 0.12 * math.sin(a))], 0.0028, ("#f2f4f5", NERO, ARANCIO)[i % 3], lati=4, peso=2)
bobina_x, bobina_z = BX - 1.9, BZ - 0.18
k.cilindro((bobina_x, BH + 0.035, bobina_z), 0.06, 0.06, 0.012, NERO, lati=18, r=0)
k.cilindro((bobina_x, BH + 0.062, bobina_z), 0.038, 0.038, 0.044, ARANCIO, lati=18, r=0)
k.cilindro((bobina_x, BH + 0.09, bobina_z), 0.06, 0.06, 0.012, NERO, lati=18, r=0)
for i in range(2):
    k.scatola((BX + 0.2 + i * 0.14, BH + 0.019, BZ - 0.29), (0.05, 0.012, 0.09), PETROLIO, r=0.002, ry=0.2, peso=2)
    for s_ in (-1, 0, 1):
        k.tubo([(BX + 0.2 + i * 0.14 + s_ * 0.012, BH + 0.02, BZ - 0.245), (BX + 0.2 + i * 0.14 + s_ * 0.02, BH + 0.012, BZ - 0.19)], 0.004, ("#b5453a", "#c9a227", NERO)[s_], lati=4, peso=2)

# ---------------------------------------------------------------- unione
pezzi = unisci(k, luci, posati)
if MODO == "conta":
    sys.exit()
for ob in mobili:
    # Si muove: la sua ombra non può restare sul pavimento.
    ob.visible_shadow = ob.visible_diffuse = False
stanza.cielo((-0.62, -0.62, 0.5))

if MODO == "prova":
    fotografa(USCITA, (
        ("porta", (-1.6, 1.9, 3.3), (1.4, 1.5, -2.2), 15), ("gabbia", (-2.6, 1.9, 2.2), (4.0, 1.6, -0.3), 17),
        ("banco", (-3.4, 1.85, 0.4), (-4.3, 1.4, -3.4), 17), ("ovest", (-2.4, 1.85, 0.6), (-7.0, 1.4, -0.4), 17),
        ("sud", (-2.8, 1.8, -1.6), (-5.0, 1.4, 3.5), 17), ("alto", (-0.4, 4.7, 3.4), (0.6, 0.2, -1.2), 13),
    ))
    sys.exit()

cuoci_stanza(*pezzi, USCITA, LATO, CAMPIONI, mobili, vetri={"vetro": stanza.vetri})
