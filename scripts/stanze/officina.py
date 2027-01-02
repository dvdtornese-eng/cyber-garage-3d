"""Attrezzi comuni per costruire una stanza in Blender, cuocere la luce ed esportarla.

Le misure sono quelle del gioco: metri, Y in alto, nord verso -Z, origine al centro del pavimento.
"""
import json
import math
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

# Stesso ordine e stesse misure di src/rendering/surfaces.ts.
SUPERFICI = {
    "paint": (0, 1.4), "plaster": (1, 2.6), "concrete": (2, 3), "paving": (3, 4.8), "stone": (4, 1.6),
    "wood": (5, 1.1), "metal": (6, 0.8), "fabric": (7, 0.45), "grass": (8, 2.2), "bark": (9, 1.2), "brick": (10, 2.4),
}
VENATE = {"wood", "metal", "bark"}


def P(x, y, z):
    return Vector((x, -z, y))


def lineare(tinta):
    valori = [int(tinta[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in valori)


class Raccolta:
    def __init__(self):
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        self.colore = self.bm.verts.layers.float_color.new("Color")
        self.superficie = self.bm.verts.layers.float.new("_SURFACE")
        self.peso = self.bm.faces.layers.float.new("peso")


class Cantiere:
    """Raccoglie i pezzi modellati: colore e superficie stanno nei vertici, quindi un solo disegno.

    I pezzi grandi avranno la luce in un foglio, i `minuti` nei vertici: nel foglio finirebbero in briciole.
    """

    def __init__(self, nome):
        self.nome = nome
        self.grandi, self.minuti = Raccolta(), Raccolta()
        self.pezzi = 0
        self.arredo = False

    def _unisci(self, bm, tinta, tipo, dove, ry=0.0, rx=0.0, rz=0.0, peso=1.0, liscio=True):
        indice, passo = SUPERFICI[tipo]
        bm.normal_update()
        lati = [max(v.co[i] for v in bm.verts) - min(v.co[i] for v in bm.verts) for i in range(3)]
        corto, medio, lungo = sorted(lati)
        meta = self.minuti if self.arredo or lungo < 0.36 or medio < 0.07 and len(bm.faces) > 40 else self.grandi
        self.pezzi += 1
        scarto = (self.pezzi * 0.618) % 1 if tipo in VENATE else 0
        matrice = (
            Matrix.Translation(P(*dove)) @ Matrix.Rotation(ry, 4, "Z") @ Matrix.Rotation(rx, 4, "X") @ Matrix.Rotation(-rz, 4, "Y")
        )
        r, g, b = lineare(tinta)
        nuovi = {}
        for v in bm.verts:
            n = meta.bm.verts.new(matrice @ v.co)
            n[meta.colore] = (r, g, b, 1)
            n[meta.superficie] = indice
            nuovi[v] = n
        for f in bm.faces:
            n = f.normal
            asse = max(range(3), key=lambda i: abs(n[i]))
            u, w = [(1, 2), (0, 2), (0, 1)][asse]
            if tipo in VENATE and lati[u] > lati[w]:
                u, w = w, u
            faccia = meta.bm.faces.new([nuovi[v] for v in f.verts])
            faccia.smooth = liscio
            faccia[meta.peso] = peso
            for da, a in zip(f.loops, faccia.loops):
                a[meta.uv].uv = (da.vert.co[u] / passo + scarto, da.vert.co[w] / passo + scarto * 3)
        bm.free()

    def segna(self):
        """Segna fin dove è arrivato il lavoro, per poi ritoccare solo ciò che viene dopo."""
        return len(self.grandi.bm.verts), len(self.minuti.bm.verts)

    def ingrandisci(self, segno, perno, quanto):
        centro = P(*perno)
        for raccolta, da in zip((self.grandi, self.minuti), segno):
            raccolta.bm.verts.ensure_lookup_table()
            for v in raccolta.bm.verts[da:]:
                v.co = centro + (v.co - centro) * quanto

    def scatola(self, dove, misure, tinta, tipo="paint", r=0.006, giri=1, **come):
        w, h, d = misure
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((w, d, h, 1)))
        # Sotto i cinque centimetri lo smusso non si vede.
        if r and max(misure) > 0.05:
            bmesh.ops.bevel(
                bm, geom=bm.edges[:], offset=min(r, w / 2.1, h / 2.1, d / 2.1), segments=giri, profile=0.5, affect="EDGES"
            )
        self._unisci(bm, tinta, tipo, dove, **come)

    def cilindro(self, dove, sotto, sopra, altezza, tinta, tipo="paint", lati=20, r=0.003, **come):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=lati, radius1=sotto, radius2=sopra, depth=altezza)
        if r:
            bordi = [e for e in bm.edges if len(e.link_faces) == 2 and any(len(f.verts) > 4 for f in e.link_faces)]
            bmesh.ops.bevel(bm, geom=bordi, offset=min(r, altezza / 3), segments=1, profile=0.5, affect="EDGES")
        self._unisci(bm, tinta, tipo, dove, **come)

    def solido(self, dove, altezza, raggio, tinta, tipo="paint", lati=24, anelli=12, cavo=True, **come):
        """Solido di rotazione chiuso, in piedi su `dove`. `raggio(h, a)`: metri, con h da 0 a 1 e a in radianti. `cavo`: con il bordo e il dentro."""
        bm = bmesh.new()
        giri = []
        for i in range(anelli + 1):
            h = i / anelli
            punti = [(raggio(h, j / lati * math.tau), j / lati * math.tau) for j in range(lati)]
            giri.append([bm.verts.new((r * math.cos(a), r * math.sin(a), h * altezza)) for r, a in punti])
        for a, b in zip(giri, giri[1:]):
            for j in range(lati):
                bm.faces.new((a[j], a[(j + 1) % lati], b[(j + 1) % lati], b[j]))
        bm.faces.new(giri[0][::-1])
        cima = giri[-1]
        if cavo:
            # In cima un bordo e l'interno, che si vede dall'alto.
            for largo, basso in ((0.86, 0), (0.7, altezza * 0.12)):
                dentro = [bm.verts.new((v.co.x * largo, v.co.y * largo, altezza - basso)) for v in giri[-1]]
                for j in range(lati):
                    bm.faces.new((cima[j], cima[(j + 1) % lati], dentro[(j + 1) % lati], dentro[j]))
                cima = dentro
        bm.faces.new(cima)
        self._unisci(bm, tinta, tipo, dove, **come)

    def tornio(self, dove, profilo, tinta, tipo="paint", lati=24, **come):
        """Solido chiuso girato attorno all'asse verticale. `profilo`: (raggio, quota) da un polo all'altro, poli esclusi."""
        bm = bmesh.new()
        giri = [[bm.verts.new((r * math.cos(j / lati * math.tau), r * math.sin(j / lati * math.tau), y)) for j in range(lati)] for r, y in profilo]
        for a, b in zip(giri, giri[1:]):
            for j in range(lati):
                bm.faces.new((a[j], a[(j + 1) % lati], b[(j + 1) % lati], b[j]))
        bm.faces.new(giri[0][::-1])
        bm.faces.new(giri[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self._unisci(bm, tinta, tipo, dove, **come)

    def tubo(self, punti, raggio, tinta, tipo="paint", lati=10, curva=0.0, **come):
        """Tubo lungo una spezzata, con gomiti arrotondati di raggio `curva`."""
        giro = [Vector((x, -z, y)) for x, y, z in punti]
        if curva:
            morbidi = [giro[0]]
            for a, b, c in zip(giro, giro[1:], giro[2:]):
                p, q = b + (a - b).normalized() * curva, b + (c - b).normalized() * curva
                morbidi += [(1 - t) ** 2 * p + 2 * t * (1 - t) * b + t * t * q for t in (0, 0.2, 0.4, 0.6, 0.8, 1)]
            giro = morbidi + [giro[-1]]
        bm = bmesh.new()
        anelli = []
        lato = None
        for i, p in enumerate(giro):
            verso = (giro[min(i + 1, len(giro) - 1)] - giro[max(i - 1, 0)]).normalized()
            if lato is None:
                lato = verso.orthogonal().normalized()
            lato = (lato - verso * lato.dot(verso)).normalized()
            altro = verso.cross(lato)
            anelli.append(
                [bm.verts.new(p + raggio * (math.cos(k / lati * math.tau) * lato + math.sin(k / lati * math.tau) * altro)) for k in range(lati)]
            )
        for a, b in zip(anelli, anelli[1:]):
            for k in range(lati):
                bm.faces.new((a[k], a[(k + 1) % lati], b[(k + 1) % lati], b[k]))
        bm.faces.new(anelli[0][::-1])
        bm.faces.new(anelli[-1])
        self._unisci(bm, tinta, tipo, (0, 0, 0), **come)

    def lastra(self, angoli, tinta, tipo="plaster", **come):
        """Quadrilatero da quattro angoli in senso antiorario, visto dal lato che si vede."""
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(P(*a)) for a in angoli])
        self._unisci(bm, tinta, tipo, (0, 0, 0), liscio=False, **come)

    def prisma(self, profilo, spessore, tinta, tipo, dove, r=0.002, **come):
        """Profilo (z, y) estruso lungo X."""
        bm = bmesh.new()
        base = bm.faces.new([bm.verts.new((-spessore / 2, -z, y)) for z, y in profilo])
        fuori = bmesh.ops.extrude_face_region(bm, geom=[base])
        bmesh.ops.translate(bm, verts=[v for v in fuori["geom"] if isinstance(v, bmesh.types.BMVert)], vec=(spessore, 0, 0))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if r:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=1, affect="EDGES")
        self._unisci(bm, tinta, tipo, dove, **come)

    def trasforma(self, segno, matrice):
        for raccolta, da in zip((self.grandi, self.minuti), segno):
            raccolta.bm.verts.ensure_lookup_table()
            for v in raccolta.bm.verts[da:]:
                v.co = matrice @ v.co

    def _oggetto(self, raccolta, nome, materiale):
        maglia = bpy.data.meshes.new(nome)
        raccolta.bm.normal_update()
        raccolta.bm.to_mesh(maglia)
        raccolta.bm.free()
        maglia.materials.append(materiale)
        maglia.set_sharp_from_angle(angle=math.radians(38))
        ob = bpy.data.objects.new(nome, maglia)
        bpy.context.scene.collection.objects.link(ob)
        ob.modifiers.new("n", "WEIGHTED_NORMAL").keep_sharp = True
        attiva(ob)
        bpy.ops.object.modifier_apply(modifier="n")
        return ob

    def oggetti(self, materiale):
        """I pezzi grandi e quelli minuti."""
        return self._oggetto(self.grandi, self.nome, materiale), self._oggetto(self.minuti, f"{self.nome}-minuti", materiale)

    def oggetto(self, materiale):
        """Tutto insieme."""
        insieme = self.oggetti(materiale)
        attiva(*insieme)
        bpy.ops.object.join()
        return bpy.context.view_layer.objects.active


