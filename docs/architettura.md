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
| `src/navigation/`                           | percorsi a piedi che evitano muri e arredi                                      | `index.ts`, `createNavigator`   |
| `src/interaction/`                          | postazione vicina, evidenziazione, scelta                                       | `index.ts`, `SystemFactory`     |
| `src/npc/`                                  | personaggi, percorsi, animazioni                                                | `index.ts`, `SystemFactory`     |
| `src/ui/`                                   | etichette, fumetti, notifiche, HUD, mini-mappa                                  | `index.ts`, `SystemFactory`     |
| `src/audio/`                                | musica per area, effetti, volumi                                                | `index.ts`, `SystemFactory`     |
| `src/explorer/`                             | oggetti da girare e smontare                                                    | `index.ts`, `ExperienceFactory` |
| `src/explorer/builders/<id>.ts`             | modelli costruiti in codice                                                     | `ObjectBuilder`                 |
| `src/activities/`                           | attività guidate e tre modalità di aiuto                                        | `index.ts`, `ExperienceFactory` |
| `src/dialogue/`                             | conversazioni                                                                   | `index.ts`, `ExperienceFactory` |
| `src/minigames/`                            | minigiochi: cornice comune, e `<id>/` con il gioco                              | `index.ts`, `ExperienceFactory` |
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
- **Audio** (`audio.ts`): quattro canali separati. I moduli chiedono un effetto con l'evento `sound`; parte solo dopo un gesto.
  Ciò che suona in un punto del mondo (voci, porte, oggetti) passa da `sound:world`: distanza e muri li calcola `src/audio`.
- **Corpo del giocatore** (`acting.ts`): gesti con `player:act`, fine con `player:rest`; li ascolta solo `src/player`. Chi
  chiede fa succedere la cosa dentro `contact`, quando la mano arriva. I passi escono da `foot:down`, con il pavimento di
  `AreaInstance.floor`. La bocca di chi parla arriva con `npc:mouth`.
- **Esito** (`events.ts`): `feedback:touch`, `feedback:success`, `feedback:error`. Un solo annuncio, e suono, scintille e
  camera rispondono insieme. `camera:impulse` è per tutto il resto, per esempio un atterraggio.
- **Traguardi** (`achievement.ts`): un file in `src/content/achievements/` con le condizioni; nel salvataggio resta la data.
- **Salvataggio** (`save.ts`): versione 3, le vecchie si convertono (`src/storage/save.ts`). `visited` ricorda aree e stanze viste. Le attività riprendono sempre dall'inizio del passo corrente.
- **Modelli** (`assets.ts`): metri, Y in alto, fronte +Z, origine a terra, nomi stabili, limiti di peso. I test aprono i GLB veri.

## Corsi, favori, scoperte, minigiochi

Sono file in `src/content/`: si aggiungono senza toccare stanze né motore, e `npm test` controlla riferimenti e testi.
Ciò che si può calcolare non si salva (`progress.ts`): prossimo passo, competenze, che cosa propone un banco.

- **Caso** (`activities/`): `kind: 'case'`, un modulo solo, `setup` con le sole voci dello stato iniziale che cambiano,
  obiettivi con `goalParams`. In elettronica l'obiettivo `circuit` guarda che cosa fa il circuito, quindi accetta ogni
  soluzione giusta. Con `stationId` il banco lo propone da solo quando serve (`activitiesAt`).
- **Corso** (`courses/`): passi e `trialId`. Senza prova finale non risulta mai finito.
- **Favore** (`favours/`): lo offre l'effetto `offer` di un dialogo; è fatto quando è fatto `target`.
- **Scoperta** (`discoveries/`): azione `discover` di una postazione, effetto di un dialogo, restare in un punto (`stay`) o
  condizioni (`when`). Un oggetto da raccogliere è una scoperta: la postazione che lo mostra ha
  `requires: [{ kind: 'not', condition: { kind: 'discovered', … } }]`, ciò che apre ha `requires: [{ kind: 'discovered', … }]`.
- **Minigioco** (`minigames/`): si apre con l'azione `play`. `src/minigames/<id>/index.ts` esporta una `MinigameFactory`; regola,
  livelli, risultato e uscita li mette `src/minigames/index.ts`. Le partite si segnano con `recordPlay`.
- `secret: true` su una postazione la toglie dalle mappe. `game.goTo(target)` porta davanti a una cosa già raggiungibile.

## Stanze

Un'area può essere fatta di stanze collegate da varchi (oggi il Garage). Contratto: `src/contracts/room.ts`.
Per aggiungerne una bastano due file, senza registrarla altrove:

1. `src/content/rooms/<area>-<id>.ts`: centro e misure del pavimento, varchi, ostacoli degli arredi, postazioni, personaggi,
   condizioni di sblocco. Posizioni in metri dal centro della stanza. I varchi si scrivono in una sola delle due stanze.
