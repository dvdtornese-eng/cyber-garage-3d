# Sorgenti dei modelli

`avatar-female`, `avatar-male` e `npc-ada` sono le prime persone rifatte: corpo e pesi dai dati CC0 di MakeHuman
(<https://github.com/makehumancommunity/mpfb2>, solo `src/mpfb/data`), movimenti CC0 di
<https://github.com/Mesh2Motion/mesh2motion-app> (commit `342da14`), vestiti, capelli e texture originali:

```sh
LIBRERIE=<cartella con @gltf-transform e meshoptimizer> node movimenti.mjs MOVIMENTI <clip.glb ...>
MPFB_DATI=<mpfb2/src/mpfb/data> MOVIMENTI=<cartella> python umani.py - GREZZI avatar-female avatar-male npc-ada
```

I movimenti usati sono elencati in `scheletro53.py`. Gli altri personaggi e le mascotte nascono da questi script (Blender come modulo Python, `pip install bpy`).
Le animazioni di base vengono da KayKit Adventurers (CC0): serve il file `Rogue.glb` di
<https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0>.

Dalla cartella `sorgenti`, con `GREZZI` e `OTTIMI` due cartelle di lavoro fuori dal repository:

```sh
python persone.py <Rogue.glb> GREZZI          # npc-amal, npc-miro, npc-nives, npc-rocco, npc-tullio
python mascotte.py GREZZI                     # byte, pixel
python strumenti_banco.py GREZZI              # prop-oscilloscope, prop-power-supply, prop-monitor
LIBRERIE=<cartella con @gltf-transform> node ottimizza.mjs GREZZI OTTIMI
cp OTTIMI/*.glb ..
python definizioni.py <radice del repository> # src/content/models/*.ts
```

## Sostituire un modello

Un file nuovo si cambia senza toccare il codice se rispetta:

- materiali `skin`, `hair`, `shirt`, `trousers`, `shoes` (si ricolorano);
- capelli in nodi `hair-<id>`, ognuno con un solo materiale;
- animazioni `idle`, `walk`, `talk`, `wave`, `work`, `sit` secondo il personaggio (Ada ha anche `sit-talk`, `sit-work`, `drink`; l’avatar `run`, `jump-start`, `jump-air`,
  `jump-land`, `crouch-down`, `crouch-idle`, `crouch-walk`, `crouch-up`);
- metri, fronte verso +Z, origine a terra.

## Strumenti da banco

Oscilloscopio, alimentatore e monitor sono originali: forme, texture, scritte e schermi nascono in `strumenti_banco.py`.
Due materiali per file (corpo e schermo), al massimo 3.000 triangoli e texture da 512 px.
