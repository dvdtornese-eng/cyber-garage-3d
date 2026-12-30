"""Tre strumenti da banco di Cyber Garage: oscilloscopio, alimentatore e monitor, un GLB ciascuno.

Uso:  python strumenti_banco.py <cartella di uscita> [nome ...]
      nomi: prop-oscilloscope  prop-power-supply  prop-monitor   (senza nomi li costruisce tutti)
      poi si passa ottimizza.mjs sulla cartella.

Misure in metri, coordinate del GLB (Y alto, davanti +Z), origine al centro della base.
Ogni GLB ha due materiali: «superficie» (atlante 512 px: colore con ombre di contatto cotte,
ruvidezza/metallo 256 px, mappa normale 512 px, ombre dei pezzi piccoli nei colori di vertice)
e «schermo» (immagine che fa luce, sotto un vetro lucido).

FONTI: tutto è costruito e disegnato qui (geometrie, immagini, carattere a tratti delle scritte,
cifre a segmenti). Nessun modello, texture o font di terzi. Unico aiuto: comune.py del progetto.
"""
import math
import os
import random
import shutil
import sys
import tempfile

QUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, QUI)
sys.dont_write_bytecode = True

import bpy  # va importato prima di mathutils
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageDraw, ImageFilter

from comune import azzera, lineare

TMP = tempfile.mkdtemp(prefix="strumenti-")
LATO = 512      # atlante
S = 4           # sovracampionamento del disegno
PAD = 3         # margine tra le isole, in pixel dell'atlante
MAX_TRI = 3000
TAU = math.tau
V = lambda *a: Vector(a)


# ================================================================ carattere a tratti (disegnato qui)
_G = {
    "A": "0,0 0,4 2,6 4,4 4,0|0,2.3 4,2.3", "B": "0,0 0,6 3,6 4,5 4,4 3,3 0,3|3,3 4,2 4,1 3,0 0,0",
    "C": "4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1", "D": "0,0 0,6 2.5,6 4,4.5 4,1.5 2.5,0 0,0",
    "E": "4,6 0,6 0,0 4,0|0,3 3,3", "F": "4,6 0,6 0,0|0,3 3,3",
    "G": "4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1 4,2.8 2.2,2.8", "H": "0,0 0,6|4,0 4,6|0,3 4,3", "I": "0,0 0,6",
    "J": "3,6 3,1 2,0 1,0 0,1", "K": "0,0 0,6|4,6 0,2|1.4,3.4 4,0", "L": "0,6 0,0 3.6,0",
    "M": "0,0 0,6 2.5,2.6 5,6 5,0", "N": "0,0 0,6 4,0 4,6", "O": "1,0 0,1 0,5 1,6 3,6 4,5 4,1 3,0 1,0",
    "P": "0,0 0,6 3,6 4,5 4,4 3,3 0,3", "Q": "1,0 0,1 0,5 1,6 3,6 4,5 4,1 3,0 1,0|2.5,1.5 4.2,-0.2",
    "R": "0,0 0,6 3,6 4,5 4,4 3,3 0,3|2,3 4,0", "S": "4,5 3,6 1,6 0,5 0,4 1,3 3,3 4,2 4,1 3,0 1,0 0,1",
    "T": "0,6 4,6|2,6 2,0", "U": "0,6 0,1 1,0 3,0 4,1 4,6", "V": "0,6 2,0 4,6", "W": "0,6 1.25,0 2.75,4 4.25,0 5.5,6",
    "X": "0,0 4,6|0,6 4,0", "Y": "0,6 2,3 4,6|2,3 2,0", "Z": "0,6 4,6 0,0 4,0",
    "0": "1,0 0,1 0,5 1,6 2.6,6 3.6,5 3.6,1 2.6,0 1,0", "1": "0.2,4.6 1.8,6 1.8,0", "2": "0,5 1,6 3,6 4,5 4,4 0,0 4,0",
    "3": "0,6 4,6 1.8,3.6 3,3.6 4,2.6 4,1 3,0 1,0 0,1", "4": "3,0 3,6 0,1.8 4,1.8",
    "5": "3.8,6 0,6 0,3.4 3,3.4 4,2.4 4,1 3,0 1,0 0,1", "6": "3.6,6 1.6,6 0,4 0,1 1,0 3,0 4,1 4,2.2 3,3.2 0,3.2",
    "7": "0,6 4,6 1.4,0", "8": "1,3 0,4 0,5 1,6 3,6 4,5 4,4 3,3 1,3 0,2 0,1 1,0 3,0 4,1 4,2 3,3",
    "9": "0.4,0 2.4,0 4,2 4,5 3,6 1,6 0,5 0,3.8 1,2.8 4,2.8",
    "a": "0.3,4 2.2,4 3,3.2 3,0|3,2.2 1,2.2 0,1.4 0,0.8 1,0 2,0 3,0.9",
    "b": "0,6 0,0|0,3.2 1,4 2.2,4 3,3.2 3,0.8 2.2,0 1,0 0,0.8", "c": "3,3.4 2.2,4 1,4 0,3 0,1 1,0 2.2,0 3,0.6",
    "d": "3,6 3,0|3,3.2 2,4 0.8,4 0,3.2 0,0.8 0.8,0 2,0 3,0.8",
    "e": "0,2 3,2 3,3.1 2.1,4 0.9,4 0,3.1 0,0.9 0.9,0 2.3,0 3,0.6", "f": "2.4,6 1.6,6 0.9,5.3 0.9,0|0,4 2.2,4",
    "g": "3,4 3,-1 2,-2 0.6,-2|3,3.2 2,4 0.8,4 0,3.2 0,1 0.8,0.2 2,0.2 3,1", "h": "0,6 0,0|0,3 1,4 2.2,4 3,3.2 3,0",
    "i": "0,4 0,0|0,5.6 0,5.7", "j": "1.4,4 1.4,-1.2 0.6,-2 0,-2|1.4,5.6 1.4,5.7", "k": "0,6 0,0|3,4 0,1.4|1.1,2.2 3,0",
    "l": "0,6 0,0.8 0.8,0", "m": "0,0 0,4|0,3.2 0.8,4 1.7,4 2.4,3.2 2.4,0|2.4,3.2 3.2,4 4.1,4 4.8,3.2 4.8,0",
    "n": "0,0 0,4|0,3 1,4 2.2,4 3,3.2 3,0", "o": "0.9,0 0,0.9 0,3.1 0.9,4 2.1,4 3,3.1 3,0.9 2.1,0 0.9,0",
    "p": "0,4 0,-2|0,3.2 1,4 2.2,4 3,3.2 3,0.8 2.2,0 1,0 0,0.8", "q": "3,4 3,-2|3,3.2 2,4 0.8,4 0,3.2 0,0.8 0.8,0 2,0 3,0.8",
    "r": "0,0 0,4|0,2.8 1.2,4 2.4,4", "s": "3,3.4 2.2,4 0.8,4 0,3.2 0.8,2.2 2.2,1.8 3,1 2.2,0 0.8,0 0,0.6",
    "t": "0.9,5.6 0.9,0.8 1.7,0 2.4,0|0,4 2.2,4", "u": "0,4 0,0.8 0.8,0 2,0 3,1|3,4 3,0", "v": "0,4 1.5,0 3,4",
    "w": "0,4 1,0 2.3,3 3.6,0 4.6,4", "x": "0,0 3,4|0,4 3,0", "y": "0,4 1.6,0|3,4 1.0,-1.5 0.3,-2", "z": "0,4 3,4 0,0 3,0",
    ".": "0,0 0,0.1", ",": "0.4,0.3 0,-1.1", ":": "0,0.8 0,0.9|0,3.6 0,3.7", "-": "0,2.8 2.4,2.8", "−": "0,2.8 3.4,2.8",
    "+": "0,2.8 3.4,2.8|1.7,1.1 1.7,4.5", "/": "0,-0.3 3,6.3", "·": "0,2.8 0,2.9",
    "%": "0,0 4,6|0.8,6 0,5.2 0.8,4.4 1.6,5.2 0.8,6|3.2,1.6 2.4,0.8 3.2,0 4,0.8 3.2,1.6",
    "(": "1.4,6.4 0,4.5 0,1.5 1.4,-0.4", ")": "0,6.4 1.4,4.5 1.4,1.5 0,-0.4", "~": "0,2.4 0.9,3.4 1.8,3.2 2.6,2.4 3.4,2.3 4.2,3.3",
    "=": "0,2 3,2|0,3.8 3,3.8", "<": "3,4.6 0,2.8 3,1", ">": "0,4.6 3,2.8 0,1", "_": "0,-0.4 3.4,-0.4",
    "\"": "0,6 0,4.6|1.4,6 1.4,4.6", "'": "0,6 0,4.6", "#": "1,0 1.6,6|3,0 3.6,6|0,2 4.4,2|0.2,4 4.6,4",
    "Ω": "0,0 1.3,0 1.3,1 0,2.6 0,4.4 1.4,6 3.6,6 5,4.4 5,2.6 3.7,1 3.7,0 5,0",
}
GLIFI = {}
for _k, _v in _G.items():
    tratti = [[tuple(map(float, p.split(","))) for p in t.split()] for t in _v.split("|")]
    GLIFI[_k] = (max(x for t in tratti for x, _ in t), tratti)


def larghezza_testo(s, h, passo=1.7):
    u = h / 6
    return sum((GLIFI[c][0] if c in GLIFI else 2.0) + passo for c in s) * u - passo * u


# ================================================================ isole dell'atlante e disegno
def _rgb(c):
    return np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255 if isinstance(c, str) else np.array(c, np.float32)


def _rumore(h, w, cella, rnd):
    """Rumore morbido 0 ± 1: macchie larghe `cella` pixel."""
    a = rnd.standard_normal((max(2, int(h / cella) + 2), max(2, int(w / cella) + 2))).astype(np.float32)
    im = Image.fromarray(a, "F").resize((w, h), Image.BICUBIC)
    return np.asarray(im, np.float32)


