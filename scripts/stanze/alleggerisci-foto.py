"""Rimpicciolisce le foto dentro i modelli già finiti, senza toccare il resto del file. Va dopo finisci.mjs.

  python3 alleggerisci-foto.py <modello.glb> ...      (serve Pillow)

Rilievo e ruvidità si notano poco: lato massimo 256. I colori restano a 512 con una compressione più forte; le foto da
1024 scendono a 768. Gli schermi non si toccano. La stessa foto in due file esce identica, così nel gioco resta una sola.
"""

import gzip
import io
import json
import re
import struct
import sys

from PIL import Image


def stringi(nome, dati):
    if re.search("schermo", nome):
        return dati
    foto = Image.open(io.BytesIO(dati))
    lato = max(foto.size)
    if re.search("nor", nome):
        tetto, qualita = 256, 78
    elif re.search("rough|orm|metal", nome):
        tetto, qualita = 256, 75
    else:
        tetto, qualita = (768, 76) if lato > 512 else (512, 66)
    if lato > tetto:
        foto = foto.resize([round(m * tetto / lato) for m in foto.size], Image.LANCZOS)
    uscita = io.BytesIO()
    foto.save(uscita, "WEBP", quality=qualita, method=6)
    return uscita.getvalue() if len(uscita.getvalue()) < len(dati) * 0.93 else dati


def tratta(percorso):
    crudo = open(percorso, "rb").read()
    compresso = crudo[:2] == b"\x1f\x8b"
    glb = gzip.decompress(crudo) if compresso else crudo
    lungo = struct.unpack_from("<I", glb, 12)[0]
    doc = json.loads(glb[20 : 20 + lungo])
    binario = glb[28 + lungo :]
    nuove = {}
    for foto in doc.get("images", []):
        vista = doc["bufferViews"][foto["bufferView"]]
        da = vista.get("byteOffset", 0)
        dati = binario[da : da + vista["byteLength"]]
        minori = stringi(foto.get("name", ""), dati)
        if minori is not dati:
            nuove[foto["bufferView"]] = minori
    if not nuove:
        return 0
    pezzi, dove = [], 0
    for numero, vista in sorted(enumerate(doc["bufferViews"]), key=lambda v: v[1].get("byteOffset", 0)):
        da = vista.get("byteOffset", 0)
        dati = nuove.get(numero, binario[da : da + vista["byteLength"]])
        vista["byteOffset"], vista["byteLength"] = dove, len(dati)
        pezzi.append(dati + b"\0" * (-len(dati) % 4))
        dove += len(pezzi[-1])
    binario = b"".join(pezzi)
    doc["buffers"][0]["byteLength"] = len(binario)
    testo = json.dumps(doc, separators=(",", ":")).encode()
    testo += b" " * (-len(testo) % 4)
    glb = (
        struct.pack("<4sII", b"glTF", 2, 28 + len(testo) + len(binario))
        + struct.pack("<I4s", len(testo), b"JSON") + testo
        + struct.pack("<I4s", len(binario), b"BIN\0") + binario
    )
    open(percorso, "wb").write(gzip.compress(glb, 9, mtime=0) if compresso else glb)
    return len(crudo) - len(open(percorso, "rb").read())


for file in sys.argv[1:]:
    print(file.rsplit("/", 1)[-1], tratta(file) // 1024, "KB in meno")
