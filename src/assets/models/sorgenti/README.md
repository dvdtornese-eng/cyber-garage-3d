# Sorgenti dei modelli

Avatar, personaggi e mascotte nascono da questi script (Blender come modulo Python, `pip install bpy`).
Le animazioni di base vengono da KayKit Adventurers (CC0): serve il file `Rogue.glb` di
<https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0>.

Dalla cartella `sorgenti`, con `GREZZI` e `OTTIMI` due cartelle di lavoro fuori dal repository:

```sh
python persone.py <Rogue.glb> GREZZI          # avatar-female, avatar-male, npc-*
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
- animazioni `idle`, `walk`, `talk`, `wave`, `work`, `sit` secondo il personaggio;
- metri, fronte verso +Z, origine a terra.

## Strumenti da banco

Oscilloscopio, alimentatore e monitor sono originali: forme, texture, scritte e schermi nascono in `strumenti_banco.py`.
Due materiali per file (corpo e schermo), al massimo 3.000 triangoli e texture da 512 px.