class Tela:
    """Un rettangolo disegnabile in unità vere (a verso destra, b verso l'alto)."""

    def __init__(self, nome, a0, a1, b0, b1, base="#808080", ruvido=0.6, metallo=0.0, dens=1.0, fisso=None,
                 ao=False, grana=0.025):
        self.nome, self.a0, self.a1, self.b0, self.b1 = nome, a0, a1, b0, b1
        self.base, self.ruvido, self.metallo, self.dens, self.fisso, self.ao, self.grana = base, ruvido, metallo, dens, fisso, ao, grana
        self.rect = None      # (x, y, w, h) nell'atlante
        self.coperture = []   # zone dove l'ombra cotta va ignorata (ci stanno sopra pulsanti con la stessa UV)

    def apri(self, W, H, seme=1):
        self.W, self.H = W, H
        rnd = np.random.default_rng(seme)
        self.col = np.tile(_rgb(self.base), (H, W, 1))
        self.rou = np.full((H, W), self.ruvido, np.float32)
        self.met = np.full((H, W), self.metallo, np.float32)
        self.alt = np.zeros((H, W), np.float32)  # altezza in mm
        if self.grana:
            n = _rumore(H, W, 2.5 * S, rnd) * 0.6 + _rumore(H, W, 22 * S, rnd) * 0.8
            self.col *= (1 + n * self.grana)[:, :, None]
            self.rou += _rumore(H, W, 14 * S, rnd) * 0.035
        return self

    # --- unità → pixel
    def X(self, a):
        return (a - self.a0) / (self.a1 - self.a0) * self.W

    def Y(self, b):
        return (self.b1 - b) / (self.b1 - self.b0) * self.H

    def L(self, l):
        return l / (self.a1 - self.a0) * self.W

    def uv(self, a, b):
        """Punto (a, b) → pixel dell'atlante."""
        x, y, w, h = self.rect
        return (x + (a - self.a0) / (self.a1 - self.a0) * w, y + (self.b1 - b) / (self.b1 - self.b0) * h)

    # --- pittura
    def _stendi(self, box, disegna, c=None, ru=None, m=None, h=None, alfa=1.0, aggiungi=False, sfuma=0.0):
        x0, y0, x1, y1 = (int(math.floor(box[0])) - 2, int(math.floor(box[1])) - 2,
                          int(math.ceil(box[2])) + 2, int(math.ceil(box[3])) + 2)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, self.W), min(y1, self.H)
        if x1 <= x0 or y1 <= y0:
            return
        im = Image.new("L", (x1 - x0, y1 - y0), 0)
        disegna(ImageDraw.Draw(im), x0, y0)
        if sfuma:
            im = im.filter(ImageFilter.GaussianBlur(sfuma))
        k = np.asarray(im, np.float32) / 255 * alfa
        z = (slice(y0, y1), slice(x0, x1))
        if c is not None:
            self.col[z] += (_rgb(c) - self.col[z]) * k[:, :, None]
        if ru is not None:
            self.rou[z] += (ru - self.rou[z]) * k
        if m is not None:
            self.met[z] += (m - self.met[z]) * k
        if h is not None:
            if aggiungi:
                self.alt[z] += h * k
            else:
                self.alt[z] += (h - self.alt[z]) * k

    def rett(self, a0, b0, a1, b1, rag=0.0, **st):
        box = (self.X(a0), self.Y(b1), self.X(a1), self.Y(b0))
        rr = self.L(rag)
        self._stendi(box, lambda d, ox, oy: d.rounded_rectangle(
            (box[0] - ox, box[1] - oy, box[2] - ox, box[3] - oy), rr, fill=255), **st)

    def cornice(self, a0, b0, a1, b1, sp, rag=0.0, **st):
        box = (self.X(a0), self.Y(b1), self.X(a1), self.Y(b0))
        rr, w = self.L(rag), max(1, round(self.L(sp)))
        self._stendi(box, lambda d, ox, oy: d.rounded_rectangle(
            (box[0] - ox, box[1] - oy, box[2] - ox, box[3] - oy), rr, outline=255, width=w), **st)

    def disco(self, a, b, r, **st):
        x, y, rx = self.X(a), self.Y(b), self.L(r)
        ry = r / (self.b1 - self.b0) * self.H
        self._stendi((x - rx, y - ry, x + rx, y + ry), lambda d, ox, oy: d.ellipse(
            (x - rx - ox, y - ry - oy, x + rx - ox, y + ry - oy), fill=255), **st)

    def linea(self, punti, sp, **st):
        p = [(self.X(a), self.Y(b)) for a, b in punti]
        w = max(self.L(sp), 1.0)
        box = (min(x for x, _ in p) - w, min(y for _, y in p) - w, max(x for x, _ in p) + w, max(y for _, y in p) + w)

        def f(d, ox, oy):
            q = [(x - ox, y - oy) for x, y in p]
            d.line(q, fill=255, width=max(1, round(w)))
            for x, y in q:
                d.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=255)
        self._stendi(box, f, **st)

    def poligono(self, punti, **st):
        p = [(self.X(a), self.Y(b)) for a, b in punti]
        box = (min(x for x, _ in p), min(y for _, y in p), max(x for x, _ in p), max(y for _, y in p))
        self._stendi(box, lambda d, ox, oy: d.polygon([(x - ox, y - oy) for x, y in p], fill=255), **st)

    def arco(self, a, b, r, g0, g1, sp, **st):
        """Arco in gradi matematici (0 = destra, antiorario)."""
        n = max(6, int(abs(g1 - g0) / 6))
        self.linea([(a + r * math.cos(math.radians(g0 + (g1 - g0) * i / n)),
                     b + r * math.sin(math.radians(g0 + (g1 - g0) * i / n))) for i in range(n + 1)], sp, **st)

    def testo(self, a, b, s, h, c="#1D2229", dove="c", peso=0.145, passo=1.7, **st):
        """Scritta con maiuscole alte `h`; b è il centro delle maiuscole."""
        tot = larghezza_testo(s, h, passo)
        x = a - tot / 2 if dove == "c" else (a - tot if dove == "r" else a)
        u, base = h / 6, b - h / 2
        for ch in s:
            if ch in GLIFI:
                w, tratti = GLIFI[ch]
                for t in tratti:
                    self.linea([(x + px * u, base + py * u) for px, py in t], h * peso, c=c, **st)
            else:
                w = 2.0
            x += (w + passo) * u

    # --- particolari
    def vite(self, a, b, r, giro=0.6):
        self.disco(a, b, r * 1.55, c="#000000", alfa=0.28)
        self.disco(a, b, r * 1.3, h=-0.5, c="#5A5F66", alfa=0.6)
        self.disco(a, b, r, c="#AEB4BB", ru=0.32, m=0.9, h=0.35)
        for g in (giro, giro + math.pi / 2):
            dx, dy = math.cos(g) * r * 0.7, math.sin(g) * r * 0.7
            self.linea([(a - dx, b - dy), (a + dx, b + dy)], r * 0.26, c="#2A2D32", h=-0.35, ru=0.6)

    def feritoia(self, a0, b0, a1, b1):
        rag = min(a1 - a0, b1 - b0) / 2
        self.rett(a0, b0 - 0.0007, a1, b1 - 0.0007, rag, c="#FFFFFF", alfa=0.18)
        self.rett(a0, b0, a1, b1, rag, c="#07080A", ru=0.85, m=0.0, h=-1.4)

    def graffi(self, n, seme=7, chiaro="#FFFFFF", forza=0.16):
        rnd = random.Random(seme)
        wa, hb = self.a1 - self.a0, self.b1 - self.b0
        for _ in range(n):
            a, b = self.a0 + rnd.random() * wa, self.b0 + rnd.random() * hb
            g, l = rnd.random() * math.pi, rnd.uniform(0.004, 0.022)
            self.linea([(a, b), (a + math.cos(g) * l, b + math.sin(g) * l * 0.4)], 0.00025, c=chiaro,
                       alfa=forza * rnd.uniform(0.5, 1.3), ru=0.3)

    def usura_bordi(self, n, seme=3, c="#C9CDD2", bordi="tlrb", metallo=0.8):
        """Piccole scrostature vicino agli spigoli, dove la vernice si consuma."""
        rnd = random.Random(seme)
        wa, hb = self.a1 - self.a0, self.b1 - self.b0
        for _ in range(n):
            lato = rnd.choice(bordi)
            t, d = rnd.random(), abs(rnd.gauss(0, 0.0014))
            a, b = {"t": (self.a0 + t * wa, self.b1 - d), "b": (self.a0 + t * wa, self.b0 + d),
                    "l": (self.a0 + d, self.b0 + t * hb), "r": (self.a1 - d, self.b0 + t * hb)}[lato]
            r = rnd.uniform(0.0003, 0.0011)
            self.poligono([(a + r * math.cos(k * TAU / 5) * rnd.uniform(0.4, 1.8),
                            b + r * math.sin(k * TAU / 5) * rnd.uniform(0.3, 1.0)) for k in range(5)],
                          c=c, m=metallo, ru=0.38, alfa=rnd.uniform(0.35, 0.85))

    def sporco(self, a, b, r, forza=0.10, c="#2A2118"):
        self.disco(a, b, r, c=c, alfa=forza, sfuma=self.L(r) * 0.45)

    def spazzolato(self, forza=0.05, seme=4):
        rnd = np.random.default_rng(seme)
        righe = np.asarray(Image.fromarray(rnd.standard_normal((self.H // 2 + 1, self.W // (60 * 1) + 2)).astype(np.float32), "F")
                           .resize((self.W, self.H), Image.BILINEAR), np.float32)
        self.col *= (1 + righe * forza)[:, :, None]
        self.rou += righe * 0.05


class Atlante:
    def __init__(self):
        self.isole = {}

    def isola(self, nome, a0, a1, b0, b1, **kv):
        t = Tela(nome, a0, a1, b0, b1, **kv)
        self.isole[nome] = t
        return t

    def tinta(self, nome, colore, ruvido, metallo=0.0, px=(18, 18), grana=0.03):
        return self.isola(nome, 0, 0.02 * px[0] / px[1], 0, 0.02, base=colore, ruvido=ruvido, metallo=metallo,
                          fisso=px, grana=grana)

    def impacca(self):
        """Trova la densità più alta a cui tutte le isole stanno in 512 px (profilo a gradini)."""
        def prova(k):
            dim = []
            for t in self.isole.values():
                w, h = t.fisso or (max(8, int((t.a1 - t.a0) * t.dens * k)), max(8, int((t.b1 - t.b0) * t.dens * k)))
                dim.append((t, w, h))
            if any(w + 2 * PAD > LATO or h + 2 * PAD > LATO for _, w, h in dim):
                return None
            cielo = np.zeros(LATO, np.int32)
            posti = {}
            for t, w, h in sorted(dim, key=lambda d: (-d[2], -d[1], d[0].nome)):
                W, H = w + 2 * PAD, h + 2 * PAD
                alti = np.lib.stride_tricks.sliding_window_view(cielo, W).max(axis=1)
                x = int(np.argmin(alti))
                y = int(alti[x])
                if y + H > LATO:
                    return None
                cielo[x:x + W] = y + H
                posti[t.nome] = (x + PAD, y + PAD, w, h)
            return posti

        lo, hi, meglio = 100.0, 8000.0, None
        for _ in range(30):
            k = (lo + hi) / 2
            p = prova(k)
            if p:
                lo, meglio = k, (p, k)
            else:
                hi = k
        posti, self.k = meglio
        for n, r in posti.items():
            self.isole[n].rect = r

    def apri(self):
        for i, t in enumerate(self.isole.values()):
            t.apri(t.rect[2] * S, t.rect[3] * S, seme=i + 11)

    def componi(self, ao):
        """Riduce le isole e le incolla. Rende colore, orm e normale come array (512, 512, 3)."""
        col = np.zeros((LATO, LATO, 3), np.float32)
        orm = np.zeros((LATO, LATO, 3), np.float32)
        nor = np.zeros((LATO, LATO, 3), np.float32) + (0.5, 0.5, 1.0)
        for t in self.isole.values():
            x, y, w, h = t.rect

            def giu(a):
                return np.asarray(Image.fromarray(a.astype(np.float32), "F").resize((w, h), Image.BOX), np.float32)

            c = np.dstack([giu(t.col[:, :, i]) for i in range(3)]).clip(0, 1)
            if t.ao:
                o = ao[y:y + h, x:x + w].copy()
                m = Image.new("L", (w, h), 0)
                d = ImageDraw.Draw(m)
                for ca0, cb0, ca1, cb1 in t.coperture:
                    (px0, py0), (px1, py1) = t.uv(ca0, cb1), t.uv(ca1, cb0)
                    d.rectangle((px0 - x - 0.5, py0 - y - 0.5, px1 - x + 0.5, py1 - y + 0.5), fill=255)
                o = np.where(np.asarray(m) > 0, 0.97, o)
                f = 0.24 + 0.76 * np.power(o.clip(0, 1), 1.15)
                lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4) * f[:, :, None]
                c = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin.clip(0), 1 / 2.4) - 0.055)
            o3 = np.dstack([np.ones((h, w), np.float32), giu(t.rou).clip(0.05, 1), giu(t.met).clip(0, 1)])
            alt = giu(t.alt)
            passo_a = (t.a1 - t.a0) / w * 1000  # mm per pixel
            passo_b = (t.b1 - t.b0) / h * 1000
            p = np.pad(alt, 1, mode="edge")
            dx = (p[1:-1, 2:] - p[1:-1, :-2]) / (2 * passo_a)
            dy = (p[2:, 1:-1] - p[:-2, 1:-1]) / (2 * passo_b)
            n = np.dstack([-dx * 0.8, dy * 0.8, np.ones_like(dx)])
            n /= np.linalg.norm(n, axis=2)[:, :, None]
            for dest, a in ((col, c), (orm, o3), (nor, n * 0.5 + 0.5)):
                dest[y - PAD:y + h + PAD, x - PAD:x + w + PAD] = np.pad(a, ((PAD, PAD), (PAD, PAD), (0, 0)), mode="edge")
        return col, orm, nor


# ================================================================ maglia
class Parte:
    def __init__(self, nome, mat=0, ao=False, angolo=50):
        self.nome, self.mat, self.ao, self.angolo = nome, mat, ao, angolo
        self.v, self.f, self._i = [], [], {}

    def _vert(self, p):
        k = (round(p[0], 6), round(p[1], 6), round(p[2], 6))
        if k not in self._i:
            self._i[k] = len(self.v)
            self.v.append(Vector(p))
        return self._i[k]

    def faccia(self, punti, uv, fuori=None):
        """Faccia antioraria vista da fuori; `fuori` è una direzione che la orienta se serve. `uv` in pixel."""
        idx, uvs = [], []
        for p, u in zip(punti, uv):
            i = self._vert(p)
            if i not in idx:
                idx.append(i)
                uvs.append(u)
        if len(idx) < 3:
            return
        if fuori is not None:
            n = Vector((0, 0, 0))
            for k in range(len(idx)):
                a, b = self.v[idx[k]], self.v[idx[(k + 1) % len(idx)]]
                n += a.cross(b)
            if n.dot(fuori) < 0:
                idx.reverse()
                uvs.reverse()
        self.f.append((idx, uvs))


class Modello:
    def __init__(self, nome, atlante):
        self.nome, self.A = nome, atlante
        self.parti = []

    def parte(self, nome, **kv):
        p = Parte(nome, **kv)
        self.parti.append(p)
        return p


# --- proiezioni: punto 3D → (a, b) dell'isola, lette «da fuori»
DAVANTI = lambda p: (p.x, p.y)
DIETRO = lambda p: (-p.x, p.y)
DESTRA = lambda p: (-p.z, p.y)
SINISTRA = lambda p: (p.z, p.y)
SOPRA = lambda p: (p.x, -p.z)


def piana(isola, proj):
    return lambda pts: [isola.uv(*proj(p)) for p in pts]


def campione(isola):
    """Tutta la faccia dentro un quadratino di tinta unita (con un filo di estensione per le normali)."""
    def f(pts):
        x, y, w, h = isola.rect
        c = sum(pts, Vector()) / len(pts)
        n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
        asse = max(range(3), key=lambda i: abs(n[i]))
        i, j = [k for k in range(3) if k != asse]
        m = max(max(abs(p[i] - c[i]), abs(p[j] - c[j])) for p in pts) or 1
        return [(x + w / 2 + (p[i] - c[i]) / m * w * 0.3, y + h / 2 - (p[j] - c[j]) / m * h * 0.3) for p in pts]
    return f


def anello(w, h, r, z, cx=0.0, cy=0.0, k=3):
    """Rettangolo dagli angoli tondi nel piano XY, antiorario visto da +Z."""
    r = max(min(r, w / 2 - 1e-5, h / 2 - 1e-5), 1e-5)
    out = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        ox, oy = cx + sx * (w / 2 - r), cy + sy * (h / 2 - r)
        for i in range(k + 1):
            a = math.radians(a0 + 90 * i / k)
            out.append(V(ox + r * math.cos(a), oy + r * math.sin(a), z))
    return out


def loft(anelli, scegli, centro=None, chiuso_a=None, chiuso_b=None):
    """Fasce tra anelli consecutivi. `scegli(punti, fascia)` rende (parte, funzione_uv)."""
    n = len(anelli[0])
    for k in range(len(anelli) - 1):
        for i in range(n):
            j = (i + 1) % n
            q = [anelli[k][i], anelli[k][j], anelli[k + 1][j], anelli[k + 1][i]]
            parte, uv = scegli(q, k)
            parte.faccia(q, uv(q))
    for tappo, a, inverso in ((chiuso_a, anelli[0], True), (chiuso_b, anelli[-1], False)):
        if tappo:
            pts = list(reversed(a)) if inverso else list(a)
            parte, uv = tappo
            parte.faccia(pts, uv(pts))


