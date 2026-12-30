# Esterno: villaggio cyber credibile

Facciata, viale e piazza. I numeri sono quelli di `../riferimenti/piazza-da-superare.webp` (l'interfaccia in quell'immagine è vecchia).
Il livello raggiunto e promosso è `../riferimenti/esterno-promosso.webp`: un esterno nuovo gli sta accanto senza stonare.

## L'idea

Un campus tecnologico vero, al tramonto, con la luce digitale dentro l'architettura. Di giorno sembrerebbe un bell'edificio; adesso si sta accendendo.

- Il giocattolo nasce dalle **forme**, non dal blu: blocchi lisci, vetri dipinti, oggetti tutti uguali e in fila perfetta. Cambiare i colori non basta.
- **Ogni luce ha un corpo**: profilo di alluminio, diffusore, cavo o schermo. Da spenta si vede ancora che cos'è.
- **Ciano e blu** = architettura e tecnologia. **Arancione** = si può usare. **Lime** = attivo. Un ciano non dice mai «premi qui».
- Blu notte `#12263a` per metalli e vetri, cielo riflesso `#5f9fc4`, luce ciano `#38c6e8`. Le superfici che emettono luce non superano il 5% dell'immagine.

## Elemento per elemento

| N | Oggi | Perché sembra finto | Come deve essere |
| --- | --- | --- | --- |
| 1 | Vetri dei piani alti | lastra piena di un solo azzurro | moduli larghi 1,5 m, montanti di 6 cm sporgenti 12 cm, traversi, solaio visibile a ogni piano. Interno scuro con qualche luce accesa, riflesso del cielo |
| 2 | Vetrate a terra | scatole di 12 cm appoggiate al muro | vetro arretrato di 25 cm, davanzale, stanza vera dietro (profonda 3 m, dipinta): banchi, scaffali, lampade calde |
| 3 | Porta | due pannelli celesti | anta in vetro con telaio di 8 cm, maniglione arancione, guida a terra, zerbino incassato, atrio illuminato oltre il vetro |
| 4 | Muri e portale | blocchi crema senza giunti | pannelli di cemento da 1,5 × 3 m con giunti di 2 cm, fori di cassero, spigolo smussato di 1,5 cm, colature leggere sotto i bordi. Portale rivestito in metallo blu notte |
| 5 | Insegna e pensilina | rettangolo con bordo luminoso | lettere scatolate profonde 8 cm, staccate dal muro, luce ciano dietro. Pensilina in acciaio con due tiranti e faretti sotto. Al secondo piano rete metallica con punti LED ogni 6 cm: un disegno di circuito che scorre piano |
| 6 | Tetti a dischi | torta a piani | coronamento sottile, parapetto in vetro, macchine dell'aria, pannelli solari, antenne, piattaforma per droni |
| 7 | Pavimento | una piastrella sola ripetuta | lastre da 60 × 40 cm sfalsate, tre toni vicini, giunti scuri, canalina di scolo, due chiusini, zone lucide dove si passa. Ai bordi del viale una linea LED larga 3 cm, incassata in un profilo |
| 8 | Lampioni | palo e secchiello | palo in alluminio 12 × 12 cm, alto 4,5 m, testa piatta a LED, sensore, sportello alla base, quattro bulloni. I due in primo piano escono dall'inquadratura d'arrivo |
| 9 | Stendardi | rettangoli di plastica | metà diventano totem digitali (schermo in cornice di metallo, 70 × 200 cm), metà restano di tessuto con cuciture, occhielli e pieghe |
| 10 | Panchine | assi e cubi neri | doghe con testa smussata, struttura in metallo piegato, viti; una presa di ricarica con spia |
| 11 | Alberi | palle sfaccettate | tronco che si divide, chioma a schede di foglie, griglia in ghisa al piede, foglie cadute. Tre varianti, altezze diverse |
| 12 | Siepi e fiori | cristalli verdi | siepe a schede con sagoma irregolare, graminacee alte, bordo della vasca in acciaio corten |
| 13 | Globo | palla azzurra piena | ologramma: soli punti e linee, trasparente, proiettato da una base con lenti, griglie e cavi |
| 14 | Fontana con cristalli | ottaedri e palline | vasca bassa in pietra nera con velo d'acqua che trabocca, getti sottili dal bordo, luce ciano sott'acqua. Via i cristalli |
| 15 | Pergola | travi senza giunzioni | legno con piastre e bulloni, rampicante a schede, filo di lampadine vere |
| 16 | Edifici intorno | scatole a righe | tre moduli di facciata con finestre arretrate, alcune accese, foschia davanti |
| 17 | Cielo, colline, nuvole | sfumatura, coni e palle | cielo dipinto al tramonto, profilo di città e alberi sfumato, un drone lontano |

**Segni di vita**, almeno cinque nell'inquadratura d'arrivo: bici appoggiata, robot delle consegne fermo alla ricarica, manifesto con un angolo staccato,
tazza su una panchina, cavo coperto da una canalina, cassa di materiali vicino all'ingresso. La simmetria si rompe: niente coppie perfette ai lati del viale.

## Luce

- Sole basso e **di lato**, circa 23 gradi: per esempio `(34, 16, 14)` al posto di `(20, 30, 24)`. Scolpisce giunti e montanti, lascia in ombra parte della piazza.
- Luce calda del sole, ombra fredda del cielo: è il contrasto che fa leggere insieme pietra e luci cyber.
- Riflessi veri: dopo aver costruito la piazza si fotografa l'ambiente una volta (`CubeCamera`, poi `PMREMGenerator`) e lo si dà ai vetri. Niente trasmissione.
- L'ingresso è il punto più chiaro. Ombra di contatto sotto lampioni, panchine, fioriere e persone in tutti i livelli di qualità.

## Che cosa non cambia

Posizioni e ingombri di `src/content/areas/campus.ts`, percorsi, nodo `garage-door`, contratti. Si sostituisce la forma, non la pianta.

## Ordine

1. Luce e riflessi, poi facciata dal numero 1 al 5: da sola occupa il centro dell'immagine.
2. Pavimento, lampioni, stendardi, panchine.
3. Alberi e siepi, poi sfondo e cielo.
4. Globo, fontana, pergola, tetto, segni di vita.

Ogni gradino è una versione che si può mostrare. Materiali e oggetti ripetuti sono istanze.
Tetti: 200 chiamate e 300.000 triangoli in media; 3 MB aggiunti in tutto.

## È promosso quando

- coperti i colori (immagine in grigio), resta un edificio vero e non un plastico;
- spente le luci ciano, regge ancora;
- dietro almeno metà dei vetri si vede qualcosa;
- nessun oggetto in primo o secondo piano è un cilindro, una scatola o una palla;
- passa `controllo-qualita.md`.
