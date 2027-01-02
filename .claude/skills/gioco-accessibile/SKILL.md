---
name: gioco-accessibile
description: Regole di gioco e di accessibilità di Cyber Garage. Oggetti interattivi, comandi, camera, moduli e sfide senza vicoli ciechi, schermi leggibili nel mondo, suono d'ambiente. Da usare per ogni nuova stanza, attività, comando o suono.
---

# Gioco e accessibilità

Metodo generale: `level-design`, `first-session`, `skill-progression`, `puzzle`, `evaluating-gameplay-balance`, `game-feel`, `game-input`,
`camera-systems`, `game-ux-ui-design`, `audio-design`. Qui le scelte di Cyber Garage.

## Oggetto utilizzabile

Ogni oggetto che si può usare dichiara: nome, verbo, distanza, punto dove fermarsi, posa del personaggio, che cosa succede, suono, come si esce.

- Si riconosce **prima** di avvicinarsi: forma, luce, posizione. L'etichetta conferma, non spiega.
- Sopra ha il **segno comune**, uguale dentro e fuori: si vede da lontano, non attraversa i muri, si fa piccolo da vicino, sparisce nei giochi e nei
  dialoghi. Una forma diversa per chi parla, per un'attività e per un gioco: mai solo il colore.
- Risponde entro 0,1 s, con un segno visivo e uno sonoro.
- Si usa con `E` camminando e con un clic dalla vista dall'alto: stesso risultato.
- Chi non è utilizzabile non deve sembrarlo.
- Una sola azione proposta alla volta: quella più vicina al centro dello sguardo.

## Movimento e camera

- Velocità, accelerazione e frenata stanno nei dati, uguali in ogni stanza.
- Un pulsante si può premere in anticipo di poco (0,12 s) e vale lo stesso.
- Al chiuso la camera si avvicina prima di toccare un muro e torna indietro piano. Il soggetto non resta mai coperto.
- Nei dialoghi la camera inquadra chi parla dal petto in su, con il giocatore ai bordi.
- Impostazioni: sensibilità, inversione verticale, campo visivo, tasto per rimettere la camera alle spalle.
- Nessuna scossa: solo la spinta piccola di `camera:impulse`, mai durante una lettura, spenta con il movimento ridotto.
- Movimento ridotto: tagli netti al posto delle carrellate.

## Tocco

- Il computer viene prima e resta com'è; ogni attività e ogni gioco si finisce anche con le dita, in orizzontale.
- Bersagli da almeno 44 px, lontani dai bordi da cui partono i gesti del telefono.
- La levetta nasce dove si appoggia il pollice. Il dito non copre ciò che sposta: l'oggetto sta un poco sopra.
- Ciò che al computer si fa passando sopra con il mouse, qui si fa toccando. Nessuna istruzione nomina tasti che non ci sono.
- `pointercancel` vale come lasciare; cambiando scheda ogni comando si rilascia.

## Moduli e sfide

- Un modulo: una cosa da capire, una cosa da fare, un risultato che si vede nel mondo.
- Sempre «Provo da solo», «Mostrami come si fa», «Completalo per me». Nessuna penalità.
- L'errore mostra che cosa è successo davvero (il LED non si accende perché il circuito è aperto), non «sbagliato».
- Mai vicoli ciechi: ogni passaggio si può annullare, ripetere o saltare. Uscire a metà conserva i progressi.
- Uno sblocco dice perché è chiuso, che cosa manca e dove si fa. Le aree di base non si chiudono mai.
- Il premio è una trasformazione della stanza o un oggetto nuovo da usare, non un punteggio.

## Schermi e testi nel mondo

- Lo schermo di una stanza è decorativo o apre un pannello HTML: il testo da leggere non resta mai solo in una texture.
- Testo HTML almeno 16 px, contrasto almeno 4,5:1; comandi e bordi almeno 3:1.
- Il colore non è mai l'unico segnale: icona, forma o parola accanto.

## Tastiera e lettori di schermo

- Tutto si completa senza mouse. Ordine logico, contorno visibile, `Esc` torna indietro di un livello.
- Aprendo un pannello il punto attivo entra, chiudendo torna dov'era.
- Cambi di stato importanti annunciati con `aria-live`, senza ripetizioni.
- L'esperienza 3D ha un elenco equivalente in HTML: oggetti, stato, azione.

## Suono

- Ogni stanza: un fondo registrato, due o tre sorgenti con posizione, un riverbero, la superficie dei passi.
- `PannerNode` con `equalpower`, distanza utile 1,5–3 m, massimo 20. Musica, fondi e interfaccia non hanno posizione.
- Dietro una porta chiusa il suono è attutito, aperta è pieno, in 0,3 s.
- Al massimo 24 voci e tre copie dello stesso effetto; passi con altezza variata di ±4%.
- Musica: naturale, incalzante, mai triste, mai da tastierina. Le parole scritte coprono sempre ciò che si sente.
- Volumi separati per musica, effetti e ambiente. L'audio parte solo dopo un gesto del giocatore.