def guscio(M, w, h, r, z_dietro, z_davanti, cy, smusso, isole, cx=0.0):
    """Cassa: sezione tonda vista di fronte, spigoli smussati, facce su isole diverse. Davanti resta aperta:
    la chiudono il pannello e la cornice."""
    su = M.parte("guscio", ao=True)
    giu = M.parte("fondo")
    s = smusso
    an = [anello(w - 2 * s, h - 2 * s, r - s, z_dietro, cx, cy), anello(w - s * 0.6, h - s * 0.6, r - s * 0.3, z_dietro + s * 0.3, cx, cy),
          anello(w, h, r, z_dietro + s, cx, cy), anello(w, h, r, z_davanti - s, cx, cy),
          anello(w - 2 * s, h - 2 * s, r - s, z_davanti, cx, cy)]

    def scegli(q, k):
        c = (q[0] + q[1]) / 2
        e = q[1] - q[0]
        nx, ny = e.y, -e.x  # fuori, per un giro antiorario
        if ny > abs(nx) * 0.99:
            return su, piana(isole["sopra"], SOPRA)
        for lato, verso, proj in (("destra", nx, DESTRA), ("sinistra", -nx, SINISTRA)):
            if verso > abs(ny) * 0.99:
                t = isole[lato]
                return (giu, campione(t)) if t.fisso else (su, piana(t, proj))
        return giu, campione(isole["fondo"])

    loft(an, scegli, chiuso_a=(su, piana(isole["dietro"], DIETRO)))
    return su


def cornice(M, parte, w, h, r, z0, z1, sp, smusso, cy, uv, cx=0.0, ri=None, k=3):
    """Telaio rettangolare (paraurti, cornice dello schermo) da z0 a z1, largo sp."""
    s = smusso
    ri = max(r - sp, 0.0015) if ri is None else ri
    an = [anello(w, h, r, z0, cx, cy, k), anello(w, h, r, z1 - s, cx, cy, k),
          anello(w - 2 * s, h - 2 * s, r - s, z1, cx, cy, k),
          anello(w - 2 * sp + 2 * s, h - 2 * sp + 2 * s, ri + s, z1, cx, cy, k),
          anello(w - 2 * sp, h - 2 * sp, ri, z1 - s, cx, cy, k), anello(w - 2 * sp, h - 2 * sp, ri, z0, cx, cy, k)]
    loft(an, lambda q, _: (parte, uv))


def rettangolo(parte, isola, x0, y0, x1, y1, z, proj=DAVANTI):
    q = [V(x0, y0, z), V(x1, y0, z), V(x1, y1, z), V(x0, y1, z)]
    parte.faccia(q, piana(isola, proj)(q), V(0, 0, 1))


def base_asse(asse):
    """Terna destra (u, v, asse)."""
    a = Vector({"x": (1, 0, 0), "y": (0, 1, 0), "z": (0, 0, 1)}[asse] if isinstance(asse, str) else asse).normalized()
    ref = V(0, 1, 0) if abs(a.y) < 0.9 else V(0, 0, -1)
    u = ref.cross(a).normalized()
    return u, a.cross(u), a


def tornio(parte, centro, asse, profilo, n, uv, fase=0.0, scanalo=(), passo=0.9, tappo_fine=None, tappo_inizio=None):
    """Solido di rotazione: profilo = [(raggio, quota)]. `scanalo` = indici di anelli zigrinati."""
    u, v, a = base_asse(asse)
    c = Vector(centro)
    an = []
    for k, (r, t) in enumerate(profilo):
        giro = []
        for i in range(n):
            g = fase + TAU * i / n
            rr = r * (passo if (k in scanalo and i % 2) else 1.0)
            giro.append(c + a * t + u * (rr * math.cos(g)) + v * (rr * math.sin(g)))
        an.append(giro)
    for k in range(len(an) - 1):
        f = uv[k] if isinstance(uv, list) else uv
        for i in range(n):
            j = (i + 1) % n
            q = [an[k][i], an[k][j], an[k + 1][j], an[k + 1][i]]
            parte.faccia(q, f(q, k, i) if getattr(f, "cilindrica", False) else f(q))
    if tappo_fine:
        tappo_fine[0].faccia(an[-1], tappo_fine[1](an[-1]), a)
    if tappo_inizio:
        tappo_inizio[0].faccia(an[0], tappo_inizio[1](an[0]), -a)
    return an


def tubo(parte, punti, raggio, n, uv, tappi=True):
    """Cavo o maniglia: cerchio trascinato lungo una spezzata."""
    pts = [Vector(p) for p in punti]
    an, normale = [], None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        normale = t.orthogonal().normalized() if normale is None else (normale - t * normale.dot(t)).normalized()
        b = t.cross(normale)
        r = raggio[i] if isinstance(raggio, (list, tuple)) else raggio
        an.append([p + normale * r * math.cos(TAU * j / n) + b * r * math.sin(TAU * j / n) for j in range(n)])
    for k in range(len(an) - 1):
        for j in range(n):
            q = [an[k][j], an[k][(j + 1) % n], an[k + 1][(j + 1) % n], an[k + 1][j]]
            parte.faccia(q, uv(q))
    if tappi:
        parte.faccia(list(reversed(an[0])), uv(an[0]))
        parte.faccia(an[-1], uv(an[-1]))


def curva(punti, passi):
    p = [Vector(v) for v in punti]
    p = [p[0]] + p + [p[-1]]
    out, n = [], len(p) - 3
    for i in range(passi + 1):
        u = i / passi * n
        k = min(int(u), n - 1)
        t = u - k
        a, b, c, d = p[k], p[k + 1], p[k + 2], p[k + 3]
        out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out


def blocco(parte, x0, y0, z0, x1, y1, z1, uv, smusso=0.0):
    """Parallelepipedo con la faccia davanti smussata (dietro resta aperto se appoggiato)."""
    w, h, cx, cy = x1 - x0, y1 - y0, (x0 + x1) / 2, (y0 + y1) / 2
    if smusso:
        an = [anello(w, h, smusso, z0, cx, cy, 1), anello(w, h, smusso, z1 - smusso, cx, cy, 1),
              anello(w - 2 * smusso, h - 2 * smusso, smusso * 0.6, z1, cx, cy, 1)]
    else:
        an = [anello(w, h, 1e-5, z0, cx, cy, 0), anello(w, h, 1e-5, z1, cx, cy, 0)]
    loft(an, lambda q, _: (parte, uv), chiuso_b=(parte, uv))


def scatola3(parte, centro, dim, uv, rot_x=0.0):
    """Scatola a 6 facce, eventualmente inclinata attorno a X."""
    c = Vector(centro)
    ca, sa = math.cos(rot_x), math.sin(rot_x)

    def p(sx, sy, sz):
        x, y, z = sx * dim[0] / 2, sy * dim[1] / 2, sz * dim[2] / 2
        return c + V(x, y * ca - z * sa, y * sa + z * ca)

    for asse in range(3):
        for s in (-1, 1):
            i, j = [k for k in range(3) if k != asse]
            q = []
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                t = [0, 0, 0]
                t[asse], t[i], t[j] = s, a, b
                q.append(p(*t))
            fuori = (q[0] + q[2]) / 2 - c
            parte.faccia(q, uv(q), fuori)


# ================================================================ pezzi ricorrenti
def pulsante(M, isola, x, y, w, h, z, alto, colore, scritta="", h_testo=0.0036, c_testo="#F4F4F0", ruvido=0.5):
    """Tasto in rilievo che usa lo stesso punto dell'atlante del pannello: colore e scritta si dipingono lì."""
    p = M.parte("pulsante", angolo=55)
    s = min(0.0014, alto * 0.45)
    an = [anello(w, h, 0.0022, z, x, y, 1), anello(w, h, 0.0022, z + alto - s, x, y, 1),
          anello(w - 2 * s, h - 2 * s, 0.0016, z + alto, x, y, 1)]
    uv = piana(isola, DAVANTI)
    loft(an, lambda q, _: (p, uv), chiuso_b=(p, uv))
    isola.coperture.append((x - w / 2, y - h / 2, x + w / 2, y + h / 2))
    disegni = []

    def dipingi():
        isola.rett(x - w / 2 - 0.0004, y - h / 2 - 0.0004, x + w / 2 + 0.0004, y + h / 2 + 0.0004, 0.0022, c=colore, ru=ruvido, m=0.0, h=0.0)
        isola.rett(x - w / 2 + s, y + h / 2 - s - 0.0012, x + w / 2 - s, y + h / 2 - s, 0.0006, c="#FFFFFF", alfa=0.12)
        if scritta:
            ht = min(h_testo, (w - 2 * s - 0.001) / max(larghezza_testo(scritta, 1.0, 1.7), 1e-6))
            isola.testo(x, y, scritta, ht, c=c_testo, peso=0.16)
    return dipingi


def manopola(M, x, y, z, r, alto, fase_indice, zigrino, tappo, n=20):
    """Manopola zigrinata; l'indice dipinto sul tappo gira con la geometria (fase_indice in gradi, 0 = in alto)."""
    p = M.parte("manopola", angolo=28)
    ang = math.radians(fase_indice)
    zx, zy, zw, zh = zigrino.rect

    def lato(v0, v1):
        def f(q, k, i):
            u0, u1 = zx + zw * i / n, zx + zw * (i + 1) / n
            y0, y1 = zy + zh * (1 - v0), zy + zh * (1 - v1)
            return [(u0, y0), (u1, y0), (u1, y1), (u0, y1)]
        f.cilindrica = True
        return f

    def su(pts):
        out = []
        for q in pts:
            dx, dy = q.x - x, q.y - y
            a, b = dx * math.cos(ang) - dy * math.sin(ang), dx * math.sin(ang) + dy * math.cos(ang)
            out.append(tappo.uv(a / r * (tappo.a1 - tappo.a0) / 2 / 0.82, b / r * (tappo.a1 - tappo.a0) / 2 / 0.82))
        return out

    tornio(p, (x, y, z), "z", [(r * 1.0, 0), (r * 1.0, alto * 0.78), (r * 0.82, alto)], n,
           [lato(0, 0.78), lato(0.78, 1.0)], fase=-ang, scanalo=(0, 1), passo=0.89, tappo_fine=(p, su))


def isole_manopola(A, nome, colore_indice="#F2F2EE", faccia="#2B2F36", px=56):
    t = A.isola("tappo-" + nome, -0.01, 0.01, -0.01, 0.01, base=faccia, ruvido=0.42, fisso=(px, px), grana=0.02)

    def dipingi():
        t.disco(0, 0, 0.0098, c="#3A3F47", h=0.0, alfa=0.7)
        t.disco(0, 0, 0.0078, c=faccia, ru=0.32, h=-0.25)
        t.arco(0, 0, 0.0074, 20, 160, 0.0005, c="#FFFFFF", alfa=0.16)
        t.linea([(0, 0.0018), (0, 0.0090)], 0.0019, c=colore_indice, h=-0.1, ru=0.45)
    return t, dipingi


def isola_zigrino(A, colore="#2B2F36", px=(160, 34), denti=40):
    t = A.isola("zigrino", 0, 1, 0, 1, base=colore, ruvido=0.5, fisso=px, grana=0.02)

    def dipingi():
        for i in range(denti):
            a = i / denti
            t.rett(a, -0.05, a + 0.45 / denti, 0.74, c="#0C0E11", h=-0.5, alfa=0.9)
            t.rett(a + 0.55 / denti, 0.0, a + 0.8 / denti, 0.74, c="#7C8592", alfa=0.6, ru=0.36)
        t.rett(0, 0.74, 1, 0.82, c="#6A727E", alfa=0.9, h=0.1)
        t.rett(0, 0.82, 1, 1.0, c="#3A404A", alfa=0.8)
    return t, dipingi


def bnc(M, x, y, z, metallo, buio, giallo):
    """Connettore a baionetta: dado esagonale, canna, foro con contatto."""
    p = M.parte("bnc", angolo=40)
    um, ub = campione(metallo), campione(buio)
    tornio(p, (x, y, z), "z", [(0.0092, 0), (0.0092, 0.0032)], 6, um, fase=TAU / 12, tappo_fine=(p, um))
    tornio(p, (x, y, z), "z", [(0.0066, 0.0032), (0.0066, 0.0135), (0.0052, 0.0135)], 10, um)
    tornio(p, (x, y, z), "z", [(0.0052, 0.0135), (0.0046, 0.0085)], 10, ub, tappo_fine=(p, campione(giallo)))
    tornio(p, (x, y, z), "z", [(0.0015, 0.0085), (0.0012, 0.0128)], 5, um, tappo_fine=(p, um))
    for s in (-1, 1):
        scatola3(p, (x + s * 0.0071, y, z + 0.0102), (0.0022, 0.0022, 0.0028), um)


def piedino(M, x, z, r, alto, uv):
    p = M.parte("piedino", angolo=50)
    tornio(p, (x, 0, z), "y", [(r * 0.86, 0), (r, alto * 0.25), (r * 0.94, alto)], 10, uv, tappo_inizio=(p, uv))


