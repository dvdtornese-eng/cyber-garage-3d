---
name: prove-grafiche
description: Prove nel browser per grafica, comandi e compatibilità di Cyber Garage. Percorso fisso, immagini di confronto, tre motori, regole di sicurezza del sito, file unico, computer veri. Da usare prima di dire che qualcosa funziona o si vede bene.
---

# Prove grafiche

Metodo generale: `threejs-qa-release`. Per capire un calo: `threejs-debug-profiler`.

## Comandi

```bash
npm run build                      # dist/ e dist-portable/
npx playwright test garage.spec    # una sola prova, mentre si corregge
npm run verify                     # tutto, una volta, alla fine
```

Dopo un errore si rilancia solo ciò che è fallito. Mai saltare, spegnere o allentare una prova per vederla verde.

## Il percorso fisso

Stesse posizioni ogni volta, qualità bassa, media e alta, 1920×1080:

1. menu;
2. piazza, arrivo e giro completo della camera;
3. ingresso nel Garage e attraversamento di ogni stanza;
4. vista dall'alto con `M`, clic su un posto, ritorno;
5. un dialogo;
6. l'osservazione di un oggetto e un'attività completa;
7. quindici cambi di zona di fila.

`?debug` espone `window.cyberGarage` per spostarsi. Per ogni punto si salvano immagine, chiamate, triangoli, geometrie e texture in memoria.
Al punto 7 geometrie e texture tornano ai valori del primo giro: se crescono, qualcosa non viene liberato.

## Guardare

Le prove automatiche non vedono la bruttezza. Aprire ogni immagine e cercare: nero, bruciato, sospeso, compenetrato, tremolante, testo tagliato,
camera dentro un muro. Poi confrontarla con quella precedente e passarla ad `art-director`.

Le immagini di confronto si aggiornano solo quando il cambiamento era voluto, nello stesso commit.

## Compatibilità

| Dove | Che cosa si prova |
| --- | --- |
| Chromium, Firefox, WebKit di Playwright | avvio, un giro, audio decodificato, salvataggio |
| Cartella servita con le regole del sito (`npm run serve`) | nessun blocco in console, nessuna richiesta esterna |
| File unico aperto con doppio clic | avvio, texture, audio, salvataggio, senza rete |
| Dentro un riquadro di un'altra pagina | puntatore, tastiera, schermo intero |

WebKit di Playwright non è Safari: va scritto «WebKit», non «Safari».

## Computer veri

Senza scheda grafica valgono chiamate, triangoli, memoria e immagini. **Non vale la velocità.**
Servono un portatile con grafica integrata, un Mac e un PC con scheda dedicata. Per ognuno: modello, browser, risoluzione, livello scelto dal gioco,
fotogrammi medi e p95 su sessanta secondi del percorso. Obiettivo: 60 al secondo in media sul portatile, p95 sotto 25 ms.

## Come si riferisce

```
Provato: <che cosa, dove>            Esito: <vero, con numeri>
Difetti: <gravità, passi per rifarlo, immagine>
Non provato: <che cosa e perché>
```

Un difetto corretto lascia una prova automatica. Ciò che non è stato provato si scrive.
