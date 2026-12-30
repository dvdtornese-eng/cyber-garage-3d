---
name: threejs-cyber-garage
description: Regole tecniche e trappole per scene, modelli GLB, camera e prestazioni di Cyber Garage in Three.js. Da usare quando si tocca src/world, src/player, src/explorer, src/npc o un modello.
---

# Three.js in Cyber Garage

## Prima di scrivere

Cerca se esiste già: ciclo, caricamento, rilascio e qualità stanno in `src/app/game.ts` e `src/rendering/`. Un modulo non crea un suo renderer.

## Scena

- In codice solo muri, pavimenti e forme davvero semplici, con `mergeGeometries` e materiali condivisi. Gli oggetti che si guardano da vicino sono modelli. Copie uguali: `InstancedMesh`.
- Stile, palette e livello da raggiungere: `direzione-artistica`. Come ottenerli e quanto costano: `resa-tecnica`.
- Una luce principale con ombra, una emisferica. Con troppa luce i metalli diventano bianchi.
- `castShadow` solo sugli oggetti grandi vicini al giocatore. Trasparenze poche e piccole.
- Tetti per fotogramma, area intera con personaggi: 200 chiamate e 300.000 triangoli in qualità media.
- Niente testo essenziale nelle texture: etichette e spiegazioni sono HTML. Le insegne decorative si disegnano su `CanvasTexture`.

## Ciclo

- `delta` arriva già limitato a 0,05 s. Nessun `Vector3`, materiale o funzione creati dentro `update()`: riusali.
- Movimento e smorzamento dipendono da `delta`, mai dal numero di fotogrammi.
- `game.reducedMotion`: niente oscillazioni, transizioni immediate.
- La scena la libera il motore. Libera tu solo ciò che non è nella scena, gli ascoltatori DOM e gli elementi in `overlay`.

## Camera

- La muove solo `src/player`. Le esperienze hanno una camera propria.
- Al chiuso la camera attraversa muri e mobili: limita la distanza ai confini dell'area e controlla il giro completo con immagini.
- Se il blocco del puntatore è rifiutato o non risponde, trascinare con il mouse deve bastare.

## Modelli GLB

- Regole e limiti in `src/contracts/assets.ts`; le prove aprono i file veri.
- Quantizzazione e WebP sì. Draco, Meshopt e KTX2 no: vogliono WebAssembly, che il sito blocca e che complica il file unico.
- Texture bianche nel sito: manca `connect-src blob:` nella voce dell'app.
- Per smontare un oggetto servono parti separate con il perno giusto. Un modello generato in un pezzo solo non va bene.
- Per ricolorare, clona il materiale: l'originale è condiviso.

## File unico

- Ogni file si importa con `?url` o da JavaScript: così entra nell'HTML portatile. Mai `fetch` di un percorso scritto a mano, worker o cartella `public/`.
- Il file unico cresce di un terzo rispetto ai file separati: tieni leggeri modelli e musica.

## Prove

- Le prove senza scheda grafica valgono per chiamate, triangoli e memoria, non per la velocità.
- `?debug` mostra velocità e peso, ed espone `window.cyberGarage` per saltare fra le aree.
- Guarda davvero le immagini prodotte: canvas nero, oggetti sospesi e colori bruciati passano i test.