def cavo_rete(M, x, y, z, uv_gomma, uv_spina, dx=0.05, lunghezza=0.05):
    """Cavo di alimentazione che esce dal retro, scende e si ferma sul banco."""
    p = M.parte("cavo-rete", angolo=60)
    tornio(p, (x, y, z), (0, 0, -1), [(0.0085, 0), (0.0085, 0.006), (0.0046, 0.016)], 8, uv_spina, tappo_fine=(p, uv_spina))
    pts = curva([(x, y, z - 0.012), (x, y - 0.002, z - 0.028), (x + dx * 0.15, y * 0.45, z - lunghezza * 0.8),
                 (x + dx * 0.4, 0.0045, z - lunghezza), (x + dx, 0.0042, z - lunghezza * 0.92)], 12)
    tubo(p, pts, 0.0042, 6, uv_gomma)


# ================================================================ schermi
def graticola(T, a0, b0, a1, b1):
    dx, dy = (a1 - a0) / 10, (b1 - b0) / 8
    for i in range(11):
        T.linea([(a0 + i * dx, b0), (a0 + i * dx, b1)], 0.9, c="#2C4A57", alfa=0.9 if i in (0, 5, 10) else 0.55)
    for j in range(9):
        T.linea([(a0, b0 + j * dy), (a1, b0 + j * dy)], 0.9, c="#2C4A57", alfa=0.9 if j in (0, 4, 8) else 0.55)
    for i in range(51):
        x = a0 + i * dx / 5
        T.linea([(x, b0 + 4 * dy - 2.2), (x, b0 + 4 * dy + 2.2)], 0.8, c="#4E7383")
    for j in range(41):
        y = b0 + j * dy / 5
        T.linea([(a0 + 5 * dx - 2.2, y), (a0 + 5 * dx + 2.2, y)], 0.8, c="#4E7383")


def traccia(T, punti, colore):
    T.linea(punti, 9, c=colore, alfa=0.16, sfuma=2.5 * S)
    T.linea(punti, 3.4, c=colore, alfa=0.55)
    T.linea(punti, 1.7, c=colore)


def schermo_oscilloscopio(T, tasti_b):
    """Coordinate in pixel: 512 × 360, b verso l'alto."""
    T.rett(0, 0, 512, 360, c="#061016")
    T.rett(0, 334, 512, 360, c="#12232F")
    T.testo(10, 347, "AVVIATO", 10, "#7BE08A", "l", peso=0.17)
    T.testo(112, 347, "M 500 us", 10, "#DCE6EE", "l", peso=0.16)
    T.testo(232, 347, "Trig CH1  1,20 V", 10, "#FFD54A", "l", peso=0.16)
    a0, b0, a1, b1 = 8, 40, 424, 328
    graticola(T, a0, b0, a1, b1)
    dx, dy = (a1 - a0) / 10, (b1 - b0) / 8
    onda = []
    T_px = 2.5 * dx
    for i in range(int(a1 - a0) + 1):
        f = ((i + 8) % T_px) / T_px
        k = min(f / 0.025, 1) if f < 0.5 else max(1 - (f - 0.5) / 0.025, 0)
        r = 0.09 * math.exp(-((f if f < 0.5 else f - 0.5)) * 14) * math.sin((f if f < 0.5 else f - 0.5) * 120)
        onda.append((a0 + i, b0 + 4.5 * dy + k * 2.1 * dy + (r if f < 0.5 else -r) * dy * 1.6))
    traccia(T, onda, "#FFD54A")
    traccia(T, [(a0 + i, b0 + 2.1 * dy + 1.15 * dy * math.sin(TAU * i / (2.5 * dx) + 0.6)) for i in range(0, int(a1 - a0) + 1, 3)], "#4FD8F5")
    for y, c, n in ((b0 + 4.5 * dy, "#FFD54A", "1"), (b0 + 2.1 * dy, "#4FD8F5", "2")):
        T.poligono([(0, y + 6), (7, y + 6), (13, y), (7, y - 6), (0, y - 6)], c=c)
        T.testo(5, y, n, 8, "#061016", peso=0.2)
    T.poligono([(a0 + 5 * dx - 7, b1), (a0 + 5 * dx + 7, b1), (a0 + 5 * dx, b1 - 9)], c="#FF9B3D")
    voci = [("CANALE", "CH1"), ("ACCOPP.", "CC"), ("SONDA", "10X"), ("BANDA", "PIENA"), ("INVERTI", "NO")]
    for (titolo, val), b in zip(voci, tasti_b):
        T.rett(432, b - 22, 508, b + 22, 5, c="#173247")
        T.testo(470, b + 9, titolo, 8, "#9DB8CC", peso=0.16)
        T.testo(470, b - 9, val, 10, "#FFFFFF", peso=0.17)
    T.rett(0, 0, 512, 34, c="#0C1A24")
    for x, c, s in ((8, "#FFD54A", "CH1  1,00 V"), (130, "#4FD8F5", "CH2  500 mV")):
        T.rett(x, 7, x + 112, 27, 4, c=c)
        T.testo(x + 56, 17, s, 9.5, "#06121A", peso=0.19)
    T.testo(262, 17, "Freq 800 Hz", 9.5, "#DCE6EE", "l", peso=0.16)
    T.testo(382, 17, "Vpp 3,30 V", 9.5, "#DCE6EE", "l", peso=0.16)


def cifre(T, a, b, s, h, colore, spento, inclina=0.09):
    """Cifre a sette segmenti; `a` è il bordo sinistro, `b` la base."""
    w, sp = h * 0.52, h * 0.115
    accesi = {"0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd", "6": "afgedc",
              "7": "abc", "8": "abcdefg", "9": "abcdfg"}

    def seg(x, y0, y1, orizz):
        t = sp / 2
        if orizz:
            y = y0
            pts = [(x + t * 0.4, y), (x + t * 1.4, y + t), (x + w - t * 1.4, y + t), (x + w - t * 0.4, y),
                   (x + w - t * 1.4, y - t), (x + t * 1.4, y - t)]
        else:
            pts = [(x, y0 + t * 0.4), (x + t, y0 + t * 1.4), (x + t, y1 - t * 1.4), (x, y1 - t * 0.4),
                   (x - t, y1 - t * 1.4), (x - t, y0 + t * 1.4)]
        return [(px + (py - b) * inclina, py) for px, py in pts]

    for ch in s:
        if ch == ".":
            T.disco(a - h * 0.04 + sp * 0.2, b + sp / 2, sp * 0.62, c=colore)
            a += h * 0.17
            continue
        t = sp / 2
        x0, x1, yb, ym, yt = a + t, a + w - t, b + t, b + h / 2, b + h - t
        forme = {"a": seg(a, yt, yt, True), "g": seg(a, ym, ym, True), "d": seg(a, yb, yb, True),
                 "f": seg(x0, ym, yt, False), "b": seg(x1, ym, yt, False),
                 "e": seg(x0, yb, ym, False), "c": seg(x1, yb, ym, False)}
        for k, pts in forme.items():
            if k in accesi.get(ch, ""):
                T.poligono(pts, c=colore, alfa=0.22, sfuma=1.6 * S)
                T.poligono(pts, c=colore)
            else:
                T.poligono(pts, c=spento)
        a += w + h * 0.19
    return a


