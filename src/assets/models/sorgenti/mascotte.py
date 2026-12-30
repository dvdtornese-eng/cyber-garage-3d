"""byte.glb e pixel.glb: le due mascotte, originali, costruite a codice (versione sostituibile).

Nomi di ossa e animazioni stabili: un modello nuovo che li rispetta si cambia senza toccare il gioco.
Uso: python mascotte.py <cartella di uscita>
"""
import math
import sys

import bpy  # noqa: F401 - va importato prima di mathutils
from mathutils import Matrix, Vector

from comune import (azzera, cilindro, clip, esporta, giro, materiale, pesa, scheletro, scatola, sfera, toro,
                    tubo, unisci, vesti, applica)

USCITA = sys.argv[1]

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


def mascotte(nome, scocca, accento, giunto, occhi):
    azzera()
    bianco = materiale(f"{nome}_scocca", scocca, 0.28)
    colore = materiale(f"{nome}_accento", accento, 0.35)
    snodo = materiale(f"{nome}_snodo", giunto, 0.5, 0.3)
    schermo = materiale(f"{nome}_schermo", "#0B1020", 0.12)
    luce = materiale(f"{nome}_luce", occhi, 0.3, luce=2.2)
    pezzi = []

    def p(o, osso):
        pezzi.append(pesa(o, osso))
        return o

    # corpo a uovo
    if nome == "byte":  # squadrato e ordinato
        p(scatola("corpo", (0.33, 0.26, 0.29), (0, 0, 0.475), bianco, smusso=0.055, segmenti=3), "body")
        p(scatola("cintura", (0.338, 0.268, 0.030), (0, 0, 0.385), colore, smusso=0.012), "body")
    else:
        p(tubo("corpo", [((0, 0, z), r, r * 0.82, None) for z, r in
                         ((0.33, 0.085), (0.37, 0.135), (0.45, 0.175), (0.53, 0.175), (0.59, 0.145), (0.62, 0.085))],
               bianco, lati=20), "body")
        p(toro("cintura", 0.150, 0.014, (0, 0, 0.385), colore, lati=28), "body").scale = (1, 0.82, 1)
    p(cilindro("spia", 0.048, 0.02, (0, -0.138, 0.50), colore, lati=6, rot=(math.pi / 2, 0, 0), liscio=False), "body")
    p(cilindro("spia_luce", 0.022, 0.012, (0, -0.152, 0.50), luce, lati=6, rot=(math.pi / 2, 0, 0), liscio=False), "body")
    p(cilindro("collo", 0.055, 0.07, (0, 0, 0.64), snodo), "head")

    # testa larga con schermo davanti
    if nome == "byte":
        p(scatola("testa", (0.50, 0.38, 0.37), (0, 0, 0.835), bianco, smusso=0.11, segmenti=4), "head")
        p(scatola("visiera", (0.40, 0.09, 0.26), (0, -0.172, 0.828), schermo, smusso=0.04, segmenti=3), "head")
    else:
        p(sfera("testa", 1.0, (0, 0, 0.835), bianco, scala=(0.270, 0.225, 0.200), lati=24, anelli=16), "head")
        p(sfera("visiera", 1.0, (0, -0.068, 0.828), schermo, scala=(0.215, 0.172, 0.142), lati=24, anelli=16), "head")
    for s in (1, -1):
        p(sfera("occhio", 0.045, (s * 0.082, -0.232 if nome == "pixel" else -0.218, 0.845), luce, scala=(1, 0.28, 1.12), lati=14, anelli=10,
                rot=(0, 0, s * 0.33)), "head")
    p(tubo("sorriso", [((x, y, z), 0.008, 0.007, None) for x, y, z in
                       (((-0.048, -0.232, 0.775), (-0.022, -0.2395, 0.758), (0.022, -0.2395, 0.758), (0.048, -0.232, 0.775))
                        if nome == "pixel" else
                        ((-0.048, -0.219, 0.768), (-0.022, -0.219, 0.752), (0.022, -0.219, 0.752), (0.048, -0.219, 0.768)))],
           luce, asse="x", lati=6), "head")

    if nome == "byte":  # il tecnico: cuffie a disco e antenna alta
        for s in (1, -1):
            p(cilindro("disco", 0.072, 0.045, (s * 0.268, 0, 0.835), colore, lati=20, rot=(0, math.pi / 2, 0)), "head")
            p(cilindro("disco_luce", 0.033, 0.012, (s * 0.294, 0, 0.835), luce, lati=16, rot=(0, math.pi / 2, 0)), "head")
        p(cilindro("base_antenna", 0.040, 0.025, (0, 0, 1.035), snodo), "head")
        p(cilindro("stelo", 0.009, 0.11, (0, 0, 1.095), snodo, lati=8), "antenna")
        p(sfera("punta", 0.028, (0, 0, 1.160), luce, lati=12, anelli=8), "antenna")
    else:  # PIXEL, il creativo: orecchie tonde e ciuffo di quadratini
        for s in (1, -1):
            p(sfera("orecchio", 0.085, (s * 0.200, 0.01, 0.995), colore, scala=(1, 0.55, 1), lati=18, anelli=12), "head")
            p(sfera("orecchio_in", 0.050, (s * 0.200, -0.032, 0.995), bianco, scala=(1, 0.3, 1), lati=14, anelli=10), "head")
            p(sfera("guancia", 0.026, (s * 0.205, -0.170, 0.775), colore, scala=(1, 0.5, 0.7), lati=10, anelli=8), "head")
        for i, (x, z, l) in enumerate(((0.0, 1.060, 0.048), (0.040, 1.105, 0.036), (-0.006, 1.140, 0.026))):
            p(scatola(f"pixel{i}", (l, l, l), (x, 0, z), luce if i == 2 else colore, smusso=0.005, rot=(0, 0.4 * i, 0)),
              "antenna")

    for lato, s in (("l", 1), ("r", -1)):
        u, a, g, f = f"upperarm.{lato}", f"lowerarm.{lato}", f"upperleg.{lato}", f"foot.{lato}"
        p(sfera("spalla", 0.048, (s * 0.190, 0, 0.56), snodo, lati=12, anelli=8), u)
        p(tubo("braccio", [((s * x, 0, 0.56), r, r, None) for x, r in ((0.20, 0.030), (0.25, 0.040), (0.30, 0.032))],
               bianco, asse="x", lati=12), u)
        p(sfera("gomito", 0.030, (s * 0.31, 0, 0.56), snodo, lati=10, anelli=8), a)
        p(tubo("avambraccio", [((s * x, 0, 0.56), r, r, None) for x, r in
                               ((0.315, 0.032), (0.36, 0.047), (0.40, 0.044), (0.415, 0.030))], bianco, asse="x", lati=14), a)
        p(sfera("manopola", 0.040, (s * 0.445, 0, 0.56), colore, scala=(1.1, 0.85, 1), lati=12, anelli=8), a)
        p(sfera("dito", 0.017, (s * 0.445, -0.038, 0.575), colore, scala=(1.3, 1, 0.9), lati=8, anelli=6), a)
        p(cilindro("gamba", 0.034, 0.24, (s * 0.09, 0, 0.215), snodo, lati=12), g)
        p(tubo("scarpone", [((s * 0.09, y, z), rx, rz, None) for y, rx, rz, z in
                            ((0.060, 0.038, 0.035, 0.060), (0.020, 0.068, 0.065, 0.068), (-0.050, 0.070, 0.055, 0.058),
                             (-0.110, 0.055, 0.035, 0.040), (-0.128, 0.025, 0.016, 0.030))], bianco, asse="y", lati=14), f)
        p(scatola("suola", (0.11, 0.15, 0.022), (s * 0.09, -0.03, 0.012), colore, smusso=0.01), f)

    for o in pezzi:
        applica(o)
    corpo = unisci(nome, pezzi)
    arm = scheletro(f"{nome}_scheletro", OSSA)
    vesti(arm, corpo)
    animazioni(arm)
    esporta(f"{USCITA}/{nome}.glb", animato=True)
    print("FATTO", nome)