def serramento(pezzo, u, w, sotto, sopra, montanti=6, nero="#23262b", davanzale=("#b9b1a2", "paint"), minuterie=None):
    """Infisso di una finestra in un vano profondo 42 cm, con 13 cm fuori dal vetro: cornice sul muro, telaio, montanti, traverso,
    un'anta apribile con maniglia e davanzale. `pezzo(u, y, d, misure, tinta, tipo, ...)` appoggia una scatola
    alla parete; `d` cresce verso la stanza. Il vetro sta dietro al telaio e non si modella qui.
    `minuterie`: un secondo `pezzo` per guarnizioni, coprifili e anta, se devono stare in una mesh a parte."""
    alto, mezzo = sopra - sotto, (sotto + sopra) / 2

    fine = minuterie or pezzo

    def cornice(a, b, giu, su, largo, d, fondo, tinta, tipo="metal", r=0.006, sotto_si=True, pezzo=pezzo):
        """Quattro profili dentro il rettangolo a..b, giu..su."""
        for x in (a + largo / 2, b - largo / 2):
            pezzo(x, (giu + su) / 2, d, (largo, su - giu, fondo), tinta, tipo, r=r)
        for y in (su - largo / 2, giu + largo / 2)[: 2 if sotto_si else 1]:
            pezzo((a + b) / 2, y, d, (b - a - 2 * largo, largo, fondo), tinta, tipo, r=r)

    sinistra, destra, base = u - w / 2, u + w / 2, sotto + 0.025
    # Cornice in ferro a filo del muro, che chiude lo spigolo del vano.
    cornice(sinistra - 0.05, destra + 0.05, base, sopra + 0.05, 0.05, 0.01, 0.02, nero, r=0.004, sotto_si=False)
    # Telaio fisso, con il fermavetro più arretrato che fa il secondo gradino.
    cornice(sinistra, destra, base, sopra, 0.085, -0.23, 0.12, nero, r=0.012)
    cornice(sinistra + 0.085, destra - 0.085, base + 0.085, sopra - 0.085, 0.022, -0.262, 0.036, "#3a3f47", r=0)
    traverso = sotto + alto * 0.68
    pezzo(u, traverso, -0.23, (w - 0.17, 0.07, 0.11), nero, "metal", r=0.01)
    passo = (w - 0.17) / (montanti - 1)
    for i in range(1, montanti - 1):
        x = sinistra + 0.085 + passo * i
        largo = 0.06 if i % 2 == 0 else 0.038
        pezzo(x, mezzo, -0.232, (largo, alto - 0.15, 0.1), nero, "metal", r=0.008)
        # Il coprifilo chiaro davanti al montante prende la luce e ne fa leggere lo spessore.
        fine(x, mezzo, -0.178, (0.012, alto - 0.17, 0.008), "#5b626d", "metal", r=0)
    # La guarnizione di gomma attorno a ogni specchiatura.
    campi = [(sinistra + 0.085 + passo * i, sinistra + 0.085 + passo * (i + 1)) for i in range(montanti - 1)]
    for i, (a, b) in enumerate(campi):
        for giu, su in ((base + 0.085, traverso - 0.035), (traverso + 0.035, sopra - 0.085)):
            anta = montanti > 3 and i == 1 and su < traverso
            dentro = 0.076 if anta else 0.025
            cornice(a + dentro, b - dentro, giu + (0.055 if anta else 0), su - (0.055 if anta else 0), 0.009, -0.247, 0.012, "#0c0d0f", "paint", r=0, pezzo=fine)
    # L'anta che si apre: un secondo telaio nel campo basso, con maniglia e cerniere.
    if montanti > 3:
        a = sinistra + 0.085 + passo * 1
        b, giu, su = a + passo, base + 0.09, traverso - 0.04
        cornice(a + 0.026, b - 0.026, giu, su, 0.05, -0.2, 0.07, "#3a3f47", r=0.008, pezzo=fine)
        maniglia = giu + (su - giu) * 0.46
        fine(b - 0.052, maniglia, -0.158, (0.028, 0.07, 0.016), "#c7ccd4", "metal", r=0.004)
        fine(b - 0.052, maniglia - 0.055, -0.14, (0.022, 0.13, 0.022), "#c7ccd4", "metal", r=0.008)
        for y in (giu + 0.16, su - 0.16):
            fine(a + 0.03, y, -0.16, (0.018, 0.09, 0.018), "#8b919c", "metal", r=0.005)
    # Davanzale: lastra con il bordo arrotondato, che sporge, e la fascia sotto.
    pezzo(u, sotto, -0.085, (w + 0.24, 0.05, 0.43), *davanzale, r=0.016, giri=2)
    pezzo(u, sotto - 0.06, 0.015, (w + 0.14, 0.07, 0.03), nero, "metal", r=0.006)
    # Fuori, oltre il vetro: la soglia in pietra. Con lo sguancio prolungato la finestra ha spessore anche da lì.
    fine(u, sotto, -0.36, (w, 0.045, 0.13), "#8f8a80", "stone", r=0.01)