# ================================================================ OSCILLOSCOPIO
def oscilloscopio(M):
    A = M.A
    W, H, D, piede = 0.330, 0.164, 0.120, 0.011
    cy = piede + H / 2
    zf, zb = D / 2, -D / 2
    corpo = dict(base="#D9D5CA", ruvido=0.42, metallo=0.12, ao=True)
    I = {
        "comandi": A.isola("comandi", -0.002, 0.158, piede + 0.008, piede + H - 0.008, base="#CFD1D0", ruvido=0.48, metallo=0.25, dens=1.0, ao=True, grana=0.012),
        "fascia": A.isola("fascia", -0.158, -0.002, piede + 0.008, piede + 0.036, base="#CFD1D0", ruvido=0.48, metallo=0.25, dens=1.0, ao=True, grana=0.012),
        "sopra": A.isola("sopra", -W / 2, W / 2, -zf, -zb, dens=0.46, **corpo),
        "dietro": A.isola("dietro", -W / 2, W / 2, piede, piede + H, dens=0.42, **corpo),
        "destra": A.isola("destra", -zf, -zb, piede, piede + H, dens=0.46, **corpo),
        "sinistra": A.isola("sinistra", zb, zf, piede, piede + H, dens=0.46, **corpo),
    }
    fondo = I["fondo"] = A.tinta("fondo", "#B9B5AB", 0.6, 0.1)
    chiaro = A.tinta("chiaro", "#CFD1D0", 0.48, 0.25)
    gomma = A.tinta("gomma", "#171B21", 0.84, 0.0, (40, 40), grana=0.07)
    lucido = A.tinta("lucido", "#0C0E11", 0.16, 0.0)
    metallo = A.tinta("metallo", "#D3D8DE", 0.22, 0.95, grana=0.05)
    buio = A.tinta("buio", "#14161A", 0.6, 0.2)
    ottone = A.tinta("isolante", "#E9E4D4", 0.5, 0.0)
    cavo = A.tinta("cavo", "#3A3F47", 0.7, 0.0)
    nero_op = A.tinta("sonda", "#22262D", 0.55, 0.0)
    giallo = A.tinta("anello-giallo", "#F2B92C", 0.45, 0.0)
    zig, d_zig = isola_zigrino(A)
    tg, d_tg = isole_manopola(A, "ch1", "#FFD23F")
    tc, d_tc = isole_manopola(A, "ch2", "#45D3F2")
    tb, d_tb = isole_manopola(A, "bianco")
    A.impacca()

    # --- cassa, paraurti di gomma, pannello
    guscio(M, W, H, 0.014, zb, zf, cy, 0.006, I)
    para = M.parte("paraurti", angolo=55)
    cornice(M, para, W + 0.008, H + 0.008, 0.018, zf - 0.016, zf + 0.0095, 0.0135, 0.0035, cy, campione(gomma), ri=0.007)
    para2 = M.parte("paraurti-dietro", angolo=55)
    loft([anello(W + 0.006, H + 0.006, 0.017, zb + 0.020, 0, cy), anello(W + 0.008, H + 0.008, 0.018, zb + 0.014, 0, cy),
          anello(W + 0.008, H + 0.008, 0.018, zb + 0.001, 0, cy), anello(W - 0.006, H - 0.006, 0.012, zb - 0.004, 0, cy),
          anello(W - 0.026, H - 0.026, 0.008, zb - 0.004, 0, cy)], lambda q, _: (para2, campione(gomma)))
    # il loft qui sopra corre da davanti a dietro: le facce vanno girate
    para2.f = [(list(reversed(i)), list(reversed(u))) for i, u in para2.f]

    pan = M.parte("pannello", ao=True)
    dietro_schermo = M.parte("fondo-schermo")
    q = [V(-0.158, piede + 0.036, zf), V(-0.002, piede + 0.036, zf), V(-0.002, piede + H - 0.008, zf), V(-0.158, piede + H - 0.008, zf)]
    dietro_schermo.faccia(q, campione(chiaro)(q), V(0, 0, 1))
    rettangolo(pan, I["comandi"], -0.002, piede + 0.008, 0.158, piede + H - 0.008, zf + 0.0002)
    rettangolo(pan, I["fascia"], -0.158, piede + 0.008, -0.002, piede + 0.036, zf + 0.0002)

    # --- schermo con cornice lucida
    sx0, sx1, sy0, sy1 = -0.1465, -0.0065, piede + 0.0435, piede + 0.1425
    ctr_x, ctr_y = (sx0 + sx1) / 2, (sy0 + sy1) / 2
    vetro = M.parte("cornice-vetro", angolo=55)
    cornice(M, vetro, sx1 - sx0 + 0.015, sy1 - sy0 + 0.015, 0.006, zf - 0.001, zf + 0.0052, 0.0075, 0.0018, ctr_y,
            campione(lucido), cx=ctr_x, ri=0.0015, k=2)
    sch = M.parte("schermo", mat=1)
    zs = zf + 0.0016
    q = [V(sx0, sy0, zs), V(sx1, sy0, zs), V(sx1, sy1, zs), V(sx0, sy1, zs)]
    sch.faccia(q, [(0, 360), (512, 360), (512, 0), (0, 0)], V(0, 0, 1))

    P = I["comandi"]
    F = I["fascia"]
    dip = []
    y = lambda v: piede + v
    # tasti di lato allo schermo, allineati alle voci del menu disegnato
    tasti = [y(0.130), y(0.112), y(0.094), y(0.076), y(0.058)]
    for ty in tasti:
        dip.append(pulsante(M, P, 0.0085, ty, 0.0115, 0.0095, zf, 0.0038, "#4A515C"))
    # manopole
    colonne = ((0.043, tg, "#C9950E", "CH1"), (0.083, tc, "#0E7F9C", "CH2"))
    for x, t, _, _ in colonne:
        manopola(M, x, y(0.130), zf, 0.0072, 0.012, -35 if t is tg else 40, zig, t, n=16)
        manopola(M, x, y(0.097), zf, 0.0118, 0.016, 55 if t is tg else -70, zig, t)
    manopola(M, 0.131, y(0.130), zf, 0.0072, 0.012, 10, zig, tb, n=16)
    manopola(M, 0.131, y(0.097), zf, 0.0118, 0.016, -25, zig, tb)
    manopola(M, 0.131, y(0.060), zf, 0.0072, 0.012, 75, zig, tb, n=16)
    for x, t, c, nome in colonne:
        dip.append(pulsante(M, P, x, y(0.0685), 0.020, 0.010, zf, 0.004, "#F2B92C" if t is tg else "#2FB7D9", nome, 0.0046, "#14181D"))
        bnc(M, x, y(0.036), zf, metallo, buio, ottone)
    bnc(M, 0.131, y(0.030), zf, metallo, buio, ottone)
    # tasti in basso e accensione
    for x, s, c in ((-0.055, "MISURE", "#4A515C"), (-0.0335, "AUTO", "#2E7D4F"), (-0.012, "STOP", "#B23A30")):
        dip.append(pulsante(M, F, x, y(0.0175), 0.0185, 0.0095, zf, 0.0038, c, s, 0.0037))
    dip.append(pulsante(M, F, -0.141, y(0.022), 0.0125, 0.0125, zf, 0.0045, "#E8791C", "", 0.004))
    # spia accesa (usa il materiale che fa luce)
    spia = M.parte("spia", mat=1)
    spia_v = 368
    q = [V(-0.131 + 0.0022 * math.cos(TAU * i / 8), y(0.0215) + 0.0022 * math.sin(TAU * i / 8), zf + 0.0008) for i in range(8)]
    spia.faccia(q, [(8, spia_v)] * 8, V(0, 0, 1))

    # --- maniglia
    man = M.parte("maniglia", angolo=55)
    htop = piede + H
    um = campione(nero_op)
    for s in (-1, 1):
        scatola3(man, (s * 0.112, htop + 0.004, -0.006), (0.018, 0.012, 0.030), um)
    tubo(man, [(-0.112, htop + 0.006, -0.006), (-0.112, htop + 0.018, -0.006), (-0.103, htop + 0.027, -0.006),
               (-0.085, htop + 0.029, -0.006), (0.085, htop + 0.029, -0.006), (0.103, htop + 0.027, -0.006),
               (0.112, htop + 0.018, -0.006), (0.112, htop + 0.006, -0.006)], 0.0052, 7, um, tappi=False)
    grip = M.parte("impugnatura", angolo=40)
    tornio(grip, (-0.066, htop + 0.029, -0.006), "x", [(0.0054, 0), (0.0082, 0.005), (0.0082, 0.127), (0.0054, 0.132)], 10,
           campione(gomma))
    # --- piedini
    for x in (-0.135, 0.135):
        for z in (-0.038, 0.038):
            piedino(M, x, z, 0.011, piede + 0.002, campione(gomma))

    # --- sonda: spinotto sul CH1, cavetto e puntale appoggiato sul banco
    bx, by = 0.043, y(0.036)
    spin = M.parte("spinotto", angolo=40)
    tornio(spin, (bx, by, zf), "z", [(0.0078, 0.0105), (0.0078, 0.024)], 12, campione(metallo), scanalo=(0, 1), passo=0.92,
           tappo_inizio=(spin, campione(metallo)), tappo_fine=(spin, campione(nero_op)))
    tornio(spin, (bx, by, zf), "z", [(0.0055, 0.024), (0.0030, 0.044)], 8, campione(nero_op))
    cv = M.parte("cavetto", angolo=70)
    tubo(cv, curva([(bx, by, zf + 0.042), (bx - 0.001, by - 0.004, zf + 0.056), (bx - 0.008, 0.018, zf + 0.066),
                    (bx - 0.024, 0.003, zf + 0.064), (bx - 0.050, 0.003, zf + 0.044), (bx - 0.072, 0.003, zf + 0.040),
                    (bx - 0.085, 0.0045, zf + 0.050)], 18), 0.0024, 5, campione(cavo), tappi=False)
    sonda = M.parte("puntale", angolo=40)
    inizio = V(bx - 0.085, 0.0058, zf + 0.050)
    asse = V(-1, 0, 0.14).normalized()
    tornio(sonda, inizio, asse, [(0.0026, 0), (0.0052, 0.008), (0.0052, 0.040)], 8, campione(nero_op))
    tornio(sonda, inizio, asse, [(0.0062, 0.040), (0.0062, 0.0445)], 8, campione(giallo),
           tappo_inizio=(sonda, campione(giallo)), tappo_fine=(sonda, campione(giallo)))
    tornio(sonda, inizio, asse, [(0.0044, 0.0445), (0.0022, 0.064)], 8, campione(nero_op), tappo_fine=(sonda, campione(nero_op)))
    tornio(sonda, inizio, asse, [(0.0011, 0.064), (0.0004, 0.076)], 5, campione(metallo), tappo_fine=(sonda, campione(metallo)))
    cavo_rete(M, -0.10, y(0.035), zb - 0.003, campione(cavo), campione(nero_op), dx=-0.05, lunghezza=0.055)

    # ------------------------------------------------ pittura
    def pittura():
        ink, fine = "#1E242C", "#5B636D"
        d_zig(); d_tg(); d_tc(); d_tb()
        P.spazzolato(0.008); F.spazzolato(0.008)
        # intestazioni di gruppo
        for x0, x1, s in ((0.022, 0.104, "VERTICALE"), (0.111, 0.152, "ORIZZ.")):
            P.rett(x0, y(0.1445), x1, y(0.153), 0.0015, c="#2B323C", ru=0.45, m=0.0)
            P.testo((x0 + x1) / 2, y(0.14875), s, 0.0048, "#F1F1EC", peso=0.16)
        P.rett(0.0202, y(0.012), 0.0206, y(0.153), c="#8A9199")
        P.rett(0.1063, y(0.012), 0.1067, y(0.153), c="#8A9199")
        for x, t, c, nome in colonne:
            P.testo(x, y(0.1175), "POSIZIONE", 0.0036, ink)
            P.testo(x, y(0.0795), "VOLT/DIV", 0.0042, ink, peso=0.16)
            P.rett(x - 0.0125, y(0.0605), x + 0.0125, y(0.062), c=c, m=0.0)
            for k in range(11):
                a = math.radians(225 - 27 * k)
                P.linea([(x + 0.0136 * math.cos(a), y(0.097) + 0.0136 * math.sin(a)),
                         (x + 0.0160 * math.cos(a), y(0.097) + 0.0160 * math.sin(a))], 0.0006, c=fine)
            P.arco(x, y(0.130), 0.0092, 40, 140, 0.0006, c=fine)
            P.disco(x, y(0.036), 0.0125, c="#AEB3B8", h=-0.2)
            P.arco(x, y(0.036), 0.0122, 0, 360, 0.0014, c=c, m=0.0)
            P.testo(x, y(0.0555), "INGR. " + nome, 0.0036, ink)
        P.testo(0.131, y(0.1175), "POSIZIONE", 0.0036, ink)
        P.testo(0.131, y(0.0795), "TEMPO/DIV", 0.0042, ink, peso=0.16)
        for k in range(11):
            a = math.radians(225 - 27 * k)
            P.linea([(0.131 + 0.0136 * math.cos(a), y(0.097) + 0.0136 * math.sin(a)),
                     (0.131 + 0.0160 * math.cos(a), y(0.097) + 0.0160 * math.sin(a))], 0.0006, c=fine)
        P.testo(0.131, y(0.0715), "TRIGGER", 0.0042, "#B4560C", peso=0.17)
        P.testo(0.131, y(0.047), "LIVELLO", 0.0036, ink)
        P.testo(0.150, y(0.030), "EST", 0.0032, ink, "c")
        P.testo(0.0085, y(0.141), "MENU", 0.0033, ink)
        # uscita di compensazione della sonda
        P.rett(0.0035, y(0.016), 0.0150, y(0.040), 0.0015, c="#BFC2C4")
        P.disco(0.0092, y(0.033), 0.0028, c="#D9A441", m=0.9, ru=0.3, h=0.4)
        P.disco(0.0092, y(0.023), 0.0028, c="#D9A441", m=0.9, ru=0.3, h=0.4)
        P.testo(0.0095, y(0.0425), "3 V", 0.0032, ink)
        # fascia: nome generico dello strumento
        F.testo(-0.124, y(0.0270), "OSCILLOSCOPIO", 0.0058, ink, "l", peso=0.165)
        F.testo(-0.124, y(0.0167), "2 CANALI · 100 MHz", 0.0038, fine, "l", peso=0.155)
        F.rett(-0.1262, y(0.012), -0.1253, y(0.032), c="#E8791C", m=0.0)
        F.testo(-0.141, y(0.0325), "ACCESO", 0.0028, ink)
        for T, x, v in ((P, 0.1515, 0.014), (P, 0.1515, 0.1405), (F, -0.1525, 0.0135)):
            T.vite(x, y(v), 0.0022, random.random() * 3)
        for d in dip:
            d()
        for x in (0.043, 0.083, 0.131):
            P.sporco(x + 0.004, y(0.099), 0.017, 0.07)
        P.graffi(10, 5, forza=0.14); P.graffi(8, 6, chiaro="#6B7078", forza=0.22)
        P.usura_bordi(16, 8, c="#7F858C", metallo=0.8, bordi="rb")
        F.sporco(-0.135, y(0.016), 0.014, 0.13, "#6E5B40")
        F.graffi(5, 9, forza=0.14)
        # cassa: feritoie, viti, etichetta, consumo
        T = I["sopra"]
        for i in range(17):
            x = -0.096 + i * 0.012
            T.feritoia(x, 0.012, x + 0.0045, 0.046)
        for x in (-0.145, 0.145):
            T.vite(x, -0.030, 0.0032, x * 9)
            T.vite(x, 0.032, 0.0032, x * 17)
        T.rett(-W / 2, -0.041, W / 2, -0.0395, c="#2B323C", alfa=0.5, h=-0.5)
        T.graffi(26, 21, forza=0.3, chiaro="#FFFFFF"); T.graffi(18, 22, chiaro="#6E6960", forza=0.4)
        T.usura_bordi(70, 23, c="#8C877D", metallo=0.6)
        T.sporco(-0.11, 0.02, 0.028, 0.16, "#8A7A62"); T.sporco(0.12, -0.03, 0.022, 0.13, "#8A7A62")
        for nome, s in (("destra", 1), ("sinistra", 2)):
            T = I[nome]
            for i in range(9):
                b = y(0.038) + i * 0.0105
                T.feritoia(-0.028, b, 0.028, b + 0.0042)
            for a in (-0.036, 0.036):
                T.vite(a, y(0.020), 0.0032, a * 40 + s)
                T.vite(a, y(0.146), 0.0032, a * 70 + s)
            T.graffi(14, 30 + s, forza=0.25)
            T.usura_bordi(55, 40 + s, c="#857F74", bordi="tb")
        T = I["dietro"]
        for j in range(8):
            for i in range(7):
                T.feritoia(0.030 + i * 0.017, y(0.060) + j * 0.011, 0.030 + i * 0.017 + 0.012, y(0.060) + j * 0.011 + 0.0045)
        T.rett(-0.135, y(0.075), -0.030, y(0.128), 0.004, c="#B9BEC3", ru=0.35, m=0.6, h=0.2)
        for k, (s, hh) in enumerate((("OSCILLOSCOPIO", 0.0075), ("2 CANALI  100 MHz", 0.0055), ("230 V ~ 50 Hz  30 W", 0.0055), ("SOLO PER INTERNI", 0.005))):
            T.testo(-0.0825, y(0.119) - k * 0.012, s, hh, "#1E242C")
        for a in (-0.138, 0.138):
            T.vite(a, y(0.022), 0.0038, a * 50)
            T.vite(a, y(0.142), 0.0038, a * 30)
    return pittura, dict(schermo=(512, 360), striscia=16, led="#63FF8A", forza=1.25,
                         disegna=lambda T: schermo_oscilloscopio(T, [(v - sy0) / (sy1 - sy0) * 360 for v in tasti]))


