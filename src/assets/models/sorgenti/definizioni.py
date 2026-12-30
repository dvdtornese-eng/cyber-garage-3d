"""Scrive src/content/models/<id>.ts leggendo i GLB veri. Uso: python definizioni.py <cartella del repository>"""
import json
import math
import struct
import sys
from pathlib import Path

REPO = Path(sys.argv[1])
KAYKIT = "https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0"
MESH2MOTION = "https://github.com/Mesh2Motion/mesh2motion-app"


def lato_texture(j, b):
    """Lato più lungo delle texture WebP dentro il file, arrotondato alla potenza di due."""
    inizio = 28 + struct.unpack("<I", b[12:16])[0]
    lato = 0
    for im in j.get("images", []):
        v = j["bufferViews"][im["bufferView"]]
        d = b[inizio + v.get("byteOffset", 0):][: v["byteLength"]]
        if d[12:16] == b"VP8X":
            lato = max(lato, int.from_bytes(d[24:27], "little") + 1, int.from_bytes(d[27:30], "little") + 1)
        elif d[12:16] == b"VP8 ":
            lato = max(lato, *(struct.unpack("<H", d[i:i + 2])[0] & 0x3FFF for i in (26, 28)))
        else:
            bits = struct.unpack("<I", d[21:25])[0]
            lato = max(lato, (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1)
    return 1024 if lato > 512 else 512


def leggi(f):
    b = f.read_bytes()
    j = json.loads(b[20:20 + struct.unpack("<I", b[12:16])[0]])
    tri = 0
    for n in j["nodes"]:
        if "mesh" in n:
            for p in j["meshes"][n["mesh"]]["primitives"]:
                tri += j["accessors"][p["indices"]]["count"] // 3
    return j, tri, math.ceil(len(b) / 1024), lato_texture(j, b)


for f in sorted((REPO / "src/assets/models").glob("*.glb")):
    ident = f.stem
    j, tri, kb, lato = leggi(f)
    mascotte = ident in ("byte", "pixel")
    persona = ident.startswith(("avatar-", "npc-"))
    tipo = "mascot" if mascotte else "character" if persona else "prop"
    nuovo = ident == "npc-ada"  # corpo MakeHuman e movimenti Mesh2Motion
    credito = (("{ author: 'Kay Lousberg (animazioni KayKit), modello originale', license: 'CC0-1.0',\n"
                f"    source: '{KAYKIT}' }}") if persona else "{ author: 'original', license: 'original' }")
    if ident == "npc-ada":  # corpo MakeHuman e movimenti Mesh2Motion
        credito = ("{ author: 'Corpo MakeHuman e movimenti Mesh2Motion (CC0), vestiti e capelli originali', license: 'CC0-1.0',\n"
                   f"    source: '{MESH2MOTION}' }}")
    nodi = [n["name"] for n in j["nodes"] if "mesh" in n and n["name"].startswith(("hair-", "backpack"))]
    clip = [a["name"] for a in j.get("animations", [])]
    righe = [
        "import type { ModelDefinition } from '../../contracts';",
        f"import url from '../../assets/models/{ident}.glb?url';",
        "",
        "export default {",
        f"  id: '{ident}',",
        "  url,",
        f"  kind: '{tipo}',",
        f"  credit: {credito},",
        f"  budget: {{ triangles: {math.ceil(tri / 500) * 500}, kilobytes: {math.ceil(kb * 1.1 / 50) * 50}, textureSize: {lato} }},",
    ]
    if nodi:
        righe.append("  nodes: [" + ", ".join(f"'{n}'" for n in nodi) + "],")
    if clip:
        righe.append("  animations: [" + ", ".join(f"'{c}'" for c in clip) + "],")
    righe.append("} satisfies ModelDefinition;")
    (REPO / f"src/content/models/{ident}.ts").write_text("\n".join(righe) + "\n")
    print(ident, tipo, tri, kb)