def sguancio(k, t, u, w, sotto, sopra, tinta):
    """Le tre facce del vano. Oltre il telaio sono fuori: prendono il cielo pieno, quindi hanno una tinta più scura."""
    for da, a, colore, tipo in ((0, -0.29, tinta, "plaster"), (-0.29, -0.42, "#4a4640", "stone")):
        for s in (-1, 1):
            x = u + s * w / 2
            q = [t(x, sotto, da), t(x, sotto, a), t(x, sopra, a), t(x, sopra, da)]
            k.lastra(q if s < 0 else q[::-1], colore, tipo)
        sinistra, destra = u - w / 2, u + w / 2
        k.lastra([t(sinistra, sopra, da), t(sinistra, sopra, a), t(destra, sopra, a), t(destra, sopra, da)], colore, tipo)


class Stanza:
    """Il guscio di una stanza: pareti, varchi, finestre, lampade sospese e piste di luce, con lo stesso disegno ovunque."""

    NERO, FERRO, CHIARO, CIANO, BLU, BIANCO = "#23262b", "#3a3f47", "#8792a0", "#38d0ff", "#1f8bff", "#dfe3e6"

    def __init__(self, k, luci, x, z, alto, vani):
        """`vani` per lato: (centro, larghezza, sotto, sopra); con `sotto` 0 è una porta."""
        self.k, self.luci, self.alto, self.vani, self.z = k, luci, alto, vani, z
        self.vetri = []  # i quadri di vetro delle finestre, da passare a `cuoci_stanza`
        self.lati = {
            "nord": (lambda u, y, d=0: (u, y, -z + d), x),
            "sud": (lambda u, y, d=0: (-u, y, z - d), x),
            "ovest": (lambda u, y, d=0: (-x + d, y, -u), z),
            "est": (lambda u, y, d=0: (x - d, y, u), z),
        }

    def pezzo(self, lato, u, y, d, misure, tinta, tipo="metal", dove=None, **come):
        """Scatola appoggiata a una parete: larghezza, altezza, spessore."""
        w, h, s = misure
        misure = (w, h, s) if lato in ("nord", "sud") else (s, h, w)
        (dove or self.k).scatola(self.lati[lato][0](u, y, d), misure, tinta, tipo, **come)

    def pareti(self, sotto_tinta, sopra_tinte):
        """Zoccolo, fascia bassa e parete alta di ogni lato. `sopra_tinte`: lato -> (tinta, tipo)."""
        for lato, (t, meta) in self.lati.items():
            da, pieni = -meta, []
            for u, w, sotto, sopra in sorted(self.vani[lato]):
                a, b = u - w / 2, u + w / 2
                pieni += [(da, a, 0, self.alto), (a, b, sopra, self.alto)] + ([(a, b, 0, sotto)] if sotto else [])
                da = b
            pieni.append((da, meta, 0, self.alto))
            for a, b, sotto, sopra in pieni:
                for giu, su, (tinta, tipo) in ((0, 1.15, (sotto_tinta, "paint")), (1.15, self.alto, sopra_tinte[lato])):
                    y0, y1 = max(sotto, giu), min(sopra, su)
                    if y0 < y1:
                        self.k.lastra([t(a, y0), t(b, y0), t(b, y1), t(a, y1)], tinta, tipo, peso=0.85)
                if sotto == 0:
                    self.pezzo(lato, (a + b) / 2, 0.07, 0.012, (b - a, 0.14, 0.024), self.NERO, "paint", r=0.004)
                if sotto < 1.15 < sopra:
                    self.pezzo(lato, (a + b) / 2, 1.15, 0.015, (b - a, 0.035, 0.03), self.NERO, r=0.004)
                    self.pezzo(lato, (a + b) / 2, 1.178, 0.012, (b - a, 0.012, 0.016), self.CIANO, dove=self.luci, r=0)

    def finestra(self, lato, u, w, sotto, sopra, montanti=6):
        sguancio(self.k, self.lati[lato][0], u, w, sotto, sopra, self.CHIARO)
        serramento(lambda *a, **c: self.pezzo(lato, *a, **c), u, w, sotto, sopra, montanti, self.NERO)
        t = self.lati[lato][0]
        a, b, giu, su = u - w / 2 + 0.06, u + w / 2 - 0.06, sotto + 0.08, sopra - 0.06
        self.vetri.append([t(a, giu, -0.255), t(b, giu, -0.255), t(b, su, -0.255), t(a, su, -0.255)])

    def portale(self, lato, u, w, alta):
        """Telaio passante in acciaio nero con il filo di luce sulle due facce."""
        for s in (-1, 1):
            self.pezzo(lato, u + s * (w / 2 + 0.05), alta / 2, -0.1, (0.18, alta, 0.46), self.NERO, r=0.012)
            for d in (0.134, -0.334):
                self.pezzo(lato, u + s * (w / 2 + 0.05), alta / 2, d, (0.026, alta - 0.2, 0.008), self.CIANO, dove=self.luci, r=0)
            self.pezzo(lato, u + s * (w / 2 - 0.044), alta / 2, -0.1, (0.008, alta - 0.2, 0.026), self.BLU, dove=self.luci, r=0)
        self.pezzo(lato, u, alta + 0.1, -0.1, (w + 0.28, 0.22, 0.46), self.NERO, r=0.012)
        self.pezzo(lato, u, alta - 0.014, -0.1, (w - 0.2, 0.01, 0.05), self.BIANCO, dove=self.luci, r=0)
        self.pezzo(lato, u, 0.004, -0.1, (w, 0.008, 0.46), "#6d7278", r=0)

    def sospesa(self, a, b, y, forza, tinta="#f0f4ff"):
        """Lampada lunga appesa al soffitto da (x, z) a (x, z)."""
        (x0, z0), (x1, z1) = a, b
        in_x = abs(x1 - x0) > abs(z1 - z0)
        lungo, c = math.dist(a, b), ((x0 + x1) / 2, (z0 + z1) / 2)
        gira = lambda w, h, d: (w, h, d) if in_x else (d, h, w)
        self.k.scatola((c[0], y, c[1]), gira(lungo, 0.08, 0.1), self.NERO, "metal", r=0.01, peso=0.5)
        self.luci.scatola((c[0], y - 0.042, c[1]), gira(lungo - 0.04, 0.012, 0.07), "#eef4ff", r=0)
        for q in (0.12, 0.88):
            x, z = x0 + (x1 - x0) * q, z0 + (z1 - z0) * q
            self.k.tubo([(x, y + 0.03, z), (x, self.alto, z)], 0.005, self.NERO, lati=5, peso=0.3)
        luce((c[0], y - 0.06, c[1]), (lungo - 0.05, 0.07) if in_x else (0.07, lungo - 0.05), forza, tinta)

    def pista(self, *punti):
        """Pista di luce a terra che finisce in una piazzola."""
        for a, b in zip(punti, punti[1:]):
            dx, dz = b[0] - a[0], b[1] - a[1]
            lungo, giro = math.hypot(dx, dz) + 0.045, -math.atan2(dz, dx)
            c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            self.k.scatola((c[0], 0.0015, c[1]), (lungo + 0.05, 0.003, 0.11), self.NERO, "metal", r=0, ry=giro, peso=0.5)
            self.luci.scatola((c[0], 0.004, c[1]), (lungo, 0.003, 0.045), self.BLU, r=0, ry=giro)
        x, z = punti[-1]
        self.k.cilindro((x, 0.002, z), 0.15, 0.15, 0.004, self.NERO, "metal", 28, r=0)
        self.luci.cilindro((x, 0.004, z), 0.105, 0.105, 0.005, self.CIANO, lati=28, r=0)
        self.k.cilindro((x, 0.005, z), 0.06, 0.06, 0.007, self.NERO, "metal", 24, r=0)

    def soffitto(self, travi, x):
        for z in travi:
            for dy, h, b in ((0.16, 0.028, 0.22), (0, 0.32, 0.026), (-0.16, 0.028, 0.22)):
                self.k.scatola((0, self.alto - 0.27 + dy, z), (2 * x, h, b), self.FERRO, "metal", r=0, peso=0.5)
            self.luci.scatola((0, self.alto - 0.448, z), (2 * x - 0.8, 0.012, 0.03), self.BLU, r=0)

    def cielo(self, verso_sole, forza_sole=7):
        """Sole, cielo dalle finestre e, dietro ogni porta, la luce della stanza accanto."""
        mondo = bpy.data.worlds.new("cielo")
        bpy.context.scene.world = mondo
        mondo.use_nodes = True
        sfondo = next(n for n in mondo.node_tree.nodes if n.type == "BACKGROUND")
        sfondo.inputs[0].default_value = (*lineare("#c4d8ee"), 1)
        sfondo.inputs[1].default_value = 2.6
        sole(verso_sole, forza_sole, "#ffbd74")
        fuori = Cantiere("vicine")
        for lato, elenco in self.vani.items():
            t = self.lati[lato][0]
            for u, w, sotto, sopra in elenco:
                if sotto:
                    a, b = t(0, 0, 0), t(0, 0, 1)
                    ingresso = luce(t(u, (sotto + sopra) / 2, -0.32), (w, sopra - sotto), 1, "#ffffff", tuple(q - p for p, q in zip(a, b)))
                    ingresso.data.cycles.is_portal = True
                    continue
                largo = w + 1.2
                self.pezzo(lato, u, 1.5, -0.95, (largo, 3.8, 0.02), "#d5e2f2", "paint", dove=fuori, r=0)
                for s in (-1, 1):
                    self.pezzo(lato, u + s * largo / 2, 1.5, -0.65, (0.02, 3.8, 0.6), "#707070", "paint", dove=fuori, r=0)
                self.pezzo(lato, u, 3.4, -0.65, (largo, 0.02, 0.6), "#303030", "paint", dove=fuori, r=0)
                self.pezzo(lato, u, -0.02, -0.65, (largo, 0.02, 0.6), "#8a8d90", "paint", dove=fuori, r=0)
        fuori.oggetto(materiale_luce("vicine", 0.5))