# ================================================================ ALIMENTATORE
def alimentatore(M):
    A = M.A
    W, H, D, piede = 0.200, 0.168, 0.210, 0.011
    cy = piede + H / 2
    zf, zb = D / 2, -D / 2
    y = lambda v: piede + v
    corpo = dict(base="#2F5A41", ruvido=0.40, metallo=0.25, ao=True)
    I = {
        "pannello": A.isola("pannello", -0.094, 0.094, y(0.006), y(0.162), base="#D3D5D6", ruvido=0.40, metallo=0.55, dens=1.0, ao=True, grana=0.012),
        "sopra": A.isola("sopra", -W / 2, W / 2, -zf, -zb, dens=0.44, **corpo),
        "dietro": A.isola("dietro", -W / 2, W / 2, piede, piede + H, dens=0.42, **corpo),
        "destra": A.isola("destra", -zf, -zb, piede, piede + H, dens=0.44, **corpo),
        "sinistra": A.isola("sinistra", zb, zf, piede, piede + H, dens=0.44, **corpo),
    }
    I["fondo"] = A.tinta("fondo", "#23402F", 0.55, 0.2)
    plast = A.tinta("plastica", "#171B22", 0.6, 0.0, (40, 40), grana=0.05)
    gomma = A.tinta("gomma", "#191B1F", 0.9, 0.0, grana=0.08)
    lucido = A.tinta("lucido", "#0B0D10", 0.14, 0.0)
    metallo = A.tinta("metallo", "#C9CED4", 0.26, 0.95, grana=0.05)
    buio = A.tinta("buio", "#101216", 0.6, 0.1)
    rosso = A.tinta("rosso", "#C8342A", 0.36, 0.0)
    nero = A.tinta("nero", "#1A1D22", 0.34, 0.0)
    verde = A.tinta("verde", "#238A4C", 0.36, 0.0)
    cavo = A.tinta("cavo", "#2C3038", 0.72, 0.0)
    zig, d_zig = isola_zigrino(A, px=(176, 44), denti=36)
    tt, d_tt = isole_manopola(A, "tensione", "#F4F4F0", px=80)
    tcur, d_tcur = isole_manopola(A, "corrente", "#FFB02E", px=80)
    bil = A.isola("bilanciere", -0.008, 0.008, -0.012, 0.012, base="#24282F", ruvido=0.4, fisso=(44, 66), grana=0.02)
    A.impacca()

    guscio(M, W, H, 0.010, zb, zf, cy, 0.005, I)
    cor = M.parte("frontalino", angolo=55)
    cornice(M, cor, W + 0.004, H + 0.004, 0.012, zf - 0.008, zf + 0.0065, 0.009, 0.0028, cy, campione(plast), ri=0.004)
    pan = M.parte("pannello", ao=True)
    P = I["pannello"]
    rettangolo(pan, P, -0.094, y(0.006), 0.094, y(0.162), zf + 0.0002)

    # --- finestra delle cifre
    sx0, sx1, sy0, sy1 = -0.078, 0.078, y(0.116), y(0.148)
    vetro = M.parte("cornice-vetro", angolo=55)
    cornice(M, vetro, sx1 - sx0 + 0.013, sy1 - sy0 + 0.012, 0.005, zf - 0.001, zf + 0.0048, 0.0065, 0.0016, (sy0 + sy1) / 2,
            campione(lucido), cx=0, ri=0.0012, k=2)
    zs = zf + 0.0015
    sch = M.parte("schermo", mat=1)
    q = [V(sx0, sy0, zs), V(sx1, sy0, zs), V(sx1, sy1, zs), V(sx0, sy1, zs)]
    sch.faccia(q, [(0, 105), (512, 105), (512, 0), (0, 0)], V(0, 0, 1))

    # --- manopole grandi
    ky = y(0.074)
    manopola(M, -0.047, ky, zf, 0.0150, 0.019, -28, zig, tt, n=24)
    manopola(M, 0.047, ky, zf, 0.0150, 0.019, -105, zig, tcur, n=24)
    for x in (-0.047, 0.047):
        coll = M.parte("collare", angolo=45)
        tornio(coll, (x, ky, zf), "z", [(0.0178, 0), (0.0168, 0.0025)], 20, campione(metallo), tappo_fine=(coll, campione(metallo)))

    # --- spie CV / CC
    for v, u in ((0.0825, 40), (0.0655, 120)):
        led = M.parte("spia", mat=1)
        ghiera = M.parte("ghiera", angolo=40)
        tornio(ghiera, (-0.006, y(v), zf), "z", [(0.0042, 0), (0.0036, 0.0025)], 8, campione(metallo), tappo_fine=(ghiera, campione(buio)))
        pts = [V(-0.006 + 0.0028 * math.cos(TAU * i / 8), y(v) + 0.0028 * math.sin(TAU * i / 8), zf + 0.0031) for i in range(8)]
        led.faccia(pts, [(u, 140)] * 8, V(0, 0, 1))

    # --- interruttore a bilanciere
    by = y(0.0225)
    inter = M.parte("interruttore", angolo=40)
    cornice(M, inter, 0.0205, 0.028, 0.002, zf - 0.001, zf + 0.0045, 0.003, 0.0009, by, campione(plast), cx=-0.070, ri=0.0008, k=1)
    bx, bw, bh = -0.070, 0.0072, 0.011
    ub = lambda pts: [bil.uv(p.x - bx, p.y - by) for p in pts]
    # due falde: premuto in alto (acceso)
    z_a, z_m, z_b = zf + 0.0030, zf + 0.0048, zf + 0.0085
    for q in ([V(bx - bw, by, z_m), V(bx + bw, by, z_m), V(bx + bw, by + bh, z_a), V(bx - bw, by + bh, z_a)],
              [V(bx - bw, by - bh, z_b), V(bx + bw, by - bh, z_b), V(bx + bw, by, z_m), V(bx - bw, by, z_m)]):
        inter.faccia(q, ub(q), V(0, 0, 1))
    for q, f in (([V(bx - bw, by - bh, zf), V(bx + bw, by - bh, zf), V(bx + bw, by - bh, z_b), V(bx - bw, by - bh, z_b)], V(0, -1, 0)),
                 ([V(bx - bw, by - bh, zf), V(bx - bw, by - bh, z_b), V(bx - bw, by, z_m), V(bx - bw, by + bh, z_a), V(bx - bw, by + bh, zf)], V(-1, 0, 0)),
                 ([V(bx + bw, by - bh, zf), V(bx + bw, by - bh, z_b), V(bx + bw, by, z_m), V(bx + bw, by + bh, z_a), V(bx + bw, by + bh, zf)], V(1, 0, 0))):
        inter.faccia(q, campione(nero)(q), f)

    # --- morsetti: ghiera, gambo di metallo, cappuccio zigrinato colorato
    posti = ((0.004, nero), (0.037, verde), (0.070, rosso))
    for x, tinta in posti:
        m = M.parte("morsetto", angolo=32)
        uc, um = campione(tinta), campione(metallo)
        tornio(m, (x, by, zf), "z", [(0.0098, 0), (0.0092, 0.0035)], 12, uc, tappo_fine=(m, uc))
        tornio(m, (x, by, zf), "z", [(0.0042, 0.0035), (0.0042, 0.0075)], 8, um)
        tornio(m, (x, by, zf), "z", [(0.0078, 0.0075), (0.0078, 0.0180), (0.0060, 0.0200)], 16, uc, scanalo=(0, 1), passo=0.87,
               tappo_inizio=(m, uc), tappo_fine=(m, uc))
        tornio(m, (x, by, zf), "z", [(0.0036, 0.0200), (0.0032, 0.0222), (0.0017, 0.0222), (0.0014, 0.0205)], 8, um,
               tappo_fine=(m, campione(buio)))

    for x in (-0.076, 0.076):
        for z in (-0.082, 0.082):
            piedino(M, x, z, 0.011, piede + 0.002, campione(gomma))
    cavo_rete(M, -0.052, y(0.035), zb, campione(cavo), campione(plast), dx=-0.035, lunghezza=0.052)
    # portafusibile e manopolina della ventola dietro
    fus = M.parte("portafusibile", angolo=40)
    tornio(fus, (0.02, y(0.030), zb), (0, 0, -1), [(0.0075, 0), (0.0068, 0.008)], 10, campione(plast), tappo_fine=(fus, campione(buio)))

    def pittura():
        ink, fine = "#171C23", "#4F5863"
        d_zig(); d_tt(); d_tcur()
        P.spazzolato(0.022)
        P.testo(0.0, y(0.1580), "ALIMENTATORE DA BANCO", 0.0050, ink, peso=0.165)
        P.testo(-0.047, y(0.1048), "TENSIONE", 0.0056, ink, peso=0.17)
        P.testo(0.047, y(0.1048), "CORRENTE", 0.0056, ink, peso=0.17)
        P.testo(0.0, y(0.0915), "CV", 0.0040, ink)
        P.testo(0.0, y(0.0565), "CC", 0.0040, ink)
        for x, numeri in ((-0.047, ("0", "10", "20", "30")), (0.047, ("0", "1", "2", "3"))):
            P.arco(x, ky, 0.0200, -45, 225, 0.0007, c=ink)
            for k in range(16):
                a = math.radians(225 - 18 * k)
                l = 0.0036 if k % 5 == 0 else 0.0021
                P.linea([(x + 0.0200 * math.cos(a), ky + 0.0200 * math.sin(a)),
                         (x + (0.0200 + l) * math.cos(a), ky + (0.0200 + l) * math.sin(a))], 0.0007 if k % 5 == 0 else 0.0005, c=ink)
            for k, s in enumerate(numeri):
                a = math.radians(225 - 90 * k)
                P.testo(x + 0.0283 * math.cos(a), ky + 0.0270 * math.sin(a), s, 0.0042, ink, peso=0.16)
            P.sporco(x + 0.006, ky + 0.004, 0.024, 0.07)
        # uscita
        P.linea([(-0.008, y(0.0435)), (-0.008, y(0.048)), (0.0215, y(0.048))], 0.0007, c=ink)
        P.linea([(0.0525, y(0.048)), (0.082, y(0.048)), (0.082, y(0.0435))], 0.0007, c=ink)
        P.testo(0.037, y(0.048), "USCITA", 0.0042, ink, peso=0.17)
        for x, t, c in ((0.004, "−", ink), (0.037, "TERRA", ink), (0.070, "+", "#B0241B")):
            P.testo(x, y(0.0385), t, 0.0036 if t == "TERRA" else 0.0058, c, peso=0.17 if t == "TERRA" else 0.2)
        for x in (0.004, 0.037, 0.070):
            P.arco(x, by, 0.0113, 0, 360, 0.0007, c=fine)
        P.testo(-0.070, y(0.0425), "RETE", 0.0038, ink)
        P.testo(-0.047, y(0.0225), "I / O", 0.0042, ink)
        for x in (-0.0855, 0.0855):
            for v in (0.012, 0.156):
                P.vite(x, y(v), 0.0022, x * 30 + v * 90)
        P.graffi(14, 15, forza=0.2)
        P.sporco(-0.068, y(0.020), 0.016, 0.14, "#6E5B40"); P.sporco(0.055, y(0.020), 0.022, 0.09, "#6E5B40")
        P.graffi(6, 16, chiaro="#70767D", forza=0.25)
        bil.rett(-0.0072, 0.0, 0.0072, 0.011, c="#30353E", ru=0.35)
        bil.linea([(0, 0.0035), (0, 0.0080)], 0.0014, c="#F2F2EE")
        bil.arco(0, -0.0058, 0.0024, 0, 360, 0.0011, c="#F2F2EE")
        T = I["sopra"]
        for i in range(12):
            z = -0.028 + i * 0.010
            for s in (-1, 1):
                T.feritoia(s * 0.048 - 0.032, z, s * 0.048 + 0.032, z + 0.0042)
        for a in (-0.084, 0.084):
            for b in (-0.085, 0.085):
                T.vite(a, b, 0.0034, a * b * 900)
        T.graffi(28, 51, forza=0.30); T.sporco(0.04, -0.05, 0.035, 0.18, "#8A7F70"); T.sporco(-0.06, 0.06, 0.025, 0.13, "#8A7F70")
        T.usura_bordi(80, 52, c="#C3CDD3", metallo=0.85)
        for nome, s in (("destra", 1), ("sinistra", 2)):
            T = I[nome]
            for i in range(12):
                a = -0.060 + i * 0.0105
                T.feritoia(a, y(0.040), a + 0.0046, y(0.112))
            for a in (-0.088, 0.088):
                for v in (0.022, 0.128):
                    T.vite(a, y(v), 0.0034, a * 40 + v * 7)
            T.graffi(16, 60 + s, forza=0.18)
            T.usura_bordi(60, 70 + s, c="#BAC6CD", bordi="tbl" if s == 1 else "tbr")
        T = I["dietro"]
        T.disco(0.045, y(0.092), 0.038, c="#1B2E22", h=-0.6)
        for r in (0.032, 0.025, 0.018, 0.011):
            T.arco(0.045, y(0.092), r, 0, 360, 0.0032, c="#07090B", h=-1.4)
        for g in (45, 135):
            c_, s_ = math.cos(math.radians(g)) * 0.036, math.sin(math.radians(g)) * 0.036
            T.linea([(0.045 - c_, y(0.092) - s_), (0.045 + c_, y(0.092) + s_)], 0.0036, c="#2F5A41", h=0.0)
        T.rett(-0.090, y(0.072), -0.004, y(0.132), 0.004, c="#C9CDD1", ru=0.35, m=0.5, h=0.2)
        for k, (s, hh) in enumerate((("ALIMENTATORE", 0.0072), ("INGRESSO 230 V ~", 0.0054), ("50 Hz  150 W", 0.0054), ("USCITA 30 V 3 A", 0.0054))):
            T.testo(-0.047, y(0.121) - k * 0.0130, s, hh * 0.9, "#171C23")
        T.testo(-0.02, y(0.015), "FUSIBILE", 0.0055, "#E8EEF2")
        for a in (-0.088, 0.088):
            for v in (0.016, 0.134):
                T.vite(a, y(v), 0.0036, a * 60 + v)

    def disegna(T):
        """512 × 160: cifre nella parte alta (105 px), tinte delle spie sotto."""
        T.rett(0, 0, 512, 160, c="#030806")
        T.rett(2, 57, 510, 158, 8, c="#06130B")
        cifre(T, 14, 66, "12.00", 65, "#22EE66", "#0C2A18")
        T.testo(232, 84, "V", 27, "#22EE66", "c", peso=0.17)
        cifre(T, 266, 66, "0.250", 65, "#22EE66", "#0C2A18")
        T.testo(487, 84, "A", 27, "#22EE66", "c", peso=0.17)
        T.rett(253, 64, 256, 150, c="#14321F")
        T.testo(20, 144, "VOLT", 10, "#37B866", "l", peso=0.17)
        T.testo(270, 144, "AMPERE", 10, "#37B866", "l", peso=0.17)
        # tinte delle spie, sotto la parte inquadrata
        T.rett(20, 5, 60, 40, c="#5CFF7A")
        T.rett(100, 5, 140, 40, c="#3A1C08")

    return pittura, dict(schermo=(512, 160), disegna=disegna, forza=0.95)