2. `src/world/<area>/rooms/<id>/index.ts`: una `RoomFactory` (`kit.ts`) che chiama `buildShell` per pavimento, muri e soffitto,
   poi arreda. Restituisce oggetti, bordo dei muri e al massimo tre luci: si accendono solo quelle della stanza in cui ci si trova.

Il motore unisce le stanze in una sola area (`join-rooms.ts`): muri, collisioni, mappa e percorsi nascono dai dati.
`npm test` controlla sovrapposizioni, varchi troppo stretti e postazioni che non si raggiungono a piedi.

Una stanza può arrivare intera da Blender con la luce già calcolata: `scripts/stanze/officina.py` ha gli attrezzi comuni,
`elettronica.py`, `centrale.py`, `idee.py`, `robotica.py`, `rete.py`, `stampa.py` e `droni.py` le stanze (`braccio.py` il braccio robotico; il guscio di una stanza nuova si fa con `Stanza` di `officina.py`), `vista.py` il fuori delle finestre. La sequenza è `scarica.py`, `riduci.mjs`,
la stanza, `finisci.mjs`. Nel gioco `bakedRoom` (`src/world/garage/baked-room.ts`) la monta:
`withBakedLight` (`src/rendering/baked.ts`) legge quella luce e lascia ai personaggi le ombre; `photograph` del contesto
dà i riflessi della stanza. Le parti che si muovono si chiamano `vertici-mobile-<nome>-colori` e arrivano in `moving`.
I triangoli piccoli o invisibili dall'alto si tolgono con la distanza (`low-first.ts`): le distanze stanno in `src/world/garage/index.ts`.
Con tutta la pianta in vista, stanze e persone usano una versione più rada degli stessi vertici (`src/rendering/coarse.ts`). Le stanze condividono gli shader:
un valore che cambia da stanza a stanza va in un `uniform`, mai scritto nel testo dello shader.

Nella build i GLB passano da `scripts/impacca.mjs` (plugin di `vite.config.ts`): stessi numeri, metà del peso, e le foto che
tornano in più stanze stanno una volta sola in `foto-comuni.bin`. Li riapre `src/rendering/unpack.ts`. In `src/assets`
restano i file normali.

Una stanza con `requires` è chiusa da una saracinesca (`shutter.ts`) e, finché resta chiusa, non si disegna.

Shader e riflessi restano pronti fra una visita e l'altra (`keepPrograms` e `photograph` in `src/app/game.ts`); dalla piazza si
scaricano già i modelli `room-*`.

Camminando si disegnano solo la stanza della camera e quelle dietro i varchi inquadrati (`src/world/garage/sight.ts`).

Fuori dalle finestre c'è la piazza vera, leggera (`src/world/outlook.ts`, contratto `Outlook`): sta nella stessa scena,
dietro i vetri, e si disegna solo con un vetro in vista (`src/world/garage/windows.ts`); oltre 14 m dal vetro si spegne
`details`. È una sola e si sposta a filo della facciata da cui si guarda (`facade`: davanti o dietro). Una stanza la mostra
quando la sua `view` non ha `url`. I vetri modellati nella stanza si chiamano `vetro` e `vetro-satinato`, una mesh per tipo.
Il vetro è in `src/rendering/glass.ts`, il sole in `daylight.ts`. Peso in media: `details` compresi, fino a 50.000 triangoli
e 14 chiamate; senza, 4.000.

**Vista dall'alto** (`src/player/overview.ts`): con M tutto ciò che supera `CUT_HEIGHT` sparisce, si clicca un punto e il
personaggio ci va da solo. Ciò che deve riconoscersi dall'alto sta sotto quella quota; ciò che sta sopra non fa ombra.
Eventi: `overview:toggle`, `overview:changed`, `room:entered`.

## Resa

- **Superfici**: `surfaced(geometria, tipo)` prima di ruotare o spostare, e `withSurfaces(materiale)` sul materiale. I tipi
  (`paint`, `plaster`, `concrete`, `paving`, `stone`, `wood`, `metal`, `fabric`, `grass`, `bark`, `brick`) convivono nella
  stessa mesh: il colore resta nei vertici, la chiamata di disegno è una sola.
- **Riflessi**: `scene.environment = game.environment('day' | 'workshop' | 'studio')`. Dà anche la luce diffusa: bastano una
  luce principale con ombra e pochissimo riempimento. Non si libera.
- **Luce che lascia un alone**: colore oltre 1 su `MeshBasicMaterial`.
- **Qualità alta**: ombre di contatto, alone e bordi puliti (`src/rendering/finish.ts`). Chi mostra una propria scena indica
  in `view.contact` il raggio delle ombre di contatto. Media e bassa disegnano direttamente.
