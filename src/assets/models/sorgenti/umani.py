"""Persone di Cyber Garage con corpo, scheletro a 53 ossa e movimenti veri: i due avatar e npc-ada.

Il corpo parte dai dati CC0 di MakeHuman (maglia base, morph, pesi del rig "game engine"); si usano solo i dati,
il codice di MPFB non è copiato. Vestiti, capelli, occhi, texture e occlusione sono generati qui.
I movimenti vengono da Mesh2Motion (CC0): prima si scompattano con movimenti.mjs.

Uso: python umani.py - <cartella di uscita> avatar-female avatar-male npc-ada
MPFB_DATI è la cartella `src/mpfb/data` di MPFB2, MOVIMENTI quella dei movimenti scompattati.
Le voci senza `fuso` sono bozze ancora da convertire: chiedono al posto del trattino il rig Rogue.glb di KayKit.
"""
import gzip
import json
import heapq
import math
import os
import sys
import tempfile

import numpy as np
import bpy  # va importato prima di bmesh e mathutils
import bmesh
from mathutils import Matrix, Vector
import scheletro53
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from PIL import Image

from comune import azzera, clip, giro, lineare, scheletro, scrivi_clip

# La costante del peso: 1.0 = circa 12.000 triangoli visibili per personaggio; 0.5 = versione leggera, sotto 8.000.
# (Nella versione leggera l'avatar sta sotto 8.000 contando tutto il file, pettinature comprese.)
DETTAGLIO = float(os.environ.get("UMANI_DETTAGLIO", 1.0))
RICHIESTO = DETTAGLIO
MISURA = 0.84  # taratura: con DETTAGLIO = 1 un personaggio vestito sta attorno ai 12.000 triangoli visibili
DATI = os.environ["MPFB_DATI"]
ATLANTE = 1024
CAMPIONI_AO = int(os.environ.get("UMANI_CAMPIONI", 48))

OSSO = ["root", "hips", "spine", "chest", "head"]
for _o in ("upperarm", "lowerarm", "wrist", "hand", "upperleg", "lowerleg", "foot", "toes"):
    OSSO += [_o + ".l", _o + ".r"]
IO = {n: i for i, n in enumerate(OSSO)}


# ====================================================================== dati MakeHuman
def leggi_obj():
    verti, gruppi, g = [], {}, None
    with open(f"{DATI}/3dobjs/base.obj") as f:
        for riga in f:
            p = riga.split()
            if not p:
                continue
            if p[0] == "v":
                verti.append([float(x) for x in p[1:4]])
            elif p[0] == "g":
                g = gruppi.setdefault(p[1], [])
            elif p[0] == "f":
                g.append([int(x.split("/")[0]) - 1 for x in p[1:]])
    return np.array(verti), gruppi


BASE_V, FACCE = leggi_obj()
with open(f"{DATI}/mesh_metadata/basemesh_vertex_groups.json") as f:
    GRUPPI = json.load(f)
with open(f"{DATI}/rigs/standard/weights.game_engine.json") as f:
    PESI_MH = json.load(f)["weights"]
N_CORPO = 13380


def bersaglio(nome):
    with gzip.open(f"{DATI}/targets/{nome}.target.gz", "rt") as f:
        righe = [r.split() for r in f if r.strip() and not r.startswith("#")]
    if not righe:
        return np.zeros(0, int), np.zeros((0, 3))
    a = np.array(righe, float)
    return a[:, 0].astype(int), a[:, 1:4]


def applica_bersaglio(v, nome, peso):
    if abs(peso) < 1e-4:
        return
    if not os.path.exists(f"{DATI}/targets/{nome}.target.gz"):
        return  # MakeHuman non salva i bersagli che coincidono con la base
    i, d = bersaglio(nome)
    if len(i):
        v[i] += d * peso


def tre(x, basso, medio, alto):
    """Scompone un valore 0..1 nei pesi dei tre estremi."""
    if x <= 0.5:
        return {basso: 1 - x * 2, medio: x * 2}
    return {medio: 2 - x * 2, alto: x * 2 - 1}


def morfologia(c):
    """Vertici della base (unità MakeHuman) con le macro e i dettagli del personaggio."""
    v = BASE_V.copy()
    sesso = c["sesso"]
    gen = {"female": 1 - sesso, "male": sesso}
    eta = {"young": 1 - max(0, c["eta"] - 0.5) * 2, "old": max(0, c["eta"] - 0.5) * 2}
    mus = tre(c.get("muscoli", 0.5), "minmuscle", "averagemuscle", "maxmuscle")
    pes = tre(c.get("peso", 0.5), "minweight", "averageweight", "maxweight")
    alt = c.get("statura", 0.5)
    prop = c.get("proporzioni", 0.65)
    for g, wg in gen.items():
        for e, we in eta.items():
            for razza, wr in c["origine"].items():
                applica_bersaglio(v, f"macrodetails/{razza}-{g}-{e}", wg * we * wr)
            for m, wm in mus.items():
                for p, wp in pes.items():
                    w = wg * we * wm * wp
                    applica_bersaglio(v, f"macrodetails/universal-{g}-{e}-{m}-{p}", w)
                    if alt != 0.5:
                        estremo = "maxheight" if alt > 0.5 else "minheight"
                        applica_bersaglio(v, f"macrodetails/height/{g}-{e}-{m}-{p}-{estremo}", w * abs(alt - 0.5) * 2)
                    if prop != 0.5:
                        estremo = "idealproportions" if prop > 0.5 else "uncommonproportions"
                        applica_bersaglio(v, f"macrodetails/proportions/{g}-{e}-{m}-{p}-{estremo}", w * abs(prop - 0.5) * 2)
                    if g == "female":
                        cup = tre(c.get("seno", 0.5), "mincup", "averagecup", "maxcup")
                        for k, wk in cup.items():
                            applica_bersaglio(v, f"breast/female-{e}-{m}-{p}-{k}-averagefirmness", w * wk)
    if c["sesso"] < 0.5:
        applica_bersaglio(v, "breast/breast-point-decr", 1.0)
        applica_bersaglio(v, "breast/nipple-point-decr", 1.0)
        applica_bersaglio(v, "breast/nipple-size-decr", 1.0)
    chiusa = {"mouth/mouth-lowerlip-middle-up": 0.45, "mouth/mouth-upperlip-middle-down": 0.25}
    for nome, peso in {**chiusa, **c.get("tratti", {})}.items():
        for lato in (("l-", "r-") if "*" in nome else ("",)):
            n = nome.replace("*-", lato)  # il lato porta già il trattino
            if peso < 0 and n.endswith("-incr"):
                applica_bersaglio(v, n[:-5] + "-decr", -peso)
            else:
                applica_bersaglio(v, n, peso)
    return v


def maschera_bersaglio(nomi, soglia=0.25):
    """0..1 per vertice: quanto il bersaglio lo sposta (serve a trovare labbra, guance...)."""
    m = np.zeros(len(BASE_V))
    for nome in nomi:
        i, d = bersaglio(nome)
        n = np.linalg.norm(d, axis=1)
        m[i] = np.maximum(m[i], n / n.max())
    return np.clip((m - soglia) / (1 - soglia), 0, 1)


def pesi_base():
    """Pesi MakeHuman riportati sulle nostre ossa."""
    mappa = {"Root": {"root": 1}, "pelvis": {"hips": 1}, "spine_01": {"hips": 0.45, "spine": 0.55},
             "spine_02": {"spine": 0.8, "chest": 0.2}, "spine_03": {"chest": 1}, "neck_01": {"chest": 0.3, "head": 0.7},
             "head": {"head": 1}}
    for s in ("l", "r"):
        mappa[f"clavicle_{s}"] = {"chest": 1}
        for n in ("upperarm", "lowerarm", "hand"):
            mappa[f"{n}_{s}"] = {f"{n}.{s}": 1}
        for dito in ("thumb", "index", "middle", "ring", "pinky"):
            for k in (1, 2, 3):
                mappa[f"{dito}_0{k}_{s}"] = {f"hand.{s}": 1}
        mappa[f"thigh_{s}"] = {f"upperleg.{s}": 1}
        mappa[f"calf_{s}"] = {f"lowerleg.{s}": 1}
        mappa[f"foot_{s}"] = {f"foot.{s}": 1}
        mappa[f"ball_{s}"] = {f"toes.{s}": 1}
    w = np.zeros((len(BASE_V), len(OSSO)))
    for osso, coppie in PESI_MH.items():
        if not coppie:
            continue
        i = np.array([c[0] for c in coppie])
        p = np.array([c[1] for c in coppie])
        for nostro, k in mappa[osso].items():
            np.add.at(w[:, IO[nostro]], i, p * k)
    s = w.sum(1, keepdims=True)
    return np.where(s > 0, w / np.maximum(s, 1e-9), 0)


W_BASE = pesi_base()
W_53 = scheletro53.pesi_53(f"{DATI}/rigs/standard/weights.game_engine.json", len(BASE_V))
CARTELLA_MOVIMENTI = os.environ["MOVIMENTI"]


def peso_mh(osso):
    """Peso MakeHuman di un osso (dita comprese) su tutti i vertici della base."""
    w = np.zeros(len(BASE_V))
    for i, p in PESI_MH[osso]:
        w[i] += p
    return np.clip(w, 0, 1)


def cubo(v, nome):
    idx = [i for a, b in GRUPPI[nome] for i in range(a, b + 1)]
    return v[idx].mean(0)


def rot_tra(a, b):
    """Matrice 3x3 che porta la direzione a sulla direzione b."""
    return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())


class Corpo:
    """Maglia base morfata, messa a T, in metri (Z su, davanti -Y), con i punti delle articolazioni."""

    def __init__(self, c):
        v = morfologia(c)
        v = np.stack([v[:, 0], -v[:, 2], v[:, 1]], axis=1) * 0.1
        nomi = ["neck", "head", "head-2", "l-eye", "r-eye", "mouth", "jaw", "spine-1", "spine-2", "spine-3", "spine-4",
                "pelvis"]
        for s in ("l", "r"):
            nomi += [f"{s}-{n}" for n in ("clavicle", "shoulder", "elbow", "hand", "upper-leg", "knee", "ankle", "foot-1",
                                          "toe-2-4", "finger-3-4")]
            nomi += [f"{s}-finger-{d}-{j}" for d in (1, 2, 3, 4, 5) for j in (1, 2, 3, 4)]
        J = {n: cubo(v, "joint-" + n) for n in nomi}
        w = W_BASE
        cols = lambda *n: np.clip(w[:, [IO[x] for x in n]].sum(1), 0, 1)

        def muovi(peso, R, perno, punti):
            nonlocal v
            nuovo = (v - perno) @ R.T + perno
            v = v + (nuovo - v) * peso[:, None]
            for n in punti:
                J[n] = R @ (J[n] - perno) + perno

        for s, x in (("l", 1), ("r", -1)):
            dita = [f"{s}-finger-{d}-{j}" for d in (1, 2, 3, 4, 5) for j in (1, 2, 3, 4)]
            braccio = cols(f"upperarm.{s}", f"lowerarm.{s}", f"hand.{s}")
            muovi(braccio, rot_tra(J[f"{s}-elbow"] - J[f"{s}-shoulder"], (x, 0, 0)), J[f"{s}-shoulder"].copy(),
                  [f"{s}-elbow", f"{s}-hand"] + dita)
            avambraccio = cols(f"lowerarm.{s}", f"hand.{s}")
            muovi(avambraccio, rot_tra(J[f"{s}-hand"] - J[f"{s}-elbow"], (x, 0, 0)), J[f"{s}-elbow"].copy(),
                  [f"{s}-hand"] + dita)
            # palmo in giù: la linea delle nocche diventa orizzontale, indice davanti
            d = J[f"{s}-finger-5-1"] - J[f"{s}-finger-2-1"]
            a = math.atan2(d[2], d[1])
            R = np.array(Matrix.Rotation(-a, 3, "X"))
            mano = cols(f"hand.{s}")
            muovi(mano, R, J[f"{s}-hand"].copy(), dita)
            avam = cols(f"lowerarm.{s}")
            lungo = np.clip((v[:, 0] - J[f"{s}-elbow"][0]) / (J[f"{s}-hand"][0] - J[f"{s}-elbow"][0]), 0, 1)
            muovi(avam * lungo * 0.7, R, J[f"{s}-hand"].copy(), [])
            # dita rilassate: raccolte verso il medio e un poco piegate (nel gioco non hanno ossa proprie)
            meta = J[f"{s}-finger-3-4"] - J[f"{s}-finger-3-1"]
            for d, nome_dito, piega in ((2, "index", 0.7), (3, "middle", 0.9), (4, "ring", 1.05), (5, "pinky", 1.2)):
                pesi = [peso_mh(f"{nome_dito}_0{j}_{s}") for j in (1, 2, 3)]
                nocca = f"{s}-finger-{d}-1"
                lungo_dito = J[f"{s}-finger-{d}-3"] - J[nocca]
                apre = math.atan2(meta[1], meta[0]) - math.atan2(lungo_dito[1], lungo_dito[0])
                apre = (apre + math.pi) % (2 * math.pi) - math.pi
                muovi(np.clip(sum(pesi), 0, 1), np.array(Matrix.Rotation(apre * 0.6, 3, "Z")), J[nocca].copy(),
                      [f"{s}-finger-{d}-{k}" for k in (2, 3, 4)])
                for j, gradi in ((1, 16), (2, 24), (3, 16)):
                    muovi(np.clip(sum(pesi[j - 1:]), 0, 1),
                          np.array(Matrix.Rotation(math.radians(gradi * piega) * x, 3, "Y")),
                          J[f"{s}-finger-{d}-{j}"].copy(), [f"{s}-finger-{d}-{k}" for k in range(j + 1, 5)])
            gamba = cols(f"upperleg.{s}", f"lowerleg.{s}", f"foot.{s}", f"toes.{s}")
            anca = J[f"{s}-upper-leg"].copy()
            dv = J[f"{s}-ankle"] - anca
            R = rot_tra((dv[0], 0, dv[2]), (0, 0, -1))
            muovi(gamba, R, anca, [f"{s}-knee", f"{s}-ankle", f"{s}-foot-1", f"{s}-toe-2-4"])
            piede = cols(f"foot.{s}", f"toes.{s}")
            muovi(piede, R.T, J[f"{s}-ankle"].copy(), [f"{s}-foot-1", f"{s}-toe-2-4"])

        for nome, verso in (("upper", -1), ("lower", 1)):  # le labbra della base sono appena aperte: si accostano
            v[:, 2] += verso * 0.0013 * maschera_bersaglio([f"mouth/mouth-{nome}lip-volume-incr"], 0.06)
        corpo = v[:N_CORPO]
        suolo = corpo[:, 2].min()
        cima = corpo[:, 2].max()
        k = c["altezza"] / (cima - suolo)
        centro = (J["l-upper-leg"] + J["r-upper-leg"]) / 2
        sposta = np.array([0.0, centro[1], suolo])
        v = (v - sposta) * k
        for n in J:
            J[n] = (J[n] - sposta) * k
        # testa un poco più grande: il viso si legge meglio nel gioco
        perno = J["neck"].copy()
        g = c.get("testa", 1.07) - 1
        quanto = np.clip(W_BASE[:, IO["head"]] * 1.25 - 0.1, 0, 1)
        quanto[N_CORPO:] = np.maximum(quanto[N_CORPO:], (v[N_CORPO:, 2] > perno[2] + 0.05).astype(float))
        v = v + (v - perno) * (quanto * g)[:, None]
        for n in ("head", "head-2", "l-eye", "r-eye", "mouth", "jaw"):
            J[n] = perno + (J[n] - perno) * (1 + g)
        self.v, self.J, self.scala = v, J, k
        self.cima = v[:N_CORPO, 2].max()
        tris = [f for f in FACCE["body"]]
        self.maglia = M(v[:N_CORPO].copy(), W_BASE[:N_CORPO].copy(), tris).compatta()
        ammorbidisci_spalle(self.maglia, J)
        self.albero = self.maglia.bvh()
        self.kd = albero_punti(self.maglia.v)
        self.kd53, self.p53 = albero_punti(v[:N_CORPO]), W_53[:N_CORPO]
        self.occhi = {}
        for s in ("l", "r"):
            idx = [i for a, b in GRUPPI[f"helper-{s}-eye"] for i in range(a, b + 1)]
            p = v[idx]
            centro = (p.max(0) + p.min(0)) / 2
            self.occhi[s] = (centro, (p[:, 0].max() - p[:, 0].min()) / 2)

    def pesi_in(self, punti, n=4):
        return trasferisci(self.kd, self.maglia.w, punti, n)


def ammorbidisci_spalle(m, J, volte=14):
    """Pesi più sfumati attorno alle spalle: a braccia giù niente spigolo sopra il deltoide."""
    coppie = set()
    for f in m.f:
        for n, a in enumerate(f):
            b = f[(n + 1) % len(f)]
            coppie.add((a, b)), coppie.add((b, a))
    e = np.array(sorted(coppie), int)
    conta = np.maximum(np.bincount(e[:, 0], minlength=len(m.v)), 1)[:, None]
    d = np.minimum(*[np.linalg.norm(m.v - J[f"{s}-shoulder"], axis=1) for s in ("l", "r")])
    forza = (0.6 * np.clip((0.16 - d) / 0.07, 0, 1))[:, None]
    for _ in range(volte):
        somma = np.zeros_like(m.w)
        np.add.at(somma, e[:, 0], m.w[e[:, 1]])
        m.w += (somma / conta - m.w) * forza


# ====================================================================== maglie in numpy
def albero_punti(v):
    kd = KDTree(len(v))
    for i, p in enumerate(v):
        kd.insert(p, i)
    kd.balance()
    return kd


def trasferisci(kd, w, punti, n=4):
    out = np.zeros((len(punti), w.shape[1]))
    for k, p in enumerate(punti):
        vic = kd.find_n(p, n)
        pesi = np.array([1 / (d * d + 1e-6) for _, _, d in vic])
        out[k] = (w[[i for _, i, _ in vic]] * pesi[:, None]).sum(0) / pesi.sum()
    return out


class M:
    """Maglia in numpy: vertici, pesi per osso, facce; facoltativi uv e colore per vertice."""

    def __init__(self, v, w, f, uv=None, col=None):
        self.v, self.w, self.f, self.uv, self.col = np.asarray(v, float), w, f, uv, col
        if w is None:
            self.w = np.zeros((len(self.v), len(OSSO)))

    def copia(self):
        return M(self.v.copy(), self.w.copy(), [list(f) for f in self.f], None if self.uv is None else self.uv.copy(),
                 None if self.col is None else self.col.copy())

    def osso(self, nome):
        self.w[:] = 0
        self.w[:, IO[nome]] = 1
        return self

    def pesi(self, d):
        self.w[:] = 0
        for k, p in d.items():
            self.w[:, IO[k]] = p
        return self

    def compatta(self):
        usati = sorted({i for f in self.f for i in f})
        nuovo = {a: b for b, a in enumerate(usati)}
        self.f = [[nuovo[i] for i in f] for f in self.f]
        self.v, self.w = self.v[usati], self.w[usati]
        if self.uv is not None:
            self.uv = self.uv[usati]
        if self.col is not None:
            self.col = self.col[usati]
        return self

    def taglia(self, campo):
        """Tiene la parte dove campo <= 0, tagliando le facce lungo la linea di zero (orli puliti)."""
        c = campo(self.v) if callable(campo) else campo
        v, w, f, nati = list(self.v), list(self.w), [], {}

        def taglio(a, b):
            k = (a, b) if a < b else (b, a)
            if k not in nati:
                i, j = k
                t = min(0.999, max(0.001, c[i] / (c[i] - c[j])))
                nati[k] = len(v)
                v.append(self.v[i] + (self.v[j] - self.v[i]) * t)
                w.append(self.w[i] + (self.w[j] - self.w[i]) * t)
            return nati[k]

        for faccia in self.f:
            fuori = []
            for n, a in enumerate(faccia):
                b = faccia[(n + 1) % len(faccia)]
                if c[a] <= 0:
                    fuori.append(a)
                if (c[a] <= 0) != (c[b] <= 0):
                    fuori.append(taglio(a, b))
            if len(fuori) >= 3:
                f.append(fuori)
        self.v, self.w, self.f = np.array(v), np.array(w), f
        self.uv = self.col = None
        return self.compatta()

    def triangoli(self):
        t = []
        for f in self.f:
            for k in range(1, len(f) - 1):
                t.append((f[0], f[k], f[k + 1]))
        return np.array(t, int).reshape(-1, 3)

    def quanti(self):
        return sum(len(f) - 2 for f in self.f)

    def normali(self):
        t = self.triangoli()
        n = np.cross(self.v[t[:, 1]] - self.v[t[:, 0]], self.v[t[:, 2]] - self.v[t[:, 0]])
        out = np.zeros_like(self.v)
        for k in range(3):
            np.add.at(out, t[:, k], n)
        return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)

    def lati_di_bordo(self):
        conta = {}
        for f in self.f:
            for n, a in enumerate(f):
                b = f[(n + 1) % len(f)]
                k = (a, b) if a < b else (b, a)
                conta.setdefault(k, []).append((a, b))
        return [e[0] for e in conta.values() if len(e) == 1]

    def giri_di_bordo(self):
        succ = dict(self.lati_di_bordo())
        giri, visti = [], set()
        for a in list(succ):
            if a in visti:
                continue
            g, x = [], a
            while x in succ and x not in visti:
                visti.add(x)
                g.append(x)
                x = succ[x]
            if len(g) > 2:
                giri.append(g)
        return giri

    def liscia(self, volte, forza=0.5, maschera=None):
        """Laplaciano; i vertici di bordo scorrono solo lungo il bordo (gli orli restano linee pulite)."""
        bordo = self.lati_di_bordo()
        su_bordo = np.zeros(len(self.v), bool)
        for a, b in bordo:
            su_bordo[a] = su_bordo[b] = True
        coppie = set()
        for f in self.f:
            for n, a in enumerate(f):
                b = f[(n + 1) % len(f)]
                if not (su_bordo[a] or su_bordo[b]):
                    coppie.add((a, b)), coppie.add((b, a))
                else:
                    if not su_bordo[a]:
                        coppie.add((a, b))
                    if not su_bordo[b]:
                        coppie.add((b, a))
        for a, b in bordo:
            coppie.add((a, b)), coppie.add((b, a))
        e = np.array(sorted(coppie), int).reshape(-1, 2)
        conta = np.zeros(len(self.v))
        np.add.at(conta, e[:, 0], 1)
        k = forza if maschera is None else forza * maschera
        for _ in range(volte):
            somma = np.zeros_like(self.v)
            np.add.at(somma, e[:, 0], self.v[e[:, 1]])
            media = somma / np.maximum(conta, 1)[:, None]
            self.v = self.v + (np.where(conta[:, None] > 0, media, self.v) - self.v) * np.reshape(k, (-1, 1))
        return self

    def gonfia(self, d):
        n = self.normali()
        self.v = self.v + n * np.reshape(d, (-1, 1))
        return self

    def fuori_da(self, albero, d):
        """Spinge i vertici ad almeno d dalla superficie data (normali verso l'esterno)."""
        d = np.broadcast_to(d, len(self.v))
        for i, p in enumerate(self.v):
            co, n, _, dist = albero.find_nearest(Vector(p))
            if co is None:
                continue
            q = Vector(p) - co
            s = q.dot(n)
            if s < d[i] and dist < 0.08:
                self.v[i] = co + n * float(d[i])
        return self

    def bvh(self):
        return BVHTree.FromPolygons([Vector(p) for p in self.v], self.f)

    def orlo(self, spessore=0.006):
        """Risvolto verso l'interno lungo tutti i bordi: l'indumento ha uno spessore."""
        n = self.normali()
        bordo = self.lati_di_bordo()
        idx = sorted({i for e in bordo for i in e})
        nuovo = {i: len(self.v) + k for k, i in enumerate(idx)}
        self.v = np.vstack([self.v, self.v[idx] - n[idx] * spessore])
        self.w = np.vstack([self.w, self.w[idx]])
        self.f += [[b, a, nuovo[a], nuovo[b]] for a, b in bordo]
        return self

    def pulisci(self, d=0.0025):
        """Fonde i vertici vicinissimi lasciati dai tagli."""
        bm = bmesh.new()
        lay = bm.verts.layers.int.new("i")
        vs = [bm.verts.new(p) for p in self.v]
        for i, x in enumerate(vs):
            x[lay] = i
        for f in self.f:
            try:
                bm.faces.new([vs[i] for i in f])
            except ValueError:
                pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=d)
        bm.verts.ensure_lookup_table()
        idx = [x[lay] for x in bm.verts]
        bm.verts.index_update()
        f = [[x.index for x in fa.verts] for fa in bm.faces]
        self.v = np.array([x.co for x in bm.verts])
        self.w = self.w[idx]
        self.f = f
        bm.free()
        return self.compatta()


def orienta(m):
    """Facce di un solido chiuso tutte rivolte in fuori."""
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in m.v]
    bm.verts.index_update()
    for f in m.f:
        bm.faces.new([vs[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.faces.ensure_lookup_table()
    m.f = [[x.index for x in fa.verts] for fa in bm.faces]
    bm.free()
    return m


def unite(maglie):
    """Concatena maglie; ritorna la maglia e, per ogni faccia, l'indice della maglia di partenza."""
    v, w, f, origine, base = [], [], [], [], 0
    for k, m in enumerate(maglie):
        v.append(m.v), w.append(m.w)
        f += [[i + base for i in faccia] for faccia in m.f]
        origine += [k] * len(m.f)
        base += len(m.v)
    uv = col = None
    if any(m.uv is not None for m in maglie):
        uv = np.vstack([m.uv if m.uv is not None else np.zeros((len(m.v), 2)) for m in maglie])
    if any(m.col is not None for m in maglie):
        col = np.concatenate([m.col if m.col is not None else np.ones(len(m.v)) for m in maglie])
    return M(np.vstack(v), np.vstack(w), f, uv, col), origine


def oggetto_blender(nome, m, materiali=None, indici=None):
    me = bpy.data.meshes.new(nome)
    me.from_pydata([tuple(p) for p in m.v], [], m.f)
    for mat in materiali or []:
        me.materials.append(mat)
    if indici is not None:
        me.polygons.foreach_set("material_index", np.array(indici, np.int32))
    o = bpy.data.objects.new(nome, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def decima(m, triangoli, proteggi=None, simmetria=False, saldatura=0.0015):
    """Riduce a circa `triangoli` col Decimate di Blender; `proteggi(v)` = True dove non ridurre."""
    if m.quanti() <= triangoli:
        return m
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in m.v]
    for f in m.f:
        try:
            bm.faces.new([vs[i] for i in f])
        except ValueError:
            pass
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=saldatura)
    me = bpy.data.meshes.new("d")
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new("d", me)
    bpy.context.scene.collection.objects.link(o)
    mod = o.modifiers.new("d", "DECIMATE")
    mod.ratio = min(1.0, triangoli / max(1, len(me.polygons)))
    if simmetria:
        mod.use_symmetry, mod.symmetry_axis = True, "X"
    if proteggi is not None:
        co = np.array([v.co for v in me.vertices])
        liberi = ~proteggi(co)
        g = o.vertex_groups.new(name="liberi")
        g.add([int(i) for i in np.where(liberi)[0]], 1.0, "REPLACE")
        mod.vertex_group = "liberi"
    dg = bpy.context.evaluated_depsgraph_get()
    e = o.evaluated_get(dg)
    fuori = e.to_mesh()
    v = np.array([x.co for x in fuori.vertices])
    f = [list(p.vertices) for p in fuori.polygons]
    e.to_mesh_clear()
    bpy.data.objects.remove(o)
    bpy.data.meshes.remove(me)
    w = trasferisci(albero_punti(m.v), m.w, v, 3)
    return M(v, w, f).compatta()


# ====================================================================== forme
def tubo_lungo(punti, raggi, lati=5, schiaccia=1.0, su=None, tappi=True, chiuso=False):
    """Tubo lungo una spezzata; `schiaccia` appiattisce la sezione rispetto alla direzione `su` (normali)."""
    p = np.array(punti, float)
    n = len(p)
    r = np.broadcast_to(raggi, n)
    v, f, uv = [], [], []
    prec = None
    for k in range(n):
        if chiuso:
            t = p[(k + 1) % n] - p[k - 1]
        else:
            t = p[min(k + 1, n - 1)] - p[max(k - 1, 0)]
        t = t / (np.linalg.norm(t) + 1e-12)
        alto = np.array(su[k] if su is not None else (prec if prec is not None else (0, 0, 1)), float)
        if su is None and prec is None and abs(t[2]) > 0.9:
            alto = np.array((0, -1.0, 0))
        a = np.cross(t, alto)
        a /= np.linalg.norm(a) + 1e-12
        b = np.cross(a, t)
        prec = b
        for i in range(lati):
            ang = 2 * math.pi * i / lati
            v.append(p[k] + (a * math.cos(ang) + b * math.sin(ang) * schiaccia) * r[k])
            uv.append((i / lati, k / max(1, n - 1)))
    for k in range(n if chiuso else n - 1):
        k2 = (k + 1) % n
        for i in range(lati):
            j = (i + 1) % lati
            f.append([k * lati + i, k2 * lati + i, k2 * lati + j, k * lati + j])
    if tappi and not chiuso:
        f.append([i for i in range(lati)])
        f.append([(n - 1) * lati + i for i in range(lati)][::-1])
    return M(np.array(v), None, f, np.array(uv))


def scatola_tonda(dim, centro, smusso, segmenti=2, rot=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=dim, verts=bm.verts)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(smusso, min(dim) * 0.45), offset_type="OFFSET",
                    segments=segmenti, profile=0.6, affect="EDGES", clamp_overlap=True)
    bm.verts.index_update()
    v = np.array([x.co for x in bm.verts])
    if rot is not None:
        v = v @ np.array(rot).T
    f = [[x.index for x in fa.verts] for fa in bm.faces]
    bm.free()
    return M(v + np.array(centro), None, f)


def ellissoide(centro, semi, lati=12, anelli=8, rot=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=lati, v_segments=anelli, radius=1)
    bm.verts.index_update()
    v = np.array([x.co for x in bm.verts]) * np.array(semi)
    if rot is not None:
        v = v @ np.array(rot).T
    f = [[x.index for x in fa.verts] for fa in bm.faces]
    bm.free()
    return M(v + np.array(centro), None, f)


def rivoluzione(profilo, centro, lati=28, onda=None):
    """Solido di rotazione attorno a Z: profilo = [(raggio, z)], dal basso esterno verso l'alto."""
    v, f = [], []
    for r, z in profilo:
        for i in range(lati):
            a = 2 * math.pi * i / lati
            dz = onda(a, r) if onda else 0
            v.append((centro[0] + r * math.cos(a), centro[1] + r * math.sin(a), centro[2] + z + dz))
    for k in range(len(profilo) - 1):
        for i in range(lati):
            j = (i + 1) % lati
            f.append([k * lati + i, k * lati + j, (k + 1) * lati + j, (k + 1) * lati + i])
    return M(np.array(v), None, f)


def toppa(albero, angoli, nu, nv, d, dietro=False, spessore=0.006, riempi=None):
    """Pezzo di stoffa appoggiato su una superficie: quadrilatero in (x, z) proiettato da davanti (o da dietro).

    angoli = [basso sinistra, basso destra, alto destra, alto sinistra] in (x, z). `d` = stacco, anche f(u, v).
    """
    segno = 1 if dietro else -1
    v = np.zeros((nv + 1, nu + 1, 3))
    buone = np.zeros((nv + 1, nu + 1), bool)
    a, b, c, e = (np.array(p, float) for p in angoli)
    for j in range(nv + 1):
        t = j / nv
        for i in range(nu + 1):
            s = i / nu
            x, z = (a * (1 - s) + b * s) * (1 - t) + (e * (1 - s) + c * s) * t
            colpo = albero.ray_cast(Vector((x, segno * 1.0, z)), Vector((0, -segno, 0)), 2.0)
            v[j, i] = (x, 0, z)
            if colpo[0] is not None:
                v[j, i, 1], buone[j, i] = colpo[0].y, True
    # dove il raggio non trova niente (tra le gambe, oltre il fianco) si riempie dalla riga
    for j in range(nv + 1):
        if buone[j].any():
            x = v[j, :, 0]
            o = np.argsort(x[buone[j]])
            v[j, ~buone[j], 1] = np.interp(x[~buone[j]], x[buone[j]][o], v[j, buone[j], 1][o])
    for j in range(nv + 1):
        if not buone[j].any():
            vicini = [k for k in range(nv + 1) if buone[k].any()]
            k = min(vicini, key=lambda q: abs(q - j))
            v[j, :, 1] = v[k, :, 1]
    # la stoffa tesa non entra negli avvallamenti: ogni punto sta almeno davanti alla media dei vicini
    y = v[:, :, 1] * segno
    for _ in range(12):
        m = y.copy()
        m[:, 1:-1] = np.maximum(y[:, 1:-1], (y[:, :-2] + y[:, 2:]) / 2)
        m[1:-1] = np.maximum(m[1:-1], (m[:-2] + m[2:]) / 2)
        y = m
    for j in range(nv + 1):
        for i in range(nu + 1):
            st = d(i / nu, j / nv) if callable(d) else d
            v[j, i, 1] = (y[j, i] + st) * segno
    pts = v.reshape(-1, 3)
    f = []
    for j in range(nv):
        for i in range(nu):
            p = j * (nu + 1) + i
            q = [p, p + 1, p + nu + 2, p + nu + 1]
            f.append(q[::-1] if dietro else q)
    m = M(pts, None, f)
    if spessore:
        m.orlo(spessore)
    if riempi is not None:
        m.w = riempi(m.v)
    return m


# ====================================================================== vestiti dal corpo
def campo_min(*campi):
    """Unione di condizioni da togliere: tiene solo dove tutti i campi sono <= 0."""
    return lambda v: np.max([c(v) for c in campi], axis=0)


def tratti(z, punti):
    xs, ys = zip(*punti)
    return np.interp(z, xs, ys)


def scollo(corpo, giu=0.015, su=0.012, raggio=0.085, v_punta=0.0):
    """Campo che toglie il collo: dentro un cilindro attorno al collo, sopra una linea più bassa davanti."""
    n = corpo.J["neck"]
    k = corpo.scala_c

    def f(v):
        dx, dy = v[:, 0] - n[0], v[:, 1] - n[1]
        r = np.hypot(dx, dy)
        davanti = np.clip(-dy / np.maximum(r, 1e-6), 0, 1)
        linea = n[2] + su * k - (giu + su) * k * davanti ** 1.5
        if v_punta:
            linea = linea - v_punta * np.clip(1 - np.abs(dx) / 0.07, 0, 1) * (dy < 0)
        dentro = np.minimum(raggio * k * (1 + 0.15 * davanti) - r + (v_punta * davanti * 0.3), v[:, 2] - linea)
        return np.maximum(dentro, np.where(r < 0.13, v[:, 2] - (n[2] + 0.06 * k), -1))

    return f


def raggio_convesso(R, angoli):
    """Raggio, per ogni angolo, dell'inviluppo convesso di una fetta."""
    p = np.stack([np.sin(angoli) * R, np.cos(angoli) * R], axis=1)
    ordine = p[np.lexsort((p[:, 1], p[:, 0]))]

    def mezzo(punti):
        out = []
        for q in punti:
            while len(out) > 1 and ((out[-1][0] - out[-2][0]) * (q[1] - out[-2][1])
                                    - (out[-1][1] - out[-2][1]) * (q[0] - out[-2][0])) <= 0:
                out.pop()
            out.append(q)
        return out[:-1]

    guscio = np.array(mezzo(ordine) + mezzo(ordine[::-1]))
    a, b = guscio, np.roll(guscio, -1, 0)
    d = np.stack([np.sin(angoli), np.cos(angoli)], axis=1)
    out = R.copy()
    e = b - a
    for k in range(len(angoli)):
        den = d[k, 0] * e[:, 1] - d[k, 1] * e[:, 0]
        ok = np.abs(den) > 1e-9
        t = (a[ok, 0] * e[ok, 1] - a[ok, 1] * e[ok, 0]) / den[ok]
        u = (a[ok, 0] * d[k, 1] - a[ok, 1] * d[k, 0]) / den[ok]
        t = t[(u >= -0.02) & (u <= 1.02) & (t > 0)]
        if len(t):
            out[k] = max(R[k], t.max())
    return out


def drappo(m, centro_y, z_basso, z_alto, pendenza, seni=48, passo=0.015, forza=1.0, x_max=0.3):
    """La stoffa scende dritta dal petto: il raggio non si restringe più in fretta di `pendenza`."""
    sel = (m.v[:, 2] >= z_basso) & (m.v[:, 2] <= z_alto) & (np.abs(m.v[:, 0]) < x_max)
    idx = np.where(sel)[0]
    if len(idx) == 0:
        return m
    dx, dy = m.v[idx, 0], m.v[idx, 1] - centro_y
    r = np.hypot(dx, dy)
    a = (np.arctan2(dx, -dy) / (2 * math.pi) % 1) * seni
    nz = int((z_alto - z_basso) / passo) + 2
    iz = np.clip(((m.v[idx, 2] - z_basso) / passo).astype(int), 0, nz - 1)
    R = np.zeros((nz, seni))
    np.maximum.at(R, (iz, a.astype(int) % seni), r)
    for j in range(nz):  # buchi e gradini tra gli spicchi
        R[j] = np.maximum(R[j], (np.roll(R[j], 1) + np.roll(R[j], -1)) / 2)
        R[j] = (R[j] * 2 + np.roll(R[j], 1) + np.roll(R[j], -1)) / 4
    ang_s = (np.arange(seni) + 0.5) / seni * 2 * math.pi
    for j in range(nz):
        if (R[j] > 0).sum() > seni * 0.6:
            R[j] += (raggio_convesso(R[j], ang_s) - R[j]) * 0.85
    for _ in range(2):
        R[1:-1] = np.maximum(R[1:-1], (R[:-2] + 2 * R[1:-1] + R[2:]) / 4)
    for j in range(nz - 2, -1, -1):
        R[j] = np.maximum(R[j], R[j + 1] - pendenza * passo)
    zc = np.clip((m.v[idx, 2] - z_basso) / passo - 0.5, 0, nz - 1.001)
    j0, a0 = zc.astype(int), np.floor(a - 0.5).astype(int)
    tz, ta = zc - j0, a - 0.5 - a0
    rr = sum(R[np.minimum(j0 + dj, nz - 1), (a0 + da) % seni] * (tz if dj else 1 - tz) * (ta if da else 1 - ta)
             for dj in (0, 1) for da in (0, 1))
    nuovo = r + np.clip(rr - r, 0, None) * forza
    m.v[idx, 0] = dx * nuovo / np.maximum(r, 1e-6)
    m.v[idx, 1] = centro_y + dy * nuovo / np.maximum(r, 1e-6)
    return m


def canne(m, asse_punti, lungo, raggio_min, regione, tondo=0.5):
    """Arti vestiti: attorno all'asse dell'arto il raggio non scende sotto raggio_min(t) e si arrotonda."""
    altre = [i for i in range(3) if i != lungo]
    t = m.v[:, lungo]
    ord_ = np.argsort(asse_punti[:, lungo])
    ax = asse_punti[ord_]
    ca = np.stack([np.interp(t, ax[:, lungo], ax[:, i]) for i in altre], axis=1)
    d = m.v[:, altre] - ca
    r = np.linalg.norm(d, axis=1)
    sel = regione(m.v)
    ks = np.round(t / 0.02).astype(int)
    media = r.copy()
    for k in np.unique(ks[sel > 0]):
        s = (sel > 0) & (np.abs(ks - k) <= 1)
        media[(ks == k) & (sel > 0)] = r[s].mean()
    nuovo = r + (media - r) * tondo
    nuovo = np.maximum(nuovo, raggio_min(t))
    nuovo = r + (nuovo - r) * sel
    m.v[:, altre] = ca + d * (nuovo / np.maximum(r, 1e-6))[:, None]
    return m


def pieghe(m, zone):
    """Pieghe in rilievo lungo la normale: zone = [(campo 0..1, fase(v), ampiezza)]."""
    n = m.normali()
    d = np.zeros(len(m.v))
    for dove, fase, amp in zone:
        d += dove(m.v) * np.sin(fase(m.v)) * amp
    m.v = m.v + n * d[:, None]
    return m


def rumore(p, scala, seme=0):
    """Rumore di valore 3D, -1..1, vettorizzato."""
    q = p * scala + seme * 17.3
    i = np.floor(q).astype(np.int64)
    t = q - i
    t = t * t * (3 - 2 * t)

    def h(a, b, c):
        n = (a * 374761393 + b * 668265263 + c * 2147483647) & 0x7FFFFFFF
        n = ((n ^ (n >> 13)) * 1274126177) & 0x7FFFFFFF
        return (n & 0xFFFF) / 32767.5 - 1

    out = 0
    for da in (0, 1):
        for db in (0, 1):
            for dc in (0, 1):
                w = (t[:, 0] if da else 1 - t[:, 0]) * (t[:, 1] if db else 1 - t[:, 1]) * (t[:, 2] if dc else 1 - t[:, 2])
                out = out + h(i[:, 0] + da, i[:, 1] + db, i[:, 2] + dc) * w
    return out


def bande(x, c, semi):
    """1 al centro c, 0 oltre la semilarghezza (curva morbida)."""
    t = np.clip(1 - np.abs(x - c) / semi, 0, 1)
    return t * t * (3 - 2 * t)


def gradino(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Figura:
    """Tutto quello che compone un personaggio: pezzi per nodo, con materiale e gruppo di UV."""

    def __init__(self, c):
        self.c = c
        self.corpo = k = Corpo(c)
        J = k.J
        k.scala_c = c["altezza"] / 1.72
        self.nodi = {}  # nodo -> [(M, materiale, gruppo uv)]
        self.pittori = {}  # materiale -> funzione(P, N) -> (colore (n,3) lineare, altezza (n,))
        self.colori = dict(c["colori"])
        self.ruvido = {}
        z = self.z = {
            "collo": J["neck"][2], "spalle": J["l-shoulder"][2], "petto": J["spine-2"][2], "vita": J["spine-3"][2],
            "pancia": J["spine-4"][2], "anca": J["l-upper-leg"][2], "ginocchio": J["l-knee"][2],
            "caviglia": J["l-ankle"][2], "occhi": J["l-eye"][2], "cima": k.cima, "bocca": J["mouth"][2],
        }
        z["cavallo"] = self._cavallo()
        self.x_spalla = J["l-shoulder"][0]
        self.x_gomito = J["l-elbow"][0]
        self.x_polso = J["l-hand"][0]
        self.z_braccio = J["l-shoulder"][2]
        tronco = k.maglia.copia().taglia(lambda v: np.abs(v[:, 0]) - self.x_spalla + 0.02)
        liscio = k.maglia.copia()
        v = liscio.v
        davanti = ((v[:, 1] < k.J["spine-2"][1]) & (v[:, 2] > z["pancia"] - 0.1) & (v[:, 2] < z["spalle"] - 0.05)
                   & (np.abs(v[:, 0]) < self.x_spalla - 0.02))
        liscio.liscia(90 if c["sesso"] < 0.5 else 10, 0.6, davanti.astype(float))
        self.liscio_v = liscio.v.copy()  # busto ammorbidito: da qui nascono i capi di sopra
        self.sotto = liscio.bvh()
        sel = np.abs(tronco.v[:, 2] - z["petto"]) < 0.08
        self.cy = (tronco.v[sel, 1].max() + tronco.v[sel, 1].min()) / 2

    def _cavallo(self):
        v = self.corpo.maglia.v
        s = (np.abs(v[:, 0]) < 0.015) & (v[:, 2] < self.z["anca"] + 0.05) & (v[:, 2] > self.z["anca"] - 0.2)
        return v[s, 2].min() if s.any() else self.z["anca"] - 0.08

    def metti(self, nodo, maglia, materiale, gruppo="abiti"):
        self.nodi.setdefault(nodo, []).append((maglia, materiale, gruppo))
        return maglia

    def mesh_di(self, nodo):
        return unite([m for m, _, _ in self.nodi[nodo]])[0]


# ---------------------------------------------------------------- busto e maniche
def capo_alto(F, stacco, orlo_z, manica_x, collo, triangoli, drappeggio=0.45, raggio_manica=None, liscio=14,
              apertura=None, togli=None, fondo_largo=0.0, pieghe_amp=1.0, spalla=(0.01, 0.10)):
    """Maglietta, camicia, felpa, giubbotto: dal busto e dalle braccia del corpo, tagliati agli orli."""
    k = F.corpo
    J, z = k.J, F.z
    xs, xg, xp, zb = F.x_spalla, F.x_gomito, F.x_polso, F.z_braccio
    m = k.maglia.copia()
    m.v = F.liscio_v.copy()
    braccio = m.w[:, [IO[n + s] for n in ("upperarm", "lowerarm", "hand") for s in (".l", ".r")]].sum(1)
    campo = np.maximum.reduce([
        np.abs(m.v[:, 0]) - manica_x,
        np.where(braccio < 0.5, orlo_z - m.v[:, 2], -1.0),
        collo(m.v),
        m.v[:, 2] - (z["collo"] + 0.045),
        np.where(m.w[:, IO["head"]] > 0.62, 1.0, -1.0),
    ])
    m.taglia(campo).pulisci(0.004)
    d = np.full(len(m.v), stacco)
    m.gonfia(d)
    m.liscia(liscio, 0.6)
    m.fuori_da(F.sotto, stacco * 0.8)
    m.liscia(4, 0.4)
    drappo(m, F.cy, orlo_z - 0.02, z["petto"] + 0.02, drappeggio, x_max=xs + 0.01)
    if fondo_largo:
        t = gradino(m.v[:, 2], orlo_z + 0.12, orlo_z) * (np.abs(m.v[:, 0]) < xs)
        m.v[:, 0] *= 1 + t * fondo_largo
        m.v[:, 1] = F.cy + (m.v[:, 1] - F.cy) * (1 + t * fondo_largo)
    asse = np.array([J["l-shoulder"], J["l-elbow"], J["l-hand"]])
    rm = raggio_manica or (0.050, 0.043, 0.036)
    for lato, s in (("l", 1), ("r", -1)):
        pts = asse * np.array((s, 1, 1))
        canne(m, pts, 0, lambda x: np.interp(np.abs(x), [xs, xg, xp], rm),
              lambda v, s=s: gradino(v[:, 0] * s, xs + spalla[0], xs + spalla[1]), tondo=0.7)
    m.fuori_da(F.sotto, stacco * 0.6)
    ang = lambda v: np.arctan2(v[:, 2] - zb, v[:, 1])
    pieghe(m, [
        # fisarmonica al gomito e piccole pieghe sotto l'ascella e sopra l'orlo
        (lambda v: bande(np.abs(v[:, 0]), xg - 0.005, 0.075), lambda v: np.abs(v[:, 0]) * 170 + ang(v) * 1.5, 0.0045 * pieghe_amp),
        (lambda v: bande(np.abs(v[:, 0]), xs + 0.045, 0.06) * gradino(zb - v[:, 2], -0.02, 0.05),
         lambda v: np.abs(v[:, 0]) * 140 - v[:, 2] * 90, 0.004 * pieghe_amp),
        (lambda v: bande(v[:, 2], orlo_z + 0.09, 0.09) * (np.abs(v[:, 0]) < xs),
         lambda v: v[:, 2] * 120 + np.arctan2(v[:, 0], v[:, 1] - F.cy) * 3 + 2 * rumore(v, 9), 0.0035 * pieghe_amp),
    ])
    m.fuori_da(F.sotto, 0.005)
    if F.c["sesso"] < 0.5:  # il busto femminile è una curva larga, senza punte
        for s_ in (1, -1):
            meta = np.where((m.v[:, 0] * s_ > 0.03) & (m.v[:, 1] < F.cy) & (m.v[:, 2] > z["petto"])
                            & (m.v[:, 2] < z["petto"] + 0.19) & (np.abs(m.v[:, 0]) < xs - 0.03))[0]
            if len(meta):
                punta = m.v[meta[np.argmin(m.v[meta, 1])]].copy()
                m.liscia(70, 0.6, np.clip(1.6 - np.linalg.norm(m.v - punta, axis=1) / 0.055, 0, 1))
    if apertura is not None:
        m.taglia(apertura)
    if togli is not None:
        m.taglia(togli)
    m = decima(m, triangoli, simmetria=False, saldatura=0.003)
    pareggia(m, orlo_z, manica_x)
    return m


def pareggia(m, orlo_z, manica_x=None):
    """Riporta dritti gli orli dopo la riduzione."""
    for giro_ in m.giri_di_bordo():
        p = m.v[giro_]
        if p[:, 2].mean() < orlo_z + 0.035:
            m.v[giro_, 2] = orlo_z
        elif manica_x is not None and np.abs(p[:, 0]).mean() > manica_x - 0.035 and np.abs(p[:, 0]).min() > manica_x - 0.06:
            m.v[giro_, 0] = np.sign(p[:, 0]) * manica_x


def pantaloni(F, stacco, triangoli, orlo_z=None, vita_z=None, raggi=(0.088, 0.067, 0.060), liscio=10, tieni_sotto=None):
    k = F.corpo
    J, z = k.J, F.z
    orlo_z = orlo_z if orlo_z is not None else z["caviglia"] - 0.005
    vita_z = vita_z if vita_z is not None else z["pancia"] + 0.02
    m = k.maglia.copia()
    braccio = m.w[:, [IO[n + s] for n in ("upperarm", "lowerarm", "hand") for s in (".l", ".r")]].sum(1)
    m.taglia(np.maximum.reduce([m.v[:, 2] - vita_z, orlo_z - m.v[:, 2], braccio - 0.3])).pulisci(0.004)
    m.gonfia(stacco)
    m.liscia(liscio, 0.6)
    m.fuori_da(k.albero, stacco * 0.8)
    m.liscia(2, 0.4)
    for lato, s in (("l", 1), ("r", -1)):
        asse = np.array([J[f"{lato}-upper-leg"], J[f"{lato}-knee"], J[f"{lato}-ankle"]])
        canne(m, asse, 2,
              lambda t: np.interp(t, [orlo_z, z["ginocchio"], z["cavallo"]], raggi[::-1]),
              # verso l'altra gamba, vicino al cavallo, la stoffa non si allarga: se no le due si tagliano
              lambda v, s=s, x_=J[f"{lato}-upper-leg"][0]: gradino(z["cavallo"] + 0.01 - v[:, 2], 0, 0.09) * (v[:, 0] * s > 0)
              * (1 - gradino(abs(x_) + 0.02 - v[:, 0] * s, 0, 0.05) * gradino(v[:, 2], z["cavallo"] - 0.22, z["cavallo"] - 0.08)),
              tondo=0.7)
    ang = lambda v: np.arctan2(v[:, 1], np.abs(v[:, 0]) - J["l-knee"][0])
    pieghe(m, [
        (lambda v: bande(v[:, 2], z["ginocchio"] - 0.01, 0.09), lambda v: v[:, 2] * 150 + ang(v) * 2, 0.0035),
        (lambda v: bande(v[:, 2], orlo_z + 0.07, 0.08), lambda v: v[:, 2] * 150 + ang(v) * 1.4 + 2.5 * rumore(v, 11), 0.0032),
        (lambda v: bande(v[:, 2], z["cavallo"] + 0.02, 0.06), lambda v: (v[:, 2] + np.abs(v[:, 0]) * 0.8) * 120, 0.0015),
    ])
    m.fuori_da(k.albero, 0.004)
    # sotto il cavallo nessun punto passa nell'altra gamba (le cosce robuste si toccano): si sa di chi è dall'osso
    di_chi = sum(m.w[:, IO[n + ".l"]] - m.w[:, IO[n + ".r"]] for n in ("upperleg", "lowerleg"))
    lato_ = np.where(np.abs(di_chi) > 0.12, np.sign(di_chi), 0)
    sotto_ = (m.v[:, 2] < z["cavallo"] + 0.015) & (lato_ != 0)
    m.v[:, 0] = np.where(sotto_, lato_ * np.maximum(m.v[:, 0] * lato_, 0.004), m.v[:, 0])
    if tieni_sotto is not None:
        m.taglia(lambda v: v[:, 2] - tieni_sotto)
    m = decima(m, triangoli, saldatura=0.003)
    pareggia(m, orlo_z)
    return m


def dentro(m, sopra, z_da, d=0.005):
    """Sotto il bordo di un altro capo la stoffa di sotto resta dentro: niente punte che bucano."""
    albero = sopra.bvh()
    for i, p in enumerate(m.v):
        if p[2] < z_da:
            continue
        co, n, _, dist = albero.find_nearest(Vector(p))
        if co is not None and dist < 0.03 and (Vector(p) - co).dot(n) > -d:
            m.v[i] = co - n * d
    return m


def coperti(m, sopra, z_da, scelta, d):
    """Come dentro(), ma solo sui vertici scelti: dove il capo di sopra è aperto non si tocca niente."""
    prima = m.v.copy()
    dentro(m, sopra, z_da, d)
    fuori = ~scelta(prima)
    m.v[fuori] = prima[fuori]
    return m


def giro_ordinato(m, scelta):
    """Il giro di bordo di `m` che soddisfa la scelta, come indici."""
    giri = [g for g in m.giri_di_bordo() if scelta(m.v[g])]
    return max(giri, key=len) if giri else None


def bordino(m, scelta, raggio, stacco=0.0, lati=5, schiaccia=0.6, massimo=40):
    """Tubicino lungo un bordo (colletto a costine, polsini, fasce). Va chiamato prima di orlo()."""
    g = giro_ordinato(m, scelta)
    if g is None:
        return None
    n = m.normali()[g]
    p = m.v[g] + n * stacco
    lung = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([p, p[:1]]), axis=0), axis=1))]
    quanti = min(massimo, max(8, int(lung[-1] / 0.018)))
    s = np.linspace(0, lung[-1], quanti, endpoint=False)
    chiusa = np.vstack([p, p[:1]])
    q = np.stack([np.interp(s, lung, chiusa[:, i]) for i in range(3)], axis=1)
    for _ in range(2):
        q = (q * 2 + np.roll(q, 1, 0) + np.roll(q, -1, 0)) / 4
    nq = np.stack([np.interp(s, lung, np.vstack([n, n[:1]])[:, i]) for i in range(3)], axis=1)
    t = tubo_lungo(q, raggio, lati=lati, schiaccia=schiaccia, su=nq, chiuso=True)
    t.uv = None
    t.w = trasferisci(albero_punti(m.v), m.w, t.v, 3)
    return t


# ---------------------------------------------------------------- scarpe
def scarpe(F, stile):
    k = F.corpo
    mv, mw = k.maglia.v, k.maglia.w
    for lato, s in (("l", 1), ("r", -1)):
        piede = (mw[:, IO[f"foot.{lato}"]] + mw[:, IO[f"toes.{lato}"]] > 0.5) & (mv[:, 2] < k.J[f"{lato}-ankle"][2] + 0.02)
        p = mv[piede]
        y0, y1 = p[:, 1].max() + 0.014, p[:, 1].min() - 0.016
        cx = (np.percentile(p[:, 0], 2) + np.percentile(p[:, 0], 98)) / 2
        lw = (np.percentile(p[:, 0], 98) - np.percentile(p[:, 0], 2)) / 2 + 0.010
        caviglia = k.J[f"{lato}-ankle"]
        alto = {"sneaker": 0.094, "scarpa": 0.086, "stivale": 0.135}[stile]
        collo_y = caviglia[1]
        lati = 8 if DETTAGLIO >= 0.8 else 6
        zs = 0.030
        sopra = min(alto, 0.11) - zs  # altezza della tomaia sopra la suola
        # profilo lungo il piede: t=0 tallone, t=1 punta
        ts = np.array([0.0, 0.05, 0.18, 0.38, 0.60, 0.80, 0.93, 1.0] if DETTAGLIO >= 0.8
                      else [0.0, 0.08, 0.35, 0.70, 0.92, 1.0])
        larg = np.interp(ts, [0, .04, .12, .3, .5, .72, .87, .95, 1], [.56, .80, .92, .92, .96, 1.05, 1.01, .86, .52])
        cima = np.interp(ts, [0, .04, .12, .3, .42, .55, .7, .85, .95, 1],
                         [.66, .86, .95, 1.02, .98, .82, .68, .62, .50, .30])
        v, f = [], []
        for t, a, h in zip(ts, larg, cima):
            y = y0 + (y1 - y0) * t
            sez = []
            for i in range(lati - 2):  # arco: fianco, dorso, fianco
                ang = math.pi * i / (lati - 3)
                c_, s_ = math.cos(ang), max(0.0, math.sin(ang))
                sez.append((cx + lw * a * math.copysign(abs(c_) ** 0.65, c_), y, zs + sopra * h * s_ ** 0.7))
            sez += [(cx - lw * a * 0.6, y, zs - 0.006), (cx + lw * a * 0.6, y, zs - 0.006)]
            v += sez
        n = len(ts)
        for j in range(n - 1):
            for i in range(lati):
                q = (i + 1) % lati
                f.append([j * lati + i, j * lati + q, (j + 1) * lati + q, (j + 1) * lati + i])
        f.append([i for i in range(lati)])
        f.append([(n - 1) * lati + i for i in range(lati)][::-1])
        tomaia = orienta(M(np.array(v), None, f))
        parti_t = [tomaia]
        # collo della scarpa attorno alla caviglia
        giri = []
        ra = 0.047 if stile != "stivale" else 0.055
        ht = alto * 0.95 if stile != "stivale" else alto
        for zz, r in ((0.035, ra + 0.006), (ht * 0.72, ra + 0.002), (ht, ra)):
            giri.append([(cx + r * math.cos(a), collo_y + 0.006 + r * 1.12 * math.sin(a), zz)
                         for a in np.linspace(0, 2 * math.pi, lati, endpoint=False)])
        gv = np.array(giri).reshape(-1, 3)
        gf = [[j * lati + i, j * lati + (i + 1) % lati, (j + 1) * lati + (i + 1) % lati, (j + 1) * lati + i]
              for j in range(2) for i in range(lati)]
        collo = M(gv, None, gf).orlo(0.008)
        parti_t.append(collo)
        bordo = tubo_lungo(giri[2], 0.0065, lati=3, chiuso=True)
        bordo.uv = None
        parti_t.append(bordo)
        if stile != "scarpa" and DETTAGLIO >= 0.8:  # lacci
            for q in range(4):
                t = 0.42 + q * 0.085
                y = y0 + (y1 - y0) * t
                h = zs + np.interp(t, ts, cima) * sopra
                a = lw * np.interp(t, ts, larg)
                pts = [(cx + a * u * 0.62, y + 0.004 * abs(u), h - (abs(u) ** 2) * 0.016 + 0.003) for u in (-1, -0.4, 0.4, 1)]
                laccio = tubo_lungo(pts, 0.0038, lati=3)
                laccio.uv = None
                parti_t.append(laccio)
        if F.c.get("definito"):  # linguetta che esce dal collo della scarpa
            v_, f_ = [], []
            for j, (dy, h, largo) in enumerate(((-0.055, 0.088, 0.024), (-0.040, 0.108, 0.025), (-0.026, 0.128, 0.022))):
                for i, u in enumerate((-1, -0.35, 0.35, 1)):
                    v_.append((cx + largo * u, collo_y + dy - 0.004 * (1 - abs(u)), h - 0.006 * u * u))
            for j in range(2):
                for i in range(3):
                    a = j * 4 + i
                    f_.append([a, a + 4, a + 5, a + 1])
            lingua = M(np.array(v_), None, f_)
            if lingua.normali()[:, 1].mean() > 0:
                lingua.f = [q[::-1] for q in lingua.f]
            parti_t.append(lingua.orlo(0.005))
        # suola: stessa impronta, un poco più larga
        v, f = [], []
        liv = ((0.0, 0.96), (0.010, 1.09), (0.034, 1.07))
        ts2 = ts
        for zz, grande in liv:
            sinistra, destra = [], []
            for t, a in zip(ts2, larg):
                y = y0 + (y1 - y0) * t
                yy = y + (0.008 if t < 0.02 else (-0.008 if t > 0.98 else 0)) * (grande - 0.93) * 8
                alza = gradino(t, 0.8, 1.0) * 0.012 if zz < 0.02 else gradino(t, 0.8, 1.0) * 0.004
                sinistra.append((cx - lw * a * grande, yy, zz + alza))
                destra.append((cx + lw * a * grande, yy, zz + alza))
            v += destra + sinistra[::-1]
        giro_n = len(ts2) * 2
        for j in range(len(liv) - 1):
            for i in range(giro_n):
                q = (i + 1) % giro_n
                f.append([j * giro_n + i, j * giro_n + q, (j + 1) * giro_n + q, (j + 1) * giro_n + i])
        nt = len(ts2)
        for quota, rovescia in ((0, True), (len(liv) - 1, False)):
            base = quota * giro_n
            for i in range(nt - 1):
                q = [base + i, base + i + 1, base + giro_n - 2 - i, base + giro_n - 1 - i]
                f.append(q[::-1] if rovescia else q)
        suola = orienta(M(np.array(v), None, f))
        t_, _ = unite(parti_t)
        for m in (t_, suola):
            wt = gradino(-m.v[:, 1], -(y0 + (y1 - y0) * 0.6), -(y0 + (y1 - y0) * 0.78))
            m.w[:] = 0
            m.w[:, IO[f"toes.{lato}"]] = wt
            m.w[:, IO[f"foot.{lato}"]] = 1 - wt
        alte = t_.w
        gamba = gradino(t_.v[:, 2], 0.09, 0.16) * 0.6
        alte *= (1 - gamba)[:, None]
        alte[:, IO[f"lowerleg.{lato}"]] += gamba
        F.metti("shoes", t_, "shoes", "varie")
        F.metti("shoes", suola, "sole", "varie")


# ====================================================================== testa e viso
def testa(F, triangoli):
    k, z = F.corpo, F.z
    taglio = z["collo"] - (0.10 if F.c["abito"] in ("nives", "ada") else 0.055)
    m = k.maglia.copia()
    m.taglia(np.maximum(taglio - m.v[:, 2], np.abs(m.v[:, 0]) - 0.13))
    # sotto il girocollo serve solo la striscia della scollatura, mai le spalle, che bucherebbero la maglia
    m.taglia(np.minimum(z["collo"] - 0.05 - m.v[:, 2], np.abs(m.v[:, 0]) - 0.052))
    # via le facce che nessuno può vedere (interno di bocca e orbite)
    occhi = [ellissoide(c, (r * 0.97,) * 3, 16, 12) for c, r in k.occhi.values()]
    tutto, _ = unite([m] + occhi)
    albero = tutto.bvh()
    direzioni = []
    for i in range(48):
        zz = 1 - (i + 0.5) / 24
        a = i * 2.39996
        r = math.sqrt(1 - zz * zz)
        direzioni.append(Vector((r * math.cos(a), r * math.sin(a), zz)))
    norm = m.normali()
    visibili = []
    for f in m.f:
        c = Vector(m.v[f].mean(0))
        n = Vector(norm[f].mean(0)).normalized()
        o = c + n * 0.0007
        visto = any(d.dot(n) > 0.15 and albero.ray_cast(o, d, 0.6)[0] is None for d in direzioni)
        visibili.append(visto)
    tieni = {i for f, v in zip(m.f, visibili) if v for i in f}
    m.f = [f for f, v in zip(m.f, visibili) if v or sum(i in tieni for i in f) >= len(f) - 1]
    m.compatta()
    F.testa_alta = m.copia()

    oc = k.J["l-eye"]

    def viso(v):
        return (v[:, 1] < oc[1] + 0.035) & (v[:, 2] > z["bocca"] - 0.05) & (v[:, 2] < oc[2] + 0.035) & (np.abs(v[:, 0]) < 0.066)

    labbra_v = k.maglia.v[(maschera_bersaglio(["mouth/mouth-upperlip-volume-incr",
                                               "mouth/mouth-lowerlip-volume-incr"], 0.3)[:N_CORPO] > 0)]
    kd_labbra = albero_punti(labbra_v)

    def palpebre(v):
        d = np.min([np.linalg.norm(v - c, axis=1) - r for c, r in k.occhi.values()], axis=0)
        bocca = np.array([kd_labbra.find(p)[2] < 0.0035 for p in v])
        return ((d < 0.006) & (v[:, 1] < oc[1] + 0.004)) | bocca

    if DETTAGLIO >= 0.8:
        m = decima(m, max(int(triangoli * 1.45), int(np.sum([viso(m.v[f].mean(0)[None])[0] for f in m.f]) * 2 * 0.9)), viso, True, 0.0004)
        m = decima(m, int(triangoli * 1.12), palpebre, True, 0.0004)
        m = decima(m, triangoli, lambda v: palpebre(v) & (v[:, 1] < oc[1] - 0.004), True, 0.0004)
    else:  # con pochi triangoli non si protegge niente: il resto si accartoccerebbe
        m = decima(m, int(triangoli * 1.05), None, True, 0.0004)
    F.metti("skin-head", m, "skin", "testa")
    F.testa = m
    F.albero_testa = F.testa_alta.bvh()
    # misure della testa: centro e semiassi, per attaccatura e cappelli
    v = F.testa_alta.v
    fascia = v[(v[:, 2] > oc[2] + 0.02) & (v[:, 2] < oc[2] + 0.05)]
    cy = (fascia[:, 1].max() + fascia[:, 1].min()) / 2
    cz = oc[2] + 0.012
    F.CT = np.array((0.0, cy, cz))
    F.RT = np.array((np.abs(fascia[:, 0]).max(), (fascia[:, 1].max() - fascia[:, 1].min()) / 2, k.cima - cz))


def mani(F, triangoli, manica_x, intere=False):
    """Braccia e mani scoperte. `intere`: mano e avambraccio si riducono insieme, senza giunta al polso."""
    k = F.corpo
    m = k.maglia.copia()
    m.taglia((manica_x - 0.03) - np.abs(m.v[:, 0]))
    xp = F.x_polso
    lati_ = []
    for s in (1, -1):
        parte = m.copia().taglia(-m.v[:, 0] * s)
        if intere:
            lati_.append(decima(parte, int(triangoli * 1.28), saldatura=0.0002))
            continue
        mano = parte.copia().taglia(lambda v: (xp - 0.02) - np.abs(v[:, 0]))
        braccio = parte.taglia(lambda v: np.abs(v[:, 0]) - (xp - 0.02))
        lati_.append(decima(mano, triangoli, saldatura=0.0002))
        if braccio.f and manica_x < xp - 0.04:
            lati_.append(decima(braccio, int(triangoli * 0.28), saldatura=0.001))
    out, _ = unite(lati_)
    F.metti("skin-body", out, "skin", "varie")


def chiudi_angoli(m, largo, quota):
    """Agli angoli della bocca la riduzione lascia un forellino: i suoi vertici di bordo diventano uno solo."""
    bordo = sorted({i for lato in m.lati_di_bordo() for i in lato})
    nuovo = {}
    for s in (1, -1):
        buco = [i for i in bordo if largo + 0.0012 < m.v[i, 0] * s < largo + 0.012
                and abs(m.v[i, 2] - quota) < 0.008]
        if len(buco) > 2:
            nuovo.update({i: buco[0] for i in buco})
            m.v[buco[0]] = m.v[buco].mean(axis=0)
    facce = []
    for f in m.f:
        g = list(dict.fromkeys(nuovo.get(i, i) for i in f))
        if len(g) > 2:
            facce.append(g)
    m.f = facce
    m.compatta()


def apri_fessura(F):
    """Dove le due labbra condividono un vertice (la riduzione le ha pizzicate) se ne fa uno per labbro.

    Altrimenti, a bocca aperta, quel punto si porta dietro una linguetta di pelle da un labbro all'altro.
    """
    m = F.nodi["skin-head"][0][0]
    fx, fz = F.fessura
    chiudi_angoli(m, float(fx.max()), float(np.interp(fx.max(), fx, fz)))
    zona = np.nonzero((np.abs(m.v[:, 0]) < fx.max() + 0.004) & (np.abs(m.v[:, 2] - np.interp(m.v[:, 0], fx, fz)) < 0.0045))[0]
    attorno = {int(i): [] for i in zona}
    for n, f in enumerate(m.f):
        for a in f:
            if a in attorno:
                attorno[a].append(n)
    for a, facce in attorno.items():
        ventagli = []  # gruppi di facce unite da un lato che passa per il vertice
        for n in facce:
            suoi = set(m.f[n]) - {a}
            uniti = [g for g in ventagli if g[1] & suoi]
            for g in uniti:
                ventagli.remove(g)
            ventagli.append((sum((g[0] for g in uniti), [n]), suoi.union(*[g[1] for g in uniti])))
        for facce_, _ in ventagli[1:]:
            nuovo = len(m.v)
            m.v, m.w = np.vstack([m.v, m.v[a]]), np.vstack([m.w, m.w[a]])
            for n in facce_:
                m.f[n] = [nuovo if i == a else i for i in m.f[n]]


def fondo_bocca(F):
    fx, fz = F.fessura
    zs = float(np.interp(0.0, fx, fz))
    davanti, _ = raggio_davanti(F.albero_testa, 0.0, zs + 0.004)
    # ben dietro le labbra: se affiora, sotto il labbro inferiore si vede un bordo dentellato
    semi = (float(fx.max()) * 1.45, 0.0030, 0.0085)
    arco = ellissoide((0, davanti.y + 0.0150, zs - 0.0015), semi, 10, 5)
    arco.v[:, 1] += 0.016 * (arco.v[:, 0] / semi[0]) ** 2  # segue la curva dell'arcata
    arco.v[:, 2] += np.interp(arco.v[:, 0], fx, fz) - zs  # e gli angoli della bocca: niente spiragli
    F.metti("face", arco.osso("head"), "mouth", "varie")


def raggio_davanti(albero, x, z, y_da=-1.0):
    colpo = albero.ray_cast(Vector((x, y_da, z)), Vector((0, 1, 0)), 3.0)
    return colpo[0], colpo[1]


def occhi_e_viso(F, sopracciglia_mat):
    k = F.corpo
    parti, F.iride = [], {}
    u0, v0, lato = 0.75, 0.75, 0.25
    for s, (c, r) in zip(("l", "r"), (k.occhi["l"], k.occhi["r"])):
        r = r * 0.985
        angoli = [10, 21, 32, 52, 78]
        seg = 12
        v, f, uv = [c + np.array((0, -r, 0))], [], []
        uv.append((u0 + lato * 0.5, v0 + lato * 0.5))
        for a in angoli:
            a = math.radians(a)
            for i in range(seg):
                b = 2 * math.pi * i / seg
                d = np.array((math.sin(a) * math.cos(b), -math.cos(a), math.sin(a) * math.sin(b)))
                v.append(c + d * r)
                uv.append((u0 + lato * (0.5 + 0.5 * d[0]), v0 + lato * (0.5 + 0.5 * d[2])))
        for i in range(seg):
            f.append([0, 1 + i, 1 + (i + 1) % seg])
        for j in range(len(angoli) - 1):
            a0, a1 = 1 + j * seg, 1 + (j + 1) * seg
            for i in range(seg):
                q = (i + 1) % seg
                f.append([a0 + i, a1 + i, a1 + q, a0 + q])
        m = M(np.array(v), None, f, np.array(uv)).osso("head")
        parti.append(m)
        F.metti("face", m, "eyes", "fisso")

    # ciglia: il bordo della palpebra alta si trova guardando da davanti dove comincia l'occhio
    for s in (1, -1):
        c, r = k.occhi["l" if s > 0 else "r"]
        occhio = BVHTree.FromPolygons([Vector(p) for p in parti[0 if s > 0 else 1].v], parti[0 if s > 0 else 1].f)
        punti = []
        for q in np.linspace(-0.92, 0.95, 9):
            x = c[0] + s * q * r
            trovato = None
            for dz in np.linspace(r * 0.95, -r * 0.3, 50):
                pe, _ = raggio_davanti(occhio, x, c[2] + dz)
                if pe is None:
                    continue
                pt, _ = raggio_davanti(F.albero_testa, x, c[2] + dz)
                if pt is None or pe.y < pt.y - 1e-5:
                    trovato = (x, pe.y - 0.0016, c[2] + dz + 0.0008)
                    break
            if trovato:
                punti.append(trovato)
        if len(punti) >= 4:
            p = np.array(punti)
            p[1:-1, 1:] = (p[:-2, 1:] + 2 * p[1:-1, 1:] + p[2:, 1:]) / 4
            coda = p[-1] + np.array((s * 0.0035, 0.002, 0.0022))
            p = np.vstack([p, coda])
            spess = 0.00115 if F.c["sesso"] < 0.5 else 0.0008
            raggi = spess * np.interp(np.linspace(0, 1, len(p)), [0, 0.2, 0.7, 0.9, 1], [0.6, 1.0, 1.35, 1.1, 0.25])
            t = tubo_lungo(p, raggi, lati=4)
            t.uv = None
            F.metti("face", t.osso("head"), "lashes", "varie")
        F.ciglia = True

    # sopracciglia: strisce affusolate appoggiate sull'arcata
    spess = F.c.get("sopracciglia", 1.0)
    for s in (1, -1):
        c, r = k.occhi["l" if s > 0 else "r"]
        punti, norm = [], []
        for q, dz in ((-1.25, 0.0128), (-0.75, 0.0172), (-0.15, 0.0196), (0.45, 0.0208), (1.0, 0.0190), (1.42, 0.0145)):
            x, zz = c[0] + s * q * r, c[2] + r * 0.55 + dz * F.c.get("arco", 1.0)
            p, n = raggio_davanti(F.albero_testa, x, zz)
            if p is None:
                continue
            punti.append(p + n * 0.0016)
            norm.append(n)
        p = np.array(punti)
        t_ = np.linspace(0, len(p) - 1, 10)
        punti = np.stack([np.interp(t_, np.arange(len(p)), p[:, i]) for i in range(3)], axis=1)
        punti[1:-1] = (punti[:-2] + 2 * punti[1:-1] + punti[2:]) / 4
        norm = np.stack([np.interp(t_, np.arange(len(p)), np.array(norm)[:, i]) for i in range(3)], axis=1)
        raggi = spess * np.interp(np.linspace(0, 1, len(punti)), [0, 0.18, 0.55, 0.85, 1], [0.0013, 0.0027, 0.0025, 0.0016, 0.0004])
        F.__dict__.setdefault("arcate", []).append(np.array(punti))
        if not F.c.get("peli"):
            t = tubo_lungo(punti, raggi, lati=4, schiaccia=0.40, su=norm)
            t.uv = None
            F.metti("face", t.osso("head"), sopracciglia_mat, "varie")
            continue
        rng = np.random.default_rng(7 if s > 0 else 8)
        ls = np.linspace(0, 1, len(punti))
        for i in range(34):
            q = (i + rng.uniform(0.1, 0.9)) / 34
            qui = np.array([np.interp(q, ls, punti[:, k]) for k in range(3)])
            nq = np.array([np.interp(q, ls, norm[:, k]) for k in range(3)])
            lungo = np.array([np.interp(min(1, q + 0.1), ls, punti[:, k]) - np.interp(max(0, q - 0.1), ls, punti[:, k])
                              for k in range(3)])
            lungo /= np.linalg.norm(lungo) + 1e-9
            su = np.array((0.0, 0.0, 1.0))
            # all'attacco i peli salgono, poi si coricano verso la tempia
            verso = lungo * (0.25 + q) + su * (1.0 - 1.15 * q) + rng.normal(0, 0.12, 3)
            verso -= nq * np.dot(verso, nq)
            verso /= np.linalg.norm(verso) + 1e-9
            largo = 0.0034 * np.interp(q, [0, 0.2, 0.7, 1], [0.8, 1.0, 0.85, 0.3])
            base = qui + su * rng.uniform(-largo, largo * 0.6) + nq * 0.0002
            lung = rng.uniform(0.0055, 0.0080) * (1 - 0.35 * q)
            h = tubo_lungo(np.array([base, base + verso * lung * 0.55 + nq * 0.0006, base + verso * lung]),
                           np.array([0.00080, 0.00062, 0.00010]) * spess, lati=3)
            h.uv = None
            F.metti("face", h.osso("head"), sopracciglia_mat, "varie")


# ====================================================================== capelli
def attaccatura(u):
    """Quota minima dei capelli (in unità testa) per direzione: u = punti in coordinate unitarie."""
    fi = np.arctan2(np.abs(u[..., 0]), -u[..., 1])
    return np.interp(fi, [0, 0.45, 0.85, 1.12, 1.30, 1.46, 1.62, 1.95, 2.25, 2.7, math.pi],
                     [0.58, 0.55, 0.44, 0.08, -0.08, 0.16, 0.22, 0.02, -0.34, -0.52, -0.56])


class Chioma:
    def __init__(self, F, seme, linea=None, albero=None):
        self.F, self.rng = F, np.random.default_rng(seme)
        self.linea = linea or attaccatura
        self.parti, self.carte = [], []
        self.albero = albero or F.albero_testa

    def unitarie(self, p):
        return (p - self.F.CT) / self.F.RT

    def sul_cranio(self, u, stacco=0.0):
        """Punto della testa nella direzione u, spostato in fuori."""
        d = Vector(u * self.F.RT).normalized()
        o = Vector(self.F.CT) + d * 0.4
        p, n, _, _ = self.albero.ray_cast(o, -d, 0.5)
        if p is None:
            p, n, _, _ = self.albero.find_nearest(o)
        return np.array(p) + np.array(n) * stacco, np.array(n)

    def radici(self, quante, margine=0.03, filtro=None):
        out, i = [], 0
        n = int(quante * 2.6)
        for i in range(n):
            zz = 1 - (i + 0.5) / n * 1.7
            a = i * 2.39996
            r = math.sqrt(max(0, 1 - zz * zz))
            u = np.array((r * math.cos(a), r * math.sin(a), zz))
            u += self.rng.normal(0, 0.035, 3)
            u /= np.linalg.norm(u)
            if u[2] > self.linea(u) + margine and (filtro is None or filtro(u)):
                out.append(u)
        if len(out) > quante:
            idx = np.linspace(0, len(out) - 1, quante).astype(int)
            out = [out[i] for i in idx]
        return out

    def calotta(self, stacco, triangoli, linea=None, tono=0.9, asse=(0.02, 0.55, 0.83), solchi=0.0030, giri=9,
                fuori=0.0016, bordo=None):
        """Volume di base: segue la testa, sfuma all'attaccatura, con solchi e striature nel verso dei capelli."""
        F = self.F
        linea = linea or self.linea
        asse = np.array(asse) / np.linalg.norm(asse)
        e1 = np.cross(asse, (1.0, 0, 0))
        e1 /= np.linalg.norm(e1)
        e2 = np.cross(asse, e1)

        def flusso(v):
            u = self.unitarie(v)
            d = u / np.maximum(np.linalg.norm(u, axis=1, keepdims=True), 1e-9)
            teta = np.arccos(np.clip(d @ asse, -1, 1))
            fi = np.arctan2(d @ e2, d @ e1)
            return u, teta, fi

        m = F.testa_alta.copia()
        u = self.unitarie(m.v)
        m.taglia(np.maximum(linea(u) - u[:, 2], (F.CT[2] - 0.11) - m.v[:, 2]))
        m.taglia(np.abs(m.v[:, 0]) - F.RT[0] * 1.04)
        m.liscia(2, 0.5)
        m = decima(m, int(triangoli * MISURA * max(DETTAGLIO, 0.3)), simmetria=True)
        u, teta, fi = flusso(m.v)
        sfuma = 0.25 + 0.75 * gradino(u[:, 2] - linea(u), 0.0, 0.28)
        if bordo is not None:
            sfuma = sfuma * bordo(u)
        onda = np.abs(np.sin(fi * giri / 2 + teta * 3.0 + 1.5 * rumore(m.v, 25, self.rng.integers(100))))
        m.gonfia((stacco + solchi * (onda - 0.5) * 2) * sfuma)
        m.fuori_da(F.albero_testa, fuori)
        gira = np.abs((fi / (2 * math.pi) * giri) % 2 - 1)
        m.uv = np.stack([0.502 + 0.246 * gira, 0.752 + 0.246 * np.clip(teta / 2.6, 0, 1)], axis=1)
        m.col = tono * (0.90 + 0.10 * onda)
        self.parti.append(m.osso("head"))

    def ciocca(self, punti, normali, largo, spesso, tono=1.0, profilo=(0.8, 1.0, 0.82, 0.5, 0.06)):
        """Ciocca affusolata a sezione triangolare lungo `punti`."""
        p = np.array(punti)
        n = len(p)
        fine = DETTAGLIO >= 0.8
        meno = max(min(n, 4 if fine else 3), int(round(n * (0.75 if fine else 0.55))))
        if meno < n:  # stessa forma con meno sezioni
            s = np.linspace(0, n - 1, meno)
            p = np.stack([np.interp(s, np.arange(n), p[:, k]) for k in range(3)], axis=1)
            normali = np.stack([np.interp(s, np.arange(n), np.array(normali)[:, k]) for k in range(3)], axis=1)
            n = meno
        prof = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(profilo)), profilo)
        if self.F.c.get("carte"):
            return self.scheda(p, normali, largo, tono)
        v, f, uv, col = [], [], [], []
        u0 = 0.5 + self.rng.random() * 0.19
        giro_ = self.rng.normal(0, 0.12)
        for i in range(n):
            t = p[min(i + 1, n - 1)] - p[max(i - 1, 0)]
            t /= np.linalg.norm(t) + 1e-12
            nn = normali[i] - t * np.dot(normali[i], t)
            nn /= np.linalg.norm(nn) + 1e-12
            lato = np.cross(t, nn)
            lato, nn = lato * math.cos(giro_) + nn * math.sin(giro_), nn * math.cos(giro_) - lato * math.sin(giro_)
            w, h = largo * prof[i] / 2, spesso * prof[i]
            v += [p[i] - lato * w - nn * h * 0.25, p[i] + nn * h * 0.75, p[i] + lato * w - nn * h * 0.25]
            vv = 0.75 + 0.25 * i / (n - 1)
            uv += [(u0, vv), (u0 + 0.028, vv), (u0 + 0.056, vv)]
            q = i / (n - 1)
            base = tono * np.interp(q, [0, 0.3, 0.6, 1], [0.78, 0.96, 1.0, 0.88])
            col += [base * 0.92, base, base * 0.92]
        for i in range(n - 1):
            a, b = i * 3, (i + 1) * 3
            for j in range(3):
                k = (j + 1) % 3
                f.append([a + j, a + k, b + k, b + j])
        f.append([2, 1, 0])
        f.append([(n - 1) * 3, (n - 1) * 3 + 1, (n - 1) * 3 + 2])
        self.parti.append(M(np.array(v), None, f, np.array(uv), np.array(col)).osso("head"))

    def scheda(self, p, normali, largo, tono):
        """Ciocca piatta con i fili disegnati nella trasparenza: bordo e punta morbidi."""
        n = len(p)
        largo *= 1.15
        u0 = 0.502 + 0.0625 * int(self.rng.integers(4))
        alza = self.rng.uniform(0.0, 0.0022)
        giro_ = self.rng.normal(0, 0.16)
        v, f, uv, col = [], [], [], []
        for i in range(n):
            t = p[min(i + 1, n - 1)] - p[max(i - 1, 0)]
            t /= np.linalg.norm(t) + 1e-12
            nn = normali[i] - t * np.dot(normali[i], t)
            nn /= np.linalg.norm(nn) + 1e-12
            lato = np.cross(t, nn)
            lato, nn = lato * math.cos(giro_) + nn * math.sin(giro_), nn * math.cos(giro_) - lato * math.sin(giro_)
            q = i / (n - 1)
            w = largo * np.interp(q, [0, 0.5, 1], [0.85, 1.0, 0.75]) / 2
            su = nn * (alza * q + 0.0006)
            v += [p[i] - lato * w + su, p[i] + lato * w + su]
            uv += [(u0, 0.752 + 0.246 * q), (u0 + 0.0585, 0.752 + 0.246 * q)]
            base = tono * np.interp(q, [0, 0.3, 0.7, 1], [0.80, 1.0, 1.05, 0.92])
            col += [base, base]
        for i in range(n - 1):
            f.append([i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2])
        m = M(np.array(v), None, f, np.array(uv), np.array(col)).osso("head")
        dentro = sum(float(m.normali()[i * 2] @ normali[i]) for i in range(n)) < 0
        if dentro:
            m.f = [q[::-1] for q in m.f]
        self.carte.append(m)

    def attacco(self, quanti_=16, largo=1.25):
        """Ciocche corte che partono dalla linea dei capelli e vanno indietro: niente bordo da cuffia."""
        for fi in np.linspace(-largo, largo, quanti_):
            zz = float(self.linea(np.array((math.sin(fi), -math.cos(fi), 0.0)))) + 0.035
            q = math.sqrt(max(0, 1 - zz * zz))
            u = np.array((math.sin(fi) * q, -math.cos(fi) * q, zz))
            verso = np.array((math.sin(fi) * 0.5 + 0.25, 0.8, 0.55))
            punti, norm = self.cammina(u, lambda p: verso, self.rng.uniform(0.042, 0.060), 3, (0.0025, 0.008, 0.006))
            self.ciocca(punti, norm, 0.028, 0.004, self.rng.uniform(0.9, 1.0), profilo=(0.25, 1.0, 0.06))

    def tenda(self, albero_corpo, z_fine, colonne=18, righe=8, da=0.95):
        """Superficie continua dietro e ai lati: dà corpo ai capelli che cadono."""
        F = self.F
        file = []
        for fi in np.linspace(da, 2 * math.pi - da, colonne):
            zz = 0.62
            q = math.sqrt(1 - zz * zz)
            u = np.array((math.sin(fi) * q, -math.cos(fi) * q, zz))
            fine = z_fine(u)
            punti, _ = caduta(self, u, lambda p: np.array((0, 0.05, -1.0)), fine, albero_corpo, passo=0.022,
                              stacco=0.0075, punti_max=18, stacco_corpo=0.018)
            p = np.array(punti)
            lung = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
            t = np.linspace(0, lung[-1], righe)
            file.append(np.stack([np.interp(t, lung, p[:, i]) for i in range(3)], axis=1))
        v = np.array(file).reshape(-1, 3)
        uv, col, f = [], [], []
        for c in range(colonne):
            for k in range(righe):
                uv.append((0.5 + 0.24 * (1 - abs((c * 0.37) % 2 - 1)), 0.75 + 0.25 * k / (righe - 1)))
                col.append(np.interp(k / (righe - 1), [0, 0.5, 1], [0.86, 0.80, 0.66]))
        for c in range(colonne - 1):
            for k in range(righe - 1):
                a = c * righe + k
                f.append([a, a + 1, a + righe + 1, a + righe])
        m = M(v, None, f, np.array(uv), np.array(col))
        fuori = v - F.CT
        if (m.normali()[:, :2] * fuori[:, :2]).sum() < 0:
            m.f = [q[::-1] for q in m.f]
        di = sorted({i for lato in m.lati_di_bordo() for i in lato})
        m.orlo(0.005)
        m.uv = np.vstack([m.uv, m.uv[di]])  # il risvolto copia uv dei vertici di bordo
        m.col = np.concatenate([m.col, m.col[di] * 0.7])
        self.parti.append(m.osso("head"))

    def cammina(self, u, verso, lunghezza, passi, stacco, ferma=None):
        """Percorso sulla testa a partire dalla radice: verso(p) = direzione voluta."""
        p, n = self.sul_cranio(u, stacco[0])
        punti, normali = [p], [n]
        passo = lunghezza / (passi - 1)
        for i in range(1, passi):
            d = verso(p)
            d = d - n * np.dot(d, n)
            d /= np.linalg.norm(d) + 1e-9
            q = p + d * passo
            co, nn, _, _ = self.albero.find_nearest(Vector(q))
            n = np.array(nn)
            q = np.array(co) + n * np.interp(i / (passi - 1), np.linspace(0, 1, len(stacco)), stacco)
            if ferma is not None and ferma(q):
                break
            p = q
            punti.append(p), normali.append(n)
        return punti, normali

    def fine(self, nome, nodo_extra=()):
        gruppi_ = [(list(self.parti) + list(nodo_extra), "hair")]
        if self.carte:
            gruppi_.append((self.carte, "hair-cards"))
        pezzi = [(unite(p)[0], mat) for p, mat in gruppi_]
        # ombra tra le ciocche: raggi contro testa e capelli stessi
        tutto, _ = unite([M(self.F.testa_alta.v, None, self.F.testa_alta.f)] + [M(m.v, None, m.f) for m, _ in pezzi])
        albero = tutto.bvh()
        dirs = []
        for i in range(20):
            zz = (i + 0.5) / 20
            a = i * 2.39996
            r = math.sqrt(1 - zz * zz)
            dirs.append((r * math.cos(a), r * math.sin(a), zz))
        for m, mat in pezzi:
            norm = m.normali()
            ao = np.ones(len(m.v))
            for i in range(len(m.v)):
                n = Vector(norm[i])
                if n.length < 0.5:
                    continue
                giro_ = Vector((0, 0, 1)).rotation_difference(n)
                o = Vector(m.v[i]) + n * 0.002
                liberi = sum(albero.ray_cast(o, giro_ @ Vector(d), 0.05)[0] is None for d in dirs)
                ao[i] = 0.78 + 0.22 * liberi / len(dirs)
            m.col = (m.col if m.col is not None else 1) * ao
            # sotto il collo le ciocche seguono il busto
            t = gradino(self.F.z["collo"] + 0.02 - m.v[:, 2], 0, 0.14) * 0.85
            m.w *= (1 - t)[:, None]
            m.w[:, IO["chest"]] += t
            self.F.metti(nome, m, mat, "fisso")


def quante(n):
    return max(10, int(n * 0.9 * max(DETTAGLIO, 0.3)))


def caduta(ch, u, verso, z_fine, albero_corpo, passo=0.028, stacco=0.012, ricciolo=0.0, punti_max=9, stacco_corpo=0.028):
    """Ciocca che segue la testa e poi cade per gravità fino a z_fine."""
    F = ch.F
    p, n = ch.sul_cranio(u, 0.005)
    punti, normali = [p], [n]
    libera = False
    for i in range(1, punti_max):
        fuori = p - F.CT
        fuori[2] = 0
        fuori /= np.linalg.norm(fuori) + 1e-9
        if not libera:
            d = verso(p)
            d = d - n * np.dot(d, n)
            d /= np.linalg.norm(d) + 1e-9
            q = p + d * passo
            co, nn, _, _ = ch.albero.find_nearest(Vector(q))
            n = np.array(nn)
            q = np.array(co) + n * stacco
            if n[2] < 0.12 or (np.array(q) - p)[2] < -passo * 0.85:
                libera = True
        else:
            q = p + np.array((0, 0, -passo)) + fuori * ricciolo * (-0.5 if i > punti_max - 3 else 0.25) * passo
            for albero, quanto in ((ch.albero, stacco), (albero_corpo, stacco_corpo)):
                co, nn, _, dist = albero.find_nearest(Vector(q))
                nn = np.array(nn)
                s = np.dot(q - np.array(co), nn)
                if s < quanto and dist < 0.1:
                    q = np.array(co) + nn * quanto
            n = fuori
        p = q
        punti.append(p), normali.append(n)
        if p[2] < z_fine:
            break
    return punti, normali


def capelli_corti(F, nome="hair-short", seme=1, radi=False):
    ch = Chioma(F, seme)
    if radi:  # corona intorno alla testa, cima rada
        linea = lambda u: attaccatura(u) + 0.02
        # sotto le ciocche una base più scura e staccata quanto basta: fra i capelli non deve affiorare la pelle
        cima_calva = lambda u: 0.64 + 0.40 * gradino(u[..., 1] - 0.45, 0.0, 0.2)
        # la fronte resta libera fino alle tempie: lì una striscia di capelli sembrava una fascetta
        ch.calotta(0.0078, 820, lambda u: np.where((u[..., 2] > cima_calva(u)) | ((u[..., 1] < -0.52) & (u[..., 2] > 0.25)),
                                                   9.0, linea(u)), 0.70,
                   solchi=0.0008, fuori=0.0030,
                   bordo=lambda u: (0.3 + 0.7 * gradino(cima_calva(u) - u[..., 2], 0.0, 0.16))
                   * (0.35 + 0.65 * gradino(u[..., 1] + 0.52, 0.0, 0.18)))
        radici = ch.radici(quante(96), filtro=lambda u: not (u[2] > 0.55 and u[1] < 0.6))
        # ciocche sottili lungo il bordo in basso: l'attaccatura sfuma invece di finire netta
        for fi_ in np.linspace(0.9, 5.4, 30):
            zz = float(linea(np.array((math.sin(fi_), -math.cos(fi_), 0.0)))) + 0.05
            q = math.sqrt(max(0, 1 - zz * zz))
            u = np.array((math.sin(fi_) * q, -math.cos(fi_) * q, zz))
            verso = np.array((ch.rng.normal(0, 0.3), 0.5, -0.8))
            punti, norm = ch.cammina(u, lambda p: verso, ch.rng.uniform(0.028, 0.042), 4, (0.003, 0.007, 0.007, 0.005))
            ch.ciocca(punti, norm, 0.008, 0.002, ch.rng.uniform(0.74, 0.92), profilo=(0.3, 0.9, 0.7, 0.06))
        # due ciuffi gonfi sopra le orecchie: allargano la sagoma della testa
        for s_ in (1, -1):
            for i in range(9):
                fi_ = s_ * (1.45 + 0.13 * i)
                zz = float(linea(np.array((math.sin(fi_), -math.cos(fi_), 0.0)))) + 0.16 + 0.10 * (i % 3)
                q = math.sqrt(max(0, 1 - zz * zz))
                p0, n0 = ch.sul_cranio(np.array((math.sin(fi_) * q, -math.cos(fi_) * q, zz)), 0.006)
                fuori = np.array((n0[0], n0[1] * 0.4, 0.0))
                fuori /= np.linalg.norm(fuori) + 1e-9
                punti = [p0, p0 + fuori * 0.016 + (0, 0.009, 0.004), p0 + fuori * 0.027 + (0, 0.022, 0.001),
                         p0 + fuori * 0.032 + (0, 0.034, -0.010)]
                ch.ciocca(punti, [fuori + (0, 0, 0.6)] * 4, 0.022, 0.007, ch.rng.uniform(0.90, 1.08),
                          profilo=(0.7, 1.0, 0.7, 0.08))
    else:
        # attaccatura naturale: un poco rientrata alle tempie e mai tirata col righello
        def linea(u):
            fi = np.arctan2(u[..., 0], -u[..., 1])
            tempie = np.exp(-((np.abs(fi) - 0.62) / 0.2) ** 2) * 0.05
            basetta = np.exp(-((np.abs(fi) - 1.28) / 0.22) ** 2) * 0.17  # corta: a punta sembra una ciocca staccata
            return (attaccatura(u) + tempie + basetta - np.exp(-(fi / 0.22) ** 2) * 0.035 + np.sin(fi * 13) * 0.012
                    * gradino(1.0 - np.abs(fi), 0.0, 0.3))

        ch.linea = linea
        ch.calotta(0.0165, 900, solchi=0.0018, giri=14, tono=1.0)
        radici = ch.radici(quante(20), margine=0.36)
    corona = F.CT + np.array((0.02, F.RT[1] * 0.55, F.RT[2] * 0.9))
    for u in radici:
        davanti = u[1] < -0.45 and u[2] > 0.4
        cima = u[2] > 0.55
        # niente ciocche sulle tempie: pendendo in avanti sembrano staccate dalla fronte
        if not radi and (davanti or u[1] < -0.35 or np.linalg.norm(ch.sul_cranio(u)[0] - corona) < 0.045):
            continue

        def verso(p, cima=cima):
            d = p - corona
            d /= np.linalg.norm(d) + 1e-9
            return d + np.array((0.30 if cima else 0.0, 0, -0.55))

        lung = ch.rng.uniform(0.060, 0.085) * (0.80 if radi else 1.0)
        passi = (0.0036, 0.0103, 0.0084, 0.0021) if radi else (0.010, 0.0180, 0.0170, 0.0090) if not F.c.get("carte") else (0.011, 0.0185, 0.0165, 0.0075)
        punti, norm = ch.cammina(u, verso, lung, 4, passi,
                                 ferma=lambda q: (ch.unitarie(q)[1] < -0.55 and ch.unitarie(q)[2] < 0.50)
                                 # davanti alle orecchie nessuna punta scende oltre l'attaccatura
                                 or (not radi and ch.unitarie(q)[1] < -0.05
                                     and ch.unitarie(q)[2] < float(ch.linea(ch.unitarie(q))) + 0.14))
        if len(punti) > 2:
            largo = ch.rng.uniform(0.016, 0.022) if radi else ch.rng.uniform(0.026, 0.036)
            ch.ciocca(punti, norm, largo, 0.0038, ch.rng.uniform(0.92, 1.0), profilo=(0.15, 1.0, 0.75, 0.08))
    if not radi:  # ciuffo: parte dalla fronte, si alza e va indietro di lato
        for fi in np.linspace(-0.68, 0.68, 11):
            zz = float(ch.linea(np.array((math.sin(fi), -math.cos(fi), 0.0)))) + ch.rng.uniform(0.050, 0.085)
            q = math.sqrt(max(0, 1 - zz * zz))
            u = np.array((math.sin(fi) * q, -math.cos(fi) * q, zz))
            # ogni ciocca piega a modo suo: in fila parallela sembravano righe tirate col pettine
            dove = np.array((ch.rng.uniform(0.30, 0.80), 0.60, ch.rng.uniform(0.15, 0.45)))
            punti, norm = ch.cammina(u, lambda p, dove=dove: dove, ch.rng.uniform(0.045, 0.070), 4,
                                     (0.006, 0.019, 0.018, 0.007))
            ch.ciocca(punti, norm, ch.rng.uniform(0.024, 0.034), 0.0038, ch.rng.uniform(0.90, 1.0),
                      profilo=(0.12, 1.0, 0.75, 0.05))
    return ch.fine(nome)


def capelli_medi(F, albero_corpo, nome="hair-medium", seme=2, lungo=False):
    ch = Chioma(F, seme)
    ch.calotta(0.012, 560)
    z = F.z
    jaw = F.corpo.J["jaw"][2]
    riga = -0.28  # riga di lato
    ch.tenda(albero_corpo, lambda u: (z["collo"] - (0.15 if u[1] > 0 else 0.07)) if lungo else
             (jaw - 0.004 if u[1] > -0.1 else jaw + 0.012), righe=10 if lungo else 7)
    fitte = F.c["capelli"] == "medi"  # il caschetto da solo può avere più ciocche e più sottili
    radici = ch.radici(quante(66 if fitte else 48), margine=0.02)
    radici += [u for u in ch.radici(quante(30 if fitte else 26), margine=0.12, filtro=lambda u: u[2] > 0.55)]
    for u in radici:
        lato = 1 if u[0] > riga else -1
        davanti = u[1] < -0.35 and u[2] > 0.35

        def verso(p, lato=lato, davanti=davanti):
            if davanti:
                return np.array((lato * 1.0, 0.45, -0.55))
            return np.array((lato * 0.35, 0.18, -1.0))

        z_fine = (z["collo"] - 0.17 if u[1] > -0.1 else z["collo"] - 0.02) if lungo else (
            jaw - 0.012 if u[1] > -0.15 else jaw + 0.0)
        z_fine += ch.rng.uniform(-0.018, 0.018)
        punti, norm = caduta(ch, u, verso, z_fine, albero_corpo, passo=0.040 if lungo else 0.031,
                             stacco=ch.rng.uniform(0.010, 0.019), ricciolo=0.1 if lungo else 0.55,
                             punti_max=9 if lungo else 8)
        punti = list(punti)
        # niente ciocche davanti agli occhi
        for i, p in enumerate(punti):
            uu = ch.unitarie(p)
            if uu[1] < -0.62 and abs(uu[0]) < 0.82 and uu[2] < 0.42:
                punti[i] = p + np.array((lato * (0.82 - abs(uu[0])) * F.RT[0], 0.012, 0))
        ch.ciocca(punti, norm, ch.rng.uniform(*((0.030, 0.042) if fitte else (0.042, 0.056))) * (1.0 if DETTAGLIO >= 0.45 else 1.5), 0.0080, ch.rng.uniform(0.84, 1.0),
                  profilo=(0.35, 1.0, 1.0, 0.82, 0.30))
    return ch.fine(nome)


def capelli_coda(F, albero_corpo, nome="hair-ponytail", seme=3):
    ch = Chioma(F, seme)
    ch.calotta(0.0085, 760, asse=(0.0, 0.93, 0.36), solchi=0.0022, giri=14)
    nodo, nn = ch.sul_cranio(np.array((0.0, 0.93, 0.36)), 0.022)
    for u in ch.radici(quante(30), margine=0.16):
        def verso(p):
            return nodo - p

        p0, _ = ch.sul_cranio(u, 0.004)
        lung = min(0.20, np.linalg.norm(nodo - p0) * 1.12)
        punti, norm = ch.cammina(u, verso, lung, 5, (0.004, 0.012, 0.014, 0.016),
                                 ferma=lambda q: np.linalg.norm(q - nodo) < 0.022)
        punti.append(nodo + ch.rng.normal(0, 0.006, 3)), norm.append(nn)
        ch.ciocca(punti, norm, ch.rng.uniform(0.028, 0.040), 0.0038, ch.rng.uniform(0.90, 1.0),
                  profilo=(0.15, 0.9, 1.0, 0.7, 0.25))
    if F.c.get("carte"):
        ch.attacco(30, 1.5)
        for u in ch.radici(quante(26), margine=0.05):
            p0, _ = ch.sul_cranio(u, 0.004)
            punti, norm = ch.cammina(u, lambda p: nodo - p, min(0.11, np.linalg.norm(nodo - p0)), 4,
                                     (0.005, 0.015, 0.017, 0.018), ferma=lambda q: np.linalg.norm(q - nodo) < 0.025)
            if len(punti) > 2:
                ch.ciocca(punti, norm, 0.034, 0.003, ch.rng.uniform(0.9, 1.05))
    for i in range(quante(24) * (2 if F.c.get("carte") else 1)):
        a = i * 2.39996
        r = 0.026 * math.sqrt(((i % 26) + 0.5) / 26) * (1.0 if i < 26 else 1.7)
        off = np.array((math.cos(a) * r, 0, math.sin(a) * r))
        lung = ch.rng.uniform(0.7, 1.0)
        punti = [nodo + off * 0.4, nodo + off + (0, 0.048, 0.006), nodo + off * 1.7 + (0, 0.078, -0.045 * lung),
                 nodo + off * 1.9 + (0, 0.072, -0.115 * lung), nodo + off * 1.5 + (0, 0.052, -0.19 * lung),
                 nodo + off * 0.8 + (0, 0.048, -0.245 * lung)]
        for q in range(1, len(punti)):
            co, cn, _, dist = albero_corpo.find_nearest(Vector(punti[q]))
            cn = np.array(cn)
            s = np.dot(punti[q] - np.array(co), cn)
            if s < 0.03 and dist < 0.1:
                punti[q] = np.array(co) + cn * 0.03
        radiale = off / (np.linalg.norm(off) + 1e-9) + np.array((0, 0.6, 0))
        ch.ciocca(punti, [radiale] * 6, 0.030, 0.012, ch.rng.uniform(0.82, 1.0), profilo=(0.7, 1.0, 1.0, 0.8, 0.08))
    elastico = [nodo + np.array((math.cos(a) * 0.027, 0.006, math.sin(a) * 0.027)) for a in np.linspace(0, 6.283, 12, endpoint=False)]
    e = tubo_lungo(elastico, 0.008, lati=5, chiuso=True)
    e.uv = np.tile((0.63, 0.8), (len(e.v), 1))
    e.col = np.full(len(e.v), 0.5)
    ch.parti.append(e.osso("head"))
    return ch.fine(nome)


def matita(F, centro):
    """Matita infilata di traverso nella crocchia: la punta in alto da un lato, la gomma in basso dall'altro."""
    d = np.array((-0.90, -0.08, 0.33))
    d /= np.linalg.norm(d)
    punto = lambda t: centro + d * t
    for da, a, r0, r1, materiale in ((-0.098, -0.076, 0.0072, 0.0072, "hatband"), (-0.076, -0.064, 0.0076, 0.0076, "metal"),
                                     (-0.064, 0.098, 0.0068, 0.0068, "matita"), (0.098, 0.122, 0.0068, 0.0018, "legno"),
                                     (0.121, 0.132, 0.0022, 0.0004, "montatura")):
        t = tubo_lungo([punto(da), punto(a)], [r0, r1], lati=6)
        t.uv = None
        F.metti("pencil", t.osso("head"), materiale, "varie")


def capelli_coda_alta(F, albero_corpo, nome="hair-ponytail", seme=33):
    """Coda legata in cima alla testa: sale, fa un arco e ricade gonfia fino alle spalle."""
    ch = Chioma(F, seme)
    asse = np.array((0.0, 0.47, 0.88))
    ch.calotta(0.0085, 760, asse=asse, solchi=0.0022, giri=14)
    nodo, nn = ch.sul_cranio(asse, 0.028)
    for u in ch.radici(quante(30), margine=0.16):
        p0, _ = ch.sul_cranio(u, 0.004)
        punti, norm = ch.cammina(u, lambda p: nodo - p, min(0.22, np.linalg.norm(nodo - p0) * 1.12), 5,
                                 (0.004, 0.012, 0.014, 0.016), ferma=lambda q: np.linalg.norm(q - nodo) < 0.022)
        punti.append(nodo + ch.rng.normal(0, 0.006, 3)), norm.append(nn)
        ch.ciocca(punti, norm, ch.rng.uniform(0.028, 0.040), 0.0038, ch.rng.uniform(0.90, 1.0),
                  profilo=(0.15, 0.9, 1.0, 0.7, 0.25))
    ch.attacco(30, 1.5)
    for u in ch.radici(quante(26), margine=0.05):
        p0, _ = ch.sul_cranio(u, 0.004)
        punti, norm = ch.cammina(u, lambda p: nodo - p, min(0.11, np.linalg.norm(nodo - p0)), 4,
                                 (0.005, 0.015, 0.017, 0.018), ferma=lambda q: np.linalg.norm(q - nodo) < 0.025)
        if len(punti) > 2:
            ch.ciocca(punti, norm, 0.034, 0.003, ch.rng.uniform(0.9, 1.05))
    # anima piena: la coda resta una massa anche da lontano, le ciocche le fanno il bordo
    giro_ = np.array([nodo, nodo + (0, 0.030, 0.052), nodo + (0, 0.084, 0.056), nodo + (0, 0.124, 0.008),
                      nodo + (0, 0.130, -0.075), nodo + (0, 0.108, -0.165)])
    for q in range(2, len(giro_)):
        co, cn, _, dist = albero_corpo.find_nearest(Vector(giro_[q]))
        if np.dot(giro_[q] - np.array(co), np.array(cn)) < 0.04 and dist < 0.1:
            giro_[q] = np.array(co) + np.array(cn) * 0.04
    anima = tubo_lungo(giro_, [0.018, 0.027, 0.036, 0.038, 0.028, 0.004], lati=8)
    lati_ = np.abs((anima.uv[:, 0] * 4) % 2 - 1)
    anima.uv = np.stack([0.502 + 0.246 * lati_, 0.752 + 0.012 * anima.uv[:, 1]], axis=1)
    anima.col = 0.72 + 0.20 * (np.arange(len(anima.v)) % 2)  # a strisce, come ciocche
    ch.parti.append(anima.osso("head"))
    for i in range(quante(40)):
        a = i * 2.39996
        r = 0.034 * math.sqrt(((i % 24) + 0.5) / 24) * (1.0 if i < 24 else 1.5)
        off = np.array((math.cos(a) * r, 0, math.sin(a) * r))
        lung = ch.rng.uniform(0.72, 1.0)
        punti = [nodo + off * 0.4, nodo + off + (0, 0.030, 0.060), nodo + off * 1.9 + (0, 0.092, 0.066),
                 nodo + off * 2.4 + (0, 0.140, 0.008), nodo + off * 2.2 + (0, 0.146, -0.095 * lung),
                 nodo + off * 1.1 + (0, 0.122, -0.215 * lung)]
        for q in range(2, len(punti)):
            co, cn, _, dist = albero_corpo.find_nearest(Vector(punti[q]))
            cn = np.array(cn)
            if np.dot(punti[q] - np.array(co), cn) < 0.03 and dist < 0.1:
                punti[q] = np.array(co) + cn * 0.03
        radiale = off / (np.linalg.norm(off) + 1e-9) + np.array((0, 0.6, 0.2))
        ch.ciocca(punti, [radiale] * 6, 0.040, 0.012, ch.rng.uniform(0.82, 1.0), profilo=(0.6, 1.0, 1.0, 0.75, 0.08))
    verso = np.array((0.0, 0.50, 0.866))  # l'elastico sta attorno all'attacco della coda
    su = np.cross(verso, (1.0, 0, 0))
    legato = [nodo + verso * 0.016 + (np.array((1.0, 0, 0)) * math.cos(a) + su * math.sin(a)) * 0.022
              for a in np.linspace(0, 2 * math.pi, 10, endpoint=False)]
    e = tubo_lungo(legato, 0.009, lati=4, chiuso=True)
    e.uv = None
    F.metti(nome, e.osso("head"), "sciarpa", "varie")
    return ch.fine(nome)


def capelli_puff(F, nome="hair-puff", seme=33):
    """Capelli tirati in una crocchia alta e un poco schiacciata, con le ciocche che le girano intorno."""
    ch = Chioma(F, seme)
    ch.calotta(0.0080, 700, asse=(0.0, 0.30, 0.95), solchi=0.0026, giri=16)
    base, nn = ch.sul_cranio(np.array((0.0, 0.50, 0.866)), 0.010)
    e1 = np.cross(nn, (1.0, 0, 0))
    e1 /= np.linalg.norm(e1)
    e2 = np.cross(e1, nn)
    c = base + nn * 0.015  # affonda nei capelli: non è una palla appoggiata
    semi = np.array((0.069, 0.065, 0.051))
    matita(F, c + nn * 0.004)
    assi = np.stack([e2, e1, nn], axis=1)
    cuore = ellissoide(c, semi, 22, 14, rot=assi)
    d = (cuore.v - c) @ assi / semi
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    teta = np.arccos(np.clip(d[:, 2], -1, 1))
    fi = np.arctan2(d[:, 1], d[:, 0])
    onda = np.abs(np.sin(fi * 3 + teta * 3.5)) * np.clip(np.sin(teta) * 2, 0, 1)
    gira = np.abs((fi / (2 * math.pi) * 10 + teta * 1.2) % 2 - 1)
    cuore.uv = np.stack([0.502 + 0.246 * gira, 0.752 + 0.246 * np.clip(teta / 2.6, 0, 1)], axis=1)
    cuore.col = 0.58 + 0.10 * onda
    ch.parti.append(cuore.osso("head"))
    def avvolta(th0, th1, da, giro, largo, alza, tono):
        punti, norm = [], []
        for t in np.linspace(0, 1, 8):
            th, a = th0 + (th1 - th0) * t, da + giro * t
            q = np.array((math.sin(th) * math.cos(a), math.sin(th) * math.sin(a), math.cos(th)))
            n = assi @ (q / semi)
            n /= np.linalg.norm(n)
            punti.append(c + assi @ (q * semi) + n * (0.001 + alza * math.sin(math.pi * t)))
            norm.append(n)
        ch.ciocca(punti, norm, largo, 0.004, tono, profilo=(0.15, 0.9, 1.0, 0.75, 0.1))

    for i in range(18):  # ciocche attorcigliate: salgono girando dal bordo verso la cima
        su_ = 0.45 + 1.35 * ((i * 0.618) % 1)
        avvolta(su_, su_ - 0.75, i * 2.39996, 2.1, 0.020, 0.0065, (0.78, 1.45, 1.05)[i % 3])
    for i in range(6):  # il giro alla base, che lega la crocchia ai capelli
        avvolta(1.86 + 0.10 * (i % 2), 1.70 + 0.10 * (i % 2), i * math.pi / 3, 1.5, 0.022, 0.006, (1.35, 0.85)[i % 2])
    ch.attacco(28, 1.45)
    for fi_ in np.linspace(-1.5, 1.5, 34):  # capelli corti e sottili sull'attaccatura
        zz = float(ch.linea(np.array((math.sin(fi_), -math.cos(fi_), 0.0)))) + ch.rng.uniform(0.012, 0.03)
        q = math.sqrt(max(0, 1 - zz * zz))
        u = np.array((math.sin(fi_) * q, -math.cos(fi_) * q, zz))
        verso = np.array((math.sin(fi_) * 0.4 + ch.rng.normal(0, 0.35), 0.8, 0.5))
        punti, norm = ch.cammina(u, lambda p: verso, ch.rng.uniform(0.018, 0.030), 3, (0.0030, 0.0085, 0.0070))
        ch.ciocca(punti, norm, 0.011, 0.002, ch.rng.uniform(0.75, 0.95), profilo=(0.5, 0.8, 0.06))
    for u in ch.radici(quante(56), margine=0.05):
        p0, _ = ch.sul_cranio(u, 0.004)
        punti, norm = ch.cammina(u, lambda p: base - p, min(0.075, np.linalg.norm(base - p0)), 3, (0.004, 0.012, 0.013),
                                 ferma=lambda q: np.linalg.norm(q - base) < 0.022)
        if len(punti) > 2:
            ch.ciocca(punti, norm, 0.030, 0.003, ch.rng.uniform(0.85, 1.08))
    for s in (1, -1):  # due ciuffi sfuggiti, sulla nuca
        fi_ = s * (math.pi - 0.42)
        zz = float(ch.linea(np.array((math.sin(fi_), -math.cos(fi_), 0.0)))) + 0.10
        q = math.sqrt(max(0, 1 - zz * zz))
        radice, _ = ch.sul_cranio(np.array((math.sin(fi_) * q, -math.cos(fi_) * q, zz)), 0.006)
        for k, (lung, lato) in enumerate(((0.062, 0.004), (0.044, -0.007))):  # un ricciolo a elica
            punti, norm = [], []
            for t in np.linspace(0, 1, 11):
                g, r = t * 11.0 + k * 2.0, 0.0065 * min(1.0, t * 3)
                p = radice + np.array((s * lato * t + r * math.sin(g), 0.004 * t + r * math.cos(g) * 0.6, -lung * t))
                co, n, _, _ = F.albero_vestito.find_nearest(Vector(p))
                co, n = np.array(co), np.array(n)
                if (p - co) @ n < 0.005:
                    p = co + n * 0.005
                punti.append(p)
                norm.append(n)
            ch.ciocca(punti, norm, 0.0095, 0.002, ch.rng.uniform(0.95, 1.2), profilo=(0.9, 1.0, 0.85, 0.6, 0.08))
    return ch.fine(nome)


def capelli_ricci(F, nome="hair-curly", seme=4, quanti=68):
    ch = Chioma(F, seme)
    ch.calotta(0.014 if DETTAGLIO >= 0.45 else 0.024, 480, tono=0.78, solchi=0.004, giri=14)
    for u in ch.radici(quante(quanti), margine=0.02):
        p, n = ch.sul_cranio(u, 0.006)
        davanti = u[1] < -0.5
        giu = np.array((ch.rng.normal(0, 0.5), ch.rng.normal(0, 0.5), -0.6))
        t = giu - n * np.dot(giu, n)
        t /= np.linalg.norm(t) + 1e-9
        b = np.cross(n, t)
        lung = ch.rng.uniform(0.030, 0.050) * (0.7 if davanti else 1.0)
        raggio = ch.rng.uniform(0.012, 0.018)
        alto = ch.rng.uniform(0.018, 0.034) * (0.75 if davanti else 1.0)
        verso = 1 if ch.rng.random() < 0.5 else -1
        fase = ch.rng.random() * 6.28
        punti, norm = [], []
        for i in range(7):
            q = i / 6
            a = fase + verso * q * 7.2
            centro = p + t * lung * q + n * alto * math.sin(min(1, q * 1.15) * math.pi * 0.72)
            r = raggio * (1 - 0.35 * q)
            fuori = b * math.cos(a) + n * math.sin(a)
            punti.append(centro + fuori * r)
            norm.append(fuori)
        ch.ciocca(punti, norm, ch.rng.uniform(0.026, 0.034) * (1.0 if DETTAGLIO >= 0.45 else 1.6), 0.013, ch.rng.uniform(0.86, 1.0),
                  profilo=(0.8, 1.0, 0.95, 0.7, 0.1))
    return ch.fine(nome)


def capelli_sotto_berretto(F, nome="hair-curly", seme=4, quanti=24):
    """Ciocche tonde e morbide che spuntano dal berretto: un solo ricciolo largo ciascuna, punta che si chiude."""
    ch = Chioma(F, seme)
    ch.calotta(0.0140, 480, tono=0.90, solchi=0.0022, giri=14)
    orlo = lambda u: u[2] < np.interp(u[1], [-1, -0.4, 0.2, 1], [0.50, 0.46, 0.30, 0.16]) + 0.07 and u[1] > -0.72
    if F.c.get("definito"):
        ricci_a_nastro(ch, F, orlo)
        return ch.fine(nome)
    for u in ch.radici(quanti, margine=0.02, filtro=orlo):
        p, n = ch.sul_cranio(u, 0.011)
        giu = np.array((ch.rng.normal(0, 0.45), ch.rng.normal(0, 0.45), -0.8))
        t = giu - n * np.dot(giu, n)
        t /= np.linalg.norm(t) + 1e-9
        b = np.cross(n, t)
        lung = ch.rng.uniform(0.030, 0.044) * (0.7 if u[1] < -0.5 else 1.0)
        verso = 1 if ch.rng.random() < 0.5 else -1
        grosso = ch.rng.uniform(0.0125, 0.0150)
        q = np.linspace(0, 1, 6)
        a = q * math.pi  # mezzo giro: la punta curva senza chiudersi ad anello
        punti = (p + np.outer(lung * (0.55 * q + 0.35 * np.sin(a)), t)
                 + np.outer(verso * 0.012 * (1 - np.cos(a)) * q, b) + np.outer(0.014 * np.sin(q * math.pi * 0.85), n))
        e = tubo_lungo(punti, grosso * np.array((0.70, 1.0, 0.92, 0.68, 0.38, 0.04)), lati=6, schiaccia=0.85,
                       su=np.tile(n, (6, 1)))
        giro_ = np.abs((e.uv[:, 0] * 2) % 2 - 1)
        e.uv = np.stack([0.502 + 0.246 * giro_, 0.752 + 0.246 * e.uv[:, 1]], axis=1)
        e.col = ch.rng.uniform(0.90, 1.02) * (0.86 + 0.14 * np.repeat(q, 6))
        ch.parti.append(e.osso("head"))
    return ch.fine(nome)


def capelli_raccolti(F, nome="hair-bun", seme=5):
    ch = Chioma(F, seme)
    ch.calotta(0.0085, 760, asse=(0.0, 0.55, 0.83), solchi=0.0022, giri=14)
    base, nn = ch.sul_cranio(np.array((0.0, 0.30, 0.95)), 0.0)
    nodo = base + nn * 0.068  # chignon alto: si legge anche in controluce, da lontano
    for u in ch.radici(quante(30), margine=0.16):
        p0, _ = ch.sul_cranio(u, 0.004)
        lung = min(0.21, np.linalg.norm(base - p0) * 1.1)
        punti, norm = ch.cammina(u, lambda p: base - p, lung, 5, (0.004, 0.012, 0.013, 0.012),
                                 ferma=lambda q: np.linalg.norm(q - base) < 0.035)
        if len(punti) > 1:
            ch.ciocca(punti, norm, ch.rng.uniform(0.028, 0.040), 0.0038, ch.rng.uniform(0.90, 1.0),
                      profilo=(0.15, 0.9, 1.0, 0.7, 0.25))
    palla = ellissoide(nodo, (0.066, 0.064, 0.064), 14, 10)
    palla.uv = np.tile((0.6, 0.85), (len(palla.v), 1))
    palla.col = np.full(len(palla.v), 0.80)
    ch.parti.append(palla.osso("head"))
    # la ciocca avvolta: dalla base alla cima, in pochi giri
    asse = nn / np.linalg.norm(nn)
    a = np.cross(asse, (1.0, 0, 0))
    a /= np.linalg.norm(a)
    b = np.cross(asse, a)
    t_ = np.linspace(0, 1, 34)
    quota, giro_ = -0.62 + 1.58 * t_, t_ * 2 * math.pi * 2.4
    raggio = np.sqrt(np.maximum(0.03, 1 - quota ** 2))
    d = (np.outer(np.cos(giro_) * raggio, a) + np.outer(np.sin(giro_) * raggio, b) + np.outer(quota, asse))
    spira = tubo_lungo(nodo + d * 0.058, 0.013 * np.clip(np.minimum(t_, 1 - t_) * 9 + 0.15, 0, 1), lati=5,
                       schiaccia=0.8, su=d)
    onda = np.abs((spira.uv[:, 0] * 2) % 2 - 1)
    spira.uv = np.stack([0.502 + 0.246 * onda, 0.752 + 0.246 * spira.uv[:, 1]], axis=1)
    spira.col = np.repeat(0.90 + 0.12 * np.sin(giro_ * 0.5) ** 2, 5)
    ch.parti.append(spira.osso("head"))
    # il fermacapelli chiaro alla base dello chignon
    asse = nn / np.linalg.norm(nn)
    a = np.cross(asse, (1.0, 0, 0))
    a /= np.linalg.norm(a)
    b = np.cross(asse, a)
    giro_ = [base + asse * 0.022 + (a * math.cos(t) + b * math.sin(t)) * 0.046 for t in np.linspace(0, 2 * math.pi, 14, endpoint=False)]
    laccio = tubo_lungo(giro_, [0.013, 0.010] * 7, lati=5, chiuso=True)
    laccio.uv = None
    F.metti("scrunchie", laccio.osso("head"), "shirt", "varie")
    return ch.fine(nome)


def capelli_rasati(F, nome="hair-short", seme=31):
    """Capelli cortissimi: solo il volume di base, senza ciuffo."""
    ch = Chioma(F, seme)
    ch.calotta(0.0070, 700, tono=0.95, solchi=0.0010, giri=16)
    m = ch.parti[-1]
    m.uv = np.array((0.600, 0.853)) + m.uv * np.array((0.04, 0.02)) - np.array((0.025, 0.017))
    m.col = 0.90 + 0.14 * rumore(m.v, 180, 3)
    return ch.fine(nome)


def capelli_spazzola(F, nome="hair-short", seme=61):
    """Corti e brizzolati: sfumati ai lati, sopra a ciocche mosse, con un ciuffetto di lato."""
    ch = Chioma(F, seme)

    def linea(u):
        fi = np.arctan2(u[..., 0], -u[..., 1])
        nuca_ = np.clip((np.abs(fi) - 2.0) / 0.8, 0, 1) * 0.13
        return attaccatura(u) + np.exp(-((np.abs(fi) - 1.28) / 0.22) ** 2) * 0.10 + np.sin(fi * 11) * 0.012 - nuca_

    ch.linea = linea
    ch.calotta(0.0100, 800, tono=0.92, solchi=0.0022, giri=16)
    vortice = F.CT + np.array((0.015, F.RT[1] * 0.45, F.RT[2] * 0.95))
    for u in ch.radici(quante(100), margine=0.04):
        davanti = u[1] < -0.45 and u[2] > 0.3
        if davanti:  # la fronte resta libera: ci pensa il ciuffo
            continue
        cima = u[2] > 0.55

        def verso(p, cima=cima):
            d = p - vortice
            d /= np.linalg.norm(d) + 1e-9
            return d + np.array((0.35 if cima else 0.0, -0.1 if cima else 0.0, -0.45))

        punti, norm = ch.cammina(u, verso, ch.rng.uniform(0.034, 0.052), 4,
                                 (0.007, 0.015, 0.016, 0.010) if cima else (0.006, 0.011, 0.012, 0.008),
                                 ferma=lambda q: ch.unitarie(q)[2] < float(linea(ch.unitarie(q))) + 0.08
                                 or (ch.unitarie(q)[1] < -0.62 and ch.unitarie(q)[2] < 0.55))
        if len(punti) > 2:
            ch.ciocca(punti, norm, ch.rng.uniform(0.017, 0.025), 0.003, ch.rng.choice((0.88, 0.96, 1.0, 1.12)))
    for fi in np.linspace(-0.85, 0.80, 14):  # il ciuffetto va tutto da una parte
        zz = float(linea(np.array((math.sin(fi), -math.cos(fi), 0.0)))) + ch.rng.uniform(0.04, 0.08)
        q = math.sqrt(max(0, 1 - zz * zz))
        u = np.array((math.sin(fi) * q, -math.cos(fi) * q, zz))
        dove = np.array((0.75, 0.40, ch.rng.uniform(0.30, 0.55)))
        punti, norm = ch.cammina(u, lambda p, dove=dove: dove, ch.rng.uniform(0.042, 0.062), 4,
                                 (0.006, 0.018, 0.019, 0.009))
        ch.ciocca(punti, norm, ch.rng.uniform(0.018, 0.026), 0.003, ch.rng.choice((0.95, 1.05, 1.15)),
                  profilo=(0.3, 1.0, 0.8, 0.1))
    return ch.fine(nome)


def capelli_indietro(F, nome="hair-short", seme=71):
    """Pettinati all'indietro con la riga di lato, lunghi fino alla nuca: lisci e ordinati."""
    ch = Chioma(F, seme)

    def linea(u):
        fi = np.arctan2(u[..., 0], -u[..., 1])
        return (attaccatura(u) + np.exp(-((np.abs(fi) - 0.62) / 0.2) ** 2) * 0.07
                + np.exp(-((np.abs(fi) - 1.28) / 0.22) ** 2) * 0.14)

    ch.linea = linea
    ch.calotta(0.0105, 900, asse=(0.0, 0.93, 0.36), tono=0.95, solchi=0.0024, giri=18)
    riga = 0.30
    nuca = F.CT + np.array((0.0, F.RT[1] * 1.15, -F.RT[2] * 0.45))
    for u in ch.radici(quante(62), margine=0.07):
        lato = 1 if u[0] > riga else -1
        cima = u[2] > 0.55

        def verso(p, lato=lato, cima=cima):
            if cima:
                return np.array((lato * 0.35, 1.0, -0.15))
            return nuca - p

        punti, norm = ch.cammina(u, verso, ch.rng.uniform(0.070, 0.105), 5,
                                 (0.006, 0.017, 0.018, 0.015, 0.009) if cima else (0.004, 0.010, 0.011, 0.012, 0.012),
                                 ferma=lambda q: ch.unitarie(q)[2] < float(linea(ch.unitarie(q))) - 0.02)
        if len(punti) > 2:
            ch.ciocca(punti, norm, ch.rng.uniform(0.024, 0.034), 0.003, ch.rng.uniform(0.80, 1.15),
                      profilo=(0.25, 1.0, 1.0, 0.75, 0.15))
    ch.attacco(22, 1.05)
    return ch.fine(nome)


def barba_piena(F):
    """Barba folta: dal profilo della mascella, lascia libere le labbra e scende sotto il mento."""
    z = F.z["bocca"]
    m = F.testa_alta.copia()

    def cima(v):  # sotto il labbro al centro, sale verso le basette
        return z - 0.017 + gradino(np.abs(v[:, 0]), 0.022, 0.040) * 0.022 + gradino(np.abs(v[:, 0]), 0.048, 0.072) * 0.050

    m.taglia(np.maximum.reduce([m.v[:, 2] - cima(m.v), (z - 0.072) - m.v[:, 2], m.v[:, 1] - (F.CT[1] - 0.002),
                                np.abs(m.v[:, 0]) - F.RT[0] * 1.02]))
    m = decima(m, int(360 * max(DETTAGLIO, 0.45)), simmetria=True, saldatura=0.001)
    sfuma = gradino(cima(m.v) - m.v[:, 2], 0.0, 0.016)  # al bordo alto finisce nella pelle
    davanti = gradino(F.CT[1] - 0.030 - m.v[:, 1], 0.0, 0.045)
    basso = gradino(z - 0.020 - m.v[:, 2], 0.0, 0.032)
    m.gonfia(0.0015 + sfuma * (0.007 + 0.016 * basso * davanti) + 0.0028 * sfuma * rumore(m.v, 75, 5))
    m.fuori_da(F.albero_testa, 0.0015)
    giu = basso * davanti * np.exp(-(m.v[:, 0] / 0.050) ** 2)
    m.v[:, 2] -= 0.032 * giu  # la punta allunga il mento
    ang = np.arctan2(m.v[:, 0], F.CT[1] - m.v[:, 1])
    giro_ = np.abs((ang * 2.6) % 2 - 1)
    m.uv = np.stack([0.502 + 0.246 * giro_, 0.752 + 0.246 * np.clip((z - m.v[:, 2]) / 0.11, 0, 1)], axis=1)
    m.col = 0.86 + 0.12 * rumore(m.v, 55, 9)
    F.metti("mustache", m.osso("head"), "hair", "fisso")


def baffi(F, seme=7):
    """Baffi folti a manubrio spiovente: coprono il labbro e scendono oltre gli angoli della bocca."""
    ch = Chioma(F, seme)
    carte = F.c.pop("carte", None)  # i baffi restano a ciocche piene
    z = F.z["bocca"]
    for s in (1, -1):
        for i in range(10):
            q = i / 9
            punti, norm = [], []
            for t in np.linspace(0, 1, 6):
                x = s * (0.001 + 0.007 * q + t * (0.032 + 0.010 * q))
                zz = z + 0.0150 - q * 0.0070 - 0.024 * t ** 2.2 * (0.45 + q) + ch.rng.normal(0, 0.0005)
                p, n = raggio_davanti(F.albero_testa, x, zz)
                if p is None:
                    break
                punti.append(np.array(p) + np.array(n) * (0.0090 - 0.004 * t + 0.0035 * (1 - q)))
                norm.append(np.array(n))
            if len(punti) > 2:
                ch.ciocca(punti, norm, 0.0125, 0.0090, ch.rng.uniform(0.92, 1.10), profilo=(0.75, 1.0, 0.95, 0.6, 0.08))
    if carte:
        F.c["carte"] = carte
    m, _ = unite(ch.parti)
    F.metti("mustache", m, "hair", "fisso")


# ====================================================================== capi e oggetti
def pinzetta(F):
    """Pinzetta tenuta fra pollice e indice della mano che lavora: al banco la mano ha che cosa fare."""
    J = F.corpo.J
    presa = (np.array(J["l-finger-1-3"]) + np.array(J["l-finger-2-3"])) / 2
    verso = np.array(J["l-finger-2-3"]) - np.array(J["l-finger-2-1"])
    verso /= np.linalg.norm(verso)
    lato = np.array(J["l-finger-1-3"]) - np.array(J["l-finger-2-3"])
    lato -= verso * np.dot(lato, verso)
    lato /= np.linalg.norm(lato) + 1e-9
    presa = presa - np.array((0, 0, 0.010))  # sotto il palmo, dove si chiudono le dita
    coda, punta = presa - verso * 0.035, presa + verso * 0.115
    for s in (1, -1):
        t = tubo_lungo(np.array([coda, presa + verso * 0.03 + lato * s * 0.011, punta + lato * s * 0.0018]),
                       np.array([0.0034, 0.0042, 0.0014]), lati=4)
        t.uv = None
        F.metti("coat", t.osso("hand.l"), "metal", "varie")


def bordo_collo(F):
    return lambda v: v[:, 2].mean() > F.z["spalle"] - 0.02 and np.abs(v[:, 0]).max() < F.x_spalla


def bordo_polso(F, s):
    return lambda v: (v[:, 0] * s).mean() > F.x_spalla + 0.02


def bordo_fondo(F):
    return lambda v: v[:, 2].mean() < F.z["vita"] + 0.03 and np.abs(v[:, 0]).mean() < F.x_spalla


def rifinisci(F, nodo, m, materiale, fasce=(), spessore=0.007, gruppo="abiti"):
    """Fasce lungo i bordi scelti, poi il risvolto; mette tutto nel nodo."""
    extra = []
    for scelta, raggio, stacco in fasce:
        t = bordino(m, scelta, raggio, stacco)
        if t is not None:
            extra.append(t)
    if spessore:
        m.orlo(spessore)
    F.metti(nodo, m, materiale, gruppo)
    for t in extra:
        F.metti(nodo, t, materiale, gruppo)
    return m


def anello_attorno(albero, centro_y, z, stacco, quanti_=28):
    punti = []
    for a in np.linspace(0, 2 * math.pi, quanti_, endpoint=False):
        d = Vector((math.sin(a), -math.cos(a), 0))
        o = Vector((0, centro_y, z)) + d * 0.6
        p = albero.ray_cast(o, -d, 0.65)[0]
        if p is None:
            p = Vector((0, centro_y, z)) + d * 0.15
        punti.append(np.array(p + d * stacco))
    return np.array(punti)


def cappuccio_giu(F, cam, zc, largo=0.140, alto=0.218):
    """Cappuccio abbassato: un lembo a U sulla schiena, gonfio al centro, con pieghe, bordo e cucitura."""
    al, kd = cam.bvh(), albero_punti(cam.v)
    nu, nv = 12, 8

    def punto(s, t, stacco):
        x = s * largo * math.sqrt(max(0.0, 1 - 0.88 * t ** 2.4)) * (0.74 + 0.26 * min(1.0, t / 0.34))  # il fondo si chiude tondo
        quota = zc + 0.006 - 0.034 * s ** 4 * (1 - t) - alto * t * (1 - 0.16 * s * s)
        colpo = al.ray_cast(Vector((x, 1.0, quota)), Vector((0, -1, 0)), 2.0)[0]
        if colpo is None:
            colpo = al.find_nearest(Vector((x, F.cy + 0.1, quota)))[0]
        return np.array((x, colpo.y + stacco, quota))

    def gonfio(s, t):
        mezzo = max(0.0, 1 - s * s)
        corpo = 0.004 + 0.042 * mezzo ** 0.8 * math.sin(math.pi * min(1.0, 0.18 + 0.72 * t)) * min(1.0, 0.15 + 2.4 * t)
        pieghe = 0.017 * math.cos(s * math.pi * 3) * math.sqrt(mezzo) * (1 - t) ** 0.7 * min(1.0, t * 4)  # dal collo
        conca = 0.022 * math.exp(-((t - 0.52 + 0.22 * s * s) / 0.10) ** 2) * mezzo
        return max(0.003, corpo + pieghe - conca)

    v = np.array([[punto(i / nu * 2 - 1, j / nv, gonfio(i / nu * 2 - 1, j / nv)) for i in range(nu + 1)]
                  for j in range(nv + 1)])
    for _ in range(3):  # stoffa tesa: nessuno scalino dove la spalla cambia pendenza (senza affondare)
        y = v[:, :, 1]
        media = y.copy()
        media[1:-1] = (y[:-2] + y[2:]) / 2
        media[:, 1:-1] = (media[:, 1:-1] + (y[:, :-2] + y[:, 2:]) / 2) / 2
        v[:, :, 1] = np.maximum(y, media)
    f = [[p, p + nu + 1, p + nu + 2, p + 1] for j in range(nv) for p in (j * (nu + 1) + i for i in range(nu))]
    t = M(v.reshape(-1, 3), None, f)
    if (t.normali()[:, 1]).sum() < 0:
        t.f = [q[::-1] for q in t.f]
    t.orlo(0.008)
    giro_ = [v[j, 0] for j in range(1, nv)] + [v[nv, i] for i in range(0, nu + 1, 2)] + [v[j, nu] for j in range(nv - 1, 0, -1)]
    bordo = tubo_lungo(giro_, np.r_[0.0012, 0.0025, np.full(len(giro_) - 4, 0.0045), 0.0025, 0.0012], lati=4)
    centro = tubo_lungo([v[j, nu // 2] + (0, 0.001, 0) for j in range(nv + 1)], 0.0024, lati=3)
    for m in (t, bordo, centro):
        m.uv = None
        m.w = trasferisci(kd, cam.w, m.v, 3)
        F.metti("hoodie", m, "shirt", "abiti")


def pesi_gonna(F, v, w, forza=0.8):
    """Stoffa che pende sotto i fianchi: segue un poco le due cosce, senza strappi in mezzo."""
    anca = F.z["anca"]
    t = gradino(anca + 0.04 - v[:, 2], 0, 0.26) * forza
    sotto = v[:, 2] < anca + 0.04
    sl = gradino(v[:, 0], -0.08, 0.08)
    nuovo = np.zeros_like(w)
    nuovo[:, IO["hips"]] = 1 - t
    nuovo[:, IO["upperleg.l"]] = t * sl
    nuovo[:, IO["upperleg.r"]] = t * (1 - sl)
    return np.where(sotto[:, None], nuovo, w)


def infittisci(m, scelta, lmax=0.030):
    """Spezza gli spigoli lunghi nella zona scelta: un'apertura tagliata dopo non lascia facce a ponte."""
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in m.v]
    for f in m.f:
        try:
            bm.faces.new([vs[i] for i in f])
        except ValueError:
            pass
    buono = lambda v: bool(scelta(np.array(v.co)[None])[0])
    for _ in range(2):
        lunghi = [e for e in bm.edges if e.calc_length() > lmax and (buono(e.verts[0]) or buono(e.verts[1]))]
        bmesh.ops.subdivide_edges(bm, edges=lunghi, cuts=1)
        bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.verts.index_update()
    v = np.array([x.co for x in bm.verts])
    f = [[x.index for x in fa.verts] for fa in bm.faces]
    bm.free()
    return M(v, trasferisci(albero_punti(m.v), m.w, v, 3), f)


def estendi_in_basso(F, m, z_fine, passi, stacco, svasa=0.12):
    """Allunga il fondo di un capo verso il basso (falde del camice), girando attorno alle gambe."""
    giri = [g for g in m.giri_di_bordo() if bordo_fondo(F)(m.v[g])]
    g = max(giri, key=len)
    cv = F.corpo.maglia.v
    cw = F.corpo.maglia.w
    braccia = cw[:, [IO[n + s] for n in ("upperarm", "lowerarm", "hand") for s in (".l", ".r")]].sum(1) > 0.3
    bvb = cv[~braccia]
    seni = 24

    def inviluppo(z):
        s = bvb[np.abs(bvb[:, 2] - z) < 0.035]
        a = np.arctan2(s[:, 0], -(s[:, 1] - F.cy))
        r = np.hypot(s[:, 0], s[:, 1] - F.cy)
        R = np.zeros(seni)
        np.maximum.at(R, ((a / (2 * math.pi) % 1) * seni).astype(int) % seni, r)
        for _ in range(2):
            R = np.maximum(R, (np.roll(R, 1) + np.roll(R, -1)) / 2)
        return R

    p = m.v[g]
    ang = np.arctan2(p[:, 0], -(p[:, 1] - F.cy))
    r = np.hypot(p[:, 0], p[:, 1] - F.cy)
    z0 = p[:, 2].copy()
    prec = list(g)
    zp = z0
    for k in range(1, passi + 1):
        zk = z0 + (z_fine - z0) * k / passi
        R = inviluppo(float(zk.mean()))
        giro_ = np.interp(ang % (2 * math.pi), np.linspace(0, 2 * math.pi, seni + 1) + math.pi / seni,
                          np.r_[R, R[:1]], period=2 * math.pi)
        r = np.maximum(r + svasa * (zp - zk), giro_ + stacco)
        r = (r * 2 + np.roll(r, 1) + np.roll(r, -1)) / 4
        r = np.maximum(r, giro_ + stacco * 0.7)
        nuovi = np.stack([np.sin(ang) * r, F.cy - np.cos(ang) * r, zk], axis=1)
        base = len(m.v)
        m.v = np.vstack([m.v, nuovi])
        m.w = np.vstack([m.w, pesi_gonna(F, nuovi, m.w[g], 0.75)])
        idx = list(range(base, base + len(g)))
        for i in range(len(g)):
            j = (i + 1) % len(g)
            a, b = prec[i], prec[j]
            m.f.append([b, a, idx[i], idx[j]])
        prec, zp = idx, zk
    return m


def occhiello(F, centro, raggio, materiale, nodo, osso_w=None, asse="y"):
    """Bottone: dischetto bombato."""
    e = ellissoide(centro, (raggio, raggio * 0.45, raggio), 8, 6)
    if osso_w is None:
        e.w = F.corpo.pesi_in(e.v)
    else:
        e.pesi(osso_w)
    F.metti(nodo, e, materiale, "varie")


def bottoni_su(F, m, nodo, materiale, x, zz, raggio=0.008):
    albero = m.bvh()
    kd = albero_punti(m.v)
    for z in zz:
        p, n = raggio_davanti(albero, x, z)
        if p is None:
            continue
        e = ellissoide(np.array(p) + np.array(n) * 0.001, (raggio, raggio * 0.4, raggio), 8, 4)
        e.w = trasferisci(kd, m.w, e.v, 3)
        F.metti(nodo, e, materiale, "varie")


def toppa_su(F, m, angoli, nu, nv, d, nodo, materiale, dietro=False, spessore=0.004, gruppo="abiti", pesi=None):
    kd = albero_punti(m.v)
    t = toppa(m.bvh(), angoli, nu, nv, d, dietro, spessore,
              pesi or (lambda v: trasferisci(kd, m.w, v, 3)))
    F.metti(nodo, t, materiale, gruppo)
    return t


def bavero(F, m, z_basso, z_punta, spalle):
    """Risvolti e colletto: un nastro continuo appoggiato al bordo davanti e al collo di un camice aperto.

    Si fa dopo la riduzione dei triangoli, così il bordo resta pulito. Va chiamato prima di orlo().
    """
    giro_ = max(m.giri_di_bordo(), key=lambda g: m.v[g, 2].max())
    g = np.roll(np.array(giro_), -int(np.argmin(m.v[giro_, 2])))
    tratto = g[m.v[g, 2] > z_basso]
    p = m.v[tratto]
    lung = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    t = np.linspace(0, lung[-1], int(lung[-1] / 0.018) + 2)
    q = np.stack([np.interp(t, lung, p[:, i]) for i in range(3)], axis=1)
    for _ in range(8):
        q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4
    bvh = m.bvh()

    def appoggia(punto, stacco):
        co, n, _, _ = bvh.find_nearest(Vector(punto))
        return np.array(co) + np.array(n) * stacco, np.array(n)

    verso = np.gradient(q, axis=0)
    normali = np.array([appoggia(x, 0)[1] for x in q])
    fuori = np.cross(normali, verso)
    fuori /= np.maximum(np.linalg.norm(fuori, axis=1, keepdims=True), 1e-9)
    k = int(np.argmin(q[:, 2]))  # in basso "fuori" vuol dire verso il fianco
    if fuori[k, 0] * q[k, 0] < 0:
        fuori = -fuori
    for _ in range(4):
        fuori[1:-1] = (fuori[:-2] + 2 * fuori[1:-1] + fuori[2:]) / 4
    largo = np.interp(q[:, 2], [z_basso, z_punta, spalle - 0.040, spalle - 0.022, spalle - 0.004, spalle + 0.02],
                      [0.004, 0.046, 0.040, 0.020, 0.034, 0.028])
    dietro = 1 - 0.45 * gradino(q[:, 2], spalle - 0.02, spalle + 0.02)  # il colletto resta aderente al collo
    righe = []
    for dentro, quota, stacco in ((-0.005, 0.0, 0.007), (0.0, 0.45, 0.011), (0.0, 1.0, 0.008)):
        riga = np.array([appoggia(x + f * (dentro + l * quota), stacco * d)[0]
                         for x, f, l, d in zip(q, fuori, largo, dietro)])
        for _ in range(3):  # le pieghe del camice non ondulano il bordo
            riga[1:-1] = (riga[:-2] + 2 * riga[1:-1] + riga[2:]) / 4
        righe.append(riga)
    n = len(q)
    pts = np.vstack(righe)
    facce = [[r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i] for r in range(2) for i in range(n - 1)]
    nastro_ = M(pts, None, facce)
    if np.mean(np.sum(nastro_.normali()[n : 2 * n] * normali, axis=1)) < 0:
        nastro_.f = [f[::-1] for f in nastro_.f]
    nastro_.orlo(0.004)
    nastro_.w = trasferisci(albero_punti(m.v), m.w, nastro_.v, 3)
    return nastro_


def nastro(F, punti, normali, largo, m_da, nodo, materiale, spessore=0.25, gruppo="varie", pesi=None, aderisci=None):
    """Fettuccia piatta (spallaccio, bretella)."""
    p = np.array(punti, float)
    n = np.array(normali, float)
    lung = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    s = np.linspace(0, lung[-1], max(len(p), int(lung[-1] / 0.036) + 2))
    q = np.stack([np.interp(s, lung, p[:, i]) for i in range(3)], axis=1)
    qn = np.stack([np.interp(s, lung, n[:, i]) for i in range(3)], axis=1)
    if aderisci is not None:
        albero, quanto = aderisci
        for _ in range(3):
            q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4
        for i in range(1, len(q) - 1):
            co, nn, _, dist = albero.find_nearest(Vector(q[i]))
            stacco = quanto(q[i]) if callable(quanto) else quanto
            if dist < 0.06:
                q[i] = np.array(co) + np.array(nn) * stacco
                qn[i] = np.array(nn)
        for _ in range(2):
            q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4
            qn[1:-1] = (qn[:-2] + 2 * qn[1:-1] + qn[2:]) / 4
        for i in range(1, len(q) - 1):
            co, nn, _, dist = albero.find_nearest(Vector(q[i]))
            alto = float(np.dot(q[i] - np.array(co), np.array(nn)))
            stacco = quanto(q[i]) if callable(quanto) else quanto
            if dist < 0.04 and alto < stacco * 0.8:
                q[i] += np.array(nn) * (stacco * 0.8 - alto)
    t = tubo_lungo(q, largo / 2, lati=4, schiaccia=spessore * 1.3, su=qn)
    t.uv = None
    t.w = pesi(t.v) if pesi else trasferisci(albero_punti(m_da.v), m_da.w, t.v, 4)
    F.metti(nodo, t, materiale, gruppo)
    return t


def su_superficie(albero, punti, stacco):
    out, nn = [], []
    for p in punti:
        co, n, _, _ = albero.find_nearest(Vector(p))
        out.append(np.array(co) + np.array(n) * stacco)
        nn.append(np.array(n))
    return out, nn


def cintura(F, calzoni, z, materiale="belt"):
    albero = calzoni.bvh()
    p = anello_attorno(albero, F.cy, z, 0.003)
    t = tubo_lungo(p, 0.016, lati=6, schiaccia=0.3, su=[(q[0], q[1] - F.cy, 0) for q in p], chiuso=True)
    # la sezione alta sta in verticale, quella sottile verso l'esterno
    t.uv = None
    t.w = trasferisci(albero_punti(calzoni.v), calzoni.w, t.v, 3)
    F.metti("trousers", t, materiale, "varie")
    q, n = raggio_davanti(albero, 0.0, z)
    if q is not None:
        f = scatola_tonda((0.038, 0.008, 0.028), np.array(q) + np.array(n) * 0.008, 0.003, 1)
        f.w = trasferisci(albero_punti(calzoni.v), calzoni.w, f.v, 3)
        F.metti("trousers", f, "metal", "varie")


def zaino(F, camicia):
    z = F.z
    albero = camicia.bvh()
    zc = z["petto"] - 0.020
    dietro = max(albero.ray_cast(Vector((x, 1, zz)), Vector((0, -1, 0)), 2)[0].y
                 for x in (-0.06, 0.06) for zz in (zc - 0.08, zc, zc + 0.10))
    cy = dietro + 0.062
    kd_camicia = albero_punti(camicia.v)

    # pesi presi dalla schiena su una griglia rada di altezze e lati: lo zaino la segue curvandosi,
    # e sacco e tasca nello stesso punto si muovono insieme senza aprirsi (la profondità non conta)
    quote, lati_ = np.linspace(zc - 0.165, zc + 0.085, 6), (-0.085, 0.0, 0.085)

    def colpo(x, zz):
        q = albero.ray_cast(Vector((x, 1, zz)), Vector((0, -1, 0)), 2)[0]
        return np.array(q if q is not None else albero.find_nearest(Vector((x, dietro, zz)))[0])

    schiena = [np.array([colpo(x, zz) for zz in quote]) for x in lati_]
    griglia = [np.hstack([c, trasferisci(kd_camicia, camicia.w, c, 4)]) for c in schiena]

    def aggiungi(m, mat, perno=None):
        # perno: il cavo avvolto si muove tutto insieme a quel punto della tasca, così resta tondo
        punti_ = m.v if perno is None else np.tile((0.0, cy, perno), (len(m.v), 1))
        a, b, c = (np.stack([np.interp(punti_[:, 2], quote, col) for col in g.T], axis=1) for g in griglia)
        t = np.clip(punti_[:, 0] / 0.085, -1, 1)[:, None]
        tutto = b + np.where(t < 0, (a - b) * -t, (c - b) * t)
        m.dove_pesa, m.w = tutto[:, :3], tutto[:, 3:]
        F.metti("backpack", m, mat, "varie")

    # sacco pieno, tasca gonfia e una fascia chiara: da dietro è la prima cosa che si vede
    aggiungi(scatola_tonda((0.300, 0.128, 0.360), (0, cy, zc), 0.054, 2 if DETTAGLIO >= 0.8 else 1), "zaino")
    aggiungi(scatola_tonda((0.220, 0.060, 0.180), (0, cy + 0.067, zc - 0.068), 0.026, 1), "zaino")
    aggiungi(scatola_tonda((0.250, 0.024, 0.046), (0, cy + 0.050, zc + 0.138), 0.010, 1), "risvolto")
    aggiungi(tubo_lungo([(0.038 * math.cos(a), cy + 0.01, zc + 0.178 + 0.030 * math.sin(a))
                         for a in np.linspace(0, math.pi, 7)], 0.008, lati=4), "zaino")
    # stuoia arrotolata legata sotto il sacco: sporge ai due lati
    r, mezzo, zr = 0.056, 0.205, zc - 0.222
    rotolo = rivoluzione([(0.002, -mezzo + 0.010), (r * 0.52, -mezzo + 0.010), (r * 0.62, -mezzo), (r * 0.90, -mezzo),
                          (r, -mezzo + 0.016), (r, mezzo - 0.016), (r * 0.90, mezzo), (r * 0.62, mezzo),
                          (r * 0.52, mezzo - 0.010), (0.002, mezzo - 0.010)], (0, 0, 0), 10)
    rotolo.v = rotolo.v[:, (2, 0, 1)] + (0, cy, zr)
    aggiungi(rotolo, "rotolo")
    for x, raggio, grosso, schiaccia, mat in ((-0.100, r + 0.002, 0.013, 0.35, "zaino"), (0.100, r + 0.002, 0.013, 0.35, "zaino"),
                                              (-mezzo, r * 0.36, 0.004, 1.0, "zaino"), (mezzo, r * 0.36, 0.004, 1.0, "zaino")):
        giro_ = [(x, cy + raggio * math.cos(a), zr + raggio * math.sin(a))
                 for a in np.linspace(0, 2 * math.pi, 10 if schiaccia < 1 else 8, endpoint=False)]
        su = [(0, q[1] - cy, q[2] - zr) for q in giro_] if schiaccia < 1 else None
        aggiungi(tubo_lungo(giro_, grosso, lati=3, schiaccia=schiaccia, su=su, chiuso=True), mat)
    # cavo avvolto, appeso di piatto sulla tasca
    yc = cy + 0.105
    for k_ in range(2):
        cx, cz, raggio = 0.018 + 0.008 * k_, zc - 0.058 - 0.008 * k_, 0.068 - 0.012 * k_
        aggiungi(tubo_lungo([(cx + raggio * math.cos(a), yc + 0.004 * k_ + 0.003 * math.sin(2 * a + k_),
                              cz + raggio * 1.04 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 12, endpoint=False)],
                            0.0105, lati=4, chiuso=True), "cavo", zc - 0.095)
    aggiungi(scatola_tonda((0.030, 0.024, 0.046), (0.022, yc + 0.006, zc + 0.008), 0.006, 1), "zaino", zc - 0.095)
    aggiungi(tubo_lungo([(0.086, yc + 0.008, zc - 0.085), (0.100, yc + 0.004, zc - 0.135)], 0.0090, lati=4), "cavo", zc - 0.095)
    aggiungi(scatola_tonda((0.026, 0.018, 0.036), (0.103, yc + 0.004, zc - 0.150), 0.004, 1), "metal", zc - 0.095)

    for s in (1, -1):
        def giu(x, y):
            return albero.ray_cast(Vector((x, y, 2.5)), Vector((0, 0, -1)), 2)[0]

        guida = [np.array((s * 0.080, cy - 0.050, zc + 0.145))]
        for x, y in ((0.082, F.cy + 0.040), (0.085, F.cy - 0.005), (0.088, F.cy - 0.050)):
            q = giu(s * x, y)
            if q is not None:
                guida.append(np.array(q) + (0, 0, 0.008))
        for x, zz in ((0.094, z["spalle"] - 0.080), (0.100, z["petto"] + 0.010), (0.108, z["petto"] - 0.075)):
            q, _ = raggio_davanti(albero, s * x, zz)
            guida.append(np.array(q) + (0, -0.008, 0))
        for y, zz in ((F.cy - 0.055, z["petto"] - 0.125), (F.cy + 0.02, z["petto"] - 0.145)):
            q = albero.ray_cast(Vector((s * 0.6, y, zz)), Vector((-s, 0, 0)), 1)[0]
            if q is not None:
                guida.append(np.array(q) + (s * 0.002, 0, 0))
        guida.append(np.array((s * 0.10, cy - 0.040, zc - 0.135)))
        nn = [np.array((0, 0, 1.0)) for _ in guida]
        nastro(F, guida, nn, 0.036, camicia, "backpack", "zaino", 0.30,
               aderisci=(albero, lambda q: 0.008))


def occhiali(F, sulla_fronte=False):
    k = F.corpo
    parti, lenti = [], []
    centri = []
    for s, lato in ((1, "l"), (-1, "r")):
        c, r = k.occhi[lato]
        y = c[1] - r - 0.014
        cc = np.array((c[0] + s * 0.003, y, c[2] - 0.001))
        centri.append(cc)
        rx, rz = 0.0255, 0.0200
        giro_ = [cc + np.array((rx * math.copysign(abs(math.cos(a)) ** 0.8, math.cos(a)), 0.004 * math.cos(a) ** 2,
                                rz * math.copysign(abs(math.sin(a)) ** 0.8, math.sin(a))))
                 for a in np.linspace(0, 2 * math.pi, 16, endpoint=False)]
        parti.append(tubo_lungo(giro_, 0.0021, lati=4, chiuso=True))
        disco = M(np.array([cc] + giro_), None, [[0, 1 + i, 1 + (i + 1) % 16] for i in range(16)])
        lenti.append(disco)
        tempia = F.RT[0] + 0.006
        parti.append(tubo_lungo([cc + (s * rx, 0.004, 0.006), (s * (tempia + 0.002), y + 0.035, c[2] + 0.006),
                                 (s * (tempia + 0.006), F.CT[1] + 0.012, c[2] + 0.004),
                                 (s * (tempia + 0.001), F.CT[1] + 0.035, c[2] - 0.020)], 0.0021, lati=4))
    a, b = centri
    parti.append(tubo_lungo([a + (-0.0255, 0.002, 0.004), (a + b) / 2 + (0, -0.003, 0.009), b + (0.0255, 0.002, 0.004)],
                            0.0021, lati=4))
    tutte = parti + lenti
    if sulla_fronte:
        zf = F.corpo.occhi["l"][0][2] + 0.062
        p, _ = raggio_davanti(F.albero_testa, 0.03, zf)
        perno = np.array((0, a[1], a[2]))
        dy = p.y - 0.021 - a[1]
        R = np.array(Matrix.Rotation(-0.30, 3, "X"))
        for m in tutte:
            m.v = (m.v - perno) @ R.T + perno + (0, dy, zf - a[2])
    for m in parti:
        m.uv = None
        F.metti("glasses", m.osso("head"), "montatura", "varie")
    for m in lenti:
        F.metti("glasses", m.osso("head"), "lente", "varie")


def occhiali_alti(F):
    """Occhiali da lettura spinti sulla fronte: montatura spessa e lenti chiare, si vedono anche da lontano."""
    k = F.corpo
    zf = k.occhi["l"][0][2] + 0.066
    p, _ = raggio_davanti(F.albero_testa, 0.032, zf)
    davanti = p.y - 0.011
    for s, lato in ((1, "l"), (-1, "r")):
        cc = np.array((k.occhi[lato][0][0] + s * 0.005, davanti, zf))
        giro_ = [cc + np.array((0.031 * math.copysign(abs(math.cos(a)) ** 0.8, math.cos(a)), 0.012 * math.cos(a) ** 2,
                                0.022 * math.copysign(abs(math.sin(a)) ** 0.8, math.sin(a)) ))
                 + (0, 0.008 * math.sin(a), 0) for a in np.linspace(0, 2 * math.pi, 16, endpoint=False)]
        lente = M(np.array([cc + (0, -0.002, 0)] + giro_), None, [[0, 1 + i, 1 + (i + 1) % 16] for i in range(16)])
        if lente.normali()[0, 1] > 0:
            lente.f = [f[::-1] for f in lente.f]
        tempia = F.RT[0] + 0.009
        asta = tubo_lungo([cc + (s * 0.030, 0.010, 0.002), (s * (tempia + 0.002), davanti + 0.046, zf - 0.004),
                           (s * (tempia + 0.004), F.CT[1] + 0.022, zf - 0.030)], 0.0034, lati=4)
        for m, materiale in ((tubo_lungo(giro_, 0.0044, lati=5, chiuso=True), "montatura"), (asta, "montatura"),
                             (lente, "vetro")):
            m.uv = None
            F.metti("glasses", m.osso("head"), materiale, "varie")
    ponte = tubo_lungo([(-0.008, davanti + 0.002, zf + 0.007), (0, davanti - 0.004, zf + 0.012),
                        (0.008, davanti + 0.002, zf + 0.007)], 0.0036, lati=4)
    ponte.uv = None
    F.metti("glasses", ponte.osso("head"), "montatura", "varie")


def asse_braccio(F, x, s):
    """Punto sull'asse del braccio (posa a braccia aperte) alla distanza x dal centro."""
    J = F.corpo.J
    punti = np.array([J["l-shoulder"], J["l-elbow"], J["l-hand"]])
    return np.array((s * x, np.interp(x, punti[:, 0], punti[:, 1]), np.interp(x, punti[:, 0], punti[:, 2])))


def cappello_paglia(F):
    occhi = F.corpo.occhi["l"][0][2]
    zc = occhi + 0.079
    r = F.RT[0] + 0.022
    rapp = (F.RT[1] + 0.028) / r
    centro = np.array((0, F.CT[1] + 0.004, zc))
    R = np.array(Matrix.Rotation(-0.33, 3, "X"))

    def mettilo(m, mat):
        m.v[:, 1] = centro[1] + (m.v[:, 1] - centro[1]) * rapp
        m.v = (m.v - centro) @ R.T + centro
        F.metti("hat", m.osso("head"), mat, "varie")

    onda = lambda a, rr: 0.012 * math.sin(3 * a + 1) * max(0, rr - r) / 0.14
    mettilo(rivoluzione([(r * 0.93, 0.0), (0.268, -0.030), (0.280, -0.021), (0.214, -0.003), (r, 0.010),
                         (r * 0.985, 0.044), (r * 0.90, 0.078), (r * 0.62, 0.099), (r * 0.25, 0.105), (0.002, 0.106)],
                        centro, 28, onda), "straw")
    mettilo(rivoluzione([(r * 1.016, 0.008), (r * 1.008, 0.050)], centro, 28), "hatband")


def guanto(F, cima, verso_lato, pesi):
    """Guanto da giardino appeso per il polso: polsino a contrasto, palmo piatto, quattro dita e il pollice."""
    x, y, z = cima
    pezzi = [(scatola_tonda((0.050, 0.024, 0.028), (x, y, z - 0.014), 0.008, 1), "belt"),
             (scatola_tonda((0.068, 0.022, 0.072), (x, y, z - 0.058), 0.010, 1), "guanto")]
    for i, lungo in enumerate((0.044, 0.056, 0.052, 0.038)):
        xd = x + (i - 1.5) * 0.017
        pezzi.append((tubo_lungo([(xd, y, z - 0.086), (xd + (i - 1.5) * 0.007, y - 0.001, z - 0.094 - lungo)],
                                 [0.0090, 0.0076], lati=5), "guanto"))
    pezzi.append((tubo_lungo([(x + verso_lato * 0.026, y, z - 0.048), (x + verso_lato * 0.052, y - 0.002, z - 0.096)],
                             [0.0120, 0.0085], lati=5), "guanto"))
    for m, materiale in pezzi:
        m.uv = None
        m.w = pesi(m.v)
        F.metti("apron", m, materiale, "varie")


def cesoie(F, cima, pesi):
    """Cesoie nel fodero di cuoio: escono i due manici ad anello."""
    x, y, z = cima
    pezzi = [(scatola_tonda((0.052, 0.022, 0.100), (x, y, z - 0.085), 0.008, 1), "belt"),
             (tubo_lungo([(x - 0.006, y, z - 0.135), (x - 0.002, y, z - 0.165)], [0.0085, 0.002], lati=5), "metal")]
    for s in (1, -1):
        anello = [(x + s * (0.019 + 0.015 * math.cos(a)), y - 0.004, z + 0.010 + 0.027 * math.sin(a))
                  for a in np.linspace(0, 2 * math.pi, 10, endpoint=False)]
        pezzi.append((tubo_lungo(anello, 0.0060, lati=5, chiuso=True), "hatband"))
        pezzi.append((tubo_lungo([(x + s * 0.014, y - 0.003, z - 0.014), (x - s * 0.004, y - 0.002, z - 0.046)],
                                 0.0058, lati=5), "metal"))
    for m, materiale in pezzi:
        m.uv = None
        m.w = pesi(m.v)
        F.metti("apron", m, materiale, "varie")


def pezzo(F, m, nodo, materiale, osso=None, pesi_da=None):
    """Un oggetto aggiunto addosso: pesi da un osso solo oppure dal capo che lo porta."""
    m.uv = None
    if osso:
        m.osso(osso)
    else:
        m.w = trasferisci(albero_punti(pesi_da.v), pesi_da.w, m.v, 3)
    F.metti(nodo, m, materiale, "varie")
    return m


def striscia(F, capo, nodo, materiale, campi, rilievo=0.0025):
    """Risvolto o fascia ricavati dal capo stesso: le facce dove tutti i campi sono <= 0 cambiano stoffa.

    Sono le stesse facce con gli stessi pesi, quindi piegandosi non possono sparire nel vestito né strapparsi.
    Si taglia un campo alla volta (lineare nella posizione): il bordo è netto anche su una maglia rada.
    `rilievo` le alza di poco: il bordo si legge come uno spessore.
    """
    fuori, t = [], capo.copia()
    for campo in campi:
        fuori.append(t.copia().taglia(lambda v: -campo(v)))
        t.taglia(campo)
    resto = unite([p for p in fuori if p.f])[0].pulisci(0.0003)
    capo.v, capo.w, capo.f = resto.v, resto.w, resto.f
    centro = t.v.mean(0)
    if rilievo and abs(centro[0]) > F.x_spalla and centro[2] > F.z["petto"]:
        # sulla manica si allarga dall'asse del braccio: seguendo le normali, sulle pieghe il bordo si sfrangia
        d = t.v - np.array([asse_braccio(F, abs(q[0]), np.sign(q[0])) for q in t.v])
        d[:, 0] = 0
        t.v = t.v + d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6) * rilievo
    elif rilievo:
        t.gonfia(rilievo)
    if abs(centro[0]) > F.x_spalla and centro[2] > F.z["petto"]:
        # attorno alla manica ogni anello segue le ossa tutto insieme (pesi e torsione presi dall'asse):
        # piegando il braccio il bordo resta dritto
        da = np.abs(t.v[:, 0]).min() - 0.04
        anelli_uniformi((capo, t), np.sign(centro[0]), da)
        for m in (capo, t):
            m.dove_pesa = m.v.copy()
            for i in np.nonzero((np.abs(m.v[:, 0]) > da) & (m.v[:, 2] > F.z["petto"]))[0]:
                m.dove_pesa[i] = asse_braccio(F, abs(m.v[i, 0]), np.sign(m.v[i, 0]))
    F.metti(nodo, t, materiale, "abiti")


def anelli_uniformi(maglie, s, da):
    """Dalla quota `da` del braccio in giù, i pesi dipendono solo dalla distanza lungo il braccio."""
    x = np.concatenate([m.v[:, 0] * s for m in maglie])
    w = np.vstack([m.w for m in maglie])
    zona = x > da
    quote = np.arange(da, x.max() + 0.02, 0.02)
    medie = np.array([w[zona][np.abs(x[zona] - q) < 0.035].mean(0) if (np.abs(x[zona] - q) < 0.035).any()
                      else w[zona][np.argmin(np.abs(x[zona] - q))] for q in quote])
    for m in maglie:
        for i in np.nonzero(m.v[:, 0] * s > da)[0]:
            m.w[i] = [np.interp(m.v[i, 0] * s, quote, medie[:, k]) for k in range(w.shape[1])]


def in_fondo(capo, alto):
    """Campi di striscia(): i primi `alto` metri sopra il bordo più basso."""
    z0 = capo.v[:, 2].min()
    return [lambda v: v[:, 2] - z0 - alto]


def al_polso(capo, s, largo):
    """Campi di striscia(): gli ultimi `largo` metri della manica dal lato s."""
    fine = (capo.v[:, 0] * s).max()
    return [lambda v: fine - largo - v[:, 0] * s]


def sul_braccio(capo, s, da, a):
    """Campi di striscia(): il tratto di manica fra due distanze dal centro."""
    return [lambda v: da - v[:, 0] * s, lambda v: v[:, 0] * s - a]


def fettuccia(F, punti, normali, largo, spesso, nodo, materiale, pesi_da, passo=0.03):
    """Nastro piatto lungo i punti dati (tracolla, metro), senza riappoggiarlo."""
    p, nn = np.array(punti, float), np.array(normali, float)
    lung = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    s = np.linspace(0, lung[-1], max(len(p), int(lung[-1] / passo) + 2))
    q = np.stack([np.interp(s, lung, p[:, i]) for i in range(3)], axis=1)
    qn = np.stack([np.interp(s, lung, nn[:, i]) for i in range(3)], axis=1)
    for _ in range(2):
        q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4
        qn[1:-1] = (qn[:-2] + 2 * qn[1:-1] + qn[2:]) / 4
    pezzo(F, tubo_lungo(q, largo / 2, lati=4, schiaccia=spesso, su=qn), nodo, materiale, pesi_da=pesi_da)
    return q, qn


def tubo_disegni(F, cam):
    """Portadisegni a tracolla sulla schiena, di sbieco: spunta sopra la spalla con i fogli arrotolati."""
    z = F.z
    al = cam.bvh()
    schiena = max(al.ray_cast(Vector((x, 1.0, zz)), Vector((0, -1, 0)), 2.0)[0].y
                  for x in (-0.05, 0.0, 0.05) for zz in (z["petto"] - 0.06, z["petto"] + 0.06, z["spalle"] - 0.08))
    basso = np.array((0.150, schiena + 0.070, z["anca"] + 0.030))
    alto = np.array((-0.225, schiena + 0.066, z["spalle"] + 0.205))
    d = (alto - basso) / np.linalg.norm(alto - basso)

    def cilindro(a, b, r, materiale, lati=9):
        t = tubo_lungo([a, a + (b - a) * 0.5, b], r, lati=lati)
        pezzo(F, t, "tube", materiale, osso="chest").rigido = True

    cilindro(basso, alto, 0.052, "zaino")
    cilindro(basso - d * 0.012, basso + d * 0.050, 0.060, "hatband")
    cilindro(alto - d * 0.050, alto + d * 0.008, 0.060, "hatband")
    cilindro(basso + (alto - basso) * 0.62, basso + (alto - basso) * 0.69, 0.056, "hatband")
    lato = np.cross(d, (0, 1.0, 0))
    lato /= np.linalg.norm(lato)
    for fuori, lungo, r in ((lato * 0.020, 0.135, 0.021), (-lato * 0.022, 0.095, 0.020), (np.array((0, 0.022, 0)), 0.070, 0.019)):
        cilindro(alto + fuori - d * 0.01, alto + fuori + d * lungo, r, "cord", 8)
        cilindro(alto + fuori + d * (lungo - 0.004), alto + fuori + d * (lungo + 0.004), r * 0.55, "zaino", 6)
    # la tracolla: dalla spalla destra al fianco sinistro, davanti
    guida = []
    q = al.ray_cast(Vector((-0.085, F.cy + 0.015, 2.5)), Vector((0, 0, -1)), 2)[0]
    guida.append(np.array(q))
    for x, zz in ((-0.082, z["spalle"] - 0.045), (-0.055, z["petto"] + 0.085), (0.0, z["petto"] - 0.005),
                  (0.060, z["petto"] - 0.085), (0.115, z["pancia"] + 0.030)):
        q, _ = raggio_davanti(al, x, zz)
        if q is not None:
            guida.append(np.array(q))
    davanti = [g + (0, -0.030, 0) for g in guida]
    davanti[0] = guida[0] + (0, 0, 0.016)
    davanti += [np.array((0.150, F.cy + 0.01, z["pancia"] - 0.015)), basso + d * 0.09]
    nn = [(0, 0, 1.0)] + [(0, -1.0, 0)] * (len(guida) - 1) + [(1.0, 0, 0), (0, 1.0, 0)]
    fettuccia(F, davanti, nn, 0.036, 0.22, "tube", "belt", cam)
    fettuccia(F, [guida[0] + (0, 0, 0.016), alto - d * 0.16 + (0.03, -0.04, 0)], [(0, 0, 1.0), (0, 1.0, 0)],
              0.036, 0.22, "tube", "belt", cam)


def borsa_attrezzi(F, cam):
    """Tracolla di tela con la borsa sul fianco: cacciavite, chiave e pinza spuntano in alto."""
    z = F.z
    al = cam.bvh()
    zb = z["anca"] - 0.035
    o = np.array((0.0, F.cy, zb + 0.06))
    d = np.array((-1.0, -0.10, 0.0))
    d /= np.linalg.norm(d)
    p = al.ray_cast(Vector(o + d * 0.6), Vector(-d), 0.6)[0]
    r = (np.array(p) - o).dot(d) if p is not None else 0.18
    c = np.array((0.0, F.cy, zb)) + d * (r + 0.082)
    R = np.array(Matrix.Rotation(math.atan2(d[0], -d[1]) - math.pi / 2, 3, "Z"))

    def qui(dx, dy, dz):  # dx in fuori, dy di lato, dz in alto
        return c + R @ np.array((dx, dy, dz))

    def blocco(dim, dove, smusso, materiale, seg=1):
        pezzo(F, scatola_tonda(dim, dove, smusso, seg, R), "bag", materiale, osso="hips")

    blocco((0.115, 0.260, 0.215), qui(0, 0, -0.040), 0.035, "rotolo")
    blocco((0.018, 0.268, 0.085), qui(0.060, 0, 0.026), 0.007, "belt")  # patta scura
    blocco((0.014, 0.034, 0.038), qui(0.072, 0, -0.016), 0.004, "metal")
    for dy, alto, materiale in ((-0.085, 0.235, "matita"), (0.005, 0.270, "metal"), (0.085, 0.200, "hatband")):
        t = tubo_lungo([qui(0.008, dy * 0.7, 0.04), qui(0.085, dy * 1.35, alto)], 0.0170, lati=6)
        pezzo(F, t, "bag", materiale, osso="hips")
    blocco((0.036, 0.064, 0.046), qui(0.092, -0.122, 0.250), 0.011, "belt")   # manico del cacciavite
    blocco((0.032, 0.084, 0.040), qui(0.093, 0.007, 0.282), 0.006, "metal")   # testa della chiave
    # la tracolla: dalla spalla sinistra della figura, di traverso, davanti e dietro
    su_spalla = al.ray_cast(Vector((0.095, F.cy + 0.015, 2.5)), Vector((0, 0, -1)), 2)[0]
    spalla = np.array(su_spalla) + (0, 0, 0.016)
    for verso, y_raggio in ((-1.0, -1.0), (1.0, 1.0)):
        guida, norm = [spalla], [(0, 0, 1.0)]
        for x, zz in ((0.095, z["spalle"] - 0.050), (0.055, z["petto"] + 0.075), (-0.005, z["petto"] - 0.015),
                      (-0.065, z["petto"] - 0.105), (-0.120, z["pancia"] + 0.005)):
            q = al.ray_cast(Vector((x, y_raggio, zz)), Vector((0, -y_raggio, 0)), 2.0)[0]
            if q is not None:
                guida.append(np.array(q) + (0, verso * 0.022, 0))
                norm.append((0, verso, 0))
        guida.append(qui(-0.020, 0.07 * verso, 0.075))
        norm.append((-1.0, 0, 0))
        fettuccia(F, guida, norm, 0.052, 0.20, "bag", "belt", cam)


def cintura_attrezzi(F, calzoni, z_):
    """Cintura di cuoio con la borsa degli attrezzi su un fianco solo."""
    al = calzoni.bvh()
    giro_ = anello_attorno(al, F.cy, z_, 0.010)
    t = tubo_lungo(giro_, 0.027, lati=6, schiaccia=0.35, su=[(q[0], q[1] - F.cy, 0) for q in giro_], chiuso=True)
    pezzo(F, t, "toolbelt", "belt", pesi_da=calzoni)
    ang = 1.15  # di fianco, un poco in avanti: la mano che pende le passa accanto
    d = np.array((math.sin(ang), -math.cos(ang), 0.0))
    o = np.array((0.0, F.cy, z_ - 0.07))
    p = al.ray_cast(Vector(o + d * 0.5), Vector(-d), 0.5)[0]
    r = (np.array(p) - o).dot(d) if p is not None else 0.17
    c = o + d * (r + 0.030)
    R = np.array(Matrix.Rotation(ang - math.pi / 2, 3, "Z"))

    def qui(dx, dy, dz):  # dx in fuori, dy di lato, dz in alto
        return c + R @ np.array((dx, dy, dz))

    def blocco(dim, dove, smusso, materiale, seg=1):
        pezzo(F, scatola_tonda(dim, dove, smusso, seg, R), "toolbelt", materiale, osso="hips")

    blocco((0.070, 0.150, 0.155), qui(0, 0, -0.035), 0.022, "belt")
    blocco((0.016, 0.156, 0.052), qui(0.038, 0, 0.022), 0.006, "hatband")  # patta chiara
    blocco((0.030, 0.080, 0.085), qui(0.042, 0.022, -0.065), 0.012, "belt")
    # martello e chiave che spuntano: due segni netti sopra la borsa
    for dy, alto, materiale in ((-0.045, 0.125, "metal"), (0.030, 0.100, "hatband")):
        t = tubo_lungo([qui(0.006, dy, 0.02), qui(0.018, dy * 1.25, alto)], 0.012, lati=6)
        pezzo(F, t, "toolbelt", materiale, osso="hips")
    blocco((0.034, 0.080, 0.032), qui(0.019, -0.060, 0.132), 0.006, "metal")


def cuffie(F):
    """Cuffie grandi in testa: archetto grosso e due padiglioni che allargano la sagoma."""
    v = F.testa_alta.v
    occhi = F.z["occhi"]
    zona = v[(v[:, 2] > occhi - 0.055) & (v[:, 2] < occhi + 0.005) & (v[:, 1] > F.CT[1] - 0.015)]
    orecchio = zona[np.abs(zona[:, 0]) > np.abs(zona[:, 0]).max() - 0.008]
    mezzo = float(np.abs(orecchio[:, 0]).max())
    y, zz = float(orecchio[:, 1].mean()), occhi - 0.022
    cima = F.corpo.cima + 0.030
    arco = [(x * (mezzo + 0.032), y, zz + 0.030 + (cima - zz - 0.030) * s)
            for x, s in ((math.cos(a), math.sin(a) ** 0.75) for a in np.linspace(0, math.pi, 12))]
    nn = [(math.cos(a), 0, math.sin(a)) for a in np.linspace(0, math.pi, 12)]
    pezzo(F, tubo_lungo(arco, 0.020, lati=6, schiaccia=0.55, su=nn), "headphones", "zaino", osso="head")
    for s in (1, -1):
        def disco(x0, x1, ry, rz, materiale, lati=11):
            t = tubo_lungo([(s * x0, y, zz), (s * (x0 + x1) / 2, y, zz), (s * x1, y, zz)], 1.0, lati=lati, su=[(0, 0, 1)] * 3)
            # sezione unitaria: la si allunga in un ovale
            t.v[:, 1] = y + (t.v[:, 1] - y) * ry
            t.v[:, 2] = zz + (t.v[:, 2] - zz) * rz
            pezzo(F, orienta(t), "headphones", materiale, osso="head")

        disco(mezzo - 0.004, mezzo + 0.016, 0.046, 0.056, "zaino")
        disco(mezzo + 0.014, mezzo + 0.052, 0.054, 0.066, "hatband")
        disco(mezzo + 0.050, mezzo + 0.060, 0.028, 0.034, "zaino", 10)


def metro_al_collo(F, cam, sotto):
    """Metro a nastro giallo al collo, con i due capi che pendono davanti (uno più lungo)."""
    z = F.z
    al = sotto.bvh()

    def su(x, zz):
        q, _ = raggio_davanti(al, x, zz)
        return np.array(q) + (0, -0.014, 0)

    def fitto(guida):  # un punto ogni paio di centimetri: fra due ancore il nastro non affonda nel petto
        return [su(*np.array(a) + (np.array(b) - a) * t) for a, b in zip(guida, guida[1:])
                for t in np.linspace(0, 1, 5)[:-1]] + [su(*guida[-1])]

    def sopra(x, y):
        q = al.ray_cast(Vector((x, y, z["collo"] + 0.02)), Vector((0, 0, -1)), 0.4)[0]
        return np.array(q) + (0, 0, 0.014) if q is not None else np.array((x, y, z["spalle"] + 0.02))

    sinistra = fitto([(0.115, z["pancia"] - 0.055), (0.108, z["vita"] + 0.06), (0.098, z["petto"] - 0.02),
                      (0.090, z["petto"] + 0.07), (0.078, z["spalle"] - 0.040)])
    destra = fitto([(-0.078, z["spalle"] - 0.040), (-0.090, z["petto"] + 0.07), (-0.100, z["petto"] - 0.02),
                    (-0.108, z["petto"] - 0.090)])
    collo = F.corpo.J["neck"]
    giro_ = [sopra(0.070, F.cy - 0.015), np.array((0.066, collo[1] + 0.030, z["collo"] + 0.004)),
             np.array((0.0, collo[1] + 0.068, z["collo"] + 0.006)), np.array((-0.066, collo[1] + 0.030, z["collo"] + 0.004)),
             sopra(-0.070, F.cy - 0.015)]
    punti = sinistra + giro_ + destra
    nn = ([(0, -1.0, 0)] * len(sinistra) + [(0.4, 0, 1.0), (0.7, 0.5, 0.4), (0, 1.0, 0.3), (-0.7, 0.5, 0.4), (-0.4, 0, 1.0)]
          + [(0, -1.0, 0)] * len(destra))
    q, qn = fettuccia(F, punti, nn, 0.032, 0.14, "tape", "cord", cam)
    for i in range(1, len(q) - 1):  # le tacche scure
        d = qn[i] / np.linalg.norm(qn[i])
        if abs(d[1]) < 0.9 or d[1] > 0:
            continue
        c = q[i] + d * 0.0036
        t = M(c + np.array([(-0.004, 0, -0.0022), (0.015, 0, -0.0022), (0.015, 0, 0.0022), (-0.004, 0, 0.0022)]), None,
              [[0, 1, 2, 3]])
        pezzo(F, t, "tape", "button", pesi_da=cam)
    for estremo in (punti[0], punti[-1]):
        pezzo(F, scatola_tonda((0.036, 0.008, 0.024), estremo + np.array((0, -0.001, -0.008)), 0.002, 1), "tape", "metal", pesi_da=cam)


def ricci_a_nastro(ch, F, orlo):
    """Ricci un poco schiacciati, lunghi e corti, più un ciuffo sulla fronte: l'attaccatura resta irregolare."""

    def riccio(p, n, giu, lung, grosso, giri, verso, tono, alzo=0.012):
        t = giu - n * np.dot(giu, n)
        t /= np.linalg.norm(t) + 1e-9
        b = np.cross(n, t)
        q = np.linspace(0, 1, 7)
        a = q * math.pi * giri
        punti = (p + np.outer(lung * (0.62 * q + 0.22 * np.sin(a)), t)
                 + np.outer(verso * 0.011 * (1 - np.cos(a)) * q ** 0.6, b) + np.outer(alzo * np.sin(q * math.pi * 0.8), n))
        e = tubo_lungo(punti, grosso * np.array((0.55, 1.0, 1.0, 0.84, 0.60, 0.34, 0.03)), lati=5, schiaccia=0.84,
                       su=np.tile(n, (7, 1)))
        giro_ = np.abs((e.uv[:, 0] * 2) % 2 - 1)
        e.uv = np.stack([0.502 + 0.246 * giro_, 0.752 + 0.246 * e.uv[:, 1]], axis=1)
        e.col = tono * (0.74 + 0.34 * np.repeat(q, 5))
        ch.parti.append(e.osso("head"))

    rng = ch.rng
    for u in ch.radici(22, margine=0.02, filtro=orlo):
        p, n = ch.sul_cranio(u, 0.010)
        giu = np.array((rng.normal(0, 0.6), rng.normal(0, 0.6), -0.75))
        corto = 0.7 if u[1] < -0.45 else 1.0
        riccio(p, n, giu, rng.uniform(0.032, 0.058) * corto, rng.uniform(0.0085, 0.0118), rng.uniform(1.0, 1.7),
               1 if rng.random() < 0.5 else -1, rng.uniform(0.80, 1.06))
    # il ciuffo: esce dal risvolto e attraversa la fronte di lato
    for k, (fi, lung) in enumerate(((-0.46, 0.036), (-0.24, 0.050), (-0.04, 0.056), (0.17, 0.047), (0.40, 0.032))):
        z = 0.57
        q_ = math.sqrt(1 - z * z)
        u = np.array((math.sin(fi) * q_, -math.cos(fi) * q_, z))
        p, n = ch.sul_cranio(u, 0.014)
        giu = np.array((0.75 + 0.25 * rng.random(), -0.1, -0.55 - 0.1 * (k % 2)))
        riccio(p, n, giu, lung, 0.0100 - 0.0010 * (k % 2), 1.1 + 0.3 * (k % 2), 1 if k % 2 else -1,
               0.92 + 0.14 * (k % 2), alzo=0.009)


def berretto_a_maglia(F):
    """Cuffia di lana floscia con il risvolto grosso a coste."""

    def linea(u):
        return np.interp(u[..., 1], [-1, -0.4, 0.2, 1], [0.56, 0.50, 0.32, 0.16])

    m = F.testa_alta.copia()
    u = (m.v - F.CT) / F.RT
    m.taglia(linea(u) + 0.03 - u[:, 2])
    m.taglia(np.abs(m.v[:, 0]) - F.RT[0] * 1.02)
    m.gonfia(0.018)
    m.liscia(12, 0.6)
    m.fuori_da(F.albero_testa, 0.016)
    u = (m.v - F.CT) / F.RT
    su = np.clip((u[:, 2] - 0.45) / 0.55, 0, 1)
    m.v[:, 2] += 0.022 * su ** 1.5  # la cima abbonda e ricade indietro
    m.v[:, 1] += 0.030 * su ** 2
    m = decima(m, int(520 * max(DETTAGLIO, 0.45)), simmetria=True)
    F.metti("cap", m.osso("head"), "berretto", "varie")
    albero = m.bvh()
    n_ = 56
    profilo = ((-0.001, -0.012), (0.0075, -0.010), (0.0105, 0.004), (0.0085, 0.019), (-0.0015, 0.023))
    anello = []
    for i in range(n_):
        fi = 2 * math.pi * i / n_
        z = 0.4
        for _ in range(12):
            q = math.sqrt(1 - z * z)
            u_ = np.array((math.sin(fi) * q, -math.cos(fi) * q, z))
            z = 0.5 * z + 0.5 * (float(linea(u_)) + 0.10)
        d = u_ * F.RT
        d /= np.linalg.norm(d)
        colpo = albero.ray_cast(Vector(F.CT), Vector(d), 1.0)
        p = np.array(colpo[0]) if colpo[0] is not None else F.CT + u_ * F.RT + d * 0.018
        anello.append((p, d))
    v, f = [], []
    for i, (p, d) in enumerate(anello):
        avanti = anello[(i + 1) % n_][0] - anello[i - 1][0]
        su_ = np.cross(d, avanti / np.linalg.norm(avanti))
        su_ *= 1 if su_[2] > 0 else -1
        costa = 0.0019 if i % 2 else 0.0
        for k, (fuori, alto) in enumerate(profilo):
            v.append(p + d * (fuori + (costa if 0 < k < 4 else 0)) + su_ * alto)
    k_ = len(profilo)
    for i in range(n_):
        j = (i + 1) % n_
        for k in range(k_ - 1):
            f.append([i * k_ + k, j * k_ + k, j * k_ + k + 1, i * k_ + k + 1])
    fascia = M(np.array(v), None, f)
    fuori = fascia.v - F.CT
    if (fascia.normali() * fuori).sum(1).mean() < 0:
        fascia.f = [q[::-1] for q in fascia.f]
    F.metti("cap", fascia.osso("head"), "berretto", "varie")


def berretto(F):
    if F.c.get("definito"):
        return berretto_a_maglia(F)
    occhi = F.corpo.occhi["l"][0][2]

    def linea(u):
        return np.interp(u[..., 1], [-1, -0.4, 0.2, 1], [0.50, 0.46, 0.30, 0.16])

    m = F.testa_alta.copia()
    u = (m.v - F.CT) / F.RT
    m.taglia(linea(u) - u[:, 2])
    m.taglia(np.abs(m.v[:, 0]) - F.RT[0] * 1.02)
    m.gonfia(0.017)
    m.liscia(8, 0.6)
    m.fuori_da(F.albero_testa, 0.015)
    u = (m.v - F.CT) / F.RT
    m.v[:, 2] += 0.014 * np.clip(u[:, 2] - 0.3, 0, 1)
    m = decima(m, int(420 * max(DETTAGLIO, 0.45)), simmetria=True)
    orlo_ = m.copia()
    m.orlo(0.006)
    F.metti("cap", m.osso("head"), "berretto", "varie")
    t = bordino(orlo_, lambda v: True, 0.0055, 0.002)
    F.metti("cap", t.osso("head"), "berretto", "varie")
    albero = orlo_.bvh()
    p0, _ = raggio_davanti(albero, 0, F.CT[2] + F.RT[2] * 0.56)
    nu, nv = 10, 3
    v, f = [], []
    for j in range(nv + 1):
        q = j / nv
        for i in range(nu + 1):
            s = i / nu * 2 - 1
            x = s * F.RT[0] * 0.80 * (1 - 0.30 * q * s * s)
            p, _ = raggio_davanti(albero, x, p0.z)
            y = (p.y if p is not None else p0.y + 0.03) - 0.072 * q * math.sqrt(max(0.05, 1 - s * s * 0.85)) + 0.004 * (1 - q)
            v.append((x, y, p0.z + 0.002 - 0.012 * q - 0.012 * s * s))
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            f.append([a, a + nu + 1, a + nu + 2, a + 1])
    vis = M(np.array(v), None, f)
    n = vis.normali()
    if n[:, 2].mean() < 0:
        vis.f = [q[::-1] for q in vis.f]
    vis.orlo(0.006)
    sotto = vis.copia()
    sotto.v = sotto.v - (0, 0, 0.0062)
    sotto.f = [q[::-1] for q in sotto.f[: nu * nv]]
    sotto.compatta()
    F.metti("cap", vis.osso("head"), "berretto", "varie")
    F.metti("cap", sotto.osso("head"), "berretto", "varie")
    cima = m.v[np.argmax(m.v[:, 2] - 2 * np.hypot(m.v[:, 0], m.v[:, 1] - F.CT[1]) ** 2)]
    cima = np.array((0, F.CT[1], cima[2]))
    F.metti("cap", ellissoide(cima, (0.014, 0.014, 0.008), 8, 6).osso("head"), "berretto", "varie")


# ---------------------------------------------------------------- chi veste cosa
def sciarpa(F, cam):
    """Sciarpa grossa: due giri attorno al collo e due capi a righe, uno davanti e uno sulla schiena."""
    ny, zc = F.corpo.J["neck"][1], F.z["collo"]
    al, kd = cam.bvh(), albero_punti(cam.v)
    for rx, ry, quota, cala, raggio, fase in ((0.092, 0.086, zc - 0.022, 0.028, 0.043, 0.0),
                                              (0.068, 0.068, zc + 0.028, 0.026, 0.030, 2.1)):
        angoli = np.linspace(0, 2 * math.pi, 18, endpoint=False)
        giro_ = [(rx * math.sin(a), ny - ry * math.cos(a), quota - cala * max(0.0, math.cos(a)) + 0.007 * math.sin(3 * a + fase))
                 for a in angoli]
        t = tubo_lungo(giro_, raggio * (1 + 0.13 * np.sin(2 * angoli + fase)), lati=7, chiuso=True)
        t.uv = None
        t.w = F.corpo.pesi_in(t.v)
        t.w[:, IO["chest"]] += t.w[:, IO["head"]]
        t.w[:, IO["head"]] = 0
        F.metti("hoodie", t, "sciarpa", "abiti")
    for x0, x1, z_fine, dietro in ((0.044, 0.078, zc - 0.300, False), (-0.040, -0.058, zc - 0.235, True)):
        punti, normali = [(x0, ny + (0.105 if dietro else -0.108), zc - 0.035)], []
        for k in range(1, 6):
            x, q = x0 + (x1 - x0) * k / 5, zc - 0.035 + (z_fine - zc + 0.035) * k / 5
            colpo = al.ray_cast(Vector((x, 1.0 if dietro else -1.0, q)), Vector((0, -1 if dietro else 1, 0)), 2.0)[0]
            y = colpo.y + (0.018 if dietro else -0.018)
            if k == 1:  # il primo tratto esce ancora dal giro del collo
                y = (max if dietro else min)(y, punti[0][1])
            punti.append((x, y, q))
        p = np.array(punti)
        passi = np.linspace(0, 1, len(p))
        for da, a, mat in ((0, 0.62, "sciarpa"), (0.62, 0.74, "sciarpa_riga"), (0.74, 0.81, "sciarpa"),
                           (0.81, 0.93, "sciarpa_riga"), (0.93, 1.0, "sciarpa")):
            s_ = np.r_[da, passi[(passi > da + 0.02) & (passi < a - 0.02)], a]
            tratto = np.stack([np.interp(s_, passi, p[:, i]) for i in range(3)], axis=1)
            t = tubo_lungo(tratto, np.interp(s_, [0, 1], [0.038, 0.054]), lati=6, schiaccia=0.28,
                           su=np.tile((0, 1.0 if dietro else -1.0, 0), (len(s_), 1)))
            t.uv = None
            t.w = trasferisci(kd, cam.w, t.v, 4)
            F.metti("hoodie", t, mat, "abiti")
        fine, prima_ = p[-1], p[-2]
        giu = (fine - prima_) / np.linalg.norm(fine - prima_)
        for dx in (-0.040, -0.013, 0.013, 0.040):  # frange
            t = tubo_lungo([fine + (dx, 0, 0.004), fine + (dx * 1.1, 0, 0) + giu * 0.042], [0.0075, 0.0045], lati=3)
            t.uv = None
            t.w = trasferisci(kd, cam.w, t.v, 4)
            F.metti("hoodie", t, "sciarpa", "abiti")


def occhiali_sulla_testa(F):
    """Occhiali spinti in cima alla testa, sopra i capelli: le lenti guardano in alto."""
    ch = Chioma(F, 1)
    parti, ponti = [], []
    for s in (1, -1):
        u = np.array((s * 0.36, -0.66, 0.68))
        c, n = ch.sul_cranio(u / np.linalg.norm(u), 0.024)
        e1 = np.cross((0, 0, 1.0), n)
        e1 /= np.linalg.norm(e1) + 1e-9
        e1 *= np.sign(e1[0]) * s  # verso la tempia
        e2 = np.cross(n, e1)
        e2 *= np.sign(e2[2]) or 1.0
        giro_ = [c + e1 * 0.029 * math.copysign(abs(math.cos(a)) ** 0.8, math.cos(a))
                 + e2 * 0.020 * math.copysign(abs(math.sin(a)) ** 0.8, math.sin(a)) + n * 0.002
                 for a in np.linspace(0, 2 * math.pi, 14, endpoint=False)]
        lente = M(np.array([c + n * 0.004] + giro_), None, [[0, 1 + i, 1 + (i + 1) % 14] for i in range(14)])
        if lente.normali()[0] @ n < 0:
            lente.f = [f[::-1] for f in lente.f]
        tempia = [c + e1 * 0.028]
        for q, stacco in (((s * 0.86, -0.30, 0.42), 0.020), ((s * 0.98, 0.12, 0.16), 0.012), ((s * 0.88, 0.40, -0.06), 0.006)):
            q = np.array(q)
            tempia.append(ch.sul_cranio(q / np.linalg.norm(q), stacco)[0])
        parti += [(tubo_lungo(giro_, 0.0042, lati=5, chiuso=True), "montatura"), (lente, "vetro"),
                  (tubo_lungo(tempia, 0.0034, lati=4), "montatura")]
        ponti.append(c - e1 * 0.028 + n * 0.002)
    parti.append((tubo_lungo([ponti[0], (ponti[0] + ponti[1]) / 2 + (0, -0.004, 0.007), ponti[1]], 0.0034, lati=4),
                  "montatura"))
    for m, materiale in parti:
        m.uv = None
        F.metti("glasses", m.osso("head"), materiale, "varie")


def lente_orologiaio(F):
    """Lente da orologiaio alzata sulla fronte: fascia attorno alla testa e cilindro con la ghiera."""
    zf = F.corpo.occhi["l"][0][2] + 0.060
    al = F.albero_testa
    giro_, fuori_ = [], []
    for a in np.linspace(0, 2 * math.pi, 22, endpoint=False):
        d = np.array((math.sin(a), -math.cos(a), 0.0))
        zz = zf - 0.022 * max(0.0, -math.cos(a)) ** 1.0  # dietro scende verso la nuca
        o = np.array((0, F.CT[1], zz))
        colpo = al.ray_cast(Vector(o + d * 0.3), Vector(-d), 0.3)[0]
        q = np.array(colpo) if colpo is not None else o + d * 0.085
        stacco = 0.006 if math.cos(a) > 0.6 else 0.019
        giro_.append(q + d * stacco), fuori_.append(d)
    fascia = tubo_lungo(giro_, 0.0070, lati=5, schiaccia=0.35, su=fuori_, chiuso=True)
    pezzo(F, fascia, "glasses", "belt", osso="head")
    p, _ = raggio_davanti(al, -0.031, zf)
    base = np.array((-0.031, p.y - 0.008, zf + 0.002))
    asse = np.array((-0.06, -0.62, 0.78))
    asse /= np.linalg.norm(asse)
    c0 = base + np.array((0, -0.006, 0.008))

    def lungo(t):
        return c0 + asse * t

    for da, a, r0, r1, materiale in ((0.0, 0.026, 0.0135, 0.0150, "montatura"), (0.024, 0.032, 0.0178, 0.0178, "ottone"),
                                     (-0.005, 0.002, 0.0150, 0.0150, "ottone")):
        pezzo(F, tubo_lungo([lungo(da), lungo((da + a) / 2), lungo(a)], [r0, (r0 + r1) / 2, r1], lati=10),
              "glasses", materiale, osso="head")
    e1 = np.cross(asse, (0, 0, 1.0))
    e1 /= np.linalg.norm(e1)
    e2 = np.cross(e1, asse)
    disco = M(np.array([lungo(0.0348)] + [lungo(0.0332) + (e1 * math.cos(a) + e2 * math.sin(a)) * 0.0135
                                          for a in np.linspace(0, 2 * math.pi, 10, endpoint=False)]),
              None, [[0, 1 + i, 1 + (i + 1) % 10] for i in range(10)])
    if disco.normali()[0] @ asse < 0:
        disco.f = [f[::-1] for f in disco.f]
    pezzo(F, disco, "glasses", "vetro", osso="head")
    pezzo(F, tubo_lungo([base + (0, 0.004, -0.004), c0 + (0, 0.002, -0.003), lungo(0.008) + (0, 0, -0.013)],
                        0.0036, lati=4), "glasses", "metal", osso="head")


def mazzo_chiavi(F, centro, pesi):
    """Anello grosso con le chiavi, appeso di fianco: le fa la ferramenta."""
    x, y, z = centro

    def metti_(m, materiale="metal"):
        m.uv = None
        m.w = pesi(m.v)
        F.metti("apron", m, materiale, "varie")

    metti_(tubo_lungo([(x + 0.026 * math.cos(a), y, z + 0.026 * math.sin(a))
                       for a in np.linspace(0, 2 * math.pi, 12, endpoint=False)], 0.0042, lati=5, chiuso=True))
    for i, (dx, lungo, materiale) in enumerate(((-0.022, 0.062, "metal"), (-0.002, 0.078, "ottone"), (0.018, 0.056, "metal"),
                                                 (0.030, 0.070, "ottone"))):
        testa_ = np.array((x + dx, y - 0.003 * (i % 2), z - 0.030))
        metti_(ellissoide(testa_, (0.0115, 0.0040, 0.0130), 8, 4), materiale)
        punta = testa_ + (dx * 0.5, 0, -lungo)
        metti_(tubo_lungo([testa_, punta], [0.0046, 0.0040], lati=5), materiale)
        metti_(scatola_tonda((0.012, 0.005, 0.014), punta + (0.007, 0, 0.012), 0.0015, 1), materiale)


def vesti(F):
    c, z, J = F.c, F.z, F.corpo.J
    abito = c["abito"]
    xs, xg, xp = F.x_spalla, F.x_gomito, F.x_polso
    T = lambda n: int(n * DETTAGLIO * MISURA)
    corta = xs + (xg - xs) * 0.60
    lunga = xp - 0.014
    spalle = z["spalle"]

    if abito == "avatar":  # felpa che cade larga, risvolti chiari, zaino pieno
        orlo = z["anca"] - 0.005
        manica = xg + 0.060
        m = capo_alto(F, 0.023, orlo, manica, scollo(F.corpo, 0.022, 0.016, 0.082), T(1000),
                      raggio_manica=(0.066, 0.062, 0.050), fondo_largo=-0.030, pieghe_amp=1.8, drappeggio=0.55,
                      spalla=(0.015, 0.13))
        collo_ = bordino(m, bordo_collo(F), 0.013, 0.003, lati=4, massimo=22)
        cam = rifinisci(F, "shirt", m, "shirt", spessore=0.007)
        for s in (1, -1):
            striscia(F, cam, "shirt", "rovescio_maglia", al_polso(cam, s, 0.056), 0.003)
        F.metti("shirt", collo_, "rovescio_maglia", "abiti")
        p = pantaloni(F, 0.008, T(850), tieni_sotto=orlo + 0.045, raggi=(0.092, 0.070, 0.060))
        dentro(p, cam, orlo - 0.016, 0.012)
        striscia(F, cam, "shirt", "shirt", in_fondo(cam, 0.050))
        rifinisci(F, "trousers", p, "trousers", spessore=0.008)
        striscia(F, p, "trousers", "rovescio_jeans", in_fondo(p, 0.110), 0.003)
        mani(F, T(440), manica)
        scarpe(F, "sneaker")
        zaino(F, cam)
    elif abito == "nives":
        orlo = z["anca"] + 0.04
        manica = xg - 0.015
        m = capo_alto(F, 0.012, orlo, manica, scollo(F.corpo, 0.040, 0.014, 0.078, v_punta=0.035), T(1600),
                      drappeggio=0.35, raggio_manica=(0.054, 0.047, 0.042), fondo_largo=0.05)
        cam = rifinisci(F, "shirt", m, "shirt", [(bordo_collo(F), 0.008, 0.002), (bordo_polso(F, 1), 0.013, 0.003),
                                                (bordo_polso(F, -1), 0.013, 0.003)])
        p = pantaloni(F, 0.010, T(1100), tieni_sotto=orlo + 0.07, raggi=(0.092, 0.070, 0.064))
        g_calzoni = rifinisci(F, "trousers", p, "trousers", spessore=0.008)
        coperti(g_calzoni, cam, orlo - 0.015, lambda v: v[:, 2] < orlo + 0.12, 0.010)
        mani(F, T(600), manica)
        scarpe(F, "stivale")
        sotto, _ = unite([cam, p])
        # grembiule: gonna, pettorina, tasca e lacci
        # sotto i fianchi il grembiule va con le cosce, se no i calzoni lo bucano a ogni passo
        def osso(v):
            w = F.corpo.pesi_in(v)
            t = gradino(z["anca"] + 0.04 - v[:, 2], 0, 0.12)
            sl = gradino(v[:, 0], -0.085, 0.085)
            nuovo = np.zeros_like(w)
            nuovo[:, IO["upperleg.l"]] = t * sl
            nuovo[:, IO["upperleg.r"]] = t * (1 - sl)
            nuovo[:, IO["hips"]] = 1 - t
            return np.where((v[:, 2] < z["anca"] + 0.04)[:, None], nuovo, w)
        vita = z["pancia"] + 0.035
        larghezza = 0.150
        fondo = z["ginocchio"] - 0.004  # al ginocchio (più giù il passo lo buca) e si allarga: la sagoma a campana
        gonna = toppa_su(F, sotto, [(-0.215, fondo), (0.215, fondo), (larghezza * 0.92, vita), (-larghezza * 0.92, vita)],
                         9, 11, lambda u, v: 0.094 - 0.076 * v + 0.007 * (1 + math.cos((u - 0.5) * 38)) * (1 - v), "apron", "apron",
                         pesi=osso)
        # i lati del telo girano attorno alle cosce, invece di sporgere piatti come un cartello
        avvolge = 0.75 * np.clip(np.abs(gonna.v[:, 0]) - 0.095, 0, None)
        gonna.v[:, 1] = np.minimum(gonna.v[:, 1] + avvolge, np.maximum(gonna.v[:, 1], F.cy - 0.045))
        gonna.w = osso(gonna.v)
        toppa_su(F, gonna, [(-0.108, z["anca"] - 0.185), (0.108, z["anca"] - 0.185), (0.102, z["anca"] - 0.080),
                            (-0.102, z["anca"] - 0.080)], 6, 3, 0.010, "tasca", "apron", pesi=osso)
        toppa_su(F, gonna, [(-0.212, fondo + 0.022), (0.212, fondo + 0.022), (0.206, fondo + 0.060), (-0.206, fondo + 0.060)],
                 9, 1, 0.009, "tasca", "apron", pesi=osso)
        petto = toppa_su(F, cam, [(-0.11, vita - 0.005), (0.11, vita - 0.005), (0.078, z["petto"] + 0.055),
                                  (-0.078, z["petto"] + 0.055)], 7, 7, 0.016, "apron", "apron")
        coperti(g_calzoni, gonna, z["anca"] - 0.05, lambda v: (v[:, 1] < F.cy) & (np.abs(v[:, 0]) < 0.14), 0.007)
        al = cam.bvh()
        for s in (1, -1):
            guida = [(s * 0.070, -0.2, z["petto"] + 0.05)]
            p1, _ = raggio_davanti(al, s * 0.068, spalle - 0.06)
            guida = [tuple(p1) if p1 is not None else guida[0]]
            for x, y in ((0.066, F.cy - 0.035), (0.060, F.cy + 0.015), (0.035, F.cy + 0.055)):
                q = al.ray_cast(Vector((s * x, y, 2.5)), Vector((0, 0, -1)), 2)[0]
                if q is not None:
                    guida.append(tuple(q))
            pts, nn = su_superficie(al, guida, 0.012)
            a, _ = raggio_davanti(petto.bvh(), s * 0.070, z["petto"] + 0.050)
            if a is not None:
                pts, nn = [np.array(a) + (0, -0.002, 0)] + pts, [np.array((0, -1.0, 0))] + nn
            nastro(F, pts, nn, 0.024, cam, "apron", "apron", 0.3, aderisci=(al, 0.013))
        cinta = anello_attorno(sotto.bvh(), F.cy, vita, 0.012)
        t = tubo_lungo(cinta, 0.012, lati=6, schiaccia=0.3, su=[(q[0], q[1] - F.cy, 0) for q in cinta], chiuso=True)
        t.uv = None
        t.w = F.corpo.pesi_in(t.v)
        F.metti("apron", t, "apron", "abiti")
        teli = (gonna.bvh(), sotto.bvh())

        def davanti(x):  # la quota più sporgente del telo dove l'arnese pende
            quote = [q.y for al_ in teli for zz in (vita - 0.02, vita - 0.09, vita - 0.17)
                     for q in [raggio_davanti(al_, x, zz)[0]] if q is not None]
            return min(quote) - 0.015

        y = davanti(0.118)
        guanto(F, (0.104, y + 0.004, vita + 0.004), -1, osso)
        guanto(F, (0.138, y - 0.012, vita - 0.014), 1, osso)
        cesoie(F, (-0.122, davanti(-0.122), vita + 0.012), osso)
        cappello_paglia(F)
    elif abito == "lina":  # piccola in un maglione grande, sciarpa grossa, jeans stretti
        orlo = z["anca"] + 0.010
        fondo_z = z["anca"] - 0.100
        manica = xp + 0.006
        m = capo_alto(F, 0.032, orlo, manica, scollo(F.corpo, 0.030, 0.014, 0.084), T(1350), drappeggio=0.25,
                      raggio_manica=(0.068, 0.069, 0.052), pieghe_amp=1.8, spalla=(0.012, 0.13))
        estendi_in_basso(F, m, fondo_z, 3, 0.036, svasa=0.0)
        cam = rifinisci(F, "shirt", m, "shirt", spessore=0.008)
        for s in (1, -1):
            striscia(F, cam, "shirt", "rovescio_maglia", al_polso(cam, s, 0.060), 0.004)
        p = pantaloni(F, 0.005, T(900), tieni_sotto=orlo, raggi=(0.076, 0.056, 0.050))
        dentro(p, cam, fondo_z - 0.010, 0.022)
        striscia(F, cam, "shirt", "rovescio_maglia", in_fondo(cam, 0.068), 0.004)
        rifinisci(F, "trousers", p, "trousers", spessore=0.008)
        mani(F, T(440), manica)
        scarpe(F, "sneaker")
        sciarpa(F, cam)
        occhiali(F)
    elif abito == "teo":  # camicia a quadri grandi aperta e svolazzante sulla maglietta, metro al collo
        orlo = z["anca"] - 0.005
        falda = z["anca"] - 0.135
        manica = xg + 0.030
        p = pantaloni(F, 0.010, T(850), vita_z=z["pancia"] + 0.03, raggi=(0.093, 0.068, 0.056))
        # da seduto i pollici poggiano sopra le cosce: lì la stoffa sta un dito più in fuori, se no spuntano
        p.v[:, 1] -= 0.020 * bande(p.v[:, 2], z["ginocchio"] + 0.23, 0.19) * (p.v[:, 1] < F.cy)
        rifinisci(F, "trousers", p, "trousers", spessore=0.008)
        togli = lambda v: np.minimum.reduce([v[:, 2] - (z["pancia"] - 0.02), spalle - 0.05 - v[:, 2],
                                             np.maximum(v[:, 1] - F.cy, np.abs(v[:, 0]) - 0.105)])
        m = capo_alto(F, 0.006, z["pancia"] - 0.035, 0.095, scollo(F.corpo, 0.022, 0.014, 0.080), T(450), drappeggio=0.6,
                      togli=togli)
        rifinisci(F, "coat", m, "coat", [(bordo_collo(F), 0.007, 0.002)])
        ap = lambda v: np.minimum(F.cy - v[:, 1],
                                  np.interp(v[:, 2], [falda, z["anca"], z["pancia"], z["petto"], spalle, spalle + 0.1],
                                            [0.135, 0.100, 0.062, 0.052, 0.078, 0.086]) - np.abs(v[:, 0]))
        m = capo_alto(F, 0.017, orlo, manica, scollo(F.corpo, 0.032, 0.022, 0.090), T(1500), drappeggio=0.4,
                      raggio_manica=(0.054, 0.046, 0.040))
        estendi_in_basso(F, m, falda, 4, 0.030, 0.40)
        # i lembi si aprono a campana e volano un poco indietro: la sagoma finisce larga, non a tubo
        t = gradino(z["pancia"] + 0.03 - m.v[:, 2], 0.0, z["pancia"] + 0.03 - falda) * (np.abs(m.v[:, 0]) < xs - 0.02)
        m.v[:, 0] *= 1 + 0.30 * t
        m.v[:, 1] += 0.055 * t * gradino(m.v[:, 1] - F.cy, -0.07, 0.06)
        m = infittisci(m, lambda v: (v[:, 1] < F.cy) & (np.abs(v[:, 0]) < 0.17) & (v[:, 2] < spalle), 0.030)
        m.taglia(ap)
        m = decima(m, T(1520), saldatura=0.002)
        cam = rifinisci(F, "shirt", m, "shirt", [(bordo_fondo(F), 0.008, 0.001)], spessore=0.007)
        coperti(p, cam, falda, lambda v: (v[:, 2] < orlo + 0.16) & ((np.abs(v[:, 0]) > 0.10) | (v[:, 1] > F.cy)), 0.012)
        falde = [cam]
        for s in (1, -1):  # colletto largo
            angoli = [(s * 0.052, spalle - 0.062), (s * 0.132, spalle - 0.026), (s * 0.096, spalle + 0.034),
                      (s * 0.058, spalle + 0.024)]
            if s < 0:
                angoli = [angoli[1], angoli[0], angoli[3], angoli[2]]
            falde.append(toppa_su(F, cam, angoli, 3, 3, 0.012, "shirt", "shirt", spessore=0.005))
        for s in (1, -1):  # maniche rimboccate: il rovescio, a quadri più chiari
            striscia(F, cam, "shirt", "rovescio_maglia", al_polso(cam, s, 0.052), 0.005)
        mani(F, T(560), manica)
        scarpe(F, "sneaker")
        metro_al_collo(F, cam, unite(falde)[0])
        F.orlo = falda
    elif abito == "tullio":
        def pancia(v):  # un po' di pancia da nonno: tende la camicia e il panciotto
            g = (np.exp(-((v[:, 2] - z["pancia"] - 0.02) / 0.095) ** 2) * np.clip(1 - (v[:, 0] / 0.19) ** 2, 0, 1)
                 * np.clip((F.cy + 0.02 - v[:, 1]) / 0.08, 0, 1))
            v = v.copy()
            v[:, 1] -= 0.042 * g
            return v

        F.liscio_v = pancia(F.liscio_v)
        p = pantaloni(F, 0.012, T(1150), vita_z=z["pancia"] + 0.045, raggi=(0.108, 0.087, 0.079))
        p.v = pancia(p.v)
        rifinisci(F, "trousers", p, "trousers", spessore=0.008)
        # niente cintura: la coprirebbe il panciotto, e da sotto ne bucava l'orlo
        bottone_z = z["petto"] - 0.02

        def gap(zz):
            return np.interp(zz, [z["pancia"], bottone_z, spalle, spalle + 0.1], [0.004, 0.006, 0.078, 0.085])

        davanti_ap = lambda v: np.minimum(F.cy - v[:, 1], gap(v[:, 2]) - np.abs(v[:, 0]))
        orlo_g = z["pancia"] - 0.005
        togli = lambda v: np.minimum.reduce([xs - np.where(v[:, 2] < spalle - 0.12, 0.060, 0.095) - np.abs(v[:, 0]), v[:, 2] - (orlo_g + 0.035), spalle - 0.085 - v[:, 2],
                                             np.maximum(v[:, 1] - F.cy, np.abs(v[:, 0]) - gap(v[:, 2]) - 0.03)])
        # la camicia finisce dentro il panciotto: più giù spuntava a chiazze dai pantaloni
        m = capo_alto(F, 0.009, z["pancia"] + 0.040, lunga, scollo(F.corpo, 0.018, 0.022, 0.074), T(1500),
                      drappeggio=0.6, raggio_manica=(0.064, 0.060, 0.046), togli=togli)
        elastico = xg - 0.085
        braccio = np.nonzero(np.abs(m.v[:, 0]) > xs + 0.02)[0]
        for i in braccio:  # manica larga, stretta dall'elastico e al polso
            lato, x = np.sign(m.v[i, 0]), abs(m.v[i, 0])
            asse = asse_braccio(F, x, lato)
            gonfia = np.interp(x, [xs + 0.02, elastico - 0.055, elastico, elastico + 0.055, xp - 0.07, xp - 0.02],
                               [1.0, 1.14, 0.76, 1.22, 1.10, 0.86])
            m.v[i] = asse + (m.v[i] - asse) * gonfia
        cam = rifinisci(F, "shirt", m, "shirt", [(bordo_polso(F, 1), 0.007, 0.002), (bordo_polso(F, -1), 0.007, 0.002),
                                                (bordo_collo(F), 0.006, 0.001)])
        for s in (1, -1):
            striscia(F, cam, "shirt", "belt", sul_braccio(cam, s, elastico - 0.018, elastico + 0.018))
            striscia(F, cam, "shirt", "vest", sul_braccio(cam, s, xp - 0.062, xp - 0.016))
        # colletto a due punte
        for s in (1, -1):
            angoli = [(s * 0.030, z["collo"] - 0.060), (s * 0.072, z["collo"] - 0.036), (s * 0.052, z["collo"] - 0.004),
                      (s * 0.006, z["collo"] - 0.018)]
            if s < 0:
                angoli = [angoli[1], angoli[0], angoli[3], angoli[2]]
            toppa_su(F, cam, angoli, 3, 3, 0.012, "shirt", "shirt")
        # lo scalfo si apre solo in alto: tagliato fino in vita lasciava due buchi sui fianchi
        scalfo = lambda v: np.minimum(np.abs(v[:, 0]) - (xs - 0.050), v[:, 2] - (z["petto"] - 0.02))
        v_ = capo_alto(F, 0.019, orlo_g, xs + 0.02, scollo(F.corpo, 0.05, 0.02, 0.085), T(800), drappeggio=0.7,
                       apertura=davanti_ap, togli=scalfo, pieghe_amp=0.4, liscio=16)
        g = rifinisci(F, "vest", v_, "vest", spessore=0.009)
        # sotto il panciotto la camicia resta dentro (niente lembi che spuntano sotto l'ascella)
        sotto_g = cam.v.copy()
        dentro(cam, g, orlo_g, 0.007)
        lontane = ((np.abs(sotto_g[:, 0]) > xs - 0.060) & (sotto_g[:, 2] > z["petto"] - 0.02)) | (sotto_g[:, 2] > spalle - 0.070)
        cam.v[lontane] = sotto_g[lontane]
        dentro(p, g, orlo_g - 0.015, 0.012)  # anche la vita dei pantaloni resta sotto
        bottoni_su(F, g, "vest", "button", 0.020, np.linspace(orlo_g + 0.06, bottone_z - 0.012, 4), 0.0095)
        for s in (1, -1):
            a, b = sorted((s * 0.055, s * 0.120))
            toppa_su(F, g, [(a, z["pancia"] + 0.060), (b, z["pancia"] + 0.060), (b, z["pancia"] + 0.076),
                            (a, z["pancia"] + 0.076)], 3, 1, 0.006, "vest", "vest")
        # catenella dell'orologio, da un bottone al taschino
        al = g.bvh()
        catena = []
        for t_ in np.linspace(0, 1, 9):
            q, _ = raggio_davanti(al, 0.020 + 0.072 * t_, z["pancia"] + 0.112 - 0.040 * t_ - 0.028 * math.sin(math.pi * t_))
            if q is not None:
                catena.append(np.array(q) + (0, -0.006, 0))
        t = tubo_lungo(catena, 0.0034, lati=4)
        t.uv = None
        t.w = trasferisci(albero_punti(g.v), g.w, t.v, 3)
        F.metti("vest", t, "button", "varie")
        mani(F, T(620), lunga)
        scarpe(F, "scarpa")
        occhiali_alti(F)
    elif abito == "miro":
        orlo = z["anca"] - 0.050
        F.manica = manica = xg + 0.075
        # felpa che cade larga sui fianchi, maniche arrotolate sopra il polso
        m = capo_alto(F, 0.032, orlo, manica, scollo(F.corpo, 0.020, 0.022, 0.085), T(1080), drappeggio=0.45,
                      raggio_manica=(0.076, 0.070, 0.058), fondo_largo=0.130, pieghe_amp=1.9, spalla=(0.0, 0.10))
        pieghe(m, [
            (lambda v: bande(np.abs(v[:, 0]), xg - 0.005, 0.060),
             lambda v: np.abs(v[:, 0]) * 150 + np.arctan2(v[:, 2] - F.z_braccio, v[:, 1]) * 1.3, 0.0065),
            (lambda v: bande(v[:, 2], orlo + 0.085, 0.055) * (np.abs(v[:, 0]) < xs),
             lambda v: v[:, 2] * 110 + np.arctan2(v[:, 0], v[:, 1] - F.cy) * 2.5, 0.0060),
        ])
        cam = rifinisci(F, "shirt", m, "shirt", [(bordo_collo(F), 0.012, 0.004), (bordo_fondo(F), 0.014, 0.0)])
        for s in (1, -1):
            striscia(F, cam, "shirt", "rovescio_maglia", al_polso(cam, s, 0.062), 0.004)
        # jeans comodi che si raccolgono sopra le scarpe
        giu = z["caviglia"] - 0.028
        p = pantaloni(F, 0.012, T(780), tieni_sotto=orlo + 0.075, raggi=(0.088, 0.072, 0.066), orlo_z=giu)
        pieghe(p, [(lambda v: bande(v[:, 2], giu + 0.075, 0.075),
                    lambda v: v[:, 2] * 135 + np.abs(v[:, 0]) * 40 + 1.5 * rumore(v, 13), 0.0085)])
        F.orlo_calzoni = giu
        g_calzoni = rifinisci(F, "trousers", p, "trousers", spessore=0.008)
        striscia(F, g_calzoni, "trousers", "rovescio_jeans", in_fondo(g_calzoni, 0.085), 0.004)
        coperti(g_calzoni, cam, orlo - 0.015, lambda v: v[:, 2] < orlo + 0.2, 0.012)
        gx = abs(F.corpo.J["l-knee"][0])
        toppa_su(F, g_calzoni, [(gx - 0.050, z["ginocchio"] - 0.075), (gx + 0.045, z["ginocchio"] - 0.068),
                                (gx + 0.043, z["ginocchio"] + 0.045), (gx - 0.046, z["ginocchio"] + 0.038)],
                 4, 4, 0.008, "trousers", "rotolo", spessore=0.005)
        # cappuccio abbassato sulla schiena, tasca a marsupio e cordini
        zc = z["collo"]

        cappuccio_giu(F, cam, zc, largo=0.178, alto=0.262)
        al = cam.bvh()
        arco = []
        for a in np.linspace(-0.25, math.pi + 0.25, 15):
            x, y = 0.082 * math.cos(a), F.cy + 0.016 + 0.070 * math.sin(a)
            q = al.ray_cast(Vector((x, y, 2.5)), Vector((0, 0, -1)), 2)[0]
            q = np.array(q) if q is not None else np.array((x, y, zc))
            q[2] = min(q[2], zc + 0.02) + 0.014 + 0.026 * max(0.0, math.sin(a))  # pieno dietro il collo
            arco.append(q)
        arco = np.array(arco)
        for _ in range(6):  # il bordo è stoffa tesa: senza gradini né punte ai lati
            arco[1:-1] = (arco[:-2] + 2 * arco[1:-1] + arco[2:]) / 4
        arco[[0, -1], 2] -= 0.012  # le due estremità si infilano nella stoffa: niente punte
        raggi = 0.003 + 0.040 * np.sin(np.linspace(0, math.pi, 15)) ** 0.8
        cucitura = []
        for q, r in zip(arco, raggi):
            fuori = np.array((q[0], q[1] - F.cy - 0.016, 0.0))
            fuori /= np.linalg.norm(fuori) + 1e-9
            cucitura.append(q + (fuori * 0.80 + np.array((0, 0, 0.52))) * r)
        for t in (tubo_lungo(arco, raggi, lati=8 if DETTAGLIO >= 0.8 else 5, schiaccia=0.78),
                  tubo_lungo(cucitura, 0.0022, lati=4)):
            t.uv = None
            t.w = F.corpo.pesi_in(t.v)
            t.w[:, IO["chest"]] += t.w[:, IO["head"]]
            t.w[:, IO["head"]] = 0
            F.metti("hoodie", t, "shirt", "abiti")
        toppa_su(F, cam, [(-0.125, orlo + 0.035), (0.125, orlo + 0.035), (0.078, orlo + 0.165), (-0.078, orlo + 0.165)],
                 7, 5, 0.012, "hoodie", "shirt", spessore=0.009)
        al = cam.bvh()
        for s in (1, -1):
            guida = []
            for x, zz in ((0.030, zc - 0.030), (0.036, zc - 0.075), (0.040, zc - 0.125), (0.038, zc - 0.175)):
                q, _ = raggio_davanti(al, s * x, zz)
                guida.append(np.array(q) + (0, -0.010, 0))
            nodino = ellissoide(guida[-1], (0.0058, 0.0058, 0.0058), 6, 4)
            puntale = tubo_lungo([guida[-1] + (0, 0, -0.004), guida[-1] + (0, -0.002, -0.028)], [0.0048, 0.0040], lati=6)
            for t, materiale in ((tubo_lungo(guida, 0.0040, lati=5), "cord"), (nodino, "cord"), (puntale, "metal")):
                t.uv = None
                t.w = F.corpo.pesi_in(t.v)
                F.metti("hoodie", t, materiale, "varie")
            occhiello(F, guida[0] + np.array((0, 0.004, 0.002)), 0.0085, "metal", "hoodie")
        mani(F, T(520), manica)
        scarpe(F, "sneaker")
        borsa_attrezzi(F, cam)
        # fascia chiara sul petto: da lontano si legge prima di tutto il resto
        striscia(F, cam, "shirt", "risvolto",
                 [lambda v: z["petto"] - 0.050 - v[:, 2], lambda v: v[:, 2] - z["petto"] - 0.026,
                  lambda v: v[:, 0] - xs, lambda v: -v[:, 0] - xs], 0.003)
        berretto(F)
    elif abito == "amal":  # salopette larga coi risvolti, cintura degli attrezzi, portadisegni a tracolla
        orlo = z["pancia"] - 0.03
        vita = z["pancia"] + 0.05
        m = capo_alto(F, 0.009, orlo, corta - 0.015, scollo(F.corpo, 0.022, 0.016, 0.080), T(1050),
                      drappeggio=0.6, raggio_manica=(0.052, 0.047, 0.040))
        cam = rifinisci(F, "shirt", m, "shirt", [(bordo_collo(F), 0.0065, 0.002), (bordo_polso(F, 1), 0.011, 0.002),
                                                (bordo_polso(F, -1), 0.011, 0.002)])
        giu = z["caviglia"] + 0.006
        p = pantaloni(F, 0.017, T(1080), vita_z=vita, raggi=(0.100, 0.097, 0.108), orlo_z=giu)
        F.orlo_calzoni = giu
        g = rifinisci(F, "trousers", p, "trousers", [(lambda v: v[:, 2].mean() > F.z["anca"], 0.008, 0.002)],
                      spessore=0.008)
        striscia(F, g, "trousers", "rovescio_jeans", in_fondo(g, 0.075), 0.003)  # risvolti chiari
        # sotto la vita la maglietta non serve: chinandosi bucava i calzoni; quel poco che resta si muove con loro
        cam.taglia(lambda v: vita - 0.035 - v[:, 2])
        dentro(cam, g, vita - 0.04, 0.008)
        sotto_ = cam.v[:, 2] < vita + 0.005
        cam.w[sotto_] = trasferisci(albero_punti(g.v), g.w, cam.v[sotto_])
        petto = toppa_su(F, cam, [(-0.118, vita - 0.02), (0.118, vita - 0.02), (0.088, z["petto"] + 0.062),
                                  (-0.088, z["petto"] + 0.062)], 7, 7, lambda u, v: 0.012 + 0.008 * (1 - v), "overalls", "trousers")
        tasca = toppa_su(F, petto, [(-0.052, z["petto"] - 0.058), (0.052, z["petto"] - 0.058), (0.052, z["petto"] + 0.022),
                                    (-0.052, z["petto"] + 0.022)], 3, 3, 0.007, "overalls", "hatband")
        al = cam.bvh()
        for s in (1, -1):
            a, _ = raggio_davanti(petto.bvh(), s * 0.072, z["petto"] + 0.046)
            guida = [np.array(a)]
            q, _ = raggio_davanti(al, s * 0.078, spalle - 0.050)
            guida.append(np.array(q))
            for x, y in ((0.082, F.cy - 0.025), (0.078, F.cy + 0.030), (0.072, F.cy + 0.055)):
                q = al.ray_cast(Vector((s * x, y, 2.5)), Vector((0, 0, -1)), 2)[0]
                guida.append(np.array(q))
            # giù per la schiena a passi corti: un tratto teso passerebbe sotto le spalle e la bretella sparirebbe
            for x, zz in ((0.064, spalle - 0.035), (0.058, spalle - 0.060), (0.050, spalle - 0.085), (-0.035, vita + 0.015)):
                q = al.ray_cast(Vector((s * x, 1, zz)), Vector((0, -1, 0)), 2)[0]
                guida.append(np.array(q))
            pts, nn = su_superficie(al, guida[1:], 0.010)
            nastro(F, [guida[0] + (0, -0.004, 0)] + pts, [np.array((0, -1.0, 0))] + nn, 0.042, cam, "overalls", "trousers", 0.22,
                   "abiti", aderisci=(al, 0.010))
            occhiello(F, guida[0] + np.array((0, -0.010, -0.006)), 0.015, "hatband", "overalls")
        mani(F, T(560), corta - 0.015)
        scarpe(F, "sneaker")
        cintura_attrezzi(F, g, vita - 0.045)
        tubo_disegni(F, cam)
    elif abito == "ada":
        orlo = z["anca"] + 0.02
        fondo = z["ginocchio"] - 0.105  # camice lungo, sotto il ginocchio
        davanti_ap = lambda v: np.minimum(F.cy - v[:, 1],
                                          np.interp(v[:, 2], [fondo, z["ginocchio"] + 0.15, z["anca"] - 0.05, z["pancia"],
                                                              z["petto"], spalle, spalle + 0.1],
                                                    [0.135, 0.108, 0.072, 0.032, 0.038, 0.070, 0.080]) - np.abs(v[:, 0]))
        p = pantaloni(F, 0.009, T(1000), vita_z=z["pancia"] + 0.012, raggi=(0.085, 0.064, 0.056))
        rifinisci(F, "trousers", p, "trousers", spessore=0.008)
        togli = lambda v: np.minimum.reduce([v[:, 2] - (z["pancia"] - 0.015), spalle - 0.045 - v[:, 2],
                                             np.maximum(v[:, 1] - F.cy, np.abs(v[:, 0]) - 0.088)])
        m = capo_alto(F, 0.0055, z["pancia"] - 0.03, 0.092, scollo(F.corpo, 0.032, 0.012, 0.078), T(750), drappeggio=0.6,
                      togli=togli)
        cam = rifinisci(F, "shirt", m, "shirt", [(bordo_collo(F), 0.006, 0.002)])
        m = capo_alto(F, 0.0155, orlo, lunga, scollo(F.corpo, 0.035, 0.022, 0.088), T(1500), drappeggio=0.45,
                      raggio_manica=(0.052, 0.047, 0.041), liscio=16, pieghe_amp=0.8, spalla=(0.045, 0.13))
        estendi_in_basso(F, m, fondo, 8, 0.030, svasa=0.23)
        giu = gradino(z["anca"] - 0.03 - m.v[:, 2], 0, 0.28)  # cannoni morbidi nella falda
        angolo = np.arctan2(m.v[:, 0], -(m.v[:, 1] - F.cy))
        onda = 1 + 0.055 * giu * np.cos(angolo * 8)
        m.v[:, 0] *= onda
        m.v[:, 1] = F.cy + (m.v[:, 1] - F.cy) * onda
        m = infittisci(m, lambda v: (v[:, 1] < F.cy) & (np.abs(v[:, 0]) < 0.17), 0.030)
        m.taglia(davanti_ap)
        m = decima(m, T(1950), saldatura=0.002)
        risvolto = bavero(F, m, z["petto"] - 0.05, z["petto"] + 0.085, z["spalle"])
        cappa = rifinisci(F, "coat", m, "coat", [], spessore=0.008)
        F.metti("coat", risvolto, "coat", "abiti")
        for s in (1, -1):  # maniche rimboccate: il rovescio è del colore della maglia
            striscia(F, cappa, "coat", "shirt", sul_braccio(cappa, s, xp - 0.100, xp - 0.020), 0.003)
        # sulle spalle e dietro la maglia resta sotto il camice: niente schegge che bucano
        coperti(cam, cappa, spalle - 0.09, lambda v: (v[:, 1] > F.cy) | (np.abs(v[:, 0]) > 0.092), 0.008)
        coperti(p, cappa, fondo, lambda v: (np.abs(v[:, 0]) > 0.028) | (v[:, 1] > F.cy), 0.012)
        for s in (1, -1):
            a, b = sorted((s * 0.070, s * 0.165))
            toppa_su(F, cappa, [(a, z["anca"] - 0.130), (b, z["anca"] - 0.130), (b, z["anca"] - 0.020), (a, z["anca"] - 0.020)],
                     4, 3, 0.012, "coat", "coat")
            toppa_su(F, cappa, [(a, z["anca"] - 0.038), (b, z["anca"] - 0.038), (b, z["anca"] - 0.014), (a, z["anca"] - 0.014)],
                     4, 1, 0.019, "coat", "coat", spessore=0.005)
        basso, alto = spalle - 0.175, spalle - 0.112  # taschino al petto
        toppa_su(F, cappa, [(0.084, basso), (0.134, basso), (0.134, alto), (0.084, alto)], 3, 2, 0.007, "coat", "coat")
        toppa_su(F, cappa, [(0.082, alto - 0.010), (0.136, alto - 0.010), (0.136, alto + 0.002), (0.082, alto + 0.002)],
                 3, 1, 0.013, "coat", "coat", spessore=0.004)
        al = cappa.bvh()
        for x, mat in ((0.098, "propeller"), (0.112, "cord")):
            a, _ = raggio_davanti(al, x, alto - 0.012)
            b, _ = raggio_davanti(al, x, alto + 0.028)
            if a is not None and b is not None:
                t = tubo_lungo([np.array(a) + (0, -0.012, 0), np.array(b) + (0, -0.012, 0)], 0.0042, lati=6)
                t.uv = None
                F.metti("coat", t.osso("chest"), mat, "varie")
        bottoni_su(F, cappa, "coat", "button", 0.052, (z["pancia"] - 0.02, z["pancia"] + 0.06), 0.008)
        mani(F, T(620), lunga)
        scarpe(F, "scarpa")
        pinzetta(F)
        if not F.c.get("fuso"):
            occhiali(F, sulla_fronte=True)
    elif abito == "rocco":  # largo: camicia chiara a maniche lunghe, gilet imbottito blu con fascia e tasche, cuffie in testa
        orlo = z["anca"] - 0.010
        p = pantaloni(F, 0.015, T(730), vita_z=z["pancia"] + 0.03, raggi=(0.116, 0.092, 0.084))
        g_calzoni = rifinisci(F, "trousers", p, "trousers", spessore=0.008)
        al = g_calzoni.bvh()
        for s in (1, -1):  # tasconi sulle cosce, girati un poco in fuori
            gamba = np.array(J["l-upper-leg"]) * (s, 1, 1), np.array(J["l-knee"]) * (s, 1, 1)
            zz = z["ginocchio"] + 0.150
            o = gamba[1] + (gamba[0] - gamba[1]) * ((zz - gamba[1][2]) / (gamba[0][2] - gamba[1][2]))
            d = np.array((s * math.sin(0.95), -math.cos(0.95), 0.0))
            colpo = al.ray_cast(Vector(o), Vector(d), 0.2)[0]
            r = (np.array(colpo) - o).dot(d) if colpo is not None else 0.10
            R = np.array(Matrix.Rotation(s * 0.95, 3, "Z"))
            for dim, fuori, dz in (((0.115, 0.030, 0.125), 0.008, 0.0), ((0.125, 0.038, 0.038), 0.010, 0.060)):
                t = scatola_tonda(dim, o + d * (r + fuori) + (0, 0, dz), 0.012, 1, R)
                pezzo(F, t, "trousers", "trousers", pesi_da=g_calzoni)
        sotto_il_gilet = lambda v: np.minimum.reduce([spalle - 0.10 - v[:, 2], xs - 0.075 - np.abs(v[:, 0]),
                                                       v[:, 2] - (z["anca"] + 0.06),
                                                       np.maximum(v[:, 1] - F.cy, np.abs(v[:, 0]) - 0.07)])
        m = capo_alto(F, 0.013, z["anca"] + 0.03, lunga, scollo(F.corpo, 0.020, 0.020, 0.086), T(860), drappeggio=0.4,
                      raggio_manica=(0.072, 0.062, 0.047), pieghe_amp=1.3, togli=sotto_il_gilet)
        cam = rifinisci(F, "shirt", m, "shirt", [(bordo_polso(F, 1), 0.015, 0.002), (bordo_polso(F, -1), 0.015, 0.002),
                                                (bordo_collo(F), 0.008, 0.002)])
        davanti_ap = lambda v: np.minimum(F.cy - v[:, 1],
                                          np.interp(v[:, 2], [z["petto"] + 0.04, spalle, spalle + 0.1], [0.002, 0.062, 0.070])
                                          - np.abs(v[:, 0]))
        scalfo = lambda v: np.minimum(np.abs(v[:, 0]) - (xs - 0.035), v[:, 2] - (z["petto"] - 0.03))
        m = capo_alto(F, 0.032, orlo, xs + 0.03, scollo(F.corpo, 0.035, 0.022, 0.092), T(840), drappeggio=0.25,
                      apertura=davanti_ap, togli=scalfo, pieghe_amp=0.3, liscio=20)
        g = rifinisci(F, "jacket", m, "jacket", [(bordo_fondo(F), 0.018, 0.002)], spessore=0.012)
        sotto_g = cam.v.copy()
        dentro(cam, g, orlo, 0.008)
        fuori = ((np.abs(sotto_g[:, 0]) > xs - 0.060) & (sotto_g[:, 2] > z["petto"] - 0.04)) | (sotto_g[:, 2] > spalle - 0.070)
        cam.v[fuori] = sotto_g[fuori]
        coperti(p, g, orlo - 0.015, lambda v: v[:, 2] > orlo - 0.02, 0.012)
        al = g.bvh()
        # collo alto del gilet, aperto davanti
        collo = F.corpo.J["neck"]
        alto = []
        # le punte finiscono sui due davanti del gilet: dentro lo scollo, parlando, affiorerebbero dalla camicia
        for a in np.linspace(0.95, 2 * math.pi - 0.95, 11):
            x, y = 0.088 * math.sin(a), collo[1] - 0.086 * math.cos(a) * (1.0 if math.cos(a) > 0 else 0.85)
            q = al.ray_cast(Vector((x, y, z["collo"] + 0.05)), Vector((0, 0, -1)), 0.3)[0]
            zz = q.z if q is not None else spalle + 0.02
            alto.append((x, y, min(zz, z["collo"] - 0.015) + 0.022))
        raggi = 0.028 * np.array([0.5, 0.85, *[1.0] * 7, 0.85, 0.5])
        t = tubo_lungo(alto, raggi, lati=8, schiaccia=0.38, su=[(q[0], q[1] - collo[1], 0) for q in alto])
        pezzo(F, t, "jacket", "jacket", pesi_da=g)
        for s in (1, -1):
            a, b = sorted((s * 0.040, s * 0.146))
            for z0, z1 in ((z["petto"] - 0.018, z["petto"] + 0.060), (orlo + 0.035, orlo + 0.150)):
                toppa_su(F, g, [(a, z0), (b, z0), (b, z1), (a, z1)], 4, 3, 0.022, "jacket", "jacket", spessore=0.016)
                toppa_su(F, g, [(a - 0.005, z1 - 0.012), (b + 0.005, z1 - 0.012), (b + 0.005, z1 + 0.022),
                                (a - 0.005, z1 + 0.022)], 4, 1, 0.034, "jacket", "jacket", spessore=0.009)
        cern = []
        for zz in np.linspace(orlo + 0.012, z["petto"] + 0.045, 7):
            q, _ = raggio_davanti(al, 0.0, zz)
            if q is not None:
                cern.append(np.array(q) + (0, -0.004, 0))
        pezzo(F, tubo_lungo(cern, 0.0065, lati=4), "jacket", "metal", pesi_da=g)
        striscia(F, g, "jacket", "hatband", [lambda v: v[:, 2] - (z["petto"] - 0.036), lambda v: z["petto"] - 0.068 - v[:, 2],
                                             lambda v: np.abs(v[:, 0]) - (xs - 0.020)], 0.003)
        mani(F, T(500), lunga)
        scarpe(F, "stivale")
        cuffie(F)
        F.orlo = orlo
    elif abito == "vera":  # grembiule lungo di cuoio spaccato sulle gambe, maniche rimboccate, chiavi e cavo
        orlo = z["pancia"] - 0.035
        vita = z["pancia"] + 0.040
        F.manica = manica = xg + 0.012
        m = capo_alto(F, 0.011, orlo, manica, scollo(F.corpo, 0.026, 0.016, 0.078, v_punta=0.030), T(1150),
                      drappeggio=0.5, raggio_manica=(0.055, 0.049, 0.043))
        cam = rifinisci(F, "shirt", m, "shirt", [(bordo_collo(F), 0.006, 0.001), (bordo_polso(F, 1), 0.014, 0.003),
                                                (bordo_polso(F, -1), 0.014, 0.003)])
        for s in (1, -1):
            striscia(F, cam, "shirt", "rovescio_maglia", al_polso(cam, s, 0.038), 0.005)
            angoli = [(s * 0.032, z["collo"] - 0.058), (s * 0.078, z["collo"] - 0.038), (s * 0.056, z["collo"] - 0.002),
                      (s * 0.006, z["collo"] - 0.016)]
            if s < 0:
                angoli = [angoli[1], angoli[0], angoli[3], angoli[2]]
            toppa_su(F, cam, angoli, 2, 2, 0.012, "shirt", "shirt")
        p = pantaloni(F, 0.009, T(950), vita_z=vita, raggi=(0.090, 0.068, 0.062))
        g_calzoni = rifinisci(F, "trousers", p, "trousers", spessore=0.008)
        dentro(cam, g_calzoni, vita - 0.04, 0.008)
        mani(F, T(600), manica, intere=True)
        scarpe(F, "stivale")
        sotto, _ = unite([cam, g_calzoni])

        def pesi_alti(v):  # sopra lo spacco: dai fianchi alle cosce
            w = F.corpo.pesi_in(v)
            t = gradino(z["anca"] + 0.04 - v[:, 2], 0, 0.14)
            sl = gradino(v[:, 0], -0.085, 0.085)
            nuovo = np.zeros_like(w)
            nuovo[:, IO["upperleg.l"]] = t * sl
            nuovo[:, IO["upperleg.r"]] = t * (1 - sl)
            nuovo[:, IO["hips"]] = 1 - t
            return np.where((v[:, 2] < z["anca"] + 0.04)[:, None], nuovo, w)

        taglio = z["anca"] - 0.105
        fondo = z["ginocchio"] - 0.235
        F.orlo_grembiule, F.taglio_grembiule = fondo, taglio
        alto = toppa_su(F, sotto, [(-0.168, taglio - 0.012), (0.168, taglio - 0.012), (0.145, vita), (-0.145, vita)],
                        9, 5, lambda u, v: 0.024 - 0.010 * v, "apron", "cuoio", spessore=0.005, pesi=pesi_alti)
        avvolge = 0.85 * np.clip(np.abs(alto.v[:, 0]) - 0.11, 0, None)
        alto.v[:, 1] = np.minimum(alto.v[:, 1] + avvolge, np.maximum(alto.v[:, 1], F.cy - 0.05))
        alto.w = pesi_alti(alto.v)
        # le due falde: ognuna va con la sua gamba, così camminando non si buca niente
        gv, gw = g_calzoni.v, g_calzoni.w
        for s in (1, -1):
            sua = (gv[:, 0] * s > 0.004) & (gv[:, 2] < z["anca"])
            kd, wk = albero_punti(gv[sua]), gw[sua]

            def pesi_falda(v, kd=kd, wk=wk):
                w = trasferisci(kd, wk, v, 5)
                t = gradino(taglio + 0.02 - v[:, 2], 0, 0.09)[:, None]
                return pesi_alti(v) * (1 - t) + w * t

            a, b = (0.006, 0.158) if s > 0 else (-0.158, -0.006)
            ca, cb = (0.006, 0.168) if s > 0 else (-0.168, -0.006)
            falda = toppa_su(F, g_calzoni, [(a, fondo), (b, fondo), (cb, taglio + 0.012), (ca, taglio + 0.012)],
                             4, 10, 0.017, "apron", "cuoio", spessore=0.005, pesi=pesi_falda)
            coperti(g_calzoni, falda, fondo, lambda v, s=s: (v[:, 1] < F.cy - 0.015) & (v[:, 0] * s > 0.015)
                    & (v[:, 0] * s < 0.150), 0.006)
        petto = toppa_su(F, cam, [(-0.108, vita - 0.012), (0.108, vita - 0.012), (0.082, z["petto"] + 0.058),
                                  (-0.082, z["petto"] + 0.058)], 7, 7, lambda u, v: 0.012 + 0.010 * (1 - v), "apron", "cuoio",
                         spessore=0.005)
        tasca = toppa_su(F, petto, [(-0.052, z["petto"] - 0.062), (0.052, z["petto"] - 0.062), (0.052, z["petto"] + 0.004),
                                    (-0.052, z["petto"] + 0.004)], 3, 2, 0.007, "apron", "cuoio_scuro")
        # tascone degli attrezzi a due scomparti
        for a, b in ((-0.140, -0.012), (0.012, 0.140)):
            toppa_su(F, alto, [(a, z["anca"] - 0.085), (b, z["anca"] - 0.085), (b, z["anca"] + 0.005), (a, z["anca"] + 0.005)],
                     3, 2, 0.011, "apron", "cuoio_scuro", spessore=0.005, pesi=pesi_alti)
        al = cam.bvh()
        for s in (1, -1):  # bretelle di cuoio incrociate sulla schiena
            a, _ = raggio_davanti(petto.bvh(), s * 0.068, z["petto"] + 0.042)
            guida = [np.array(a)]
            q, _ = raggio_davanti(al, s * 0.076, spalle - 0.050)
            guida.append(np.array(q))
            for x, y in ((0.080, F.cy - 0.025), (0.076, F.cy + 0.030), (0.070, F.cy + 0.055)):
                guida.append(np.array(al.ray_cast(Vector((s * x, y, 2.5)), Vector((0, 0, -1)), 2)[0]))
            for x, zz in ((0.060, spalle - 0.040), (0.046, spalle - 0.085), (-0.005, z["petto"] - 0.005),
                          (-0.070, vita + 0.030)):
                guida.append(np.array(al.ray_cast(Vector((s * x, 1, zz)), Vector((0, -1, 0)), 2)[0]))
            pts, nn = su_superficie(al, guida[1:], 0.010 + 0.002 * (s > 0))
            nastro(F, [guida[0] + (0, -0.004, 0)] + pts, [np.array((0, -1.0, 0))] + nn, 0.034, cam, "apron", "cuoio_scuro",
                   0.22, "abiti", aderisci=(al, 0.010 + 0.002 * (s > 0)))
            for punto in (guida[0] + (0, -0.012, -0.004),):
                pezzo(F, ellissoide(punto, (0.0095, 0.0050, 0.0095), 8, 4), "apron", "ottone", pesi_da=cam)
        cinta = anello_attorno(sotto.bvh(), F.cy, vita - 0.004, 0.016)
        t = tubo_lungo(cinta, 0.019, lati=6, schiaccia=0.28, su=[(q[0], q[1] - F.cy, 0) for q in cinta], chiuso=True)
        t.uv = None
        t.w = F.corpo.pesi_in(t.v)
        F.metti("apron", t, "cuoio_scuro", "abiti")
        dietro = cinta[np.argmax(cinta[:, 1])]
        pezzo(F, scatola_tonda((0.044, 0.012, 0.040), dietro + np.array((0, 0.008, 0)), 0.004, 1), "apron", "metal",
              pesi_da=cam)
        teli = alto.bvh()
        for x in (-0.118, -0.034, 0.034, 0.118):  # rivetti agli angoli delle tasche
            q, _ = raggio_davanti(teli, x, z["anca"] - 0.004)
            if q is not None:
                e = ellissoide(np.array(q) + (0, -0.016, 0), (0.0065, 0.0040, 0.0065), 6, 4)
                e.w = pesi_alti(e.v)
                F.metti("apron", e, "ottone", "varie")

        def sul_telo(x, zz):
            q, _ = raggio_davanti(teli, x, zz)
            return (q.y if q is not None else F.cy - 0.12) - 0.022

        # il tester di rete nella tasca, con le due spie, e un cacciavite
        y = sul_telo(0.075, z["anca"] - 0.02)
        for dim, dove, materiale in (((0.056, 0.026, 0.096), (0.074, y, z["anca"] + 0.022), "tester"),
                                     ((0.036, 0.006, 0.030), (0.074, y - 0.014, z["anca"] + 0.044), "vetro"),
                                     ((0.009, 0.006, 0.009), (0.062, y - 0.014, z["anca"] + 0.018), "spia"),
                                     ((0.009, 0.006, 0.009), (0.084, y - 0.014, z["anca"] + 0.018), "metal")):
            pezzo(F, scatola_tonda(dim, dove, min(dim) * 0.25, 1), "apron", materiale, osso="hips")
        y = sul_telo(-0.075, z["anca"] - 0.02)
        for x, alto_, materiale in ((-0.095, 0.070, "hatband"), (-0.060, 0.052, "tester")):
            pezzo(F, tubo_lungo([(x, y, z["anca"] - 0.02), (x - 0.006, y - 0.004, z["anca"] + alto_)], [0.0105, 0.0125], lati=6),
                  "apron", materiale, osso="hips")
            pezzo(F, tubo_lungo([(x - 0.006, y - 0.004, z["anca"] + alto_), (x - 0.008, y - 0.005, z["anca"] + alto_ + 0.032)],
                                [0.0042, 0.0028], lati=4), "apron", "metal", osso="hips")
        al_s = sotto.bvh()

        def di_fianco(verso, zz, stacco):
            q = al_s.ray_cast(Vector((verso * 0.6, F.cy - 0.035, zz)), Vector((-verso, 0, 0)), 0.7)[0]
            return np.array((q.x if q is not None else verso * 0.17, F.cy - 0.035, zz)) + (verso * stacco, 0, 0)

        # a sinistra il mazzo di chiavi, a destra il cavo di rete arrotolato
        mazzo_chiavi(F, di_fianco(1, vita - 0.052, 0.034), lambda v: F.corpo.pesi_in(v) * 0 + np.eye(len(OSSO))[IO["hips"]])
        c0 = di_fianco(-1, vita - 0.100, 0.036)
        for k_, r_ in enumerate((0.060, 0.052, 0.056)):
            giro_ = [c0 + (-0.006 * k_ + 0.004 * math.sin(2 * a + k_), r_ * math.cos(a), r_ * 1.15 * math.sin(a))
                     for a in np.linspace(0, 2 * math.pi, 12, endpoint=False)]
            pezzo(F, tubo_lungo(giro_, 0.0065, lati=4, chiuso=True), "apron", "cavo_rete", osso="hips")
        pezzo(F, scatola_tonda((0.018, 0.022, 0.030), c0 + (-0.012, -0.020, -0.072), 0.003, 1), "apron", "metal", osso="hips")
        pezzo(F, scatola_tonda((0.022, 0.034, 0.028), c0 + (0, 0, 0.062), 0.006, 1), "apron", "cuoio_scuro", osso="hips")
        occhiali_sulla_testa(F)
    elif abito == "elio":  # alto e magro: gilet stretto a due punte, maniche rimboccate, reggimaniche e lente
        orlo_g = z["pancia"] - 0.045
        bottone_z = z["petto"] - 0.035
        F.manica = manica = xg + 0.030
        p = pantaloni(F, 0.007, T(1150), vita_z=z["pancia"] + 0.040, raggi=(0.080, 0.059, 0.050))
        g_calzoni = rifinisci(F, "trousers", p, "trousers", spessore=0.007)

        def gap(zz):
            return np.interp(zz, [orlo_g, orlo_g + 0.055, bottone_z, spalle, spalle + 0.1], [0.030, 0.003, 0.006, 0.074, 0.082])

        davanti_ap = lambda v: np.minimum(F.cy - v[:, 1], gap(v[:, 2]) - np.abs(v[:, 0]))
        togli = lambda v: np.minimum.reduce([xs - np.where(v[:, 2] < spalle - 0.12, 0.055, 0.090) - np.abs(v[:, 0]),
                                             v[:, 2] - (orlo_g + 0.060), spalle - 0.085 - v[:, 2],
                                             np.maximum(v[:, 1] - F.cy, np.abs(v[:, 0]) - gap(v[:, 2]) - 0.028)])
        m = capo_alto(F, 0.007, z["pancia"] + 0.020, manica, scollo(F.corpo, 0.022, 0.018, 0.070, v_punta=0.012), T(1250),
                      drappeggio=0.55, raggio_manica=(0.047, 0.042, 0.037), togli=togli)
        cam = rifinisci(F, "shirt", m, "shirt", [(bordo_polso(F, 1), 0.015, 0.003), (bordo_polso(F, -1), 0.015, 0.003),
                                                (bordo_collo(F), 0.006, 0.001)])
        for s in (1, -1):
            striscia(F, cam, "shirt", "rovescio_maglia", al_polso(cam, s, 0.052), 0.006)
            striscia(F, cam, "shirt", "belt", sul_braccio(cam, s, xs + (xg - xs) * 0.50, xs + (xg - xs) * 0.50 + 0.022))
            angoli = [(s * 0.026, z["collo"] - 0.056), (s * 0.068, z["collo"] - 0.030), (s * 0.048, z["collo"] + 0.004),
                      (s * 0.005, z["collo"] - 0.014)]
            if s < 0:
                angoli = [angoli[1], angoli[0], angoli[3], angoli[2]]
            toppa_su(F, cam, angoli, 3, 3, 0.012, "shirt", "shirt")
        scalfo = lambda v: np.minimum(np.abs(v[:, 0]) - (xs - 0.045), v[:, 2] - (z["petto"] - 0.03))
        v_ = capo_alto(F, 0.014, orlo_g, xs + 0.02, scollo(F.corpo, 0.05, 0.02, 0.080), T(1050), drappeggio=0.15,
                       apertura=davanti_ap, togli=scalfo, pieghe_amp=0.35, liscio=14)
        giu_ = np.array(sorted({i for lato in v_.lati_di_bordo() for i in lato}))
        giu_ = giu_[v_.v[giu_, 2] < orlo_g + 0.040]
        v_.v[giu_, 2] = orlo_g + np.clip((np.abs(v_.v[giu_, 0]) - 0.035) * 0.6, 0, 0.028)  # due punte davanti
        g = rifinisci(F, "vest", v_, "vest", spessore=0.008)
        sotto_g = cam.v.copy()
        dentro(cam, g, orlo_g, 0.007)
        lontane = ((np.abs(sotto_g[:, 0]) > xs - 0.055) & (sotto_g[:, 2] > z["petto"] - 0.03)) | (sotto_g[:, 2] > spalle - 0.070)
        cam.v[lontane] = sotto_g[lontane]
        dentro(g_calzoni, g, orlo_g - 0.015, 0.012)
        bottoni_su(F, g, "vest", "button", 0.016, np.linspace(orlo_g + 0.045, bottone_z - 0.008, 4), 0.0068)
        for a, b, zz in ((0.052, 0.112, z["petto"] + 0.012), (-0.120, -0.048, z["pancia"] + 0.045),
                         (0.048, 0.120, z["pancia"] + 0.045)):
            toppa_su(F, g, [(a, zz), (b, zz), (b, zz + 0.016), (a, zz + 0.016)], 3, 1, 0.007, "vest", "cuoio_scuro",
                     spessore=0.003)
        al = g.bvh()
        for x, alto_, materiale in ((0.068, 0.062, "hatband"), (0.087, 0.050, "metal")):  # matite nel taschino
            a, _ = raggio_davanti(al, x, z["petto"] + 0.012)
            b, _ = raggio_davanti(al, x, z["petto"] + alto_)
            if a is not None and b is not None:
                pezzo(F, tubo_lungo([np.array(a) + (0, -0.007, 0), np.array(b) + (0, -0.012, 0)], 0.0045, lati=6),
                      "vest", materiale, pesi_da=g)
        # la martingala dietro, con la fibbia: da dietro si riconosce
        toppa_su(F, g, [(-0.095, z["pancia"] + 0.050), (0.095, z["pancia"] + 0.050), (0.095, z["pancia"] + 0.082),
                        (-0.095, z["pancia"] + 0.082)], 6, 1, 0.007, "vest", "cuoio_scuro", dietro=True, spessore=0.004)
        q = al.ray_cast(Vector((0.012, 1.0, z["pancia"] + 0.066)), Vector((0, -1, 0)), 2.0)[0]
        pezzo(F, scatola_tonda((0.036, 0.010, 0.046), np.array(q) + (0, 0.012, 0), 0.003, 1), "vest", "metal", pesi_da=g)
        mani(F, T(600), manica, intere=True)
        scarpe(F, "scarpa")
        lente_orologiaio(F)


# ====================================================================== chi è chi
PASSAGGI = ["sit-down", "stand-up", "turn-left", "turn-right"]
BASE = ["idle", "walk", "talk", "wave", "sit", *PASSAGGI]
AVATAR = ["idle", "walk", "run", "talk", "wave", "work", "sit", "interact", "cheer",
          "jump-start", "jump-air", "jump-land", "crouch-down", "crouch-idle", "crouch-walk", "crouch-up", "surprised", *PASSAGGI]
AVATAR_COLORI = dict(skin="#C98F6B", hair="#3B2A20", shirt="#2F7FD6", trousers="#33405A", shoes="#E8E8EA")

PERSONE = [
    dict(id="avatar-female", abito="avatar", sesso=0.0, eta=0.50, peso=0.46, muscoli=0.52, altezza=1.69, seno=0.62,
         origine=dict(caucasian=0.6, asian=0.2, african=0.2), capelli="tutti", clip=AVATAR, iride="#6A4628", fuso=True, movimenti={"walk": "walk-female", "idle": "idle-subtle"}, carte=True, accosta=3, gambe=5.0,
         colori=AVATAR_COLORI, rossetto=0.5, testa=1.05, palpebra=3.0,
         tratti={"eyes/*-eye-scale-incr": 0.45, "nose/nose-scale-horiz-incr": -0.25, "nose/nose-scale-vert-incr": -0.15,
                 "mouth/mouth-angles-up": 0.6, "head/head-oval": 0.5, "mouth/mouth-lowerlip-volume-incr": 0.45,
                 "mouth/mouth-upperlip-volume-incr": 0.3, "chin/chin-width-incr": -0.45, "cheek/*-cheek-bones-incr": 0.35,
                 "eyebrows/eyebrows-trans-up": 0.25, "torso/measure-shoulder-dist-decr": 0.7}),
    dict(id="avatar-male", abito="avatar", sesso=1.0, eta=0.50, peso=0.50, muscoli=0.62, altezza=1.76,
         origine=dict(caucasian=0.6, asian=0.2, african=0.2), capelli="tutti", clip=AVATAR, iride="#5A3B22", fuso=True, movimenti={"walk": "walk-female", "idle": "idle-subtle"}, carte=True, accosta=3, gambe=4.0,
         colori=AVATAR_COLORI, rossetto=0.25, barba=0.35, testa=1.04, palpebra=3.0, sopracciglia=1.2, arco=0.8,
         tratti={"eyes/*-eye-scale-incr": 0.35, "nose/nose-scale-horiz-incr": -0.1, "mouth/mouth-angles-up": 0.3,
                 "chin/chin-width-incr": 0.25, "chin/chin-bones-incr": 0.2}),
    dict(id="npc-nives", abito="nives", opachi=True, sesso=0.0, eta=0.73, peso=0.66, muscoli=0.45, altezza=1.63, seno=0.55,
         origine=dict(caucasian=1.0), capelli="medi", clip=BASE + ["work"], fuso=True, carte=True, movimenti={"walk": "walk-female", "idle": "idle-subtle"}, accosta=3, palpebra=4.0, peli=True, sfuma=True, gambe=5.0, iride="#4F6B45", rughe=0.55, rossetto=0.55,
         colori=dict(skin="#C9916C", hair="#A49C94", shirt="#EADDC0", trousers="#4A3F36", shoes="#6E4A32"),
         brows="#6F665E", testa=1.07,
         tratti={"eyes/*-eye-scale-incr": 0.3, "mouth/mouth-angles-up": 0.55, "cheek/*-cheek-volume-incr": 0.45,
                 "nose/nose-volume-incr": 0.2, "head/head-round": 0.5, "chin/chin-height-incr": -0.3,
                 "mouth/mouth-dimples-in": 0.3}),
    dict(id="npc-tullio", abito="tullio", sesso=1.0, eta=0.90, peso=0.70, muscoli=0.40, altezza=1.69,
         origine=dict(caucasian=1.0), capelli="radi", clip=BASE + ["sit"], fuso=True, carte=True, movimenti={"walk": "walk-female", "idle": "idle-subtle"}, accosta=3, palpebra=4.0, peli=True, sfuma=True, gambe=6.0, iride="#56748C", rughe=0.85, rossetto=0.2,
         colori=dict(skin="#D3A184", hair="#F2F0EA", shirt="#F1EDE2", trousers="#8C7C62", shoes="#3A2C22"),
         brows="#E4E1DA", testa=1.07, sopracciglia=1.55,
         tratti={"eyes/*-eye-scale-incr": 0.2, "nose/nose-volume-incr": 0.8, "nose/nose-scale-vert-incr": 0.35,
                 "nose/nose-point-down": 0.3, "ears/*-ear-scale-incr": 0.45, "mouth/mouth-angles-up": 0.2,
                 "head/head-rectangular": 0.35, "neck/neck-double-incr": 0.3, "eyebrows/eyebrows-trans-down": 0.3}),
    dict(id="npc-miro", abito="miro", sesso=1.0, eta=0.485, peso=0.22, muscoli=0.36, altezza=1.87,
         origine=dict(caucasian=1.0), capelli="ricci-berretto", clip=BASE + ["sit"], fuso=True, carte=True, movimenti={"walk": "walk-female", "idle": "idle-subtle"}, accosta=3, palpebra=-4.0, sfuma=True, gambe=6.5, iride="#4E8A5C", rossetto=0.3,
         colori=dict(skin="#E0AE8A", hair="#B4602A", shirt="#A8639A", trousers="#5F83AD", shoes="#C9473A"),
         lentiggini=1.1, testa=1.08, sopracciglia=1.15, arco=0.88, brows="#9A5226", definito=True,
         tratti={"eyes/*-eye-scale-incr": 0.6, "eyes/*-eye-height2-incr": 1.0, "eyes/*-eye-height1-incr": 0.5,
                 "eyes/*-eye-height3-incr": 0.5, "head/head-scale-horiz-incr": -0.08, "chin/chin-height-incr": 0.15,
                 "nose/nose-scale-vert-incr": 0.15, "nose/nose-point-up": 0.35, "mouth/mouth-angles-up": 0.45,
                 "ears/*-ear-scale-incr": 0.3, "eyebrows/eyebrows-trans-up": 0.2, "neck/measure-neck-height-incr": 0.1}),
    dict(id="npc-amal", abito="amal", opachi=True, sesso=0.0, eta=0.50, peso=0.46, muscoli=0.50, altezza=1.66, seno=0.45,
         tinte=dict(hatband="#F3ECD8", belt="#B4875A"),
         origine=dict(african=0.3, asian=0.15, caucasian=0.55), capelli="raccolti", clip=BASE + ["work"], fuso=True, carte=True, movimenti={"walk": "walk-female", "idle": "idle-subtle"}, accosta=3, palpebra=4.0, peli=True, sfuma=True, gambe=5.5, iride="#3E2414",
         colori=dict(skin="#A8704E", hair="#241A16", shirt="#F2C14E", trousers="#285C86", shoes="#F2F1EC"),
         rossetto=0.75, testa=1.08, arco=1.12,
         tratti={"eyes/*-eye-scale-incr": 0.6, "mouth/mouth-lowerlip-volume-incr": 0.5, "mouth/mouth-upperlip-volume-incr": 0.35,
                 "mouth/mouth-angles-up": 0.4, "head/head-diamond": 0.4, "nose/nose-hump-incr": 0.25,
                 "cheek/*-cheek-bones-incr": 0.3}),
    dict(id="npc-ada", abito="ada", sesso=0.0, eta=0.56, peso=0.47, muscoli=0.50, altezza=1.71, seno=0.45,
         origine=dict(african=1.0), capelli="puff", clip=BASE + ["work", "sit", "sit-talk", "sit-work", "drink"],
         iride="#5A3314", opachi=True,
         colori=dict(skin="#8A5034", hair="#43220F", shirt="#1F7A6E", trousers="#26344F", shoes="#5A3A26"),
         rossetto=0.4, testa=1.06, fuso=True, carte=True, riccio=True, arco=1.12, sopracciglia=0.9, brows="#241610", accosta=3, gambe=6.5,
         tratti={"eyes/*-eye-scale-incr": 0.35, "eyes/*-eye-height2-incr": 0.35, "mouth/mouth-angles-up": 0.75, "mouth/mouth-dimples-in": 0.35,
                 "eyebrows/eyebrows-trans-up": 0.2, "cheek/*-cheek-bones-incr": 0.4, "chin/chin-width-incr": -0.3,
                 "expression/units/african/mouth-corner-puller": 0.28, "ears/*-ear-shape-round": 0.9, "ears/*-ear-scale-decr": 0.25,
                 "nose/nose-scale-horiz-incr": -0.15, "head/head-oval": 0.4, "torso/measure-shoulder-dist-decr": 1.0},
         palpebra=5.0, peli=True, sfuma=True),
    dict(id="npc-lina", abito="lina", rovescio=-0.24, sesso=0.0, eta=0.47, peso=0.44, muscoli=0.46, altezza=1.60, seno=0.40,
         origine=dict(asian=0.75, caucasian=0.25), capelli="coda", clip=BASE + ["work", "sit"], iride="#3A2216",
         colori=dict(skin="#D09A74", hair="#1E1512", shirt="#4FA897", trousers="#333A52", shoes="#E8ECF2"),
         rossetto=0.45, testa=1.07, fuso=True, carte=True, movimenti={"walk": "walk-female", "idle": "idle-subtle"}, accosta=3, gambe=5.5,
         palpebra=3.0, peli=True, sfuma=True,
         tratti={"eyes/*-eye-scale-incr": 0.4, "mouth/mouth-angles-up": 0.65, "head/head-round": 0.45,
                 "cheek/*-cheek-volume-incr": 0.3, "nose/nose-scale-vert-incr": -0.25, "chin/chin-height-incr": -0.2,
                 "torso/measure-shoulder-dist-decr": 0.7}),
    dict(id="npc-teo", abito="teo", sesso=1.0, eta=0.49, peso=0.34, muscoli=0.46, altezza=1.84,
         tinte=dict(hatband="#F1EBD9", cord="#F6D63E", button="#2A2E36"),
         origine=dict(caucasian=1.0), capelli="ciuffo", clip=BASE + ["work", "sit"], iride="#4E6A4A",
         colori=dict(skin="#E3B391", hair="#8A4B25", shirt="#E8E1C9", trousers="#2B303C", shoes="#E6E1D4"),
         rossetto=0.2, barba=0.45, testa=1.05, sopracciglia=1.2, arco=0.8, brows="#6E3A1C",
         fuso=True, carte=True, movimenti={"walk": "walk-female", "idle": "idle-subtle"}, accosta=3, gambe=6.5, palpebra=4.0, peli=True, sfuma=True,
         tratti={"eyes/*-eye-scale-incr": 0.3, "mouth/mouth-angles-up": 0.45, "head/head-rectangular": 0.4,
                 "chin/chin-width-incr": 0.2, "nose/nose-scale-vert-incr": 0.2}),
    dict(id="npc-rocco", abito="rocco", sesso=1.0, eta=0.62, peso=0.93, muscoli=0.80, altezza=1.79,
         tinte=dict(hatband="#EDE6D2", jacket="#E8E2D2"),
         origine=dict(caucasian=0.8, african=0.2), capelli="rasati", clip=BASE + ["work"], fuso=True, carte=True, movimenti={"walk": "walk-female", "idle": "idle-subtle"}, accosta=-2, palpebra=4.0, peli=True, sfuma=True, gambe=6.5, iride="#3F2A18",
         colori=dict(skin="#C08058", hair="#553A27", shirt="#DDD8CB", trousers="#8C7753", shoes="#352820"),
         rossetto=0.2, barba=1.0, rughe=0.2, testa=1.05, sopracciglia=1.4, arco=0.7, braccia=8,
         tratti={"eyes/*-eye-scale-incr": 0.25, "head/head-square": 0.6, "chin/chin-width-incr": 0.55,
                 "chin/chin-bones-incr": 0.5, "nose/nose-scale-horiz-incr": 0.35, "neck/measure-neck-circ-incr": 0.5,
                 "mouth/mouth-angles-up": 0.25, "torso/torso-scale-horiz-incr": 0.35, "torso/torso-scale-depth-incr": 0.5,
                 "stomach/stomach-tone-decr": 0.6}),
    dict(id="npc-vera", abito="vera", opachi=True, sesso=0.0, eta=0.85, peso=0.62, muscoli=0.72, altezza=1.69, seno=0.45,
         tinte=dict(hatband="#8E342A", sole="#3A322B"),
         origine=dict(caucasian=0.6, asian=0.25, african=0.15), capelli="spazzola", clip=BASE + ["work"], fuso=True, carte=True,
         movimenti={"walk": "walk-female", "idle": "idle-subtle"}, accosta=3, palpebra=4.0, peli=True, sfuma=True, gambe=5.0,
         iride="#55707E", rughe=1.15, rossetto=0.2,
         colori=dict(skin="#BD8866", hair="#9A9DA1", shirt="#40606B", trousers="#3B3B40", shoes="#3A2A20"),
         brows="#6E6A66", testa=1.06, sopracciglia=0.9, arco=0.9,
         tratti={"eyes/*-eye-scale-incr": 0.25, "mouth/mouth-angles-up": 0.3, "head/head-square": 0.35,
                 "cheek/*-cheek-bones-incr": 0.55, "chin/chin-width-incr": 0.2, "nose/nose-hump-incr": 0.4,
                 "head/head-age-incr": 0.8, "eyes/*-eye-bag-incr": 0.5, "eyes/*-eye-eyefold-angle-down": 0.5,
                 "mouth/mouth-lowerlip-volume-incr": -0.2, "mouth/mouth-upperlip-volume-incr": -0.35,
                 "torso/measure-shoulder-dist-incr": 0.35}),
    dict(id="npc-elio", abito="elio", sesso=1.0, eta=0.52, peso=0.18, muscoli=0.38, altezza=1.90, proporzioni=0.8,
         tinte=dict(hatband="#8E342A", button="#C9B98E", vest="#2C4058", sole="#2E2620"),
         origine=dict(caucasian=0.4, asian=0.35, african=0.25), capelli="indietro", clip=BASE + ["work"], fuso=True, carte=True,
         movimenti={"walk": "walk-female", "idle": "idle-subtle"}, accosta=3, palpebra=4.0, peli=True, sfuma=True, gambe=6.5,
         iride="#3B2415", rossetto=0.2, barba=0.3,
         colori=dict(skin="#B67F58", hair="#211915", shirt="#C6D4DA", trousers="#4C443C", shoes="#4E3324"),
         brows="#241A15", testa=1.04, sopracciglia=0.95, arco=0.9,
         tratti={"eyes/*-eye-scale-incr": 0.3, "mouth/mouth-angles-up": 0.3, "head/head-oval": 0.55,
                 "nose/nose-scale-vert-incr": 0.35, "nose/nose-hump-incr": 0.3, "chin/chin-height-incr": 0.25,
                 "neck/measure-neck-height-incr": 0.35}),
]

# Il volto vale per tutti: occhi aperti, sopracciglia morbide, rilievo fine.
for p_ in PERSONE:
    if not p_.get("definito"):
        p_.update(definito=True, palpebra=-3.0, peli=False)
        p_["tratti"] = {"eyes/*-eye-height1-incr": 0.25, "eyes/*-eye-height2-incr": 0.5,
                        "eyes/*-eye-height3-incr": 0.25, **p_["tratti"]}


def acconciature(F):
    modo = F.c["capelli"]
    corpo_alto = F.albero_vestito
    if modo == "ricci-berretto":
        F.c.pop("carte", None)  # le ciocche piatte sotto il berretto sembravano coriandoli
    if modo == "tutti":
        capelli_corti(F)
        capelli_medi(F, corpo_alto)
        capelli_medi(F, corpo_alto, "hair-long", 6, lungo=True)
        capelli_coda(F, corpo_alto)
        capelli_ricci(F)
    elif modo == "medi":
        capelli_medi(F, corpo_alto, seme=12)
    elif modo == "radi":
        capelli_corti(F, seme=21, radi=True)
        baffi(F)
    elif modo == "corti":
        capelli_corti(F, seme=31)
    elif modo == "ciuffo":
        capelli_corti(F, seme=47)
        for m, *_ in F.nodi["hair-short"]:  # un'onda sopra la fronte, di altezza diversa da ciocca a ciocca
            u = (m.v - F.CT) / F.RT
            onda = (gradino(u[:, 2] - attaccatura(u), 0.0, 0.3) * np.exp(-((u[:, 1] + 0.50) / 0.60) ** 2)
                    * np.exp(-((u[:, 0] + 0.08) / 0.80) ** 4))
            onda *= 1 + 0.30 * np.sin(m.v[:, 0] * 130 + m.v[:, 1] * 60) + 0.16 * np.sin(m.v[:, 0] * 290 - m.v[:, 1] * 95)
            m.v += np.outer(onda, (0.007, -0.010, 0.026))
    elif modo == "rasati":
        capelli_rasati(F)
        baffi(F)
        barba_piena(F)
    elif modo == "coda":
        capelli_coda_alta(F, corpo_alto)
    elif modo == "raccolti":
        capelli_raccolti(F)
    elif modo == "puff":
        capelli_puff(F)
    elif modo == "spazzola":
        capelli_spazzola(F)
    elif modo == "indietro":
        capelli_indietro(F)
    elif modo == "ricci-berretto":
        capelli_sotto_berretto(F)


# ====================================================================== pittura delle texture
def dist_seg(x, z, a, b):
    a, b = np.array(a, float), np.array(b, float)
    ab = b - a
    t = np.clip(((x - a[0]) * ab[0] + (z - a[1]) * ab[1]) / max(1e-12, ab @ ab), 0, 1)
    return np.hypot(x - a[0] - ab[0] * t, z - a[1] - ab[1] * t), t


def scurisci(col, quanto, tinta=(1.0, 1.0, 1.0)):
    col *= 1 - np.clip(quanto, 0, 1)[:, None] * np.array(tinta)


def prepara_viso(F):
    k = F.corpo
    su = maschera_bersaglio(["mouth/mouth-upperlip-volume-incr"], 0.22)[:N_CORPO]
    giu = maschera_bersaglio(["mouth/mouth-lowerlip-volume-incr"], 0.22)[:N_CORPO]
    F.labbra = np.stack([su, giu], axis=1)
    v = k.maglia.v
    davanti = v[:, 1] < k.J["mouth"][1] + 0.01
    xs, zz = [], []
    largh = v[davanti & (su > 0.3), 0].max()
    for x in np.linspace(-largh, largh, 9):
        a = davanti & (np.abs(v[:, 0] - x) < largh / 6) & (su > 0.25)
        b = davanti & (np.abs(v[:, 0] - x) < largh / 6) & (giu > 0.25)
        if a.any() and b.any():
            xs.append(x), zz.append((v[a, 2].min() + v[b, 2].max()) / 2)
    F.fessura = (np.array(xs), np.array(zz))
    F.z["bocca"] = float(np.interp(0.0, F.fessura[0], F.fessura[1]))  # joint-mouth sta più in alto delle labbra
    h = F.testa_alta.v
    s = (np.abs(h[:, 0]) < 0.006) & (h[:, 2] < F.z["occhi"] - 0.012) & (h[:, 2] > F.z["bocca"] + 0.012)
    F.punta_naso = h[s][np.argmin(h[s, 1])]


def dipingi_pelle(F, P, N):
    c, z, k = F.c, F.z, F.corpo
    x, y, zz = P[:, 0], P[:, 1], P[:, 2]
    n = len(P)
    col = np.full((n, 3), 0.975)
    h = rumore(P, 520, 1) * 0.00007
    m = rumore(P, 45, 2) * 0.6 + rumore(P, 170, 3) * 0.4
    col *= 1 + m[:, None] * np.array((0.010, -0.016, -0.022))
    davanti = y < F.CT[1] - 0.005
    occhio = k.occhi["l"][0]
    r_occhio = k.occhi["l"][1]
    viso = davanti & (zz > z["collo"] - 0.02) & (np.abs(x) < 0.12)

    rosso = np.zeros(n)
    for s in (1, -1):
        gx, gz = s * (abs(occhio[0]) + 0.012), occhio[2] - 0.036
        rosso += np.exp(-((x - gx) ** 2 + (zz - gz) ** 2) / (2 * 0.0145 ** 2)) * viso
    d2 = ((P - F.punta_naso) ** 2).sum(1)
    rosso += np.exp(-d2 / (2 * 0.010 ** 2)) * 0.9
    orecchie = gradino(np.abs(x), F.RT[0] * 0.90, F.RT[0] * 1.02) * bande(zz, occhio[2] - 0.012, 0.05) * (zz > z["collo"])
    rosso += orecchie * 0.3
    mano = gradino(np.abs(x), F.x_polso + 0.055, F.x_polso + 0.12) * (zz > z["petto"])
    rosso += mano * 0.55
    scurisci(col, rosso * 0.30, (0.04, 0.55, 0.52))
    mento = np.exp(-((x) ** 2 + (zz - (z["bocca"] - 0.028)) ** 2) / (2 * 0.016 ** 2)) * viso
    scurisci(col, mento * 0.08, (0.1, 0.7, 0.7))

    # labbra, con la fessura fra le due
    zona = np.where((np.abs(x) < 0.055) & (np.abs(zz - z["bocca"]) < 0.035) & (y < k.J["mouth"][1] + 0.02))[0]
    lab = np.zeros(n)
    if len(zona):
        mm = trasferisci(k.kd, F.labbra, P[zona], 3)
        su, giu = mm[:, 0], mm[:, 1]
        lab[zona] = np.clip((su + giu) * 2.2, 0, 1)
        sup = np.zeros(n)
        sup[zona] = su > giu
        ross = c.get("rossetto", 0.4)
        tinta = np.array((0.08, 0.52, 0.46)) * (0.50 + 0.55 * ross)
        col *= 1 - lab[:, None] * tinta
        scurisci(col, lab * sup * 0.14, (0.8, 1.0, 1.0))
        fx, fz = F.fessura
        zs = np.interp(x[zona], fx, fz)
        linea = bande(zz[zona], zs, 0.0024) * (np.abs(x[zona]) < fx.max() + 0.003)
        buio = np.zeros(n)
        buio[zona] = linea * gradino(-np.abs(x[zona]), -(fx.max() + 0.004), -(fx.max() - 0.008))
        scurisci(col, buio * 0.62, (0.75, 1.0, 1.0))
        h += lab * 0.0004 - buio * 0.0007

    if c.get("sfuma"):
        u = (P - F.CT) / F.RT
        quota = u[:, 2] - attaccatura(u) + rumore(P, 260, 61) * 0.045 + rumore(P, 700, 62) * 0.035
        testa = (np.linalg.norm(u, axis=1) < 1.35)
        scurisci(col, gradino(quota, -0.09, 0.03) * testa * 0.55, (0.8, 1.0, 1.0))
    # palpebre: bordo scuro delle ciglia in alto, piega sopra, ombra sotto
    for s in ("l", "r"):
        cc, r = k.occhi[s]
        d = np.linalg.norm(P - cc, axis=1) - r
        fr = (y < cc[1] - r * 0.35).astype(float)
        alto = gradino(zz - cc[2], -0.002, 0.003)
        margine = bande(d, 0.0008, 0.0030) * fr
        scurisci(col, margine * (0.55 * alto + 0.20 * (1 - alto)), (0.85, 1.0, 1.0))
        piega = bande(d, 0.0062, 0.0022) * fr * gradino(zz - cc[2], 0.006, 0.010)
        scurisci(col, piega * 0.20, (0.5, 1.0, 1.0))
        sotto = bande(d, 0.0075, 0.0045) * fr * gradino(cc[2] - 0.006 - zz, 0, 0.004)
        scurisci(col, sotto * (0.07 + 0.08 * c.get("rughe", 0)), (0.6, 1.0, 0.9))
    for punti in getattr(F, "arcate", []):
        d = np.full(n, 9.0)
        for a, b in zip(punti, punti[1:]):
            dd, _ = dist_seg(x, zz, a[[0, 2]], b[[0, 2]])
            d = np.minimum(d, dd)
        if c.get("peli"):  # fondo pieno sotto i peli, a tratti obliqui
            tratti_ = 0.75 + 0.25 * np.sin((x * np.sign(x) * 0.55 + zz) * 2400 + rumore(P, 300, 63) * 2)
            scurisci(col, gradino(-d, -0.0042, -0.0012) * 0.80 * tratti_ * viso, (0.85, 1.0, 1.0))
        else:
            scurisci(col, gradino(-d, -0.0065, -0.001) * 0.13 * viso, (0.8, 1.0, 1.0))

    barba = c.get("barba", 0)
    if barba:
        reg = (gradino(zz, z["collo"] - 0.01, z["collo"] + 0.02) * gradino(-zz, -(z["bocca"] + 0.024), -(z["bocca"] + 0.010))
               * gradino(-y, -(F.CT[1] + 0.02), -(F.CT[1] - 0.01)) * (1 - lab) * (np.abs(x) < 0.1))
        grana = 0.75 + 0.25 * rumore(P, 700, 5)
        scurisci(col, reg * barba * 0.17 * grana, (1.0, 0.92, 0.82))

    if c.get("lentiggini"):
        reg = (np.exp(-((zz - (occhio[2] - 0.028)) ** 2) / (2 * 0.014 ** 2)) * np.exp(-x ** 2 / (2 * 0.045 ** 2))) * davanti
        if c.get("definito"):  # lentiggini minute e nette, color rame
            punti = gradino(rumore(P, 640, 6), 0.42, 0.55)
            scurisci(col, punti * reg * c["lentiggini"] * 0.34, (0.30, 0.80, 1.0))
        else:
            punti = gradino(rumore(P, 330, 6), 0.30, 0.55)
            scurisci(col, punti * reg * c["lentiggini"] * 0.30, (0.45, 0.85, 1.0))

    rughe = c.get("rughe", 0)
    if rughe:
        tremo = rumore(P, 60, 8) * 0.0016
        for quota, largo, forte in ((0.040, 0.043, 1.0), (0.053, 0.050, 0.8), (0.066, 0.034, 0.55)):
            zq = occhio[2] + quota + tremo + 0.004 * (x / largo) ** 2
            linea = bande(zz, zq, 0.0022) * gradino(-np.abs(x), -largo, -largo * 0.5) * davanti
            scurisci(col, linea * rughe * forte * 0.20, (0.55, 1.0, 1.0))
            h -= linea * rughe * forte * 0.0009
        naso_z = F.punta_naso[2]
        for s in (1, -1):
            d1, t = dist_seg(x, zz, (s * 0.019, naso_z - 0.002), (s * 0.033, z["bocca"] - 0.004))
            linea = gradino(-d1, -0.0032, -0.0004) * viso * np.sin(np.clip(t, 0.05, 0.95) * math.pi)
            scurisci(col, linea * rughe * 0.26, (0.55, 1.0, 1.0))
            h -= linea * rughe * 0.0012
            fuori_x = s * (abs(occhio[0]) + r_occhio * 1.25)
            for dz in (-0.010, -0.002, 0.007):
                d1, t = dist_seg(x, zz, (fuori_x, occhio[2] + dz * 0.35), (fuori_x + s * 0.016, occhio[2] + dz))
                linea = gradino(-d1, -0.0022, -0.0003) * davanti * (1 - t * 0.7)
                scurisci(col, linea * rughe * 0.22, (0.55, 1.0, 1.0))
                h -= linea * rughe * 0.0007

    # cuoio capelluto: un filo più scuro dove stanno i capelli
    if c["capelli"] != "radi":
        u = (P - F.CT) / F.RT
        cap = gradino(u[:, 2] - attaccatura(u), 0.02, 0.16) * (zz > z["occhi"] - 0.05) * (np.linalg.norm(u, axis=1) < 1.35)
        scurisci(col, cap * (0.14 + 0.05 * rumore(P, 800, 9)), (1.0, 1.05, 1.1))
    # unghie: sul dorso dell'ultima falange di ogni dito, con il loro contorno
    J = F.corpo.J
    for lato in "lr":
        dorsale = np.cross(np.array(J[f"{lato}-finger-5-1"]) - np.array(J[f"{lato}-finger-2-1"]),
                           np.array(J[f"{lato}-finger-3-4"]) - np.array(J[f"{lato}-finger-3-1"]))
        dorsale *= np.sign(dorsale[2]) / np.linalg.norm(dorsale)
        for dito in range(1, 6):
            da, a_ = np.array(J[f"{lato}-finger-{dito}-3"]), np.array(J[f"{lato}-finger-{dito}-4"])
            asse = a_ - da
            lung = np.linalg.norm(asse)
            asse /= lung
            su = dorsale
            if dito == 1:  # il pollice è girato: la sua unghia guarda in fuori
                fuori_ = np.array(J[f"{lato}-finger-1-3"]) - np.array(J[f"{lato}-finger-2-1"])
                su = fuori_ / np.linalg.norm(fuori_) + dorsale * 0.6
            su = su - asse * (su @ asse)
            su /= np.linalg.norm(su)
            rel = P - (da + asse * lung * 0.66)
            lungo = rel @ asse
            fianco = np.linalg.norm(rel - lungo[:, None] * asse, axis=1)
            r = np.hypot(lungo / 0.0085, np.maximum(0, fianco - 0.002) / 0.0085)
            dorso = gradino(N @ su, 0.35, 0.65)
            unghia = (1 - gradino(r, 0.75, 1.0)) * dorso * (fianco < 0.018)
            orlo = gradino(r, 0.75, 1.0) * (1 - gradino(r, 1.05, 1.35)) * dorso * (fianco < 0.020)
            col = col + (np.array((1.10, 0.90, 0.92)) - col) * (unghia * 0.9)[:, None]
            col = col * (1 - 0.34 * orlo)[:, None]
            h += unghia * 0.0004
    return col, h


def dipingi_tessuto(F, mat, P, N):
    c, z = F.c, F.z
    abito = c["abito"]
    x, y, zz = P[:, 0], P[:, 1], P[:, 2]
    ax = np.abs(x)
    n = len(P)
    col = np.full((n, 3), 0.95)
    h = rumore(P, 330, 11) * 0.00016
    grana = rumore(P, 260, 12) * 0.6 + rumore(P, 90, 13) * 0.4
    col *= (1 + grana * 0.035)[:, None]
    theta = np.arctan2(x, -(y - F.cy))
    braccio = (ax > F.x_spalla - 0.01) & (zz > z["petto"])
    xs, xg = F.x_spalla, F.x_gomito
    J = F.corpo.J
    gx = J["l-knee"][0]
    davanti = y < F.cy
    spigolo = rumore(P, 16, 14) * 3.0

    def cuci(d, forza=1.0, largo=0.0024):
        nonlocal h
        linea = bande(d, 0, largo)
        scurisci(col, linea * 0.24 * forza)
        h = h - linea * 0.0011 * forza
        rilievo = bande(d, largo * 1.5, largo)
        h = h + rilievo * 0.0004 * forza

    def punti(d, s, forza=1.0):
        linea = bande(d, 0, 0.0018) * (np.sin(s * 1100) > -0.2)
        scurisci(col, linea * 0.20 * forza)

    def piega(zona, fase, amp, ombra=0.12):
        nonlocal h
        s = np.sin(fase)
        s = np.sign(s) * np.abs(s) ** 0.7
        h = h + zona * s * amp
        scurisci(col, zona * np.clip(-s, 0, 1) * ombra)

    def solo(maschera, d):
        return np.where(maschera, d, 9.0)

    if mat == "berretto" and c.get("definito"):
        s = np.sin(np.arctan2(x, -(y - F.CT[1])) * 84 + np.sin(zz * 260) * 0.35)
        h = h + s * 0.00075
        scurisci(col, np.clip(-s, 0, 1) * 0.17 + 0.04 * np.clip(-np.sin(zz * 900), 0, 1))
    if mat == "shirt" or (mat == "rovescio_maglia" and abito == "teo"):
        ang = np.arctan2(zz - F.z_braccio, y)
        if abito in ("miro", "lina"):  # felpa: fiammata, morbida
            grana = rumore(P, 380, 45)
            col *= (1 + 0.038 * grana + 0.018 * rumore(P, 90, 46))[:, None]
            h = h + 0.00020 * grana
        elif abito in ("tullio", "nives"):  # camicia: tela fitta, liscia
            col *= (1 + 0.009 * rumore(P, 900, 47))[:, None]
            h = h + 0.00006 * rumore(P, 700, 48)
        else:  # cotone da maglietta: grana minuta
            grana = rumore(P, 700, 49)
            col *= (1 + 0.016 * grana)[:, None]
            h = h + 0.00012 * grana
        piega(bande(ax, xg - 0.01, 0.085) * braccio, ax * 250 + ang * 2.2 + spigolo, 0.0030, 0.20)
        piega(bande(ax, xs + 0.035, 0.07) * gradino(F.z_braccio + 0.01 - zz, 0, 0.05), ax * 170 - zz * 120 + spigolo, 0.0032, 0.24)
        piega(bande(zz, z["pancia"] - 0.01, 0.10) * ~braccio * bande(ax, 0.1, 0.11), zz * 150 + theta * 2.5 + spigolo, 0.0042, 0.34)
        piega(bande(zz, z["pancia"] + 0.07, 0.09) * ~braccio, (zz - ax * 0.9) * 75 + rumore(P, 14, 43) * 2.5, 0.0045, 0.28)
        piega(bande(zz, z["petto"] + 0.02, 0.10) * ~braccio * bande(ax, 0.13, 0.08), (zz + ax * 0.7) * 85 + rumore(P, 11, 44) * 2, 0.0038, 0.24)
        cuci(solo((ax > 0.08) & ~braccio & (zz < z["petto"] + 0.02), np.abs(y - F.cy)))
        cuci(solo((zz > z["spalle"] - 0.01) & (ax > 0.075) & (ax < xs), np.abs(y - F.cy - 0.012)))
        cuci(solo(zz > z["petto"] + 0.015, np.abs(ax - (xs - 0.004 - 0.16 * np.clip(z["spalle"] - zz, 0, 1)))), 0.8)
        punti(solo(braccio, np.abs(ax - F.manica + 0.020)), ang * 0.05)
        punti(solo(~braccio, np.abs(zz - F.orlo - 0.022)), theta * 0.15)
        if abito in ("tullio", "nives"):  # abbottonatura
            top = z["collo"] - 0.03
            for s in (1, -1):
                cuci(solo(davanti & (zz < top), np.abs(x - s * 0.016)), 0.8, 0.0018)
            for q in np.arange(z["pancia"] - 0.04, top, 0.068):
                d = np.hypot(x, zz - q)
                scurisci(col, davanti * gradino(-d, -0.0068, -0.0045) * 0.30)
                h = h + davanti * gradino(-d, -0.007, -0.004) * 0.0012
        if abito == "teo":  # quadri grandi di flanella: fondo crema tinto di verde, si leggono dal fondo della stanza
            u_ = np.where(braccio, ax, zz)
            v_ = np.where(braccio, ang * 0.052, x)
            riga_u = gradino(np.sin(u_ * 2 * math.pi / 0.128), -0.08, 0.08)
            riga_v = gradino(np.sin(v_ * 2 * math.pi / 0.128), -0.08, 0.08)
            base = np.array(lineare(F.colori["shirt"])[:3])
            verde = np.array(lineare("#3F7A4A")[:3]) / base
            scuro = np.array(lineare("#17301F")[:3]) / base
            quanti_ = riga_u + riga_v  # 0 chiaro, 1 verde, 2 incrocio scuro
            trama = np.clip(quanti_, 0, 1)[:, None]
            incrocio = np.clip(quanti_ - 1, 0, 1)[:, None]
            tinta = (1 - trama) + verde * trama
            col *= tinta * (1 - incrocio) + scuro * incrocio
            filo = (gradino(np.cos(u_ * 2 * math.pi / 0.128 * 2), 0.975, 0.995) + gradino(np.cos(v_ * 2 * math.pi / 0.128 * 2), 0.975, 0.995))
            col *= (1 - 0.35 * np.clip(filo, 0, 1))[:, None]
        if abito == "tullio":  # righine sottili
            riga = np.where(braccio, np.sin(ang * 30), np.sin(x * 600))
            scurisci(col, gradino(riga, 0.86, 0.97) * 0.07)
        if abito == "amal":  # righe orizzontali da maglietta
            scurisci(col, gradino(np.sin(np.where(braccio, ax, zz) * 190), 0.55, 0.75) * 0.13, (0.6, 0.9, 1.0))
        if abito == "miro":  # costine di polsi e fondo
            coste = gradino(F.orlo + 0.048 - zz, 0, 0.004) * ~braccio + gradino(ax - (F.manica - 0.045), 0, 0.004) * braccio
            s = np.sin(np.where(braccio, ang * 36, theta * 120))
            h = h + coste * s * 0.0009
            scurisci(col, coste * (0.07 + 0.09 * np.clip(-s, 0, 1)))
            cuci(solo(~braccio, np.abs(zz - F.orlo - 0.050)))
    elif mat == "rovescio_maglia":  # polsini e fondi a coste
        coste = np.sin(np.where(braccio, np.arctan2(zz - F.z_braccio, y) * 36, theta * 120))
        h = h + coste * 0.0009
        scurisci(col, np.clip(-coste, 0, 1) * 0.12)
    elif mat == "trousers":
        vita = F.vita_calzoni
        gamba_y = np.interp(zz, [J["l-ankle"][2], J["l-knee"][2], z["anca"]], [J["l-ankle"][1], J["l-knee"][1], J["l-upper-leg"][1]])
        fianco = ax > gx
        angg = np.arctan2(y - gamba_y, ax - gx)
        jeans = abito in ("avatar", "miro", "amal", "ada")
        if jeans:
            twill = rumore(P, 190, 15) * 0.6 + rumore(P, 55, 16) * 0.4
            col *= (1 + twill * 0.050 + 0.018 * np.sin((x + zz) * 640))[:, None]
            h = h + 0.00018 * np.sin((x + zz) * 640)
            luce = bande(zz, (z["cavallo"] + z["ginocchio"]) / 2 + 0.03, 0.17) * davanti * bande(ax, gx, 0.07)
            col *= (0.94 + 0.09 * luce)[:, None]
        piega(bande(zz, z["ginocchio"] - 0.01, 0.10), zz * 190 + angg * 2 + spigolo, 0.0022)
        piega(bande(zz, F.orlo_calzoni + 0.055, 0.060), zz * 190 + angg * 1.5 + spigolo * 1.4, 0.0022, 0.10)
        piega(bande(zz, z["cavallo"] + 0.02, 0.05) * davanti * bande(ax, 0.06, 0.07), (zz - ax * 0.75) * 210 + spigolo, 0.0012, 0.07)
        cuci(solo(fianco & (zz < vita - 0.05), np.abs(y - gamba_y)))
        cuci(solo(~fianco & (zz < z["cavallo"] - 0.02), np.abs(y - gamba_y)), 0.7)
        cuci(np.abs(zz - (vita - 0.040)), 1.0)
        punti(np.abs(zz - (vita - 0.008)), theta * 0.15)
        cuci(solo(davanti & (zz > z["cavallo"] + 0.035) & (zz < vita - 0.04), np.abs(x - 0.016)))
        punti(solo(davanti & (zz > z["cavallo"] + 0.035) & (zz < vita - 0.04), np.abs(x - 0.023)), zz)
        cuci(solo(davanti & (zz < vita - 0.04) & (zz > vita - 0.13) & (ax > 0.085),
                  np.abs(ax - 0.090 - (vita - 0.04 - zz) * 0.55)))
        q0, q1 = z["anca"] - 0.085, z["anca"] + 0.015
        for d in (solo(~davanti & (zz > q0) & (zz < q1), np.minimum(np.abs(ax - 0.035), np.abs(ax - 0.120))),
                  solo(~davanti & (ax > 0.035) & (ax < 0.120), np.minimum(np.abs(zz - q0), np.abs(zz - q1)))):
            cuci(d, 0.8, 0.002)
            punti(np.abs(d - 0.006), x + zz, 0.8)
        punti(np.abs(zz - F.orlo_calzoni - 0.022), angg * 0.05)
    elif mat == "apron":
        orlo = z["ginocchio"] - 0.004
        punti(np.abs(zz - orlo - 0.012), x)
        piega(bande(zz, z["anca"] - 0.18, 0.2), x * 95 + spigolo * 0.6, 0.0022, 0.09)
        for s in (1, -1):
            punti(solo(zz < z["petto"] + 0.06, np.abs(x - s * np.interp(zz, [orlo, z["pancia"] + 0.035, z["petto"] + 0.055],
                                                                          [0.212, 0.135, 0.064]))), zz)
        punti(np.abs(zz - (z["anca"] - 0.030)), x, 1.2)
        cuci(solo((zz < z["anca"] - 0.02) & (zz > z["anca"] - 0.13) & (ax < 0.1), ax), 0.8)
        terra = gradino(rumore(P, 38, 16) + rumore(P, 140, 17) * 0.4, 0.45, 0.85) * gradino(z["anca"] - zz, 0, 0.15)
        scurisci(col, terra * 0.22, (0.3, 0.7, 1.0))
    elif mat in ("cuoio", "cuoio_scuro"):  # cuoio ingrassato: grana, consumo chiaro, pieghe e impuntura
        grana = rumore(P, 420, 71) * 0.6 + rumore(P, 160, 72) * 0.4
        col *= (1 + 0.075 * grana + 0.10 * rumore(P, 22, 73))[:, None]
        h = h + 0.00020 * grana
        consumo = gradino(rumore(P, 31, 74) + 0.35 * rumore(P, 120, 75), 0.35, 0.9)
        col *= (1 + 0.22 * consumo)[:, None]
        if mat == "cuoio":
            piega(bande(zz, z["anca"] - 0.03, 0.14), zz * 90 + x * 55 + spigolo * 0.7, 0.0015, 0.06)
            piega(bande(zz, z["ginocchio"] + 0.01, 0.07), zz * 110 + x * 60 + spigolo, 0.0012, 0.05)
            punti(np.abs(zz - F.orlo_grembiule - 0.012), x, 1.3)
            sotto_ = zz < F.taglio_grembiule
            for bordo_x in (0.016, 0.160):
                punti(solo(sotto_, np.abs(ax - bordo_x)), zz, 1.3)
            scurisci(col, gradino(F.orlo_grembiule + 0.10 - zz, 0, 0.09) * gradino(rumore(P, 40, 76), 0.1, 0.7) * 0.18,
                     (0.5, 0.8, 1.0))
    elif mat == "vest":
        lana = rumore(P, 300, 50) * 0.6 + rumore(P, 800, 51) * 0.4
        col *= (1 + 0.085 * lana)[:, None]
        h = h + 0.00022 * lana
        piega(bande(zz, z["pancia"] + 0.04, 0.09), zz * 140 + theta * 3 + spigolo, 0.0016, 0.10)
        cuci(solo(~davanti, ax), 0.8)
        cuci(solo((ax > 0.07) & (zz < z["petto"]), np.abs(y - F.cy)))
    elif mat == "coat":
        ang = np.arctan2(zz - F.z_braccio, y)
        piega(bande(ax, xg, 0.09) * braccio, ax * 210 + ang * 2.2 + spigolo, 0.0022, 0.07)
        piega(bande(zz, z["anca"] - 0.08, 0.14) * ~braccio, theta * 17 + zz * 20 + spigolo, 0.0022, 0.06)
        col *= (1 + 0.02 * rumore(P, 70, 41))[:, None]
        cuci(solo(~davanti & (zz < z["spalle"]), ax), 0.6)
        cuci(solo((ax > 0.07) & ~braccio & (zz < z["petto"]), np.abs(y - F.cy)), 0.6)
        punti(solo(braccio, np.abs(ax - (F.x_polso - 0.042))), ang * 0.05)
        if abito == "ada":  # falda lunga: pieghe verticali e impuntura in fondo
            piega(gradino(z["anca"] - 0.10 - zz, 0, 0.2), theta * 8 + 1.57, 0.0026, 0.10)
            punti(np.abs(zz - (z["ginocchio"] - 0.078)), theta * 0.15, 0.8)
        else:
            punti(np.abs(zz - (z["anca"] - 0.175)), theta * 0.15, 0.8)
    elif mat == "jacket":
        ang = np.arctan2(zz - F.z_braccio, y)
        if abito == "rocco":  # gilet blu notte (la fascia chiara è ritagliata dal capo)
            base = np.array(lineare(tinta_di(F, "jacket")[0])[:3])
            blu = np.array(lineare("#263B68")[:3]) / base
            col = col * blu[None, :]
        saia = np.sin((x * np.sign(x) + zz) * 900)
        col *= (1 + 0.010 * saia + 0.030 * rumore(P, 240, 52))[:, None]
        h = h + 0.00010 * saia
        piega(bande(ax, xg - 0.005, 0.10) * braccio, ax * 190 + ang * 2 + spigolo, 0.0034, 0.13)
        piega(bande(zz, z["pancia"] - 0.02, 0.13) * ~braccio, zz * 120 + theta * 2.5 + spigolo, 0.0026, 0.11)
        cuci(solo(~braccio, np.abs(zz - (z["petto"] + 0.062))))
        cuci(solo((ax > 0.08) & ~braccio & (zz < z["petto"] + 0.06), np.abs(y - F.cy)))
        cuci(solo(zz > z["petto"] - 0.04, np.abs(ax - xs + 0.005)))
        cuci(solo(braccio, np.abs(ang - 1.57) * 0.05), 0.7)
        punti(np.abs(zz - (F.orlo + 0.028)), theta * 0.15)
    elif mat == "apron":
        pass
    elif mat == "straw":
        cc = np.array((0, F.CT[1]))
        rr = np.hypot(x - cc[0], y - cc[1])
        a = np.arctan2(x, y - cc[1])
        trama = np.sin(rr * 900 + zz * 900) * np.sin(a * 70)
        col = col * (1 - 0.13 * gradino(-trama, -0.1, 0.5) - 0.06 * (rumore(P, 190, 18) > 0.25))[:, None]
        h = h + trama * 0.0009 + np.sin(rr * 380 + zz * 380) * 0.0006
        cuci(np.abs(rr - 0.285), 0.7)
    elif mat == "berretto":
        rr = np.hypot(x, y - F.CT[1])
        a = np.arctan2(x, -(y - F.CT[1]))
        cuci(np.abs(np.sin(a * 3)) * rr / 3, 0.8, 0.0022)
    elif mat == "zaino":
        col *= (1 + rumore(P, 420, 19) * 0.09)[:, None]
        for q in (z["petto"] - 0.13, z["petto"] + 0.095):
            punti(np.abs(zz - q), x, 1.2)
        cuci(np.abs(ax - 0.102), 0.8)
    elif mat in ("shoes", "sole"):
        if mat == "sole":
            scurisci(col, gradino(0.012 - zz, 0, 0.003) * (np.sin(y * 560) > 0.3) * 0.35)
            cuci(np.abs(zz - 0.021), 0.6, 0.0022)
        else:
            punti(np.abs(zz - 0.047), y)
            py = J["l-ankle"][1]
            cuci(solo(y < py - 0.04, np.abs(y - (py - 0.098 - 3.0 * (np.abs(ax - J["l-ankle"][0])) ** 2))), 0.9)
            if abito in ("avatar", "amal", "miro"):
                onda = 0.064 + 0.015 * np.sin((y - py) * 38)
                banda = bande(zz, onda, 0.007) * gradino(np.abs(N[:, 0]), 0.45, 0.75)
                scurisci(col, banda * 0.24)
            cuci(solo(y > py, ax - J["l-ankle"][0]), 0.6)
    elif mat == "belt":
        punti(np.abs(zz - F.vita_cintura - 0.011), theta * 0.15, 1.4)
        punti(np.abs(zz - F.vita_cintura + 0.011), theta * 0.15, 1.4)
    return col, h


def dipingi(F, mat, P, N):
    if mat == "skin":
        return dipingi_pelle(F, P, N)
    if mat in ("mouth", "lashes", "brows", "lente", "montatura", "metal", "zaino_dettaglio", "propeller", "propeller_hub", "cord", "button"):
        col = np.full((len(P), 3), 0.97)
        return col, np.zeros(len(P))
    return dipingi_tessuto(F, mat, P, N)


def regione_capelli_occhi(atl, rilievo, F):
    """Due riquadri dipinti in piano: le striature dei capelli e l'occhio."""
    s = ATLANTE // 4
    rng = np.random.default_rng(9)
    u = np.arange(s)
    strie = np.zeros(s)
    for passo, peso in ((2, 0.5), (5, 0.3), (14, 0.2)):
        strie += np.interp(u, np.arange(0, s + passo, passo), rng.random(len(range(0, s + passo, passo)))) * peso
    vv = np.linspace(0, 1, s)[:, None]
    img = 0.72 + 0.80 * (strie[None, :] + 0.08 * np.sin(vv * 9 + strie[None, :] * 20) - 0.5)
    if F.c["capelli"] == "ricci-berretto":
        img = 0.86 + 0.30 * (strie[None, :] - 0.5) + 0.03 * np.sin(vv * 7)
    img = img + 0.16 * np.exp(-((vv - 0.55) ** 2) / 0.02)
    atl[0:s, 2 * s:3 * s] = np.clip(img, 0.36, 1.0)[..., None]
    pend = np.gradient(strie) * 3.2
    nn = np.stack([-pend, np.zeros(s), np.ones(s)], axis=1)
    rilievo[0:s, 2 * s:3 * s] = (nn / np.linalg.norm(nn, axis=1, keepdims=True))[None, :, :]

    yy, xx = np.mgrid[0:s, 0:s]
    dx, dy = (xx + 0.5) / s * 2 - 1, 1 - (yy + 0.5) / s * 2
    dy = dy - 0.07
    r = np.hypot(dx, dy)
    a = np.arctan2(dy, dx)
    srgb_lin = lambda c: np.array(lineare(c)[:3])
    occ = np.ones((s, s, 3)) * srgb_lin("#EEE9E4")
    occ *= (1 - 0.28 * gradino(r, 0.55, 1.0))[..., None]
    occ[..., 1:] *= (1 - 0.10 * gradino(np.abs(dx), 0.55, 0.95))[..., None]
    ri = 0.53
    iride = srgb_lin(F.c.get("iride", "#5A3B22"))
    raggi = 0.5 + 0.5 * np.sin(a * 34 + np.sin(a * 11) * 2 + r * 18)
    col_i = iride[None, None, :] * (0.80 + 0.45 * raggi)[..., None]
    col_i = col_i * (0.75 + 0.9 * gradino(-dy / ri, -0.2, 0.9))[..., None]
    col_i = col_i * (1 - 0.65 * gradino(r / ri, 0.72, 1.0))[..., None]
    dentro = gradino(-r, -ri - 0.015, -ri + 0.015)[..., None]
    occ = occ * (1 - dentro) + np.clip(col_i, 0, 1) * dentro
    pup = gradino(-r, -ri * 0.48 - 0.015, -ri * 0.48 + 0.015)[..., None]
    occ = occ * (1 - pup) + 0.004 * pup
    occ *= (1 - 0.42 * gradino(dy, 0.12, 0.62))[..., None]
    for cx, cy_, rr, forza in ((-0.17, 0.17, 0.115, 1.0), (0.17, -0.20, 0.055, 0.55)):
        g = (gradino(-np.hypot(dx - cx, dy - cy_), -rr - 0.02, -rr + 0.02) * forza)[..., None]
        occ = occ * (1 - g) + 1.0 * g
    atl[0:s, 3 * s:4 * s] = occ


def in_srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * np.power(a, 1 / 2.4) - 0.055)


def rasterizza(oggetti):
    """Per ogni texel coperto: posizione, normale, tangenti e chi è (materiale). oggetti = [(M, materiale, uv per faccia)]."""
    S = ATLANTE
    idx_, P, N, T, B, chi = [], [], [], [], [], []
    for m, mat, uvf in oggetti:
        norm = m.normali()
        for faccia, uv in zip(m.f, uvf):
            for k in range(1, len(faccia) - 1):
                tri = (0, k, k + 1)
                p = m.v[[faccia[i] for i in tri]]
                nn = norm[[faccia[i] for i in tri]]
                q = np.array([(uv[i][0] * S, (1 - uv[i][1]) * S) for i in tri])
                d1, d2 = q[1] - q[0], q[2] - q[0]
                det = d1[0] * d2[1] - d1[1] * d2[0]
                if abs(det) < 1e-6:
                    continue
                lo = np.clip(np.floor(q.min(0) - 1).astype(int), 0, S - 1)
                hi = np.clip(np.ceil(q.max(0) + 1).astype(int), 0, S - 1)
                xx, yy = np.meshgrid(np.arange(lo[0], hi[0] + 1) + 0.5, np.arange(lo[1], hi[1] + 1) + 0.5)
                ex, ey = xx.ravel() - q[0, 0], yy.ravel() - q[0, 1]
                b1 = (ex * d2[1] - ey * d2[0]) / det
                b2 = (d1[0] * ey - d1[1] * ex) / det
                b0 = 1 - b1 - b2
                lati = np.array([np.linalg.norm(q[2] - q[1]), np.linalg.norm(q[2] - q[0]), np.linalg.norm(q[1] - q[0])])
                marg = -0.7 * lati / abs(det)
                ok = (b0 >= marg[0]) & (b1 >= marg[1]) & (b2 >= marg[2])
                if not ok.any():
                    continue
                b = np.stack([b0[ok], b1[ok], b2[ok]], axis=1)
                px = (xx.ravel()[ok] - 0.5).astype(int)
                py = (yy.ravel()[ok] - 0.5).astype(int)
                idx_.append(py * S + px)
                P.append(b @ p)
                nb = b @ nn
                N.append(nb / np.maximum(np.linalg.norm(nb, axis=1, keepdims=True), 1e-9))
                # assi della texture: u a destra, v (di Blender) in alto
                du1, dv1 = d1[0] / S, -d1[1] / S
                du2, dv2 = d2[0] / S, -d2[1] / S
                dt = du1 * dv2 - du2 * dv1
                t = ((p[1] - p[0]) * dv2 - (p[2] - p[0]) * dv1) / dt
                bt = ((p[2] - p[0]) * du1 - (p[1] - p[0]) * du2) / dt
                T.append(np.tile(t / (np.linalg.norm(t) + 1e-12), (len(b), 1)))
                B.append(np.tile(bt / (np.linalg.norm(bt) + 1e-12), (len(b), 1)))
                chi += [mat] * len(b)
    return (np.concatenate(idx_), np.concatenate(P), np.concatenate(N), np.concatenate(T), np.concatenate(B), np.array(chi))


def dilata(img, pieno, volte=10):
    img, pieno = img.copy(), pieno.copy()
    for _ in range(volte):
        somma, quanti_ = np.zeros_like(img), np.zeros(pieno.shape)
        for asse, passo in ((0, 1), (0, -1), (1, 1), (1, -1)):
            p = np.roll(pieno, passo, asse)
            somma += np.roll(img, passo, asse) * p[..., None]
            quanti_ += p
        nuovi = ~pieno & (quanti_ > 0)
        img[nuovi] = somma[nuovi] / quanti_[nuovi][:, None]
        pieno |= nuovi
    return img


def texture(F, pezzi, ao):
    """pezzi = [(M, materiale, uv per faccia)]. Ritorna (colore, normali) come immagini 8 bit."""
    S = ATLANTE
    idx, P, N, T, B, chi = rasterizza(pezzi)
    colore = np.ones((S * S, 3))
    normale = np.tile((0.0, 0.0, 1.0), (S * S, 1))
    pieno = np.zeros(S * S, bool)
    # occlusione: un velo di sfocatura toglie il rumore del calcolo
    a = ao.reshape(S, S)
    cop = np.zeros(S * S)
    cop[idx] = 1
    cop = cop.reshape(S, S)
    som, pes = np.zeros((S, S)), np.zeros((S, S))
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            w = math.exp(-(dx * dx + dy * dy) / 3.0)
            som += np.roll(np.roll(a * cop, dy, 0), dx, 1) * w
            pes += np.roll(np.roll(cop, dy, 0), dx, 1) * w
    a = np.where(pes > 0, som / np.maximum(pes, 1e-9), 1).reshape(-1)
    eps = 0.0011
    for mat in np.unique(chi):
        s = chi == mat
        p, n, t, b, i = P[s], N[s], T[s], B[s], idx[s]
        col, _ = dipingi(F, mat, p, n)
        _, h1 = dipingi(F, mat, p + t * eps, n)
        _, h0 = dipingi(F, mat, p - t * eps, n)
        _, v1 = dipingi(F, mat, p + b * eps, n)
        _, v0 = dipingi(F, mat, p - b * eps, n)
        gt, gb = np.clip((h1 - h0) / (2 * eps), -1.1, 1.1), np.clip((v1 - v0) / (2 * eps), -1.1, 1.1)
        nm = np.stack([-gt, -gb, np.ones_like(gt)], axis=1)
        normale[i] = nm / np.linalg.norm(nm, axis=1, keepdims=True)
        occl = 1 - a[i]
        forza = np.array((0.50, 0.74, 0.80)) if mat == "skin" else np.array((0.80, 0.82, 0.80))
        luce = 1 - occl[:, None] * forza
        # un filo di luce dall'alto già dipinta: i volumi restano leggibili anche in ombra
        luce *= (0.925 + 0.075 * np.clip(n[:, 2] * 0.7 + 0.55, 0, 1))[:, None]
        colore[i] = col * luce
        pieno[i] = True
    colore, normale, pieno = colore.reshape(S, S, 3), normale.reshape(S, S, 3), pieno.reshape(S, S)
    colore = dilata(colore, pieno, 8)
    normale = dilata(normale, pieno, 8)
    regione_capelli_occhi(colore, normale, F)
    c8 = (in_srgb(colore) * 255 + 0.5).astype(np.uint8)
    n8 = (np.clip(normale * 0.5 + 0.5, 0, 1) * 255 + 0.5).astype(np.uint8)
    return c8, n8


# ====================================================================== in Blender
MATERIALI = dict(
    sole=("#C9C3B6", 0.75), eyes=("#FFFFFF", 0.22), lashes=("#22150F", 0.7), brows=("#4A3A30", 0.8),
    apron=("#2F5A41", 0.92), straw=("#D9B56A", 0.95), hatband=("#9E3B2C", 0.8), vest=("#572A28", 0.82),
    matita=("#EFD23E", 0.45), legno=("#D8A56C", 0.7), guanto=("#DCC690", 0.75), tasca=("#CDB687", 0.9), vetro=("#BCD8E4", 0.15),
    button=("#D9C9A3", 0.42), coat=("#E3DED2", 0.72), jacket=("#4C5B45", 0.78), belt=("#3A2A1E", 0.45),
    metal=("#AEB4BC", 0.34), cord=("#EDEAF5", 0.7), montatura=("#2A2E36", 0.32), lente=("#A8D8EE", 0.06),
    berretto=("#D9483B", 0.85), propeller=("#E0563F", 0.5), propeller_hub=("#FFC23D", 0.45),
    zaino=("#2B3038", 0.78), zaino_dettaglio=("#8B93A0", 0.35), mouth=("#2E1110", 0.9),
)
MATERIALI.update(risvolto=("#EDE5D2", 0.9), rotolo=("#C7A873", 0.85), cavo=("#4CC3D9", 0.5),
                 sciarpa=("#EFE4CB", 0.95), sciarpa_riga=("#A5533A", 0.95),
                 rovescio_maglia=("#FFFFFF", 0.93), rovescio_jeans=("#FFFFFF", 0.95))
MATERIALI.update(cuoio=("#74492C", 0.55), cuoio_scuro=("#47291A", 0.50), ottone=("#A8945F", 0.35),
                 tester=("#333B47", 0.45), spia=("#8FDC14", 0.35), cavo_rete=("#3F7FB0", 0.5))
COME_BASE = dict(skin=0.58, hair=0.66, shirt=0.86, trousers=0.9, shoes=0.55)
DOPPI = {"coat", "jacket", "vest", "lente", "straw"}
DA_RICOLORARE = ("skin", "hair", "shirt", "trousers", "shoes")
SENZA_ATLANTE = {"lente", "zaino_dettaglio"}
SENZA_RILIEVO = {"lente", "zaino_dettaglio", "eyes", "lashes", "brows", "mouth"}


def tinta_di(F, nome):
    """(colore, ruvidità) di un materiale per questo personaggio."""
    if nome == "hair-cards":
        nome = "hair"
    if nome in COME_BASE:
        return F.colori[nome], COME_BASE[nome]
    tinta, ruvido = MATERIALI[nome]
    abito = F.c["abito"]
    if nome.startswith("rovescio_"):  # il rovescio della stessa stoffa: più chiaro, o più scuro se "rovescio" è negativo
        k = F.c.get("rovescio", 0.24)
        base = F.colori["shirt" if nome == "rovescio_maglia" else "trousers"]
        tinta = "#" + "".join(f"{round(c + ((255 if k > 0 else 0) - c) * abs(k)):02X}"
                              for c in bytes.fromhex(base[1:]))
    if nome == "brows":
        tinta = F.c.get("brows", tinta)
    if nome == "button" and abito == "amal":
        tinta = "#FFC23D"
    if nome == "button" and abito == "tullio":
        tinta = "#D9B56A"
    if nome == "cord" and abito == "ada":
        tinta = "#23272F"
    tinta = F.c.get("tinte", {}).get(nome, tinta)
    return tinta, ruvido


RUVIDI = dict(skin=0.76, hair=0.76, **{"hair-cards": 0.80}, shirt=0.82, trousers=0.93, shoes=0.40, coat=0.74, eyes=0.26,
              lashes=0.6, brows=0.8, mouth=0.5, button=0.35, metal=0.30, montatura=0.28, propeller=0.45,
              propeller_hub=0.4, cord=0.5, sole=0.8, belt=0.4)


def mappa_ruvidita(F, pezzi):
    """Ruvidità e metallo nello stesso spazio del colore: pelle viva, occhi lucidi, stoffe opache."""
    S = ATLANTE
    idx, P, _, _, _, chi = rasterizza(pezzi)
    ru, me = np.full(S * S, 0.8), np.zeros(S * S)
    pieno = np.zeros(S * S, bool)
    for mat in np.unique(chi):
        s = chi == mat
        r = np.full(s.sum(), RUVIDI.get(mat, MATERIALI.get(mat, (None, 0.7))[1]))
        p = P[s]
        if mat == "skin":
            occhi = F.z["occhi"]
            davanti = gradino(F.CT[1] - p[:, 1], 0.02, 0.07)
            lucida = (np.exp(-((p[:, 2] - occhi - 0.055) ** 2) / 0.0008) + np.exp(-(((p - F.punta_naso) ** 2).sum(1)) / 0.0004))
            r = r - 0.13 * np.clip(lucida, 0, 1) * davanti + 0.09 * rumore(p, 140, 31) + 0.05 * rumore(p, 420, 32)
        elif mat in ("trousers", "shirt", "coat"):
            r = r + 0.06 * rumore(p, 90, 33)
        elif mat == "shoes":
            r = r + 0.16 * rumore(p, 70, 34)
        capelli = mat in ("hair", "hair-cards")
        if capelli and F.c.get("opachi"):
            r = r + 0.16
        ru[idx[s]] = np.clip(r, 0.05, 1)
        me[idx[s]] = 0.7 if mat == "metal" else (0.12 if F.c.get("opachi") else 0.4) if capelli else 0.0
        pieno[idx[s]] = True
    img = np.stack([np.ones(S * S), ru, me], axis=1).reshape(S, S, 3)
    img = dilata(img, pieno.reshape(S, S), 8)
    s4 = S // 4
    # capelli opachi: in controluce la ciocca resta del suo colore, non diventa brizzolata
    img[0:s4, 2 * s4:3 * s4] = (1.0, 0.92, 0.12) if F.c.get("opachi") else (1.0, RUVIDI["hair"], 0.4)
    img[0:s4, 3 * s4:S] = (1.0, RUVIDI["eyes"], 0.0)
    return (img * 255 + 0.5).astype(np.uint8)


def trasparenza_fili(riccio):
    """Alfa del riquadro dei capelli: fili separati, di lunghezze diverse, che sfumano in punta."""
    s = ATLANTE // 4
    rng = np.random.default_rng(17)
    liscio = lambda passo: np.interp(np.arange(s), np.arange(0, s + passo, passo), rng.random(len(range(0, s + passo, passo))))
    fili = liscio(3) * 0.75 + liscio(9) * 0.25
    lunghi = 0.62 + 0.42 * liscio(5)
    fase = liscio(14) * 9
    punta = np.linspace(1, 0, s)[:, None]  # riga 0 = punta
    sposta = np.sin(punta * (62 if riccio else 9) + fase[None, :]) * (5.0 if riccio else 1.6) * np.clip(punta * 3, 0, 1)
    x = (np.arange(s)[None, :] + sposta).astype(int) % s
    soglia = 0.30 + 0.30 * np.clip((punta - 0.45) * 2, 0, 1)
    # quattro strisce, una per scheda: ai lati i fili si diradano e si accorciano
    centro = 1 - np.abs((np.arange(s) % (s // 4)) / (s // 4 - 1) * 2 - 1) ** 0.0 if False else 1 - np.abs((np.arange(s) % (s // 4)) / (s // 4 - 1) * 2 - 1) ** 3
    soglia = soglia + 0.34 * (1 - centro[None, :]) ** 1.5
    lunghi = lunghi[x] * (0.55 + 0.45 * centro[None, :])
    a = np.clip((fili[x] - soglia) * 6 + 0.5, 0, 1) * np.clip((lunghi - punta) * 9, 0, 1)
    a = np.maximum(a, np.clip((0.22 - punta) * 8, 0, 1) * np.clip((fili[x] - 0.12) * 6, 0, 1))
    a = np.maximum(a, np.clip((0.12 - punta) * 25, 0, 1))  # alla radice è tutto pieno: lì pescano le calotte
    return (a * 255 + 0.5).astype(np.uint8)


def materiale(F, nome):
    m = bpy.data.materials.get(nome)
    if m:
        return m
    tinta, ruvido = tinta_di(F, nome)
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lineare(tinta)
    b.inputs["Roughness"].default_value = ruvido
    b.inputs["Metallic"].default_value = 0.75 if nome == "metal" else 0.0
    if nome == "zaino_dettaglio":
        b.inputs["Emission Color"].default_value = lineare(tinta)
        b.inputs["Emission Strength"].default_value = 0.8
    if nome == "lente":
        b.inputs["Alpha"].default_value = 0.16
        m.surface_render_method = "BLENDED"
    m.use_backface_culling = nome not in DOPPI
    return m


def uv_automatiche(maglie, rettangolo):
    """Smart UV di un gruppo di maglie, impacchettato nel rettangolo dato. Ritorna le uv per faccia, per maglia."""
    tutto, origine = unite(maglie)
    o = oggetto_blender("uv", tutto)
    me = o.data
    me.uv_layers.new(name="UVMap")
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.selected_objects:
        x.select_set(False)
    o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(68), island_margin=0.006)
    bpy.ops.object.mode_set(mode="OBJECT")
    strato = me.uv_layers.active.data
    uv = np.array([d.uv[:] for d in strato])
    lo, hi = uv.min(0), uv.max(0)
    uv = (uv - lo) / np.maximum(hi - lo, 1e-9)
    x0, y0, x1, y1 = rettangolo
    bordo = 3 / ATLANTE
    uv = np.array((x0 + bordo, y0 + bordo)) + uv * np.array((x1 - x0 - 2 * bordo, y1 - y0 - 2 * bordo))
    per_maglia = [[] for _ in maglie]
    for p, chi in zip(me.polygons, origine):
        per_maglia[chi].append([tuple(uv[i]) for i in p.loop_indices])
    bpy.data.objects.remove(o)
    bpy.data.meshes.remove(me)
    return per_maglia


def crea_nodo(F, nome, pezzi):
    """pezzi = [(M, materiale, uv per faccia)] -> un oggetto (un nodo del GLB)."""
    tutto, origine = unite([p[0] for p in pezzi])
    nomi = []
    for _, mat, _ in pezzi:
        if mat not in nomi:
            nomi.append(mat)
    o = oggetto_blender(nome, tutto, [materiale(F, n) for n in nomi], [nomi.index(pezzi[k][1]) for k in origine])
    me = o.data
    strato = me.uv_layers.new(name="UVMap")
    uvf = [f for p in pezzi for f in p[2]]
    for poligono, uv in zip(me.polygons, uvf):
        for li, q in zip(poligono.loop_indices, uv):
            strato.data[li].uv = q
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    if nome.startswith("hair-") or nome == "mustache":
        # le normali guardano in fuori dalla testa: la chioma prende luce come un volume, non a scaglie
        centro = np.tile(F.CT, (len(tutto.v), 1))
        centro[:, 2] = np.minimum(tutto.v[:, 2], F.CT[2])
        fuori = (tutto.v - centro) / F.RT ** 2
        fuori /= np.maximum(np.linalg.norm(fuori, axis=1, keepdims=True), 1e-9)
        nn = tutto.normali() * 0.45 + fuori * 0.70
        nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
        me.normals_split_custom_set_from_vertices([tuple(q) for q in nn])
    else:
        me.set_sharp_from_angle(angle=math.radians(68))
    if tutto.col is not None:
        att = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        rgba = np.ones((len(tutto.v), 4), np.float32)
        rgba[:, :3] = tutto.col[:, None]
        att.data.foreach_set("color", rgba.ravel())
        me.color_attributes.active_color = att
    # al massimo 4 ossa per vertice
    w = tutto.w.copy()
    soglia = -np.sort(-w, axis=1)[:, 3:4]
    w[(w < soglia) | (w < 0.015)] = 0
    w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    w[w.sum(1) < 0.5, IO["chest"]] = 1
    for k, osso in enumerate(OSSO):
        idx = np.nonzero(w[:, k])[0]
        if not len(idx):
            continue
        g = o.vertex_groups.new(name=osso)
        for i in idx:
            g.add([int(i)], float(w[i, k]), "REPLACE")
    return o


def cuoci_ao(bersagli, nascosti):
    """Occlusione ambientale di Cycles sull'atlante; `nascosti` non fanno ombra."""
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = CAMPIONI_AO
    sc.cycles.device = "CPU"
    sc.world = sc.world or bpy.data.worlds.new("mondo")
    sc.world.light_settings.distance = 0.22
    img = bpy.data.images.new("ao", ATLANTE, ATLANTE, float_buffer=True, is_data=True)
    img.pixels.foreach_set(np.ones(ATLANTE * ATLANTE * 4, np.float32))
    for o in bersagli:
        for m in o.data.materials:
            nt = m.node_tree
            nodo = nt.nodes.get("ao") or nt.nodes.new("ShaderNodeTexImage")
            nodo.name, nodo.image = "ao", img
            nt.nodes.active = nodo
    for o in nascosti:
        o.hide_render = True
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in bersagli:
        o.select_set(True)
    bpy.context.view_layer.objects.active = bersagli[0]
    bpy.ops.object.bake(type="AO", margin=0, use_clear=False)
    for o in nascosti:
        o.hide_render = False
    a = np.empty(ATLANTE * ATLANTE * 4, np.float32)
    img.pixels.foreach_get(a)
    for o in bersagli:
        for m in o.data.materials:
            if m.node_tree.nodes.get("ao"):
                m.node_tree.nodes.remove(m.node_tree.nodes["ao"])
    bpy.data.images.remove(img)
    return a.reshape(ATLANTE, ATLANTE, 4)[::-1, :, 0].astype(float)


def aggiungi_texture(percorso, immagini):
    """Scrive nel GLB le immagini WebP e le aggancia ai materiali (colore = fattore del materiale × texture)."""
    dati = open(percorso, "rb").read()
    n = int.from_bytes(dati[12:16], "little")
    j = json.loads(dati[20:20 + n])
    resto = dati[20 + n:]
    binario = bytearray(resto[8:8 + int.from_bytes(resto[0:4], "little")])
    j["images"], j["textures"] = [], []
    j["samplers"] = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}]
    for k, (nome, byte) in enumerate(immagini):
        while len(binario) % 4:
            binario.append(0)
        j["bufferViews"].append({"buffer": 0, "byteOffset": len(binario), "byteLength": len(byte)})
        binario += byte
        j["images"].append({"name": nome, "mimeType": "image/webp", "bufferView": len(j["bufferViews"]) - 1})
        j["textures"].append({"sampler": 0, "extensions": {"EXT_texture_webp": {"source": k}}})
    for m in j["materials"]:
        nome = m["name"]
        pbr = m.setdefault("pbrMetallicRoughness", {})
        if nome not in SENZA_ATLANTE:
            pbr["baseColorTexture"] = {"index": 0}
        if nome not in SENZA_RILIEVO:
            m["normalTexture"] = {"index": 1}
        if len(immagini) > 2:
            pbr["metallicRoughnessTexture"] = {"index": 2}
            pbr["roughnessFactor"], pbr["metallicFactor"] = 1, 1
        if nome in ("persona-capelli", "hair"):
            m["alphaMode"], m["alphaCutoff"], m["doubleSided"] = "MASK", 0.42, True
    for chiave in ("extensionsUsed", "extensionsRequired"):
        j[chiave] = sorted(set(j.get(chiave, [])) | {"EXT_texture_webp"})
    while len(binario) % 4:
        binario.append(0)
    j["buffers"][0]["byteLength"] = len(binario)
    testo = json.dumps(j, separators=(",", ":")).encode()
    testo += b" " * (-len(testo) % 4)
    totale = 12 + 8 + len(testo) + 8 + len(binario)
    with open(percorso, "wb") as f:
        f.write(b"glTF" + (2).to_bytes(4, "little") + totale.to_bytes(4, "little"))
        f.write(len(testo).to_bytes(4, "little") + b"JSON" + testo)
        f.write(len(binario).to_bytes(4, "little") + b"BIN\0" + bytes(binario))


# ====================================================================== scheletro e animazioni
def ossa_di(F):
    J, k = F.corpo.J, F.corpo
    z = F.z
    hz = z["anca"] - 0.02
    V = lambda p: (float(p[0]), float(p[1]), float(p[2]))
    ossa = [
        ("root", (0, 0, 0), (0, 0, 0.3), None),
        ("hips", (0, float(J["pelvis"][1]), hz), (0, float(J["spine-3"][1]), z["vita"]), "root"),
        ("spine", (0, float(J["spine-3"][1]), z["vita"]), (0, float(J["spine-2"][1]), z["petto"]), "hips"),
        ("chest", (0, float(J["spine-2"][1]), z["petto"]), (0, float(J["neck"][1]), z["collo"] - 0.03), "spine"),
        ("head", V((0, J["neck"][1], J["neck"][2])), (0, float(J["neck"][1]), float(k.cima)), "chest"),
    ]
    for l, s in (("l", 1), ("r", -1)):
        sp, go, po = J[f"{l}-shoulder"], J[f"{l}-elbow"], J[f"{l}-hand"]
        mano = po + np.array((s * 0.035, 0, 0))
        an, gi, ca = J[f"{l}-upper-leg"], J[f"{l}-knee"], J[f"{l}-ankle"]
        avampiede = J[f"{l}-foot-1"]
        punta = J[f"{l}-toe-2-4"]
        ossa += [
            (f"upperarm.{l}", V(sp), V(go), "chest"),
            (f"lowerarm.{l}", V(go), V(po), f"upperarm.{l}"),
            (f"wrist.{l}", V(po), V(mano), f"lowerarm.{l}"),
            (f"hand.{l}", V(mano), V(mano + (s * 0.09, 0, 0)), f"wrist.{l}"),
            (f"upperleg.{l}", V(an), V(gi), "hips"),
            (f"lowerleg.{l}", V(gi), V(ca), f"upperleg.{l}"),
            (f"foot.{l}", V(ca), V(avampiede), f"lowerleg.{l}"),
            (f"toes.{l}", V(avampiede), V(punta), f"foot.{l}"),
        ]
    return ossa


KAYKIT_POSE = {}


def leggi_kaykit(percorso):
    """Campiona le animazioni KayKit: per ogni fotogramma la rotazione in assi del mondo rispetto al riposo."""
    prima = set(bpy.data.objects)
    azioni_prima = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=percorso)
    nuovi = [o for o in bpy.data.objects if o not in prima]
    arm = next(o for o in nuovi if o.type == "ARMATURE")
    for t in list(arm.animation_data.nla_tracks):
        arm.animation_data.nla_tracks.remove(t)
    scelte = {"Idle": "idle", "Walking_A": "walk", "Running_A": "run", "Interact": "interact", "Cheer": "cheer",
              "Sit_Chair_Idle": "sit"}
    fuori = {}
    scala = 0.92 / arm.data.bones["upperleg.l"].head_local.z
    for act in [a for a in bpy.data.actions if a not in azioni_prima]:
        base = act.name.replace("_Rig", "")
        if base not in scelte:
            continue
        arm.animation_data.action = act
        arm.animation_data.action_slot = act.slots[0]
        a, b = (int(round(v)) for v in act.frame_range)
        pose = []
        for f in range(a, b + 1):
            bpy.context.scene.frame_set(f)
            mondo = {}
            for n in OSSO:
                pb, rb = arm.pose.bones[n], arm.data.bones[n]
                mondo[n] = pb.matrix.to_3x3().normalized() @ rb.matrix_local.to_3x3().inverted()
            hips = (arm.pose.bones["hips"].head - arm.data.bones["hips"].head_local) * scala
            pose.append((mondo, hips))
        fuori[scelte[base]] = pose
    for o in nuovi:
        bpy.data.objects.remove(o)
    for act in [a for a in bpy.data.actions if a not in azioni_prima]:
        bpy.data.actions.remove(act)
    mancanti = set(scelte.values()) - set(fuori)
    assert not mancanti, f"animazioni KayKit non trovate: {mancanti}"
    return fuori


def stringi_braccia(mondo, gradi):
    """I personaggi KayKit tengono le braccia larghe: le avviciniamo ai fianchi."""
    for lato, s in (("l", 1), ("r", -1)):
        dire = mondo[f"upperarm.{lato}"] @ Vector((s, 0, 0))
        if dire.z < -0.2:  # solo se il braccio pende
            angolo = min(gradi, max(0, math.degrees(math.acos(max(-1, min(1, -dire.z))))))
            r = giro("Y", s * angolo)
            for n in ("upperarm", "lowerarm", "wrist", "hand"):
                mondo[f"{n}.{lato}"] = r @ mondo[f"{n}.{lato}"]


def mani_morbide(mondo):
    """Polso in linea con l'avambraccio e dita appena piegate verso il fianco: niente mani a ventaglio."""
    for lato, s in (("l", 1), ("r", -1)):
        mondo[f"wrist.{lato}"] = mondo[f"lowerarm.{lato}"] @ Matrix.Identity(3)
        mondo[f"hand.{lato}"] = mondo[f"wrist.{lato}"] @ giro("Y", s * 6)


def stringi_gambe(mondo, gradi):
    for lato, s in (("l", 1), ("r", -1)):
        for n in ("upperleg", "lowerleg"):
            mondo[f"{n}.{lato}"] = giro("Y", s * gradi) @ mondo[f"{n}.{lato}"]


def animazioni(F, arm, ossa, kk, quali):
    padre = {n: p for n, _, _, p in ossa}
    testa_osso = {n: t for n, t, _, _ in ossa}
    anca = testa_osso["upperleg.l"][2]
    sz = anca / 0.92
    stretta = F.c.get("braccia", 31)

    def relative(mondo, hips):
        posa = {}
        for n in OSSO:
            p = padre[n]
            r = mondo[p].inverted() @ mondo[n] if p else mondo[n]
            pos = mondo[p].inverted() @ hips if n == "hips" else None
            posa[n] = (r, pos)
        return posa

    for nome, pose in kk.items():
        if nome not in quali:
            continue
        fotogrammi = []
        for mondo, hips in pose:
            mondo = dict(mondo)
            hips = hips * sz
            if nome in ("idle", "interact"):
                stringi_gambe(mondo, 6)
            if nome in ("idle", "walk", "interact"):
                stringi_braccia(mondo, stretta)
            elif nome == "run":
                stringi_braccia(mondo, stretta * 0.4)
            if nome in ("idle", "walk", "run", "sit"):
                mani_morbide(mondo)
            if nome == "sit":  # anca a 55 cm: seduta di una sedia da 45
                hips = Vector((hips.x, hips.y, 0.55 - anca))
            fotogrammi.append(relative(mondo, hips))
        scrivi_clip(arm, nome, fotogrammi)

    idle = kk["idle"]

    def sopra_idle(t):
        mondo, hips = idle[int(t * (len(idle) - 1))]
        mondo = dict(mondo)
        stringi_gambe(mondo, 6)
        stringi_braccia(mondo, stretta)
        mani_morbide(mondo)
        return relative(mondo, hips * sz)

    onda = lambda t, n=1, fase=0: math.sin(2 * math.pi * (n * t + fase))

    def saluta(t):
        p = sopra_idle(t)
        p["upperarm.r"] = (giro("Y", 12), None)
        p["lowerarm.r"] = (giro("Y", 72 + 22 * onda(t, 3)), None)
        p["wrist.r"] = (giro("X", -70), None)  # palmo in avanti
        p["hand.r"] = (giro("Y", 8 * onda(t, 3, 0.15)), None)
        p["head"] = (p["head"][0] @ giro("Y", -5), None)
        return p

    def parla(t):
        p = sopra_idle(t)
        for lato, s, fase in (("l", 1, 0.0), ("r", -1, 0.5)):
            alza = 0.5 + 0.5 * onda(t, 2, fase)
            p[f"upperarm.{lato}"] = (giro("Z", -s * 18) @ giro("Y", s * 68), None)
            p[f"lowerarm.{lato}"] = (giro("Z", -s * (48 + 34 * alza)), None)
            p[f"wrist.{lato}"] = (giro("Y", s * 6 * onda(t, 4, fase)), None)
            p[f"hand.{lato}"] = (Matrix.Identity(3), None)
        p["head"] = (giro("X", 4 * onda(t, 2)) @ giro("Z", 6 * onda(t, 1)), None)
        return p

    def lavora(t):
        p = sopra_idle(t)
        for lato, s, fase in (("l", 1, 0.0), ("r", -1, 0.5)):
            p[f"upperarm.{lato}"] = (giro("Z", -s * 30) @ giro("Y", s * 66), None)
            p[f"lowerarm.{lato}"] = (giro("Z", -s * (50 + 6 * onda(t, 3, fase))) @ giro("X", -(22 + 5 * onda(t, 6, fase))), None)
            p[f"wrist.{lato}"] = (Matrix.Identity(3), None)
            p[f"hand.{lato}"] = (giro("X", 10 * onda(t, 6, fase)), None)
        p["chest"] = (giro("X", 7), None)
        p["head"] = (giro("X", 16 + 3 * onda(t, 1)), None)
        return p

    for nome, durata, posa in (("wave", 1.6, saluta), ("talk", 2.4, parla), ("work", 2.0, lavora)):
        if nome in quali:
            clip(arm, nome, durata, posa)


# ====================================================================== costruzione
RETTANGOLI = dict(testa=(0.0, 0.5, 0.5, 1.0), abiti=(0.0, 0.0, 0.625, 0.5), varie=(0.625, 0.0, 1.0, 0.75))


def falda_sulle_gambe(F, pezzi):
    """Camici e capi lunghi: la falda segue le cosce, e la gamba che sta sempre coperta si toglie."""
    lunghi = [m for m, mat, _ in pezzi if mat == "coat"]
    gambe = [(k, p) for k, p in enumerate(pezzi) if p[1] == "trousers"]
    if not lunghi or not gambe:
        return pezzi
    gamba, _ = unite([p[0] for _, p in gambe])
    albero = KDTree(len(gamba.v))
    for i, q in enumerate(gamba.v):
        albero.insert(Vector(q), i)
    albero.balance()
    anca = F.z["anca"] + 0.03
    for m in lunghi:  # pesi presi dai 24 punti di gamba più vicini, sfumati sotto l'anca
        for i, q in enumerate(m.v):
            t = min(1.0, max(0.0, (anca - q[2]) / 0.09))
            if t == 0:
                continue
            vicini = albero.find_n(Vector(q), 24)
            q_w = np.array([1 / (d + 0.01) ** 2 for _, _, d in vicini])
            nuovo = (gamba.w[[j for _, j, _ in vicini]] * q_w[:, None]).sum(0) / q_w.sum()
            m.w[i] = m.w[i] * (1 - t) + nuovo * t
            if F.c["abito"] == "ada":  # camice lungo: pende dai fianchi, o da seduti si gonfia a pallone
                # davanti in alto, dove la stoffa è vicina alle cosce, le segue: il passo non la buca
                dietro = float(gradino(q[1] - F.cy, -0.05, 0.07))
                k = t * (0.92 * dietro + 0.64 * (1 - dietro) * float(gradino(anca - q[2], 0.08, 0.30)))
                m.w[i] *= 1 - k
                m.w[i, IO["hips"]] += k
    if F.c["abito"] == "ada":  # la falda non segue le gambe: sotto restano intere, o camminando si vedrebbe il vuoto
        return pezzi
    telo = unite(lunghi)[0].bvh()
    orlo = min(m.v[:, 2].min() for m in lunghi)
    fuori = []  # punti di gamba che si vedono a riposo
    coperte = {}
    for k, (m, _, _) in gambe:
        for n, faccia in enumerate(m.f):
            c = m.v[faccia].mean(0)
            a, b, d = (m.v[faccia[i]] for i in (0, 1, 2))
            nn = np.cross(b - a, d - a)
            nn /= max(np.linalg.norm(nn), 1e-9)
            if nn[0] * c[0] * 0.3 + nn[1] * c[1] < 0:  # verso dall'asse del corpo in fuori
                nn = -nn
            colpo = telo.ray_cast(Vector(c + nn * 0.001), Vector(nn), 0.14)[0]
            dietro = telo.ray_cast(Vector(c), Vector((0, 1, 0)), 0.2)[0]
            coperte[(k, n)] = colpo is not None or (dietro is not None and c[1] > 0)
            if not coperte[(k, n)] or c[2] < orlo + 0.05:
                fuori.append(c)
    visibili = KDTree(len(fuori))
    for i, q in enumerate(fuori):
        visibili.insert(Vector(q), i)
    visibili.balance()
    nuovi = list(pezzi)
    tolte = 0
    for k, (m, mat, uv) in gambe:
        tieni = [n for n, faccia in enumerate(m.f)
                 if not coperte[(k, n)] or visibili.find(Vector(m.v[faccia].mean(0)))[2] < 0.045]
        tolte += len(m.f) - len(tieni)
        nuovi[k] = (M(m.v, m.w, [m.f[n] for n in tieni], m.uv, m.col), mat, [uv[n] for n in tieni])
    print("  falda: tolte", tolte, "facce di gamba coperte", flush=True)
    return nuovi


def chiudi_labbra(o, base, zona, sotto):
    """A bocca chiusa il labbro di sotto combacia con quello di sopra: niente fessure né puntini agli angoli."""
    usi = {}
    for p in o.data.polygons:
        for chiave in p.edge_keys:
            usi[chiave] = usi.get(chiave, 0) + 1
    bordo = {i for chiave, n in usi.items() if n == 1 for i in chiave}
    sopra = sorted((base[i, 0], base[i, 2]) for i in bordo if zona[i] and not sotto[i])
    if len(sopra) < 3:
        return
    xs, zs = np.array(sopra).T
    for i in bordo:
        if zona[i] and sotto[i]:
            base[i, 2] = float(np.interp(base[i, 0], xs, zs)) + 0.0002
            o.data.vertices[i].co[2] = base[i, 2]


def sopracciglia_forme(F, v, muove):
    """Sopracciglia alzate (sorpresa, domanda) e aggrottate: si muovono con la pelle che hanno intorno."""
    su, giu, somma = np.zeros_like(v), np.zeros_like(v), np.zeros(len(v))
    for arcata, s in zip(F.arcate, (1, -1)):  # i punti vanno dal naso alla tempia
        passi = np.linspace(0, len(arcata) - 1, 60)
        linea = np.stack([np.interp(passi, np.arange(len(arcata)), arcata[:, i]) for i in range(3)], axis=1)
        d = np.linalg.norm(v[:, None, :] - linea[None, :, :], axis=2)
        t = passi[d.argmin(1)] / (len(arcata) - 1)
        # sfumatura larga: la maglia del viso ha lati di un centimetro, uno stacco netto fa un'aletta
        peso = np.clip((0.032 - d.min(1)) / 0.024, 0, 1) ** 1.2 * muove
        occhio, r = F.corpo.occhi["l" if s > 0 else "r"]
        peso *= np.clip((v[:, 2] - occhio[2] - r * 0.6) / 0.012, 0, 1)  # la palpebra resta dov'è
        somma += peso
        su[:, 2] += 0.0062 * (1 - 0.25 * t) * peso
        giu[:, 0] -= s * 0.0014 * (1 - t) * peso
        giu[:, 1] -= 0.0007 * (1 - t) * peso
        giu[:, 2] += (-0.0056 * (1 - t) ** 1.5 + 0.0015 * t ** 2) * peso
    quanti = np.maximum(somma, 1)[:, None]  # in mezzo alla fronte le due parti non si sommano
    return su / quanti, giu / quanti


def palpebre_chiuse(F, o, base, lid, ciglia, bulbi):
    """«palpebre-chiuse»: la palpebra alta e le ciglia scendono sopra il bulbo fin oltre l'orlo di quella bassa.

    L'apertura dell'occhio si misura in angoli, guardando verso il centro del bulbo; in fondo si controlla, da più
    parti, che a occhi chiusi del bulbo non si veda più niente.
    """
    facce = [list(p.vertices) for p in o.data.polygons]
    occhio_ = [all(bulbi[i] for i in f) for f in facce]
    senza_ciglia = [n for n, f in enumerate(facce) if not all(ciglia[i] for i in f)]
    albero = BVHTree.FromPolygons([Vector(q) for q in base], [facce[n] for n in senza_ciglia])
    chiuso = base.copy()
    for s in (1, -1):
        c, r = F.corpo.occhi["l" if s > 0 else "r"]

        def verso_di(giro, alzo):  # direzione dal centro dell'occhio: giro verso la tempia o il naso, alzo in su
            return np.array((math.cos(alzo) * math.sin(giro), -math.cos(alzo) * math.cos(giro), math.sin(alzo)))

        def colpo(giro, alzo):
            u = verso_di(giro, alzo)
            return albero.ray_cast(Vector(c + u * 0.08), Vector(-u), 0.08)

        # l'apertura si misura in angoli, guardando ogni volta verso il centro: così comprende anche gli angoli
        # dell'occhio, che da davanti non si vedono
        colonne, alto, basso = np.radians(np.linspace(-85, 85, 69)), [], []
        for giro in colonne:
            # l'orlo di sotto non scende oltre i 43 gradi: più giù è uno spiraglio nella maglia
            visto = [t for t in np.radians(np.linspace(-65, 65, 131))
                     if (n := colpo(giro, t)[2]) is not None and occhio_[senza_ciglia[n]]]
            alto.append(max(visto) if visto else np.nan)
            basso.append(max(min(visto), -0.75) if visto else np.nan)
        aperte = ~np.isnan(alto)
        colonne_, alto, basso = colonne[aperte], np.array(alto)[aperte], np.array(basso)[aperte]
        for orlo_ in (alto, basso, alto, basso):  # senza denti, o la palpebra scende a scatti
            orlo_[1:-1] = (orlo_[:-2] + 2 * orlo_[1:-1] + orlo_[2:]) / 4
        orlo_sotto = []  # quanto sporge l'orlo di sotto: la palpebra che scende gli passa davanti
        for giro, t in zip(colonne_, basso):
            q = colpo(giro, t - 0.09)[0]
            orlo_sotto.append(float(np.linalg.norm(np.array(q) - c)) if q is not None else r * 1.1)
        d = base - c
        lungo_d = np.maximum(np.linalg.norm(d, axis=1), 1e-9)
        giro = np.arctan2(d[:, 0], -d[:, 1])
        alzo = np.arcsin(np.clip(d[:, 2] / lungo_d, -1, 1))
        su = np.interp(giro, colonne_, alto)
        giu = np.interp(giro, colonne_, basso)
        orlo_sotto = np.interp(giro, colonne_, orlo_sotto)
        # dieci gradi oltre l'orlo di sotto, per sovrapporsi anche visti dal basso; negli angoli stretti meno
        scende = su - giu + 0.19 * np.clip((su - giu) / 0.40, 0, 1)
        # agli angoli la discesa sfuma, fuori dall'occhio non si muove niente
        scende *= np.clip(1 - np.maximum(colonne_[0] - giro, giro - colonne_[-1]) / 0.30, 0, 1)
        # solo la pelle della palpebra: radice del naso e arcata, più lontane dal bulbo, stanno ferme
        vicino = lid * np.clip((1.9 - lungo_d / r) / 0.45, 0, 1) * (d[:, 1] < 0)
        peso = np.clip((su + 0.85 - alzo) / 0.65, 0, 1)
        peso = peso * peso * (3 - 2 * peso) * vicino * ((alzo > (su + giu) / 2 - 0.08) | (ciglia & (alzo > giu + 0.2)))
        # la palpebra bassa sale appena: chiude gli spiragli agli angoli
        sale = np.clip(1 - np.abs(alzo - giu) / 0.45, 0, 1) * np.clip((su - giu) / 0.40, 0, 1) * vicino * (peso == 0) * ~ciglia
        for i in np.nonzero(sale > 0.1)[0]:
            chiuso[i] = c + verso_di(giro[i], alzo[i] + 0.07 * sale[i]) * max(float(lungo_d[i]), r * 1.06)
        muovi = np.nonzero(peso * scende > 0.015)[0]
        for i in muovi:  # giù lungo una sfera appena più larga del bulbo, sopra l'orlo di sotto
            w = float(peso[i])
            davanti_di = min(float(orlo_sotto[i]), 1.45 * r) + (0.0016 if ciglia[i] else 0.0006)
            # chi scende si stende sul bulbo: tenendo la sua sporgenza l'arcata farebbe una visiera
            disteso = max(davanti_di, r * 1.10)
            raggio = float(lungo_d[i]) * (1 - w) + min(max(float(lungo_d[i]), disteso), disteso + 0.08 * r) * w
            arrivo = max(alzo[i] - scende[i] * w, min(alzo[i], giu[i] - 0.22))  # mai oltre l'orlo di sotto
            chiuso[i] = c + verso_di(giro[i], arrivo) * raggio
        # lo spostamento si stende sui vicini: un salto fra un punto che scende e uno fermo fa una scheggia
        vicini_ = [set() for _ in base]
        for f in facce:
            for k in range(len(f)):
                vicini_[f[k]].add(f[k - 1]), vicini_[f[k - 1]].add(f[k])
        molli = np.nonzero((vicino > 0) & ~ciglia & (peso < 0.9) & (alzo > giu + 0.05))[0]
        for _ in range(10):
            delta_ = chiuso - base
            for i in molli:
                chiuso[i] = base[i] + delta_[i] * 0.35 + np.mean(delta_[list(vicini_[i])], axis=0) * 0.65
        muovi = np.union1d(muovi, molli)
        # le facce tese sul bulbo non devono affondarci: i loro punti mossi escono quanto serve
        mossi = set(muovi.tolist())
        tese = [f for f, e in zip(facce, occhio_) if not e and any(i in mossi for i in f)]
        pesi_ = [(a, b, 1 - a - b) for a in np.linspace(0, 1, 7) for b in np.linspace(0, 1, 7) if a + b <= 1.0001]
        for _ in range(6):
            fuori = {}
            for f in tese:
                for k in range(1, len(f) - 1):
                    t = (f[0], f[k], f[k + 1])
                    for bari in pesi_:
                        q = sum(chiuso[i] * b for i, b in zip(t, bari)) - c
                        lungo = float(np.linalg.norm(q))
                        if q[1] < 0 and abs(q[2]) < 0.8 * r and lungo < r * 1.04:
                            for i, b in zip(t, bari):
                                if i in mossi and b > 0.15:
                                    fuori[i] = max(fuori.get(i, 0.0), r * 1.045 - lungo)
            if not fuori:
                break
            for i, quanto in fuori.items():
                q = chiuso[i] - c
                chiuso[i] = chiuso[i] + q / np.linalg.norm(q) * quanto
        # controllo: da davanti, di lato, da sopra e da sotto del bulbo non si vede niente
        prima_ = BVHTree.FromPolygons([Vector(q) for q in base], facce)
        raggi = []
        for imbardata, alzata in ((0, 0), (35, 0), (-35, 0), (0, 20), (0, -20)):
            a, b = math.radians(imbardata), math.radians(alzata)
            v_ = Vector((-math.sin(a) * math.cos(b), math.cos(a) * math.cos(b), -math.sin(b)))
            raggi += [(Vector((c[0] + px, c[1] - r * 0.8, c[2] + pz)) - v_ * 0.3, v_)
                      for px in np.linspace(-1.0, 1.0, 41) * r for pz in np.linspace(-0.9, 0.9, 37) * r]
        for giro_di in range(4):
            dopo = BVHTree.FromPolygons([Vector(q) for q in chiuso], facce)
            spie = [(o_, v_) for o_, v_ in raggi if (n := dopo.ray_cast(o_, v_, 1.0)[2]) is not None and occhio_[n]]
            if not spie or giro_di == 3:
                break
            for o_, v_ in spie:  # uno spiraglio all'angolo: la faccia che lì copriva resta dov'era
                n = prima_.ray_cast(o_, v_, 1.0)[2]
                if n is not None and not occhio_[n]:
                    chiuso[facce[n]] = base[facce[n]]
        print(f"  palpebre {'sx' if s > 0 else 'dx'}: punti {len(muovi)}, raggi sul bulbo a occhi chiusi {len(spie)}",
              flush=True)
    return chiuso - base


def forme_viso(F, o, v, muove, lid, ciglia, bulbi):
    """Forme leggere sul viso: la bocca che parla (aperta, tonda, stretta, premuta), sorriso, broncio e sopracciglia."""
    fx, fz = F.fessura
    largo_bocca = float(fx.max())
    x, y, z = v.T
    zs = np.interp(x, fx, fz)
    labbra = muove & (np.abs(x) < 0.012) & (np.abs(z - zs) < 0.006)
    davanti = np.clip((y[labbra].min() + 0.065 - y) / 0.03, 0, 1) * muove
    sotto = z < zs - 0.0012
    # Sulla fessura la quota non basta (le labbra si sfiorano): ogni punto segue il labbro a cui è legato
    # lungo la maglia, partendo da quelli sicuramente sopra o sotto.
    lati = np.array([e.vertices[:] for e in o.data.edges])
    vicini = [[] for _ in v]
    for a, b in lati:
        d = float(np.linalg.norm(v[a] - v[b]))
        vicini[a].append((b, d)), vicini[b].append((a, d))
    orlo = muove & (np.abs(z - zs) < 0.0045) & (np.abs(x) < largo_bocca + 0.004)
    lontano = {int(i): 0.0 for i in np.nonzero(muove & ~orlo)[0]}
    coda = [(0.0, i) for i in lontano]
    heapq.heapify(coda)
    while coda:
        d, a = heapq.heappop(coda)
        if d > lontano[a]:
            continue
        for b, passo in vicini[a]:
            if orlo[b] and d + passo < lontano.get(int(b), np.inf):
                lontano[int(b)] = d + passo
                sotto[b] = sotto[a]
                heapq.heappush(coda, (d + passo, int(b)))

    fondo = zs - z
    largo = largo_bocca * (1 + 0.7 * np.clip(fondo / 0.025, 0, 1))  # il mento è più largo delle labbra
    mascella = (np.clip(1 - (x / largo) ** 2, 0, 1) ** 0.7 * np.clip((0.058 - fondo) / 0.026, 0, 1)
                * davanti * sotto)
    sopra = (np.clip(1 - (x / largo_bocca) ** 2, 0, 1) * np.clip(1 - (z - zs) / 0.008, 0, 1)
             * davanti * ~sotto)
    aperta = np.zeros_like(v)
    aperta[:, 2] = -0.0068 * mascella + 0.0012 * sopra
    aperta[:, 1] = 0.0012 * mascella

    sorriso = np.zeros_like(v)
    for s in (1, -1):
        angolo = np.exp(-((x - s * largo_bocca) ** 2 + (z - np.interp(largo_bocca, fx, fz)) ** 2)
                        / (2 * 0.0085 ** 2)) * davanti
        gota = np.exp(-((x - s * 0.031) ** 2 + (z - zs - 0.022) ** 2) / (2 * 0.012 ** 2)) * davanti
        sorriso[:, 0] += s * 0.0018 * angolo
        sorriso[:, 1] += 0.0010 * angolo - 0.0007 * gota
        sorriso[:, 2] += 0.0036 * angolo + 0.0013 * gota

    # Forme in più per il parlato: «mouth-open» fa la A, qui la O/U (labbra raccolte in avanti), la E/I (tirate) e la M.
    labbro = np.exp(-((z - zs) / 0.010) ** 2) * np.clip(1 - (x / (largo_bocca * 1.5)) ** 2, 0, 1) * davanti
    tonda = np.zeros_like(v)
    tonda[:, 0] = -0.36 * x * labbro
    tonda[:, 1] = -0.0038 * labbro * np.clip(1 - (x / largo_bocca) ** 2, 0, 1) + 0.0006 * mascella
    tonda[:, 2] = -0.0048 * mascella + 0.0012 * sopra

    stretta = np.zeros_like(v)
    stretta[:, 2] = -0.0026 * mascella + 0.0017 * sopra
    for s in (1, -1):
        angolo = np.exp(-((x - s * largo_bocca) ** 2 + (z - np.interp(largo_bocca, fx, fz)) ** 2)
                        / (2 * 0.0085 ** 2)) * davanti
        stretta[:, 0] += s * 0.0030 * angolo
        stretta[:, 1] += 0.0012 * angolo

    # «bocca-m»: labbra premute (M, B, P), assottigliate e un poco in dentro.
    orli = np.exp(-((z - zs) / 0.006) ** 2) * np.clip(1 - (x / largo_bocca) ** 2, 0, 1) ** 0.5 * davanti
    premuta = np.zeros_like(v)
    premuta[:, 1] = 0.0022 * orli
    premuta[:, 2] = np.where(sotto, 0.0015, -0.0012) * orli

    # «bocca-giu»: angoli in giù e mento che sale, per il fastidio e il dispiacere.
    imbronciata = np.zeros_like(v)
    for s in (1, -1):
        angolo = np.exp(-((x - s * largo_bocca) ** 2 + (z - np.interp(largo_bocca, fx, fz)) ** 2)
                        / (2 * 0.0090 ** 2)) * davanti
        imbronciata[:, 0] += s * 0.0004 * angolo
        imbronciata[:, 2] -= 0.0042 * angolo
    imbronciata[:, 2] += 0.0011 * np.exp(-(x ** 2 + (z - zs + 0.013) ** 2) / (2 * 0.008 ** 2)) * davanti

    su, corrucciate = sopracciglia_forme(F, v, muove)

    base = np.array([p.co[:] for p in o.data.vertices])
    chiudi_labbra(o, base, orlo & (davanti > 0), sotto)
    chiuse = palpebre_chiuse(F, o, base, lid, ciglia, bulbi)
    o.shape_key_add(name="Basis", from_mix=False)
    for nome, spinta, riposo in (("mouth-open", aperta, 0.0), ("smile", sorriso, 0.3),
                                 ("bocca-tonda", tonda, 0.0), ("bocca-stretta", stretta, 0.0),
                                 ("bocca-m", premuta, 0.0), ("bocca-giu", imbronciata, 0.0),
                                 ("sopracciglia-su", su, 0.0), ("sopracciglia-giu", corrucciate, 0.0),
                                 ("palpebre-chiuse", chiuse, 0.0)):
        forma = o.shape_key_add(name=nome, from_mix=False)
        spinta[np.linalg.norm(spinta, axis=1) < 0.00025] = 0  # le code sotto il quarto di millimetro pesano e non si vedono
        forma.data.foreach_set("co", (base + spinta).astype(np.float32).ravel())
        forma.value = riposo


def unico(F, nodi, colore, normale, cartella, uscita):
    """Una sola maglia sullo scheletro a 53 ossa, due materiali (corpo e ciocche), colore per vertice."""
    c = F.c
    pezzi = [p for n, lista in nodi.items() for p in lista if p[1] != "lente"]
    pezzi = falda_sulle_gambe(F, pezzi)
    ruvidita = mappa_ruvidita(F, pezzi)
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    avatar = c["abito"] == "avatar"
    di_nodo = [n for n, lista in nodi.items() for p in lista if p[1] != "lente"]
    gruppi_ = {}
    for n, (m, mat, uv) in zip(di_nodo, pezzi):
        m.viso = n in ("skin-head", "mustache") or (n == "face" and mat in ("brows", "hair"))  # le sole parti che le espressioni muovono
        if not avatar:
            chiave = (c["id"], "persona-capelli" if mat == "hair-cards" else "persona")
        elif n == "backpack":  # nodo a parte: il gioco lo può nascondere quando si sta seduti
            chiave = ("backpack", "persona")
        elif n.startswith("hair-"):
            chiave = (n, "hair")
            if mat == "hair":  # la calotta pesca nel cuore opaco della striscia di ciocche
                uv = [[(q[0], 0.753 + (q[1] - 0.75) * 0.08) for q in f] for f in uv]
        else:  # i materiali da ricolorare restano separati, il resto ha il colore per vertice
            chiave = ("corpo", mat if mat in DA_RICOLORARE else "persona")
        gruppi_.setdefault(chiave[0], []).append((chiave[1], m, mat, uv))

    materiali = {}

    def materiale_di(nome):
        if nome not in materiali:
            mm = bpy.data.materials.new(nome)
            mm.use_nodes = True
            b = mm.node_tree.nodes["Principled BSDF"]
            tinta = lineare(tinta_di(F, nome.replace("-ciocche", ""))[0]) if nome.startswith(DA_RICOLORARE) else (1, 1, 1, 1)
            b.inputs["Base Color"].default_value = (*tinta[:3], 1)
            b.inputs["Roughness"].default_value = 1.0
            mm.use_backface_culling = False
            materiali[nome] = mm
        return materiali[nome]

    arm = scheletro53.armatura(F.corpo.J, F.corpo.occhi)
    totale = 0
    for nodo, parti in gruppi_.items():
        nomi = list(dict.fromkeys(p[0] for p in parti))
        tinte, di_chi = [], []
        for nome, m, mat, _ in parti:
            col = np.asarray(m.col if m.col is not None else np.ones(len(m.v)))[:, None] * np.ones((1, 3))
            if not nome.startswith(DA_RICOLORARE):
                col = col * np.array(lineare(tinta_di(F, mat)[0])[:3])[None, :]
            tinte.append(col)
            di_chi.append(nomi.index(nome))
        tutto, origine = unite([p[1] for p in parti])
        totale += tutto.quanti()
        o = oggetto_blender(nodo, tutto, [materiale_di(n) for n in nomi], [di_chi[k] for k in origine])
        me = o.data
        strato = me.uv_layers.new(name="UVMap")
        uvf = [f for p in parti for f in p[3]]
        for poligono, uv in zip(me.polygons, uvf):
            for li, q in zip(poligono.loop_indices, uv):
                strato.data[li].uv = q
        me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
        me.set_sharp_from_angle(angle=math.radians(68))
        # capelli: le normali guardano fuori dalla testa, la chioma prende luce come un volume
        capelli_v = np.concatenate([np.full(len(p[1].v), p[2] in ("hair", "hair-cards")) for p in parti])
        base_n = np.array([v.normal[:] for v in me.vertices])
        fuori = (tutto.v - F.CT) / F.RT ** 2
        fuori /= np.maximum(np.linalg.norm(fuori, axis=1, keepdims=True), 1e-9)
        morbide = base_n * 0.45 + fuori * 0.70
        morbide /= np.maximum(np.linalg.norm(morbide, axis=1, keepdims=True), 1e-9)
        angoli = [tuple(morbide[li.vertex_index]) if capelli_v[li.vertex_index] else tuple(me.corner_normals[li.index].vector)
                  for li in me.loops]
        me.normals_split_custom_set(angoli)
        att = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        rgba = np.ones((len(tutto.v), 4), np.float32)
        rgba[:, :3] = np.clip(np.concatenate(tinte), 0, 1)
        att.data.foreach_set("color", rgba.ravel())
        me.color_attributes.active_color = att

        dove = np.concatenate([p[1].dove_pesa if len(getattr(p[1], "dove_pesa", ())) == len(p[1].v) else p[1].v
                               for p in parti])
        w53 = scheletro53.converti(tutto.w, trasferisci(F.corpo.kd53, F.corpo.p53, dove), OSSO)
        rigidi = np.concatenate([np.full(len(p[1].v), getattr(p[1], "rigido", False)) for p in parti])
        w53[rigidi] = 0
        w53[rigidi, scheletro53.NOMI.index("spine_03")] = 1
        palpebre = np.concatenate([np.full(len(p[1].v), p[2] in ("skin", "lashes")) for p in parti])
        con_lid = scheletro53.con_palpebre(w53, tutto.v, F.corpo.occhi, palpebre)
        if c.get("palpebra"):
            for k, lato_ in enumerate("lr"):
                centro = F.corpo.occhi[lato_][0]
                quota = con_lid[:, len(scheletro53.NOMI) + k]
                for i in np.nonzero(quota > 0.01)[0]:
                    a = math.radians(c["palpebra"]) * quota[i]
                    d = tutto.v[i] - centro
                    me.vertices[i].co = (centro[0] + d[0], centro[1] + d[1] * math.cos(a) - d[2] * math.sin(a),
                                         centro[2] + d[1] * math.sin(a) + d[2] * math.cos(a))
        bulbi = np.concatenate([np.full(len(p[1].v), p[2] == "eyes") for p in parti])
        scheletro53.gruppi(o, scheletro53.con_occhi(con_lid, bulbi & (tutto.v[:, 0] > 0), bulbi & (tutto.v[:, 0] <= 0)))
        o.parent = arm
        mod = o.modifiers.new("scheletro", "ARMATURE")
        mod.object = arm
        muove = np.concatenate([np.full(len(p[1].v), getattr(p[1], "viso", False)) for p in parti])
        if muove.any():
            ciglia = np.concatenate([np.full(len(p[1].v), p[2] == "lashes") for p in parti])
            pelle = np.concatenate([np.full(len(p[1].v), p[2] == "skin") for p in parti])
            forme_viso(F, o, tutto.v, muove, (pelle & muove) | ciglia, ciglia, bulbi)
    fatte = scheletro53.porta(arm, CARTELLA_MOVIMENTI, c["clip"], femmina=c["sesso"] < 0.5, braccia=c.get("accosta", 0), gambe=c.get("gambe", 0), scelte=c.get("movimenti"),
                              passo=None if avatar else {"walk": 1.2})  # i personaggi del gioco camminano a 1,2 m/s
    bpy.context.scene.frame_set(0)
    for t in arm.animation_data.nla_tracks:
        t.mute = False
    percorso = f"{uscita}/{c['id']}.glb"
    bpy.ops.export_scene.gltf(
        filepath=percorso, export_format="GLB", export_yup=True, export_apply=False, export_animations=True,
        export_animation_mode="NLA_TRACKS", export_force_sampling=True, export_optimize_animation_size=True,
        export_def_bones=False, export_extras=False, export_cameras=False, export_lights=False,
        export_morph=True, export_morph_normal=False, export_morph_animation=False,
        export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_texcoords=True, export_normals=True,
    )
    alfa = np.full(colore.shape[:2], 255, np.uint8)
    s4 = ATLANTE // 4
    alfa[0:s4, 2 * s4:3 * s4] = trasparenza_fili(c.get("riccio", False))
    Image.fromarray(np.dstack([colore, alfa])).save(f"{cartella}/c.webp", quality=80, alpha_quality=90, method=6,
                                                  exact=True)
    # il file unico è al limite: rilievo più piccolo (l'avatar, sempre in primo piano, lo tiene un po' più grande)
    lato_n = ATLANTE if c.get("definito") else 768 if avatar else 512
    Image.fromarray(normale).resize((lato_n, lato_n), Image.LANCZOS).save(f"{cartella}/n.webp", quality=72, method=6)
    Image.fromarray(ruvidita).resize((ATLANTE // 2, ATLANTE // 2), Image.LANCZOS).save(f"{cartella}/r.webp", quality=80,
                                                                                    method=6)
    aggiungi_texture(percorso, [("colore", open(f"{cartella}/c.webp", "rb").read()),
                                ("rilievo", open(f"{cartella}/n.webp", "rb").read()),
                                ("ruvidita", open(f"{cartella}/r.webp", "rb").read())])
    print("  nodi", {n: sum(p[1].quanti() for p in parti) for n, parti in gruppi_.items()}, flush=True)
    print(f"FATTO {c['id']}: triangoli {totale}, KB {os.path.getsize(percorso) // 1024}, "
          f"clip {fatte}", flush=True)


def costruisci(c, kaykit_glb, uscita):
    global DETTAGLIO
    # nella versione leggera l'avatar porta nel file cinque pettinature: ciascun pezzo deve costare meno
    DETTAGLIO = RICHIESTO * (0.82 if c["abito"] == "avatar" else 1.0)
    azzera()
    kk = None if c.get("fuso") else leggi_kaykit(kaykit_glb)
    F = Figura(c)
    abito = c["abito"]
    T = lambda n: int(n * DETTAGLIO * MISURA)
    F.manica, F.orlo, F.vita_calzoni, F.orlo_calzoni, F.vita_cintura = 0, 0, 0, 0, 0
    z = F.z
    xs, xg, xp = F.x_spalla, F.x_gomito, F.x_polso
    F.manica = {"avatar": xg + 0.060, "nives": xg - 0.015, "amal": xs + (xg - xs) * 0.6 - 0.015, "lina": xp + 0.006, "teo": xg + 0.030,
               "vera": xg + 0.012, "elio": xg + 0.030}.get(abito, xp - 0.014)
    F.orlo = {"avatar": z["anca"] - 0.005, "nives": z["anca"] + 0.04, "tullio": z["pancia"] - 0.04, "miro": z["anca"] - 0.005,
              "amal": z["pancia"] - 0.03, "ada": z["pancia"] - 0.03, "rocco": z["anca"] + 0.015, "lina": z["anca"] - 0.100, "teo": z["anca"] - 0.005,
              "vera": z["pancia"] - 0.035, "elio": z["pancia"] - 0.045}[abito]
    F.vita_calzoni = z["pancia"] + {"tullio": 0.045, "amal": 0.05, "ada": 0.012, "rocco": 0.03, "teo": 0.03, "vera": 0.04, "elio": 0.04}.get(abito, 0.02)
    F.vita_cintura = z["pancia"] + (0.028 if abito == "tullio" else 0.022)
    F.orlo_calzoni = z["caviglia"] - 0.005

    testa(F, max(T(4700 if c.get("fuso") else 3400), int(1140 * min(1.0, 2 * RICHIESTO))))  # il viso non scende mai sotto il leggibile
    prepara_viso(F)
    apri_fessura(F)
    fondo_bocca(F)
    occhi_e_viso(F, "hair" if abito == "avatar" else "brows")
    vesti(F)
    # tutto quello che i capelli lunghi non devono attraversare
    ostacoli = [F.corpo.maglia] + [m for n in ("shirt", "hoodie", "coat", "jacket", "vest", "apron", "overalls", "backpack")
                                   if n in F.nodi and n != "backpack" for m, _, _ in F.nodi[n]]
    F.albero_vestito = unite(ostacoli)[0].bvh()
    acconciature(F)

    # ---- UV
    uv_di = {}
    for gruppo, rett in RETTANGOLI.items():
        elenco = [(n, i) for n, pezzi in F.nodi.items() for i, (_, _, g) in enumerate(pezzi) if g == gruppo]
        if elenco:
            for chiave, uv in zip(elenco, uv_automatiche([F.nodi[n][i][0] for n, i in elenco], rett)):
                uv_di[chiave] = uv
    nodi = {}
    for n, pezzi in F.nodi.items():
        lista = []
        for i, (m, mat, g) in enumerate(pezzi):
            uv = uv_di.get((n, i))
            if uv is None:
                uv = [[tuple(m.uv[q]) for q in f] for f in m.f]
            lista.append((m, mat, uv))
        nodi[n] = lista

    # ---- oggetti, occlusione, texture
    oggetti = {n: crea_nodo(F, n, pezzi) for n, pezzi in nodi.items()}
    capelli_alt = [o for n, o in oggetti.items() if n.startswith("hair-")]
    if len(capelli_alt) == 1:
        capelli_alt = []
    fissi = {"face"} | {n for n in oggetti if n.startswith("hair-") or n == "mustache"}
    senza_ombra = capelli_alt + [oggetti[n] for n in ("glasses", "backpack", "hat") if n in oggetti]
    ao = cuoci_ao([o for n, o in oggetti.items() if n not in fissi and n not in ("glasses", "backpack", "hat")], senza_ombra)
    if "hat" in oggetti:
        ao = np.minimum(ao, cuoci_ao([oggetti["hat"]], capelli_alt))
    if "backpack" in oggetti:  # lo zaino si cuoce da solo, poi si sommano le due mappe
        ao = np.minimum(ao, cuoci_ao([oggetti["backpack"]], capelli_alt))
    dipinti = [p for n, pezzi in nodi.items() if n not in fissi and n != "glasses" for p in pezzi]
    dipinti += [p for p in nodi.get("face", []) if p[1] != "eyes"]
    colore, normale = texture(F, dipinti, ao)
    cartella = tempfile.mkdtemp()
    Image.fromarray(colore).save(f"{cartella}/c.webp", quality=84, method=6)
    Image.fromarray(normale).resize((ATLANTE, ATLANTE)).save(f"{cartella}/n.webp", quality=78, method=6)

    if c.get("fuso"):
        unico(F, nodi, colore, normale, cartella, uscita)
        return
    # ---- scheletro e animazioni
    ossa = ossa_di(F)
    arm = scheletro("rig", ossa)
    for o in oggetti.values():
        o.parent = arm
        mod = o.modifiers.new("scheletro", "ARMATURE")
        mod.object = arm
    animazioni(F, arm, ossa, kk, c["clip"])
    bpy.context.scene.frame_set(0)
    for t in arm.animation_data.nla_tracks:
        t.mute = False
    percorso = f"{uscita}/{c['id']}.glb"
    bpy.ops.export_scene.gltf(
        filepath=percorso, export_format="GLB", export_yup=True, export_apply=False, export_animations=True,
        export_animation_mode="NLA_TRACKS", export_force_sampling=True, export_optimize_animation_size=True,
        export_def_bones=False, export_extras=False, export_cameras=False, export_lights=False,
        export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_texcoords=True, export_normals=True,
    )
    aggiungi_texture(percorso, [("colore", open(f"{cartella}/c.webp", "rb").read()),
                                ("rilievo", open(f"{cartella}/n.webp", "rb").read())])
    tri = {n: sum(m.quanti() for m, _, _ in p) for n, p in nodi.items()}
    totale = sum(tri.values())
    capelli_ = [v for n, v in tri.items() if n.startswith("hair-")]
    visibili = totale - sum(capelli_) + (max(capelli_) if capelli_ else 0)
    print(f"FATTO {c['id']}: triangoli visibili {visibili}, totali {totale}, KB {os.path.getsize(percorso) // 1024}", tri,
          flush=True)


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    KAYKIT, USCITA, SOLO = sys.argv[1], sys.argv[2], sys.argv[3:]
    os.makedirs(USCITA, exist_ok=True)
    for c in PERSONE:
        if not SOLO or c["id"] in SOLO:
            costruisci(c, KAYKIT, USCITA)
