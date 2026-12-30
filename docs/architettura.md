# Architettura

Web app statica: TypeScript, Three.js, Vite. Nessun server, nessuna richiesta fuori dalla propria cartella.

- **I dati comandano.** Aree, oggetti, attività, personaggi e testi sono file in `src/content/`, controllati da `npm test`.
- **La logica non conosce Three.js.** Contratti, contenuti e simulazioni si provano senza grafica; lo verifica ESLint.
- **I moduli non si importano fra loro.** Si parlano con `GameContext` e con gli eventi di `src/contracts/events.ts`.
- **Il motore trova i moduli da solo.** Basta creare il file previsto, senza registrarlo altrove.

- **Due uscite, un codice.** Cartella per il sito e file HTML unico: ogni risorsa si importa, così funziona in entrambe.

## Cartelle

| Cartella                                    | Contenuto                                                                       | File di ingresso                |
| ------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------- |
| `src/contracts/`                            | tipi condivisi, condizioni, valori iniziali                                     | `index.ts`                      |
| `src/core/` `src/app/` `src/rendering/`     | ciclo di vita, eventi, menu, impostazioni, pannelli, renderer, qualità, modelli | `src/main.ts`                   |
| `src/storage/`                              | salvataggio in IndexedDB                                                        |                                 |
| `src/world/<area>/`                         | scena di un'area                                                                | `index.ts`, `AreaFactory`       |
| `src/player/`                               | avatar, movimento, collisioni, camera del mondo                                 | `index.ts`, `SystemFactory`     |
| `src/interaction/`                          | postazione vicina, evidenziazione, scelta                                       | `index.ts`, `SystemFactory`     |
| `src/npc/`                                  | personaggi, percorsi, animazioni                                                | `index.ts`, `SystemFactory`     |
| `src/ui/`                                   | etichette, fumetti, notifiche, HUD, mini-mappa                                  | `index.ts`, `SystemFactory`     |
| `src/audio/`                                | musica per area, effetti, volumi                                                | `index.ts`, `SystemFactory`     |
| `src/explorer/`                             | oggetti da girare e smontare                                                    | `index.ts`, `ExperienceFactory` |
| `src/explorer/builders/<id>.ts`             | modelli costruiti in codice                                                     | `ObjectBuilder`                 |
| `src/activities/`                           | attività guidate e tre modalità di aiuto                                        | `index.ts`, `ExperienceFactory` |
| `src/dialogue/`                             | conversazioni                                                                   | `index.ts`, `ExperienceFactory` |
| `src/simulation/<id>/`                      | modelli didattici                                                               | `index.ts`, `Simulation`        |
| `src/content/{areas,objects,activities,…}/` | un file per contenuto, `export default`                                         |                                 |
| `src/content/texts/it/<modulo>.ts`          | testi in italiano, un file per modulo                                           |                                 |
| `src/assets/{models,audio}/`                | file GLB e suoni, importati con `?url`                                          |                                 |

`tests/fixtures/example.ts` è un esempio completo e valido di ogni contratto.

## Contratti in breve

- **Aree** (`world.ts`): confini, punti di arrivo, ostacoli piatti, postazioni. Una postazione può essere `soon`: visibile ma spenta.
- **Oggetti** (`explorer.ts`): parti con nome del nodo, funzione, relazioni e spostamento della vista esplosa.
- **Attività** (`activity.ts`): moduli e passi in ordine. Ogni passo ha un obiettivo della simulazione e una dimostrazione
  fatta di azioni. «Mostrami» la riproduce, «Completalo per me» ne applica le azioni: lo stato finale è lo stesso.
  I test eseguono ogni dimostrazione due volte.
- **Simulazioni** (`simulation.ts`): stato JSON, nessun orologio, nessun caso.
- **Personaggi e dialoghi** (`npc.ts`): percorso ripetuto, battute ramificate con condizioni.
- **Interfaccia** (`events.ts`, `runtime.ts`): eventi per dialoghi e notifiche, `game.anchor()` per la posizione a schermo.
- **Audio** (`audio.ts`): tre canali separati. I moduli chiedono un effetto con l'evento `sound`; parte solo dopo un gesto.
- **Salvataggio** (`save.ts`): versione 1. Le attività riprendono sempre dall'inizio del passo corrente.
- **Modelli** (`assets.ts`): metri, Y in alto, fronte +Z, origine a terra, nomi stabili, limiti di peso. I test aprono i GLB veri.

## Resa

- **Superfici**: `surfaced(geometria, tipo)` prima di ruotare o spostare, e `withSurfaces(materiale)` sul materiale. I tipi
  (`paint`, `plaster`, `concrete`, `paving`, `stone`, `wood`, `metal`, `fabric`, `grass`, `bark`, `brick`) convivono nella
  stessa mesh: il colore resta nei vertici, la chiamata di disegno è una sola.
- **Riflessi**: `scene.environment = game.environment('day' | 'workshop' | 'studio')`. Dà anche la luce diffusa: bastano una
  luce principale con ombra e pochissimo riempimento. Non si libera.
- **Luce che lascia un alone**: colore oltre 1 su `MeshBasicMaterial`.
- **Qualità alta**: ombre di contatto, alone e bordi puliti (`src/rendering/finish.ts`). Chi mostra una propria scena indica
  in `view.contact` il raggio delle ombre di contatto. Media e bassa disegnano direttamente.