def _sposta(cantieri, segni, dove, ry, scala):
    matrice = Matrix.Translation(P(*dove)) @ Matrix.Rotation(ry, 4, "Z") @ Matrix.Scale(scala, 4)
    for c, segno in zip(cantieri, segni):
        c.trasforma(segno, matrice)


def lampada(k, luci, dove, ry=0.0, scala=1.0, tinta="#e8641b", peso=1.6):
    """Lampada da banco a braccio snodato, accesa. Il morsetto sta in `dove`, la testa verso -Z."""
    segni = k.segna(), luci.segna()
    k.arredo = luci.arredo = True
    come = {"peso": peso}
    grigio, chiaro = "#a9adb2", "#eceae4"
    k.scatola((0, -0.042, 0.012), (0.026, 0.084, 0.02), tinta, r=0.004, **come)
    for y in (-0.078, 0.004):
        k.scatola((0, y, -0.008), (0.026, 0.012, 0.052), tinta, r=0.003, **come)
    k.cilindro((0, -0.052, -0.022), 0.005, 0.005, 0.05, grigio, "metal", 10, r=0, **come)
    k.cilindro((0, -0.026, -0.022), 0.012, 0.012, 0.005, grigio, "metal", 12, r=0, **come)
    k.cilindro((0, 0.03, 0.02), 0.009, 0.009, 0.05, grigio, "metal", 12, r=0, **come)
    base, gomito, testa = (0.055, 0.03), (0.39, 0.292), (0.704, -0.081)
    for (y0, z0), (y1, z1) in ((base, gomito), (gomito, testa)):
        lungo = math.hypot(y1 - y0, z1 - z0)
        ny, nz = (z1 - z0) / lungo * 0.012, -(y1 - y0) / lungo * 0.012
        for s in (-1, 1):
            k.tubo([(0, y0 + s * ny, z0 + s * nz), (0, y1 + s * ny, z1 + s * nz)], 0.0045, tinta, lati=6, **come)
            a, b = 0.06, 0.4
            k.tubo([(s * 0.013, y0 + (y1 - y0) * q, z0 + (z1 - z0) * q) for q in (a, b)], 0.005, grigio, "metal", 6, **come)
    for y, z in (base, gomito, testa):
        k.cilindro((0, y, z), 0.02, 0.02, 0.018, tinta, lati=18, r=0, rz=math.pi / 2, **come)
        k.cilindro((0, y, z), 0.008, 0.008, 0.034, grigio, "metal", 12, r=0, rz=math.pi / 2, **come)
    # Paralume: guscio con il suo spessore e fodera chiara, inclinati verso il piano.
    piega = {"rx": -0.38, **come}
    cima = (0, 0.8, -0.127)
    k.tubo([(0, 0.704, -0.081), (0, 0.733, -0.118)], 0.008, grigio, "metal", 8, **come)
    k.tornio(cima, [(0.017, 0), (0.024, -0.004), (0.027, -0.05), (0.031, -0.075), (0.046, -0.1), (0.068, -0.125), (0.081, -0.152),
                    (0.085, -0.176), (0.0835, -0.178), (0.0825, -0.1765), (0.0665, -0.126), (0.0445, -0.101), (0.0265, -0.078)], tinta, **piega)
    k.tornio(cima, [(0.0255, -0.082), (0.0445, -0.106), (0.0655, -0.131), (0.078, -0.156), (0.0815, -0.175),
                    (0.0795, -0.175), (0.076, -0.158), (0.063, -0.134), (0.042, -0.109), (0.018, -0.09)], chiaro, **piega)
    luci.tornio(cima, [(0.012, -0.088), (0.013, -0.1), (0.024, -0.12), (0.027, -0.135), (0.022, -0.15), (0.009, -0.16)], "#ffd9a0", lati=16, rx=-0.38)
    k.arredo = luci.arredo = False
    _sposta((k, luci), segni, dove, ry, scala)