# ================================================================ MONITOR
def monitor(M):
    A = M.A
    W, H, sp = 0.540, 0.322, 0.020
    y0 = 0.098                       # bordo basso dello schermo
    cy = y0 + H / 2
    zf, zb = sp / 2, -sp / 2
    plastica = dict(base="#262B33", ruvido=0.58, metallo=0.0, ao=True, grana=0.035)
    allu = dict(base="#888F99", ruvido=0.36, metallo=0.9, ao=True, grana=0.012)
    I = {
        "dietro": A.isola("dietro", -W / 2, W / 2, y0, y0 + H, dens=0.75, **plastica),
        "gobba": A.isola("gobba", -0.201, 0.201, cy - 0.118, cy + 0.094, dens=1.0, **plastica),
        "sopra": A.isola("sopra", -W / 2, W / 2, -zf, -zb, dens=0.55, **plastica),
        "mento": A.isola("mento", -W / 2, W / 2, y0, y0 + 0.024, dens=1.0, base="#7B828C", ruvido=0.36, metallo=0.85, ao=True, grana=0.012),
        "piede": A.isola("piede", -0.125, 0.125, -0.085, 0.085, dens=0.75, **allu),
        "collo": A.isola("collo", -0.035, 0.035, 0.0, 0.235, dens=0.8, **allu),
    }
    I["destra"] = I["sinistra"] = A.tinta("fianco", "#262B33", 0.55, 0.0, (40, 40))
    I["fondo"] = I["destra"]
    nero = A.tinta("nero", "#15181D", 0.3, 0.0)
    gomma = A.tinta("gomma", "#121316", 0.9, 0.0, grana=0.09)
    met = A.tinta("metallo", "#878E98", 0.38, 0.9, grana=0.05)
    cavo = A.tinta("cavo", "#2E333B", 0.7, 0.0)
    bianco = A.tinta("presa", "#D9D8D2", 0.5, 0.0)
    A.impacca()

    # --- pannello sottile con cornice e schermo
    guscio(M, W, H, 0.009, zb, zf, cy, 0.004, I)
    orlo = M.parte("orlo", angolo=55)
    cornice(M, orlo, W - 0.006, H - 0.028, 0.004, zf - 0.001, zf + 0.0032, 0.006, 0.0012, cy + 0.0095, campione(nero), ri=0.0008, k=1)
    pan = M.parte("mento", ao=True)
    blocco_uv = piana(I["mento"], DAVANTI)
    blocco(pan, -W / 2 + 0.004, y0 + 0.003, zf - 0.001, W / 2 - 0.004, y0 + 0.024, zf + 0.0028, blocco_uv, 0.0016)
    ax0, ax1, ay0, ay1 = -W / 2 + 0.0085, W / 2 - 0.0085, y0 + 0.0295, y0 + H - 0.0105
    sch = M.parte("schermo", mat=1)
    zs = zf + 0.0012
    q = [V(ax0, ay0, zs), V(ax1, ay0, zs), V(ax1, ay1, zs), V(ax0, ay1, zs)]
    sch.faccia(q, [(0, 288), (512, 288), (512, 0), (0, 0)], V(0, 0, 1))
    spia = M.parte("spia", mat=1)
    spia_v = 296
    q = [V(0.238 + 0.0026 * math.cos(TAU * i / 8), y0 + 0.012 + 0.0026 * math.sin(TAU * i / 8), zf + 0.0034) for i in range(8)]
    spia.faccia(q, [(8, spia_v)] * 8, V(0, 0, 1))
    for i in range(4):
        t = M.parte("tasto", angolo=40)
        scatola3(t, (0.165 + i * 0.016, y0 - 0.0012, 0.001), (0.009, 0.0035, 0.008), campione(nero))

    # --- gobba posteriore e attacco
    gob = M.parte("gobba", ao=True)
    gy = cy - 0.012
    an = [anello(0.40, 0.21, 0.035, zb + 0.001, 0, gy), anello(0.385, 0.195, 0.034, zb - 0.009, 0, gy),
          anello(0.34, 0.165, 0.030, zb - 0.020, 0, gy), anello(0.31, 0.140, 0.026, zb - 0.022, 0, gy)]
    uvg = piana(I["gobba"], DIETRO)
    loft(an, lambda q, _: (gob, uvg))
    gob.f = [(list(reversed(i)), list(reversed(u))) for i, u in gob.f]
    gob.faccia(list(reversed(an[-1])), uvg(list(reversed(an[-1]))), V(0, 0, -1))
    zg = zb - 0.022
    sn = M.parte("snodo", angolo=40)
    scatola3(sn, (0, cy - 0.055, zg - 0.008), (0.085, 0.085, 0.018), campione(nero))
    tornio(sn, (-0.038, cy - 0.075, zg - 0.024), "x", [(0.012, 0), (0.012, 0.076)], 12, campione(met),
           tappo_inizio=(sn, campione(nero)), tappo_fine=(sn, campione(nero)))

    # --- collo inclinato e piede di alluminio
    collo = M.parte("collo", ao=True, angolo=40)
    alto_c, basso_c = V(0, cy - 0.072, zg - 0.026), V(0, 0.012, -0.090)
    u_c = I["collo"]
    anelli = []
    for t, largo, spess in ((0.0, 0.066, 0.020), (0.06, 0.060, 0.018), (1.0, 0.050, 0.015)):
        c = basso_c.lerp(alto_c, t)
        s = 0.004
        sez = [(largo / 2, spess / 2 - s), (largo / 2 - s, spess / 2), (-largo / 2 + s, spess / 2), (-largo / 2, spess / 2 - s),
               (-largo / 2, -spess / 2 + s), (-largo / 2 + s, -spess / 2), (largo / 2 - s, -spess / 2), (largo / 2, -spess / 2 + s)]
        anelli.append([V(c.x + a, c.y, c.z + b) for a, b in sez])
    lung = (alto_c - basso_c).length

    def uvc(pts):
        return [u_c.uv(p.x, (p.y - basso_c.y) / (alto_c.y - basso_c.y) * lung) for p in pts]

    retro = M.parte("collo-retro", angolo=40)
    for k in range(len(anelli) - 1):
        asse_z = sum(p.z for p in anelli[k] + anelli[k + 1]) / 16
        for i in range(8):
            j = (i + 1) % 8
            q = [anelli[k][i], anelli[k][j], anelli[k + 1][j], anelli[k + 1][i]]
            m = sum(q, Vector()) / 4
            fuori = V(m.x, 0, m.z - asse_z)
            # solo le facce davanti usano l'isola del collo; le altre il metallo pieno (così non si sovrappongono)
            if fuori.z > 0.004:
                collo.faccia(q, uvc(q), fuori)
            else:
                retro.faccia(q, campione(met)(q), fuori)
    retro.faccia(anelli[-1], campione(met)(anelli[-1]), V(0, 1, 0))

    piede = M.parte("piede", ao=True, angolo=50)
    pz = -0.052

    def pianta(w, d, r, yy):
        return [V(p.x, yy, pz - p.y) for p in anello(w, d, r, 0, 0, 0, 4)]

    an = [pianta(0.240, 0.160, 0.045, 0.004), pianta(0.248, 0.168, 0.048, 0.008), pianta(0.248, 0.168, 0.048, 0.012),
          pianta(0.240, 0.160, 0.045, 0.0158)]
    uvp = lambda pts: [I["piede"].uv(p.x, -(p.z - pz)) for p in pts]
    loft(an, lambda q, _: (piede, uvp if (q[0].y + q[2].y) / 2 > 0.0125 else campione(met)), chiuso_b=(piede, uvp))
    for x in (-0.095, 0.095):
        for z in (pz - 0.055, pz + 0.055):
            g = M.parte("gommino")
            tornio(g, (x, 0, z), "y", [(0.011, 0), (0.012, 0.0045)], 8, campione(gomma), tappo_inizio=(g, campione(gomma)))

    # --- prese sul retro e due spezzoni di cavo
    for x, colore, dx in ((-0.075, gomma, -0.060), (0.075, cavo, 0.055)):
        p = M.parte("spina", angolo=40)
        py = gy - 0.045
        scatola3(p, (x, py, zg - 0.008), (0.024, 0.014, 0.018), campione(nero))
        tornio(p, (x, py, zg - 0.016), (0, 0, -1), [(0.0062, 0), (0.0036, 0.014)], 8, campione(colore), tappo_fine=(p, campione(colore)))
        c = M.parte("cavo", angolo=70)
        pts = curva([(x, py, zg - 0.026), (x * 0.92, py - 0.012, zg - 0.050), (x * 0.55, py - 0.075, -0.108),
                     (x * 0.35, 0.070, -0.118), (x * 0.42 + dx * 0.2, 0.012, -0.135), (x * 0.6 + dx, 0.0042, -0.150)], 20)
        tubo(c, pts, 0.0040, 6, campione(colore))

    def pittura():
        m = I["mento"]
        m.spazzolato(0.04)
        for x, s in zip((0.165, 0.181, 0.197), ("-", "+", "MENU")):
            m.testo(x, y0 + 0.0065, s, 0.0036, "#22272E")
        m.testo(0.0, y0 + 0.012, "· · ·", 0.006, "#22272E")
        m.graffi(10, 4, forza=0.3)
        T = I["gobba"]
        for i in range(24):
            x = -0.140 + i * 0.012
            T.feritoia(x, gy + 0.040, x + 0.005, gy + 0.068)
        T.rett(0.063, gy - 0.022, 0.171, gy + 0.036, 0.004, c="#C9CDD1", ru=0.35, m=0.4, h=0.2)
        for k, (s, hh) in enumerate((("MONITOR 24 POLLICI", 0.0058), ("1920 X 1080  60 Hz", 0.0050), ("100 - 240 V ~ 50/60 Hz", 0.0045), ("24 W", 0.005))):
            T.testo(0.117, gy + 0.026 - k * 0.0130, s.replace("X", "x"), hh * 0.92, "#171C23")
        T.testo(0.075, gy - 0.031, "RETE", 0.0058, "#C6CCD4")
        T.testo(-0.075, gy - 0.031, "VIDEO", 0.0058, "#C6CCD4")
        for a in (-0.055, 0.055):
            for b in (gy + 0.01, gy - 0.075):
                T.vite(a, b, 0.0045, a * 40 + b)
        T.graffi(16, 8, forza=0.10)
        T = I["dietro"]
        T.cornice(-0.205, gy - 0.112, 0.205, gy + 0.112, 0.0022, 0.038, c="#111419", h=-0.6)
        for a in (-0.25, 0.25):
            for b in (y0 + 0.022, y0 + H - 0.022):
                T.vite(a, b, 0.0045, a * 7 + b)
        T.graffi(22, 9, forza=0.10)
        T = I["sopra"]
        for i in range(30):
            x = -0.180 + i * 0.012
            T.feritoia(x, -0.004, x + 0.006, 0.0015)
        T = I["piede"]
        T.spazzolato(0.03, 12)
        T.cornice(-0.112, -0.072, 0.112, 0.072, 0.0012, 0.034, c="#6F767F", h=-0.3)
        T.graffi(26, 31, forza=0.25); T.sporco(0.06, 0.03, 0.04, 0.10); T.sporco(-0.07, -0.02, 0.03, 0.07)
        T = I["collo"]
        T.spazzolato(0.03, 13)
        T.rett(-0.011, 0.048, 0.011, 0.088, 0.011, c="#0A0C0F", ru=0.8, m=0.0, h=-1.5)
        T.cornice(-0.0128, 0.0462, 0.0128, 0.0898, 0.0018, 0.0128, c="#80868F")
        for b in (0.195, 0.215):
            T.vite(0.0, b, 0.004, b * 20)

    return pittura, dict(schermo=(512, 288), striscia=16, disegna=scrivania, led="#8FDC14", forza=1.15)


def scrivania(T):
    """Schermo del monitor, 512 × 288: editor di codice e vista di un circuito."""
    W, H = 512, 288
    for i in range(36):
        k = i / 35
        T.rett(0, H - (i + 1) * 8, W, H - i * 8, c=(0.15 + 0.11 * k, 0.12 + 0.08 * k, 0.09 + 0.05 * k))
    T.poligono([(250, 0), (512, 0), (512, 170)], c="#77523C", alfa=0.25)
    T.poligono([(330, 0), (512, 0), (512, 100)], c="#A5533A", alfa=0.25)
    for i, (c, s) in enumerate((("#F2B92C", "Lavori"), ("#EFE8DA", "Appunti"), ("#57C98A", "Schemi"))):
        y = 258 - i * 52
        T.rett(10, y - 6, 38, y + 16, 4, c=c)
        T.rett(10, y + 14, 24, y + 20, 2, c=c)
        T.testo(24, y - 17, s, 7, "#FFFFFF", peso=0.17)

    def finestra(x0, y0, x1, y1, titolo, fondo):
        T.rett(x0 - 3, y0 - 8, x1 + 6, y1 - 4, 9, c="#000000", alfa=0.35, sfuma=4 * S)
        T.rett(x0, y0, x1, y1, 7, c=fondo)
        T.rett(x0, y1 - 18, x1, y1, 7, c="#E2DACB")
        T.rett(x0, y1 - 18, x1, y1 - 9, c="#E2DACB")
        for i, c in enumerate(("#E5635A", "#E8B84A", "#57B96B")):
            T.disco(x0 + 11 + i * 12, y1 - 9, 3.6, c=c)
        T.testo((x0 + x1) / 2 + 8, y1 - 9, titolo, 8, "#2E2820", peso=0.17)

    # editor
    finestra(52, 30, 312, 278, "led.py", "#221C16")
    T.rett(52, 30, 76, 260, c="#2A231C")
    K, F_, N, S_, C, G = "#E8926A", "#F2C46D", "#F78C6C", "#C3E88D", "#8C7F6C", "#EFE8DA"
    righe = [[("# accendi il LED", C)], [("from ", K), ("banco ", G), ("import ", K), ("Pin", F_)],
             [("import ", K), ("time", G)], [], [("led = ", G), ("Pin", F_), ("(", G), ("13", N), (")", G)], [],
             [("while ", K), ("True", N), (":", G)], [("    led.", G), ("alto", F_), ("()", G)],
             [("    time.", G), ("sleep", F_), ("(", G), ("0.5", N), (")", G)], [("    led.", G), ("basso", F_), ("()", G)],
             [("    time.", G), ("sleep", F_), ("(", G), ("0.5", N), (")", G)]]
    y = 248
    for n, riga in enumerate(righe):
        if n == 7:
            T.rett(77, y - 8, 311, y + 9, c="#43362A")
        T.testo(70, y, str(n + 1), 7, "#7A6C59", "r", peso=0.16)
        x = 86
        for s, c in riga:
            T.testo(x, y, s, 9.4, c, "l", peso=0.15, passo=1.9)
            x += larghezza_testo(s, 9.4, 1.9) + 1.9 * 9.4 / 6
        y -= 19
    T.rett(52, 30, 312, 46, 6, c="#77523C")
    T.testo(62, 38, "Python · riga 8", 7, "#FFFFFF", "l", peso=0.17)

    # vista del circuito
    finestra(326, 66, 502, 254, "circuito", "#F4F1E8")
    for i in range(14):
        for j in range(13):
            T.disco(336 + i * 12, 78 + j * 12.5, 0.8, c="#B9B3A4")
    ink = "#2E2820"
    T.linea([(356, 140), (356, 96), (476, 96), (476, 128)], 2.4, c=ink)
    T.linea([(356, 160), (356, 204), (382, 204)], 2.4, c=ink)
    T.linea([(382, 204), (386, 212), (393, 196), (400, 212), (407, 196), (414, 212), (421, 196), (425, 204)], 2.4, c=ink)
    T.linea([(425, 204), (476, 204), (476, 172)], 2.4, c=ink)
    T.linea([(342, 160), (370, 160)], 3, c=ink)
    T.linea([(349, 140), (363, 140)], 4.5, c=ink)
    T.linea([(349, 150), (363, 150)], 0.5, c="#F4F1E8")
    T.poligono([(464, 164), (488, 164), (476, 142)], c="#E0453A")
    T.linea([(464, 142), (488, 142)], 2.8, c=ink)
    T.linea([(476, 142), (476, 120)], 2.4, c=ink)
    T.linea([(476, 172), (476, 164)], 2.4, c=ink)
    for dy in (0, 12):
        T.linea([(458, 152 - dy), (446, 140 - dy)], 1.8, c="#E0453A")
        T.poligono([(443, 137 - dy), (451, 140 - dy), (446, 145 - dy)], c="#E0453A")
    T.testo(404, 224, "330 Ω", 9, ink, peso=0.16)
    T.testo(387, 150, "9 V", 9, ink, peso=0.16)
    T.testo(452, 112, "LED", 9, ink, peso=0.16)
    for x, y in ((356, 96), (476, 204), (356, 204)):
        T.disco(x, y, 3.2, c="#2F5A41")

    T.rett(0, 0, W, 21, c="#17130F", alfa=0.95)
    for i, c in enumerate(("#FA9F0B", "#F2B92C", "#57B96B", "#E2DACB", "#E5635A")):
        T.rett(182 + i * 24, 4, 195 + i * 24, 17, 3, c=c)
    T.disco(14, 10.5, 6, c="#EFE8DA")
    T.testo(502, 10.5, "10:24", 8, "#EFE8DA", "r", peso=0.17)


