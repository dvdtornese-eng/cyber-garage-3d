---
name: interfaccia-e-suoni
description: Regole per etichette, fumetti, dialoghi, pannelli, musica ed effetti di Cyber Garage. Da usare quando si tocca src/ui, src/dialogue, src/activities, src/audio o i testi.
---

# Interfaccia e suoni

## Interfaccia

- HTML e CSS sopra la scena, con le variabili di `src/app/style.css`. Mai testo dentro il canvas.
- Il centro dello schermo resta libero. Etichette e fumetti seguono `game.anchor()` e spariscono se `visible` è falso.
- Posiziona con `transform`, non con `top` e `left`, e scrivi nel DOM solo se il valore cambia.
- Al massimo tre righe di chat insieme. Le frasi importanti passano davanti a quelle di contorno, che si possono scartare.
- Un avviso resta abbastanza da leggerlo: circa 60 ms per carattere, almeno 3 secondi.
- Tutto si usa da tastiera, con focus visibile. `role="status"` per gli avvisi calmi, `alert` solo per ciò che blocca.
- Prova con testi lunghi, grandezza 1,5 e contrasto alto. Un solo tasto principale per pannello.

## Testi

- Frasi brevi, tono gentile, niente gergo. Un errore si spiega: «Questa configurazione non funziona ancora: osserva cosa succede.»
- Mai «missioni», mai marchi.

## Suoni

- Solo creazioni originali o CC0. Autore e licenza nel campo `credit`.
- Si parte solo dopo un gesto. Pausa a scheda nascosta. Muto e tre volumi separati dalle impostazioni.
- Musica intorno a -18 LUFS, MP3 a 128 kbps, sotto la voce e i dialoghi. Effetti mono.
- I brani lunghi si riproducono con `<audio>`: decodificarli in memoria blocca il gioco.
- Per i cicli senza scatto, una breve ripetizione della testa in coda e una dissolvenza.
- Limita i suoni uguali sovrapposti e alterna varianti per passi e clic.