def cassetta(k, dove, ry=0.0, scala=1.0, tinta="#c58a24", peso=1.2, fine=True):
    """Cassetta di plastica 51 x 41 x 25 cm: fondo, montanti e fasce sono solidi, i vuoti sono vuoti. `fine`: montanti smussati."""
    segno = k.segna()
    k.arredo = True
    W, D, H, s = 0.506, 0.406, 0.254, 0.012
    pezzo = lambda dove, misure, r=0.0: k.scatola(dove, misure, tinta, r=r, peso=peso)
    pezzo((0, 0.016, 0), (W - 0.03, 0.012, D - 0.03))
    for sx in (-1, 1):
        for sz in (-1, 1):
            pezzo((sx * (W / 2 - 0.021), H / 2, sz * (D / 2 - 0.021)), (0.042, H, 0.042), 0.008 if fine else 0)
    for lato in (-1, 1):
        z, x = lato * (D / 2 - 0.012), lato * (W / 2 - 0.012)
        # Fianchi lunghi, più bassi al centro.
        for y, h in ((0.03, 0.052), (0.103, 0.06), (0.182, 0.03)):
            pezzo((0, y, z), (W - 0.08, h, s))
        for i in (-1, 0, 1):
            pezzo((i * 0.11, 0.1, z), (0.02, 0.18, s + 0.008))
        # Testate con la maniglia.
        for y, h in ((0.03, 0.052), (0.115, 0.084), (0.239, 0.03)):
            pezzo((x, y, 0), (s, h, D - 0.08))
        for i in (-1, 1):
            pezzo((x, 0.19, i * 0.115), (s, 0.075, 0.1))
    k.arredo = False
    _sposta((k,), (segno,), dove, ry, scala)


def appunti(k, dove, ry=0.0, peso=2.2):
    """Foglio con uno schizzo, le misure e una matita di traverso."""
    segno = k.segna()
    k.arredo = True
    k.scatola((0, 0.001, 0), (0.21, 0.002, 0.297), "#ece7da", r=0, peso=peso)
    riga = lambda x, z, w, d, tinta="#3c4652": k.scatola((x, 0.0024, z), (w, 0.0008, d), tinta, r=0, peso=peso)
    riga(0, -0.125, 0.15, 0.006)
    for x, z, w, d in ((-0.05, -0.04, 0.004, 0.11), (0.05, -0.04, 0.004, 0.11), (0, -0.095, 0.104, 0.004), (0, 0.015, 0.104, 0.004), (0, -0.04, 0.1, 0.003)):
        riga(x, z, w, d, "#2d7fd1")
    riga(0.075, -0.04, 0.003, 0.11, "#d64545")
    for i, w in enumerate((0.15, 0.12, 0.14, 0.08)):
        riga(-0.08 + w / 2, 0.05 + i * 0.02, w, 0.004)
    k.tubo([(-0.1, 0.007, 0.13), (0.06, 0.007, 0.075)], 0.004, "#e3b413", lati=6, peso=peso)
    k.arredo = False
    _sposta((k,), (segno,), dove, ry, 1)