def animazioni(arm):
    onda = lambda t, n=1, fase=0: math.sin(2 * math.pi * (n * t + fase))
    I = Matrix.Identity(3)

    def riposo(t, extra=0.0):
        posa = {"body": (I, Vector((0, 0, 0.012 * onda(t, 1)))),
                "head": (giro("Y", 3 * onda(t, 1, 0.25)), None),
                "antenna": (giro("Y", 7 * onda(t, 2)) @ giro("X", 5 * onda(t, 1)), None)}
        for lato, s in (("l", 1), ("r", -1)):
            posa[f"upperarm.{lato}"] = (giro("Y", s * (58 + 4 * onda(t, 1, 0.1) + extra)), None)
            posa[f"lowerarm.{lato}"] = (giro("Y", s * 10), None)
        return posa

    def saluta(t):
        p = riposo(t)
        p["upperarm.r"] = (giro("Y", 35), None)
        p["lowerarm.r"] = (giro("Y", 40 + 30 * onda(t, 3)), None)
        p["head"] = (giro("Y", -9), None)
        return p

    def parla(t):
        p = riposo(t)
        p["head"] = (giro("X", 7 * onda(t, 3)) @ giro("Z", 9 * onda(t, 1)), None)
        for lato, s, fase in (("l", 1, 0.0), ("r", -1, 0.5)):
            p[f"upperarm.{lato}"] = (giro("Z", -s * 25) @ giro("Y", s * 48), None)
            p[f"lowerarm.{lato}"] = (giro("Z", -s * (45 + 25 * (0.5 + 0.5 * onda(t, 2, fase)))), None)
        return p

    def cammina(t):
        p = riposo(t)
        p["body"] = (giro("Z", 6 * onda(t, 1)), Vector((0, 0, 0.025 * abs(onda(t, 1)))))
        for lato, s, fase in (("l", 1, 0.0), ("r", -1, 0.5)):
            p[f"upperleg.{lato}"] = (giro("X", 28 * onda(t, 1, fase)), None)
            p[f"foot.{lato}"] = (giro("X", -18 * onda(t, 1, fase)), None)
            p[f"upperarm.{lato}"] = (giro("X", -24 * onda(t, 1, fase)) @ giro("Y", s * 62), None)
        return p

    def festeggia(t):
        salto = max(0.0, onda(t, 2))
        p = riposo(t)
        p["body"] = (I, Vector((0, 0, 0.13 * salto)))
        for lato, s in (("l", 1), ("r", -1)):
            p[f"upperarm.{lato}"] = (giro("Y", -s * 45), None)
            p[f"lowerarm.{lato}"] = (giro("Y", -s * (20 + 15 * onda(t, 4))), None)
            p[f"upperleg.{lato}"] = (giro("Y", -s * 9 * salto), None)
        return p

    def lavora(t):
        p = riposo(t)
        p["head"] = (giro("X", 14 + 3 * onda(t, 2)), None)
        for lato, s, fase in (("l", 1, 0.0), ("r", -1, 0.5)):
            p[f"upperarm.{lato}"] = (giro("Z", -s * 55) @ giro("Y", s * 30), None)
            p[f"lowerarm.{lato}"] = (giro("Z", -s * (35 + 8 * onda(t, 4, fase))) @ giro("Y", s * 6 * onda(t, 4, fase)), None)
        return p

    clip(arm, "idle", 2.4, riposo)
    clip(arm, "wave", 1.6, saluta)
    clip(arm, "talk", 2.0, parla)
    clip(arm, "walk", 0.9, cammina)
    clip(arm, "cheer", 1.4, festeggia)
    clip(arm, "work", 1.8, lavora)


mascotte("byte", "#F4F5F7", "#1F6FD6", "#2B3A55", "#4FD8FF")
mascotte("pixel", "#F4922E", "#FFF1D6", "#4A3428", "#6FF0E0")
