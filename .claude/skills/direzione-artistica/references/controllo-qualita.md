# Controllo qualità visivo

Lo applica l'agente `art-director`, che non deve aver costruito ciò che giudica. L'esito è **promosso** o **bocciato**, con i motivi.

## Le immagini

Dal gioco vero (`npm run build`, `npm run serve`), 1920×1080, qualità alta **e** media, sulle posizioni del percorso fisso di `prove-grafiche`.
Scritte di `?debug` nascoste prima dello scatto.

1. arrivo nella zona, camera del giocatore;
2. il posto principale, a due metri;
3. un dettaglio, alla distanza a cui il giocatore lo tocca;
4. la vista dall'alto con M;
5. per i personaggi: fronte, tre quarti, spalle, volto da vicino, e dieci fotogrammi in fila di partenza, cammino, arresto e gesto.

Serie incompleta: si può bocciare, mai promuovere. Prima di promuovere, chi giudica rifà almeno l'arrivo e gira gli angoli che le immagini
non mostrano. La qualità si sceglie prima di entrare nella zona, altrimenti le ombre possono mancare.

Mettile accanto a `riferimenti/banco-promosso.webp` e a `riferimenti/garage-bocciato.webp`. Il banco misura materiali, smussi, appoggio e luce;
per composizione e volti non basta. Lì accanto ci sono `esterno-promosso.webp`, `stanze-promosse.webp` e `personaggio-promosso.webp`: usa quello del
soggetto che giudichi. Una stanza si promuove come ambiente; chi ci sta dentro si giudica a parte e si nomina nel giudizio.

## Bocciatura immediata

Basta un sì.

- [ ] Sembra un giocattolo, un manichino o una forma geometrica colorata.
- [ ] Proporzioni innaturali: testa a palla, braccia staccate, mani a paletta, mobili fuori misura.
- [ ] Materiali piatti o tutti uguali. Prova: immagine in grigio, si devono riconoscere almeno quattro materiali.
- [ ] Non sta accanto al banco promosso senza stonare.
- [ ] Animazione meccanica: piedi che scivolano, scatti, corpo rigido, sguardo fisso.
- [ ] Provato solo in Blender o in una pagina di prova, non nel gioco.
- [ ] Oggetti sospesi, compenetrati, tremolanti, o senza ombra di contatto.
- [ ] Luci senza un corpo che le produce, bagliori su cose spente, vetri che sono lastre colorate piene.
- [ ] Marchi, prodotti riconoscibili o licenza non annotata.
- [ ] Fuori dai tetti di peso in qualità media. Lo dicono i numeri di `performance-engineer`, non le immagini.

## Voti da 0 a 3

- **0** manca o è sbagliato.
- **1** c'è, ma generico: potrebbe stare in qualunque gioco fatto in fretta.
- **2** premium: regge accanto al banco promosso.
- **3** da vetrina: è l'immagine che useresti per presentare il gioco.

Si promuove con **nessun voto sotto 2** e almeno **tre voti 3**. Con più scene vale la peggiore, voce per voce.

| Voce | 2 vuol dire |
| --- | --- |
| Forma e costruzione | si capisce come è fatto e montato; spigoli smussati; sagoma leggibile |
| Materiali | almeno quattro riconoscibili in grigio; usura dove si tocca |
| Luce | direzione chiara; le pozze sono almeno il doppio più luminose della penombra; nessuna zona bruciata o nera |
| Appoggio | ombre strette al contatto e morbide lontano, senza puntini |
| Colore | fondo neutro dominante; nel mondo, interfaccia esclusa, un solo accento forte; blu e ciano ammessi come carattere cyber |
| Composizione | l'occhio va al posto principale in un secondo |
| Racconto | si capisce chi c'è stato e che cosa faceva |
| Coerenza | stessa mano del banco promosso e dell'interfaccia |
| Leggibilità | percorsi liberi, oggetti utilizzabili evidenti, funziona anche dall'alto |
| Volto | età, carattere e sguardo leggibili a tre metri |
| Movimento | peso, dissolvenze, piedi fermi a terra, sguardo che si muove |

Volto e Movimento solo se nella scena c'è una persona. Per un oggetto singolo si saltano Composizione e Racconto.

## Come si risponde

```
ESITO: promosso | bocciato
Immagini: <elenco, qualità; che cosa manca>
Voti: Forma 2, Materiali 3, …    il più basso: <voce, scena>
Bocciature immediate: nessuna | <quali e dove>
Le tre cose da correggere, dalla più pesante: <che cosa, dove, come si vede che è risolta>
Altri difetti, anche di interfaccia: <una riga ciascuno>
Non controllato: <che cosa e perché>
```

Dopo tre bocciature di fila sullo stesso oggetto il problema è l'idea o la fonte, non la rifinitura: si torna alla scheda.
Nessuno sconto per la fatica: se il dubbio è «può passare», è bocciato.