def cacciavite(k, dove, ry=0.0, tinta="#d64545", peso=2.2):
    segno = k.segna()
    k.arredo = True
    k.cilindro((0, 0.014, 0.05), 0.014, 0.011, 0.1, tinta, lati=12, r=0.003, rx=math.pi / 2, peso=peso)
    k.cilindro((0, 0.014, -0.055), 0.0035, 0.0035, 0.12, "#a9adb2", "metal", 8, r=0, rx=math.pi / 2, peso=peso)
    k.arredo = False
    _sposta((k,), (segno,), dove, ry, 1)


def attiva(*oggetti):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in oggetti:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = oggetti[0]


class Magazzino:
    """Arredi CC0 già ridotti da riduci.mjs: ogni file si apre una volta, poi si copia."""

    def __init__(self, cartella, elenco):
        self.cartella, self.elenco, self.pronti = Path(cartella), elenco, {}

    def _apri(self, nome):
        prima = set(bpy.data.objects), set(bpy.data.images)
        bpy.ops.import_scene.gltf(filepath=str(self.cartella / f"{nome}.glb"))
        lato = self.elenco[nome]["foto"]
        for foto in set(bpy.data.images) - prima[1]:
            # La ruvidità è una macchia larga: le basta metà lato.
            misura = lato // 2 if "rough" in foto.name else lato
            if foto.size[0] > misura:
                foto.scale(misura, misura)
        nuovi = set(bpy.data.objects) - prima[0]
        parti = {}
        for ob in nuovi:
            if ob.type == "MESH":
                ob.data.transform(ob.matrix_world)
                parti[ob.name] = ob.data
        for ob in nuovi:
            bpy.data.objects.remove(ob)
        self.pronti[nome] = parti
        return parti

    def posa(self, nome, dove, ry=0.0, rx=0.0, rz=0.0, scala=1.0, solo=None, senza=(), peso=1.6, centro=None):
        """`solo` e `senza`: pezzi del nome. `centro`: punto dell'originale, in metri del gioco, che va in `dove`."""
        parti = self.pronti.get(nome) or self._apri(nome)
        matrice = (
            Matrix.Translation(P(*dove)) @ Matrix.Rotation(ry, 4, "Z") @ Matrix.Rotation(rx, 4, "X") @ Matrix.Rotation(-rz, 4, "Y")
            @ Matrix.Scale(scala, 4) @ Matrix.Translation(-P(*(centro or (0, 0, 0))))
        )
        posati = []
        for pezzo, maglia in parti.items():
            if (solo and not any(s in pezzo for s in solo)) or any(s in pezzo for s in senza):
                continue
            copia = maglia.copy()
            copia.transform(matrice)
            ob = bpy.data.objects.new(pezzo, copia)
            bpy.context.scene.collection.objects.link(ob)
            strato = copia.attributes.new("peso", "FLOAT", "FACE")
            strato.data.foreach_set("value", np.full(len(copia.polygons), peso, np.float32))
            posati.append(ob)
        assert posati, nome
        return posati


def materiale_colori(nome="colori"):
    """Per la cottura basta il colore dei vertici: il disegno fine lo mette il gioco."""
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    nodi = m.node_tree.nodes
    base = next(n for n in nodi if n.type == "BSDF_PRINCIPLED")
    colore = nodi.new("ShaderNodeVertexColor")
    colore.layer_name = "Color"
    m.node_tree.links.new(colore.outputs[0], base.inputs["Base Color"])
    base.inputs["Roughness"].default_value = 0.8
    return m


def materiale_luce(nome, forza):
    m = materiale_colori(nome)
    base = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    colore = next(n for n in m.node_tree.nodes if n.type == "VERTEX_COLOR")
    m.node_tree.links.new(colore.outputs[0], base.inputs["Emission Color"])
    base.inputs["Emission Strength"].default_value = forza
    return m


def luce(dove, misure, potenza, tinta, verso=(0, -1, 0)):
    dati = bpy.data.lights.new("luce", "AREA")
    dati.shape = "RECTANGLE"
    dati.size, dati.size_y = misure
    dati.energy, dati.color = potenza, lineare(tinta)
    ob = bpy.data.objects.new("luce", dati)
    ob.location = P(*dove)
    ob.rotation_euler = P(*verso).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(ob)
    return ob


def sole(verso, forza, tinta, ampiezza=1.2):
    dati = bpy.data.lights.new("sole", "SUN")
    dati.energy, dati.color, dati.angle = forza, lineare(tinta), math.radians(ampiezza)
    ob = bpy.data.objects.new("sole", dati)
    ob.rotation_euler = P(*verso).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(ob)


def cicli(campioni):
    scena = bpy.context.scene
    scena.render.engine = "CYCLES"
    scheda = bpy.context.preferences.addons["cycles"].preferences
    for tipo in ("METAL", "OPTIX", "CUDA"):
        try:
            scheda.compute_device_type = tipo
        except TypeError:
            continue
        scheda.get_devices()
        for d in scheda.devices:
            d.use = d.type == tipo
        scena.cycles.device = "GPU"
        break
    scena.cycles.samples = campioni
    scena.cycles.use_adaptive_sampling = False
    scena.cycles.max_bounces = scena.cycles.diffuse_bounces = 8
    scena.cycles.sample_clamp_indirect = 8


def stendi(officina, arredi, margine):
    """Seconda serie di coordinate per la luce: ogni punto dei pezzi grandi ha il suo posto nel foglio.

    Gli arredi hanno già coordinate senza sovrapposizioni: si riusano, così non nascono vertici nuovi.
    """
    for ob in (officina, *arredi):
        maglia = ob.data
        nome = maglia.uv_layers[0].name
        maglia.uv_layers[0].name = "UVMap" if nome != "UVMap" else nome
        maglia.uv_layers.active = maglia.uv_layers.new(name="Luce", do_init=True)
        maglia.uv_layers["UVMap"].active_render = True
    attiva(officina)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(80), island_margin=0, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    attiva(officina, *arredi)
    bpy.ops.object.join()
    ob = officina
    maglia = ob.data
    maglia.uv_layers.active = maglia.uv_layers["Luce"]
    maglia.uv_layers["UVMap"].active_render = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    pesi = np.empty(len(maglia.polygons), np.float32)
    maglia.attributes["peso"].data.foreach_get("value", pesi)
    quanti = np.empty(len(maglia.polygons), np.int32)
    maglia.polygons.foreach_get("loop_total", quanti)
    uv = np.empty(len(maglia.loops) * 2, np.float32)
    maglia.uv_layers["Luce"].uv.foreach_get("vector", uv)
    uv = uv.reshape(-1, 2) * np.repeat(pesi, quanti)[:, None]
    maglia.uv_layers["Luce"].uv.foreach_set("vector", uv.ravel())
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, margin_method="FRACTION", margin=margine, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")


