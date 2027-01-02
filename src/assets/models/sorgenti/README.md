# Sorgenti dei modelli

Le persone (`avatar-*`, `npc-*`) hanno corpo e pesi dai dati CC0 di MakeHuman
(<https://github.com/makehumancommunity/mpfb2>, solo `src/mpfb/data`), movimenti CC0 di
<https://github.com/Mesh2Motion/mesh2motion-app> (commit `342da14`), vestiti, capelli e texture originali:

```sh
LIBRERIE=<cartella con @gltf-transform e meshoptimizer> node movimenti.mjs MOVIMENTI <clip.glb ...>
MPFB_DATI=<mpfb2/src/mpfb/data> MOVIMENTI=<cartella> python umani.py - GREZZI avatar-female avatar-male \
  npc-ada npc-amal npc-elio npc-lina npc-miro npc-nives npc-rocco npc-teo \
  npc-tullio npc-vera
```

I movimenti usati sono elencati in `scheletro53.py`. Mascotte e strumenti nascono da questi script (Blender come modulo Python, `pip install bpy`).

Dalla cartella `sorgenti`, con `GREZZI` e `OTTIMI` due cartelle di lavoro fuori dal repository:

```sh
python mascotte.py GREZZI                     # byte, pixel
python strumenti_banco.py GREZZI              # prop-oscilloscope, prop-power-supply, prop-monitor
python smontabili.py GREZZI                   # object-drone, object-printer
python mobile.py GREZZI                       # prop-games-cabinet
LIBRERIE=<cartella con @gltf-transform> node ottimizza.mjs GREZZI OTTIMI
mv OTTIMI/prop-{monitor,oscilloscope,power-supply}.glb ../../../../scripts/stanze/strumenti/ # solo per le stanze
cp OTTIMI/*.glb ..
python definizioni.py <radice del repository> # src/content/models/*.ts
```

## Sostituire un modello

Un file nuovo si cambia senza toccare il codice se rispetta:

- materiali `skin`, `hair`, `shirt`, `trousers`, `shoes` (si ricolorano);
- capelli in nodi `hair-<id>`, ognuno con un solo materiale;
- forme del viso, da 0 a 1: `mouth-open` (A), `bocca-stretta` (E, I), `bocca-tonda` (O, U), `bocca-m` (M, B, P), `smile`,
  `bocca-giu`, `sopracciglia-su`, `sopracciglia-giu` e `palpebre-chiuse` (a 1 il bulbo è coperto del tutto: serve al battito);
  tutte a zero è il viso di sempre. Ci sono anche le ossa `lid_l` e `lid_r` (+34° socchiuse, -6° sgranate), che alcuni
  movimenti usano per un loro battito; `mouth-open` si muove già dentro `talk` e `sit-talk`, il sorriso in `wave` e `cheer`
  (li scrive `ottimizza.mjs`; il nodo della maglia non deve chiamarsi come il contenitore `npc-<id>`);
- animazioni `idle`, `walk`, `talk`, `wave`, `work`, `sit` secondo il personaggio (Ada ha anche `sit-talk`, `sit-work`, `drink`; l’avatar `run`, `jump-start`, `jump-air`,
  `jump-land`, `crouch-down`, `crouch-idle`, `crouch-walk`, `crouch-up`);
- metri, fronte verso +Z, origine a terra.

## Strumenti da banco

Oscilloscopio, alimentatore e monitor sono originali: forme, texture, scritte e schermi nascono in `strumenti_banco.py`.
Due materiali per file (corpo e schermo), al massimo 3.000 triangoli e texture da 512 px.

## Oggetti smontabili

Drone e stampante 3D sono originali (`smontabili.py`): ogni parte è un nodo con il perno nel suo centro, i nodi `hook-<parte>`
segnano gli agganci e `userData.explode` la vista smontata. Gli strati del pezzo stampato sono `layer-01` … `layer-20`.
Le definizioni `src/content/models/object-drone.ts` e `object-printer.ts` sono scritte a mano.

## Mobile dei giochi

`prop-games-cabinet` (`mobile.py`) ha i nodi `mobile`, `schermo`, `tasti`, `manopola` e `tasto-grande`. `schermo` ha le UV
da 0 a 1. I 40 tasti stanno in un solo nodo: l'attributo `_index` (in three.js `geometry.attributes._index`) va da 0 a 39,
da sinistra a destra partendo dalla fila in alto, e si accendono riscrivendo il colore dei loro vertici. `schermo` e `tasti`
usano `mobile-luci`, che non risente delle luci di scena.
