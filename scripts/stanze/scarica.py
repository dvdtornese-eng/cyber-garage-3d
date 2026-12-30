"""Scarica da Poly Haven (CC0) gli originali elencati in una stanza, con controllo dell'impronta.

Uso: python3 scarica.py elettronica.json <cartella>
Gli originali restano fuori dal repository: qui entra solo la stanza già alleggerita.
"""
import hashlib, json, sys, urllib.request
from pathlib import Path

elenco, cartella = json.loads(Path(sys.argv[1]).read_text()), Path(sys.argv[2])


def leggi(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "cyber-garage-build"}), timeout=120).read()


def salva(voce, dove):
    if dove.exists() and hashlib.md5(dove.read_bytes()).hexdigest() == voce["md5"]:
        return 0
    dati = leggi(voce["url"])
    if hashlib.md5(dati).hexdigest() != voce["md5"]:
        raise SystemExit(f"Impronta diversa: {voce['url']}")
    dove.parent.mkdir(parents=True, exist_ok=True)
    dove.write_bytes(dati)
    return len(dati)


totale = 0
for nome, scelte in elenco["modelli"].items():
    if "da" in scelte:
        continue
    voce = json.loads(leggi(f"https://api.polyhaven.com/files/{nome}"))["gltf"]["1k"]["gltf"]
    base = cartella / nome
    totale += salva(voce, base / f"{nome}.gltf")
    for relativo, parte in voce["include"].items():
        if ".." in relativo or relativo.startswith("/"):
            raise SystemExit(f"Percorso non ammesso: {relativo}")
        totale += salva(parte, base / relativo)
    print(nome)
for nome in elenco["cieli"]:
    totale += salva(json.loads(leggi(f"https://api.polyhaven.com/files/{nome}"))["hdri"]["2k"]["hdr"], cartella / f"{nome}.hdr")
print(f"{totale / 1e6:.1f} MB scaricati")