def senza_metallo(ob):
    """La luce che arriva su una superficie non dipende dal metallo: la calcola il gioco."""
    for m in ob.data.materials:
        for n in m.node_tree.nodes:
            if n.type == "BSDF_PRINCIPLED":
                presa = n.inputs["Metallic"]
                for filo in list(presa.links):
                    m.node_tree.links.remove(filo)
                presa.default_value = 0


def cuoci_vertici(ob):
    """Luce dei pezzi minuti, un valore per vertice: gli spigoli vivi si dividono, così ogni faccia ha la sua."""
    attiva(ob)
    taglio = ob.modifiers.new("t", "EDGE_SPLIT")
    taglio.use_edge_angle, taglio.use_edge_sharp = False, True
    bpy.ops.object.modifier_apply(modifier="t")
    ob.data.color_attributes.active_color = ob.data.color_attributes.new("cotta", "FLOAT_COLOR", "POINT")
    bake = bpy.context.scene.render.bake
    bake.use_pass_direct = bake.use_pass_indirect = True
    bake.use_pass_color = False
    bake.target = "VERTEX_COLORS"
    bpy.ops.object.bake(type="DIFFUSE")
    bake.target = "IMAGE_TEXTURES"
    dati = np.empty(len(ob.data.vertices) * 4, np.float32)
    ob.data.color_attributes["cotta"].data.foreach_get("color", dati)
    ob.data.color_attributes.remove(ob.data.color_attributes["cotta"])
    return np.maximum(dati.reshape(-1, 4)[:, :3], 0)


def cuoci(ob, lato, exr):
    foglio = bpy.data.images.new("luce", lato, lato, alpha=False, float_buffer=True)
    foglio.colorspace_settings.name = "Non-Color"
    for m in ob.data.materials:
        nodi = m.node_tree.nodes
        n = nodi.new("ShaderNodeTexImage")
        n.image = foglio
        n.select = True
        nodi.active = n
    attiva(ob)
    ob.data.uv_layers.active = ob.data.uv_layers["Luce"]
    bake = bpy.context.scene.render.bake
    bake.use_pass_direct = bake.use_pass_indirect = True
    bake.use_pass_color = False
    bake.margin = 6
    bpy.ops.object.bake(type="DIFFUSE", use_clear=True)
    foglio.file_format = "OPEN_EXR"
    foglio.filepath_raw = str(exr)
    foglio.save()
    return foglio


def pulisci(foglio, exr):
    """Toglie la grana con OpenImageDenoise, attraverso il compositore."""
    scena = bpy.context.scene
    albero = bpy.data.node_groups.new("pulizia", "CompositorNodeTree")
    albero.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    entra, togli, esce = (albero.nodes.new(t) for t in ("CompositorNodeImage", "CompositorNodeDenoise", "NodeGroupOutput"))
    entra.image = foglio
    albero.links.new(entra.outputs[0], togli.inputs[0])
    albero.links.new(togli.outputs[0], esce.inputs[0])
    scena.compositing_node_group = albero
    scena.render.use_compositing = True
    vecchi = scena.render.engine, scena.cycles.samples
    scena.render.resolution_x, scena.render.resolution_y = foglio.size
    scena.render.resolution_percentage = 100
    scena.cycles.samples = 1
    scena.render.image_settings.file_format = "OPEN_EXR"
    scena.render.image_settings.color_depth = "32"
    scena.render.filepath = str(exr)
    bpy.ops.render.render(write_still=True)
    scena.compositing_node_group = None
    scena.render.engine, scena.cycles.samples = vecchi
    pulito = bpy.data.images.load(str(exr))
    pulito.colorspace_settings.name = "Non-Color"
    return pulito


def curva(rgb, massimo):
    x = np.clip(rgb / massimo, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-9), 1 / 2.4) - 0.055).astype(np.float32)


def salva_luce(foglio, png):
    """Otto bit con curva sRGB; il valore restituito riporta alla luce vera."""
    lato = foglio.size[0]
    dati = np.empty(lato * lato * 4, np.float32)
    foglio.pixels.foreach_get(dati)
    rgb = np.maximum(dati.reshape(-1, 4)[:, :3], 0)
    accesi = rgb[rgb.max(1) > 0]
    massimo = float(np.percentile(accesi.max(1), 99.7))
    fuori = bpy.data.images.new("luce8", lato, lato, alpha=False)
    fuori.colorspace_settings.name = "Non-Color"
    dati = np.ones((lato * lato, 4), np.float32)
    dati[:, :3] = curva(rgb, massimo)
    fuori.pixels.foreach_set(dati.ravel())
    fuori.file_format = "PNG"
    fuori.filepath_raw = str(png)
    fuori.save()
    print(f"## luce massima {massimo:.3f}, media {accesi.mean():.3f}, pieno {len(accesi) / len(rgb):.2f}")
    return massimo


def esporta(glb, qualita=78):
    bpy.ops.export_scene.gltf(
        filepath=str(glb), export_format="GLB", use_selection=True, export_image_format="WEBP", export_image_quality=qualita,
        export_attributes=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_tangents=False, export_animations=False,
        export_yup=True, export_extras=False, export_cameras=False, export_lights=False,
    )


def unisci(k, luci, posati, a_foglio=()):
    """Mette insieme modellato e arredi. `a_foglio`: inizio del nome degli arredi con la luce nel foglio."""
    grande, minuti = k.oggetti(materiale_colori())
    accese = luci.oggetto(materiale_luce("luci", 6))
    for mat in bpy.data.materials:
        # Il vetro delle lampade e dei quadranti copierebbe la luce che ci sta dietro.
        if mat.name.endswith("_glass"):
            base = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
            base.inputs["Alpha"].default_value = 0.12
    larghi = [ob for ob in posati if a_foglio and ob.name.startswith(tuple(a_foglio))]
    attiva(minuti, *[ob for ob in posati if ob not in larghi])
    bpy.ops.object.join()
    conto = {}
    for ob in (grande, minuti, *larghi):
        for p in ob.data.polygons:
            chiave = f"{ob.data.materials[p.material_index].name}{'' if ob is minuti else '*'}"
            conto[chiave] = conto.get(chiave, 0) + len(p.vertices) - 2
    print("## triangoli", sum(conto.values()), sorted(conto.items(), key=lambda v: -v[1]))
    return grande, minuti, larghi, accese


