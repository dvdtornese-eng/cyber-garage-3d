# Skill di terzi

Copiate a commit fissato, dopo averne letto ogni script, con la loro licenza in ogni cartella.

## Senza modifiche

| Skill | Origine | Commit | Licenza |
| --- | --- | --- | --- |
| `cinematic-3d` | [ShawnLYZ/cinematic-3d](https://github.com/ShawnLYZ/cinematic-3d) | `47c04c1` | MIT |
| `level-design`, `game-feel`, `camera-systems` | [awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) | `07bce98` | Apache-2.0 |
| `threejs-qa-release`, `threejs-debug-profiler` | [threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) | `def2d5b` | MIT |
| `threejs-input-handling` | [marginsystems/threejs-game-rendering](https://github.com/marginsystems/threejs-game-rendering) | `3dc7a4c` | MIT |

## Con modifiche

Ogni cartella porta in cima a `SKILL.md` la riga «Cyber Garage» con ciò che cambia da noi.

| Skill | Origine | Commit | Licenza | Che cosa è cambiato |
| --- | --- | --- | --- | --- |
| `blender-core`, `blender-hardsurface-modeling`, `blender-sculpting`, `blender-retopology-uv`, `blender-pbr-materials`, `blender-texture-baking`, `blender-environment-kits`, `blender-asset-qa`, `blender-character-rigging`, `blender-animation`, `blender-facial-shapekeys`, `blender-game-optimization` | [EL4CTEO/blender-skills](https://github.com/EL4CTEO/blender-skills) | `d26a132` | MIT | L'avvio originale chiamava Blender ed eseguiva espressioni libere: sostituito da `blender-core/scripts/run_in_blender.py`, che usa il modulo `bpy` ed esegue solo gli strumenti della cartella |
| `threejs-character-animation`, `threejs-contact-rigging` | [marginsystems/threejs-game-rendering](https://github.com/marginsystems/threejs-game-rendering) | `3dc7a4c` | MIT | Tolti modelli, script di scaricamento, parti su Mixamo e servizi a pagamento |
| `threejs-aaa-graphics-builder`, `threejs-aaa-vfx-builder` | [threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) | `def2d5b` | MIT | Tolti i generatori a pagamento e la ricerca di chiavi |
| `threejs-shaders`, `threejs-postprocessing`, `threejs-performance` | [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) | `9dd1234` | MIT | Note sui passaggi che in 0.188 non ci sono più |
| `audio-design`, `game-ai`, `game-ui-ux`, `threejs-materials-lighting` | [awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) | `07bce98` | Apache-2.0 | Solo la nota in cima |
| `environment-artist`, `set-dressing`, `character-artist` | [arjun988/blender-skills](https://github.com/arjun988/blender-skills) | `7867ac6` | MIT | Solo i testi; tolti i collegamenti a server esterni |
| `first-session`, `game-input`, `skill-progression` | [jdconley/game-craft-skills](https://github.com/jdconley/game-craft-skills) | `7392094` | MIT | Solo la nota in cima |
| `puzzle` | [awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) | `1963ef1` | Apache-2.0 | Solo la nota in cima |
| `evaluating-gameplay-balance` | [abagames/agentic-gamedev-skills](https://github.com/abagames/agentic-gamedev-skills) | `2c1ea34` | MIT | Tolte le note per Godot |
| `mobile-native` | [emilkowalski/skills](https://github.com/emilkowalski/skills) | `82d613b` | MIT | Solo la nota in cima |
| `impeccable` | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | `e5dff61` | Apache-2.0 | Solo i testi: niente motore, script, programmi da scaricare |
| `game-ux-ui-design` | [SillyToolValley/game-ux-ui-skill](https://github.com/SillyToolValley/game-ux-ui-skill) | `b13b9cb` | MIT | Tolti lo strumento a riga di comando e i modelli in coreano |

## Che cosa vince

`CLAUDE.md` e le skill in italiano vincono sempre. In particolare:

- Niente installazioni, CDN, servizi online, generatori a pagamento o server, qualunque cosa dica una skill di terzi.
- Aspetto: `direzione-artistica`. Tetti, formati e livelli di qualità: `resa-tecnica` e `src/contracts/assets.ts`.
- `cinematic-3d`: solo la parte WebGL. Gli script per le foto non ci sono: si usa il nostro Playwright.
  Le finiture (N8AO, alone) stanno già in `src/rendering/finish.ts`.
- `level-design`, `game-feel`, `camera-systems`, `game-ai`, `audio-design`, `game-ui-ux`: gli esempi sono per altri motori, qui vale il metodo.
- `threejs-qa-release`, `threejs-debug-profiler`: le prove stanno in `tests/e2e/`.
- `impeccable`: i comandi `scripts/impeccable` citati nei testi non esistono qui e non si scaricano.

## Aggiungerne una

Solo se nessuna copre già il caso. Leggere ogni script, controllare licenza e commit, togliere ciò che scarica o invia dati,
aggiungere la riga qui, provarla.

## Codice nel gioco

| Pezzo | Origine | Commit | Licenza | Che cosa è cambiato |
| --- | --- | --- | --- | --- |
| `src/voce/babble/engine.js` (voci inventate) | [wrongfloor-dev/babble-engine](https://github.com/wrongfloor-dev/babble-engine), versione 1.5.1 | `4a1458d` | MIT (`src/voce/babble/LICENSE`) | Codice invariato; si aggiungono l'intestazione con origine e commit, il blocco per ESLint e la formattazione di Prettier (solo layout). Si usano gli stili `sim`, `droid` e `bark`. |

## Codice e materiali letti, non copiati qui

- Piede fermo e passaggi senza scatti: [orangeduck/Motion-Matching](https://github.com/orangeduck/Motion-Matching) `57b7250`, MIT
  (`controller.cpp`: `contact_update`, `ik_two_bone`, `ik_look_at`; `spring.h`). Si riscrive in TypeScript in `src/animation`, citandolo
  in testa al file. I suoi dati di movimento no: hanno un'altra licenza.
- Movimenti CC0: [Mesh2Motion](https://github.com/Mesh2Motion/mesh2motion-app) `d639e78`, `static/assets/human/animations/`.
- Voci: [Kokoro-82M](https://github.com/hexgrad/kokoro), pesi e codice Apache-2.0. Si usa solo per creare i file audio: nel gioco
  arrivano gli mp3, mai il modello.