# ================================================================ cottura e uscita
def _oggetto_blender(parte):
    me = bpy.data.meshes.new(parte.nome)
    # coordinate del GLB (Y alto, +Z davanti) → Blender (Z alto, -Y davanti)
    me.from_pydata([(p.x, -p.z, p.y) for p in parte.v], [], [f for f, _ in parte.f])
    me.update()
    uv = me.uv_layers.new(name="UVMap")
    k = 0
    for _, uvs in parte.f:
        for u, v in uvs:
            uv.data[k].uv = (u, v)  # ancora in pixel: si normalizza dopo
            k += 1
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(parte.angolo))
    o = bpy.data.objects.new(parte.nome, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def ombre_vertice(M, raggi=48, portata=0.022):
    """Occlusione per i pezzi piccoli, a raggi: rende per ogni parte la lista dei valori di ogni angolo."""
    verts, facce = [], []
    for p in M.parti:
        n0 = len(verts)
        verts += p.v
        facce += [[n0 + i for i in f] for f, _ in p.f]
    n0 = len(verts)
    verts += [V(-1, -0.0006, -1), V(1, -0.0006, -1), V(1, -0.0006, 1), V(-1, -0.0006, 1)]
    facce.append([n0, n0 + 1, n0 + 2, n0 + 3])
    bvh = BVHTree.FromPolygons(verts, facce, all_triangles=False, epsilon=0.0)
    rnd = random.Random(2)
    campioni = []
    for i in range(raggi):
        u1, u2 = (i + rnd.random()) / raggi, (i * 0.618034) % 1.0
        r, g = math.sqrt(u1), TAU * u2
        campioni.append((r * math.cos(g), r * math.sin(g), math.sqrt(1 - u1)))
    out = {}
    for p in M.parti:
        valori, normali = {}, []
        for f, _ in p.f:
            pts = [p.v[i] for i in f]
            n = Vector((0, 0, 0))
            for k in range(len(pts)):
                n += pts[k].cross(pts[(k + 1) % len(pts)])
            n.normalize()
            c = sum(pts, Vector()) / len(pts)
            t = n.orthogonal().normalized()
            b = n.cross(t)
            riga = []
            for i, q in zip(f, pts):
                if p.ao or p.mat == 1:
                    riga.append(1.0)
                    continue
                d = c - q
                da = q + n * 0.0006 + d.normalized() * min(d.length * 0.12, 0.0016)
                occ = 0.0
                for a, bb, cc in campioni:
                    hit = bvh.ray_cast(da, t * a + b * bb + n * cc, portata)
                    if hit[0] is not None:
                        occ += 1 - 0.6 * hit[3] / portata
                ao = max(1 - occ / raggi * 0.85, 0.34)
                riga.append(ao)
                valori.setdefault(i, []).append((n, ao))
            normali.append((n, riga))
        finale = []
        for (f, _), (n, riga) in zip(p.f, normali):
            for i, ao in zip(f, riga):
                vicini = [a for m, a in valori.get(i, []) if m.dot(n) > 0.6]
                finale.append(sum(vicini) / len(vicini) if vicini else ao)
        out[p] = finale
    return out


def cuoci_ombre(M, distanza=0.028):
    """Occlusione ambientale (Cycles) dentro l'atlante, per le facce grandi con UV propria."""
    bersaglio, altri = [], []
    for p in M.parti:
        (bersaglio if p.ao else altri).append(p)

    def unisci_parti(parti, nome):
        u = Parte(nome, angolo=50)
        for p in parti:
            n0 = len(u.v)
            u.v += p.v
            u.f += [([n0 + i for i in f], [(x / LATO, 1 - y / LATO) for x, y in uvs]) for f, uvs in p.f]
        return _oggetto_blender(u)

    ob = unisci_parti(bersaglio, "ombre")
    resto = unisci_parti(altri, "resto")
    suolo = Parte("suolo")
    q = [V(-1, -0.0006, -1), V(-1, -0.0006, 1), V(1, -0.0006, 1), V(1, -0.0006, -1)]
    suolo.faccia(q, [(0, 0)] * 4, V(0, 1, 0))
    piano = _oggetto_blender(suolo)

    img = bpy.data.images.new("ao", LATO, LATO, alpha=True, float_buffer=True)
    img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(np.ones(LATO * LATO * 4, np.float32))
    m = bpy.data.materials.new("cottura")
    m.use_nodes = True
    t = m.node_tree.nodes.new("ShaderNodeTexImage")
    t.image = img
    m.node_tree.nodes.active = t
    ob.data.materials.append(m)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 96
    sc.world = bpy.data.worlds.new("w")
    sc.world.light_settings.distance = distanza
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type="AO", margin=4, margin_type="EXTEND", use_clear=False)
    a = np.empty(LATO * LATO * 4, np.float32)
    img.pixels.foreach_get(a)
    for o in (ob, resto, piano):
        bpy.data.objects.remove(o)
    ao = a.reshape(LATO, LATO, 4)[::-1, :, 0]
    return np.asarray(Image.fromarray((ao.clip(0, 1) * 255).astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(0.7)), np.float32) / 255


def _salva(a, nome, q):
    im = a if isinstance(a, Image.Image) else Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), "RGB")
    p = os.path.join(TMP, nome + ".webp")
    im.save(p, "WEBP", quality=q, method=6)
    return p


def _tex(nt, percorso, dati=False):
    n = nt.nodes.new("ShaderNodeTexImage")
    n.image = bpy.data.images.load(percorso)
    if dati:
        n.image.colorspace_settings.name = "Non-Color"
    return n


def _materiali(nome, p_col, p_orm, p_nor, p_sch, forza):
    corpo = bpy.data.materials.new(nome + "-superficie")
    corpo.use_nodes = True
    corpo.use_backface_culling = True
    nt = corpo.node_tree
    b = nt.nodes["Principled BSDF"]
    nt.links.new(_tex(nt, p_col).outputs["Color"], b.inputs["Base Color"])
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(_tex(nt, p_orm, True).outputs["Color"], sep.inputs[0])
    nt.links.new(sep.outputs[1], b.inputs["Roughness"])
    nt.links.new(sep.outputs[2], b.inputs["Metallic"])
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(_tex(nt, p_nor, True).outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])

    luce = bpy.data.materials.new(nome + "-schermo")
    luce.use_nodes = True
    luce.use_backface_culling = True
    nt = luce.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lineare("#04060A")
    b.inputs["Roughness"].default_value = 0.14
    b.inputs["Metallic"].default_value = 0.0
    nt.links.new(_tex(nt, p_sch).outputs["Color"], b.inputs["Emission Color"])
    b.inputs["Emission Strength"].default_value = forza
    return corpo, luce


def costruisci(nome, funzione, uscita):
    azzera()
    random.seed(1)
    M = Modello(nome, Atlante())
    pittura, info = funzione(M)

    # base a y = 0, centro dell'ingombro in x e z
    pts = [p for q in M.parti for p in q.v]
    lo = Vector([min(p[i] for p in pts) for i in range(3)])
    hi = Vector([max(p[i] for p in pts) for i in range(3)])
    n_tri = sum(len(f) - 2 for q in M.parti for f, _ in q.f)
    print(f"{nome}: {n_tri} triangoli, densità atlante {M.A.k:.0f} px/m", flush=True)

    M.A.apri()
    pittura()
    ao_tex = cuoci_ombre(M)
    col, orm, nor = M.A.componi(ao_tex)
    p_col = _salva(col, nome + "-col", 93)
    p_orm = _salva(Image.fromarray((orm.clip(0, 1) * 255).astype(np.uint8), "RGB").resize((256, 256), Image.LANCZOS), nome + "-orm", 84)
    p_nor = _salva(nor, nome + "-nor", 94)

    # schermo: tela propria, coordinate in pixel
    sw, sh = info["schermo"]
    striscia = info.get("striscia", 0)  # righe in fondo, fuori dallo schermo, per le tinte delle spie
    T = Tela("schermo", 0, sw, -striscia, sh, base="#000000", grana=0)
    T.apri(sw * S, (sh + striscia) * S)
    info["disegna"](T)
    if "led" in info:
        T.rett(0, -striscia, 16, 0, c=info["led"])
    sim = Image.fromarray((T.col.clip(0, 1) * 255 + 0.5).astype(np.uint8), "RGB").resize((sw, sh + striscia), Image.LANCZOS)
    p_sch = _salva(sim, nome + "-schermo", 94)

    ombre = ombre_vertice(M)
    mats = _materiali(nome.replace("prop-", ""), p_col, p_orm, p_nor, p_sch, info.get("forza", 1.2))
    sposta = V(-(lo.x + hi.x) / 2, -lo.y, -(lo.z + hi.z) / 2)
    oggetti = []
    for p in M.parti:
        if not p.f:
            continue
        lw, lh = (sw, sh + striscia) if p.mat == 1 else (LATO, LATO)
        p.f = [(f, [(u / lw, 1 - v / lh) for u, v in uvs]) for f, uvs in p.f]
        vals = ombre[p]
        p.v = [q + sposta for q in p.v]
        o = _oggetto_blender(p)
        me = o.data
        for m in mats:
            me.materials.append(m)
        for poly in me.polygons:
            poly.material_index = p.mat
        att = me.color_attributes.new("Color", "BYTE_COLOR", "CORNER")
        for i, a in enumerate(vals):
            att.data[i].color = (a, a, a, 1.0)
        me.color_attributes.active_color = att
        oggetti.append(o)

    bpy.ops.object.select_all(action="DESELECT")
    for o in oggetti:
        o.select_set(True)
    bpy.context.view_layer.objects.active = oggetti[0]
    bpy.ops.object.join()
    o = oggetti[0]
    o.name = o.data.name = nome
    mod = o.modifiers.new("n", "WEIGHTED_NORMAL")
    mod.keep_sharp, mod.weight = True, 50
    bpy.ops.object.modifier_apply(modifier="n")

    percorso = os.path.join(uscita, nome + ".glb")
    bpy.ops.export_scene.gltf(filepath=percorso, export_format="GLB", export_yup=True, export_apply=False,
                              export_animations=False, export_extras=False, export_cameras=False, export_lights=False,
                              export_image_format="AUTO", export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    d = hi - lo
    print(f"RISULTATO {nome} triangoli {n_tri} KB {math.ceil(os.path.getsize(percorso) / 1024)} "
          f"LxAxP {d.x:.3f} x {d.y:.3f} x {d.z:.3f}", flush=True)
    # copia delle immagini per controllarle a occhio
    if os.environ.get("IMMAGINI"):
        for p in (p_col, p_nor, p_sch):
            shutil.copy(p, os.environ["IMMAGINI"])
    if n_tri > MAX_TRI:
        raise SystemExit(f"{nome}: {n_tri} triangoli, troppi")


STRUMENTI = {"prop-oscilloscope": oscilloscopio, "prop-power-supply": alimentatore, "prop-monitor": monitor}


def main():
    uscita = os.path.abspath(sys.argv[1])
    os.makedirs(uscita, exist_ok=True)
    for nome in sys.argv[2:] or list(STRUMENTI):
        costruisci(nome, STRUMENTI[nome], uscita)
    shutil.rmtree(TMP, ignore_errors=True)


if __name__ == "__main__":
    main()