def fotografa(uscita, viste):
    """Foto di prova dal Blender. Vista: nome, occhio, meta, lunghezza dell'obiettivo."""
    scena = bpy.context.scene
    scena.cycles.use_denoising = True
    scena.view_settings.view_transform = "AgX"
    scena.view_settings.exposure = 0.3
    scena.render.resolution_x, scena.render.resolution_y = 1280, 720
    for nome, occhio, meta, lente in viste:
        cam = bpy.data.objects.new(nome, bpy.data.cameras.new(nome))
        cam.data.lens = lente
        cam.location = P(*occhio)
        cam.rotation_euler = (P(*meta) - P(*occhio)).to_track_quat("-Z", "Y").to_euler()
        scena.collection.objects.link(cam)
        scena.camera = cam
        scena.render.filepath = str(uscita / f"prova-{nome}.png")
        bpy.ops.render.render(write_still=True)


def spoglia(ob, *tieni):
    for nome in [a.name for a in ob.data.attributes]:
        if nome in ("peso", "Color", "_SURFACE", "_LUCE") and nome not in tieni:
            ob.data.attributes.remove(ob.data.attributes[nome])


def lastre_di_vetro(nome, quadri):
    """I vetri di un tipo, in una mesh sola: piani senza spessore né materiale, che mette il gioco.
    Gli angoli di ogni quadro girano in senso antiorario visti dalla stanza."""
    bm = bmesh.new()
    for quadro in quadri:
        bm.faces.new([bm.verts.new(P(*a)) for a in quadro])
    maglia = bpy.data.meshes.new(nome)
    bm.to_mesh(maglia)
    bm.free()
    ob = bpy.data.objects.new(nome, maglia)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def cuoci_parte(ob, accese, uscita, campioni):
    """Solo un pezzo, con la luce nei vertici alla scala della stanza già cotta (`scala.txt` nella cartella d'uscita)."""
    massimo = float((uscita / "scala.txt").read_text()) / math.pi
    senza_metallo(ob)
    bpy.context.scene.cycles.samples = campioni * 4
    valori = cuoci_vertici(ob)
    print("## luce della parte", [round(float(v), 2) for v in np.percentile(valori.max(1), (10, 50, 90, 99))], "su", round(massimo, 2))
    ob.data.attributes.new("_LUCE", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", curva(valori, massimo).ravel())
    spoglia(ob, "Color", "_SURFACE", "_LUCE")
    spoglia(accese, "Color")
    for parte in (ob, accese):
        parte.data.color_attributes.active_color_name = "Color"
        parte.data.color_attributes.render_color_index = parte.data.color_attributes.active_color_index
    attiva(ob, accese)
    esporta(uscita / "porta.glb")


def cuoci_stanza(grande, minuti, larghi, accese, uscita, lato, campioni, mobili=(), vetri={}, parti=()):
    """Dalla scena illuminata a stanza.glb, luce.png e luce.json. `mobili`: pezzi solo colorati che il gioco muove.
    `parti`: pezzi fermi con la luce nei vertici, in una mesh a sé (`vertici-<nome>-colori`) che si può non disegnare.
    `vetri`: nome della mesh (`vetro`, `vetro-satinato`) -> quadri; entrano dopo la cottura, perché non fanno ombra."""
    stendi(grande, larghi, 0.0012 if lato > 1024 else 0.002)
    senza_metallo(grande)
    senza_metallo(minuti)
    grezza = cuoci(grande, lato, uscita / "grezza.exr")
    bpy.context.scene.cycles.samples = campioni * 4
    sparsa = cuoci_vertici(minuti)
    mosse = [cuoci_vertici(ob) for ob in mobili]
    for ob in parti:
        senza_metallo(ob)
    staccate = [cuoci_vertici(ob) for ob in parti]
    massimo = salva_luce(pulisci(grezza, uscita / "pulita.exr"), uscita / "luce.png")
    for ob, valori in ((minuti, sparsa), *zip(mobili, mosse), *zip(parti, staccate)):
        strato = ob.data.attributes.new("_LUCE", "FLOAT_VECTOR", "POINT")
        strato.data.foreach_set("vector", curva(valori, massimo).ravel())

    for mat in grande.data.materials:
        for n in [n for n in mat.node_tree.nodes if n.type == "TEX_IMAGE" and n.image == grezza]:
            mat.node_tree.nodes.remove(n)
    # Il metallo era spento solo per la cottura: torna dalle foto.
    for mat in {*grande.data.materials, *minuti.data.materials}:
        nodi = mat.node_tree.nodes
        base = next((n for n in nodi if n.type == "BSDF_PRINCIPLED"), None)
        canali = next((n for n in nodi if n.type == "SEPARATE_COLOR"), None)
        if base and mat.name.startswith(("potted_plant_02", "modern_coffee_table_01")):
            # La loro foto della ruvidità non si esporta: basta un valore.
            for filo in list(base.inputs["Roughness"].links):
                mat.node_tree.links.remove(filo)
            base.inputs["Roughness"].default_value = 0.85 if "pot" in mat.name.replace("potted", "") or "dirt" in mat.name else 0.5
        elif base and canali:
            mat.node_tree.links.new(canali.outputs[2], base.inputs["Metallic"])
    pezzi = []
    for ob, segno in ((grande, "foglio"), (minuti, "vertici")):
        attiva(ob)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.separate(type="MATERIAL")
        bpy.ops.object.mode_set(mode="OBJECT")
        for parte in list(bpy.context.selected_objects):
            mat = parte.data.materials[0].name
            parte.name = parte.data.name = f"{segno}-{mat}"
            spoglia(parte, *(("Color", "_SURFACE") if mat == "colori" else ()), *(("_LUCE",) if segno == "vertici" else ()))
            pezzi.append(parte)
    for ob in mobili:
        ob.name = ob.data.name = f"vertici-mobile-{ob.name}-colori"
        spoglia(ob, "Color", "_SURFACE", "_LUCE")
        pezzi.append(ob)
    for ob in parti:
        ob.name = ob.data.name = f"vertici-{ob.name}-colori"
        spoglia(ob, "Color", "_SURFACE", "_LUCE")
        pezzi.append(ob)
    spoglia(accese, "Color")
    for ob in (*pezzi, accese):
        if "Color" in ob.data.color_attributes:
            ob.data.color_attributes.active_color_name = "Color"
            ob.data.color_attributes.render_color_index = ob.data.color_attributes.active_color_index
    attiva(*pezzi, accese, *(lastre_di_vetro(nome, quadri) for nome, quadri in vetri.items()))
    esporta(uscita / "stanza.glb")
    (uscita / "luce.json").write_text(json.dumps({"scala": round(massimo * math.pi, 3)}))
    print("## fatto")
