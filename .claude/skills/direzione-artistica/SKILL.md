---
name: direzione-artistica
description: Identità visiva di Cyber Garage (realismo stilizzato), palette per stanza, materiali, luce, personaggi, racconto degli ambienti e controllo che promuove o boccia. Da usare prima di creare o cambiare qualsiasi cosa visibile nel mondo 3D.
---

# Direzione artistica

## Il livello da raggiungere

Guarda `riferimenti/banco-promosso.webp`: è un'immagine del gioco, scelta dal proprietario del progetto come qualità voluta **ovunque**:
stanze, arredi, personaggi, campus. `riferimenti/garage-bocciato.webp` è il punto di partenza da superare. Aprile tutte e due prima di lavorare.
Poi il riferimento promosso di ciò che fai: `esterno-promosso.webp` (piazza), `stanze-promosse.webp` (quattro stanze), `personaggio-promosso.webp`
(avatar), nella stessa cartella.

Perché la prima funziona, in ordine di importanza:

1. **I materiali si riconoscono senza etichetta.** Legno con venatura, plastica opaca, metallo che riflette, gomma, vetro acceso. Vicini e diversi.
2. **Gli oggetti sono costruiti.** Viti, linguette, fori con un fondo, scomparti, scritte stampate, saldature. Niente blocchi lisci.
3. **Ogni spigolo prende luce.** Bordi smussati, mai taglienti a zero.
4. **Tutto poggia.** Ombra stretta e scura dove due cose si toccano, larga e morbida più lontano.
5. **Fondo calmo, accenti rari.** Neutri caldi quasi ovunque; il rosso del LED e il lime si vedono perché sono soli.
6. **Disordine credibile.** Fili curvi, pezzi leggermente ruotati, un utensile lasciato lì.
7. **Brilla solo ciò che è acceso.**

Da non copiare: le etichette dei cassetti sono troppo chiare e poco leggibili. Vanno opache e con testo scuro.

## Lo stile: realismo stilizzato

- **Vero:** proporzioni, misure, materiali, peso, luce.
- **Stilizzato:** superfici pulite, dettagli piccoli raggruppati, colori un poco più decisi, forme leggibili da lontano.
- **Mai:** manichini, teste a palla, scatole colorate, giocattoli, low-poly generico, plastica uguale su tutto, luci senza un corpo che le produce, fotorealismo sporco.
- **Carattere cyber:** vetrate blu, insegne, LED e ologrammi fanno parte del mondo, soprattutto all'aperto. Stanno dentro materiali e architettura credibili.

## Palette

| Ruolo | Quota | Colori |
| --- | --- | --- |
| Fondo | 70% | crema `#e2dacb`, legno `#b8875a`, legno scuro `#77523c`, antracite caldo `#3d362c`, cemento `#9b8c76` |
| Secondari | 20% | verde bosco `#2f5a41`, petrolio spento `#3f5a5f`, mattone `#a5533a`, tappetino `#5e5242` |
| Accenti | 10% | arancione `#fa9f0b` = si può usare, lime `#8fdc14` = attivo o riuscito, rosso `#d8322a` = LED, errore, pericolo |
| Cyber | fuori fino al 20%, dentro fino al 5%, al posto dei secondari | blu notte `#12263a` (metallo, vetro), cielo riflesso `#5f9fc4`, luce ciano `#38c6e8` |

- Arancione e lime sono gli stessi dell'interfaccia (`src/ui/tema.css`): nel mondo indicano sempre la stessa cosa.
- **Blu e ciano** nel mondo sono benvenuti: vetri, metalli scuri, schermi, LED, ologrammi. Restano fuori dall'**interfaccia**, che è arancione, nera e lime.
- Ogni luce ha un corpo: profilo, diffusore, schermo o proiettore, riconoscibile anche da spento. Una striscia dipinta su una scatola è da giocattolo.
- Il ciano non indica mai che cosa si può usare: quello lo dice l'arancione. La scheda elettronica resta verde.
- Il petrolio è un secondario **spento**: più grigio che colore, mai luminoso, mai vicino al verde bosco nella stessa inquadratura.
- Un solo accento forte per inquadratura, interfaccia esclusa. All'aperto le luci ciano contano come fondo se restano sotto il 5% dell'immagine.

## Le zone

| Zona | Tono e luce | Oggetto protagonista | Che cosa è successo qui |
| --- | --- | --- | --- |
| Campus | pietra chiara, vetro blu, verde, sole basso caldo e luci ciano che si accendono | l'ingresso del Garage | gli studenti ci passano la giornata: bici, zaini, manifesti. Scheda: [references/esterno-cyber.md](references/esterno-cyber.md) |
| Hangar | cemento, legno, lampade calde | il banco centrale | un progetto grande a metà, attorno a cui ci si ritrova |
| Elettronica | legno, tappetino scuro, luce da banco | la postazione col LED | qualcuno ha appena finito una saldatura |
| Robotica | antracite e arancione, luce laterale | il braccio meccanico | una prova di presa, con i pezzi caduti |
| Droni | crema e rete nera, luce alta | la gabbia di volo | un'elica rotta e tre di ricambio |
| Stampa 3D | grigio caldo, luce fredda tenue | la stampante al lavoro | stampe riuscite in mostra, fallite nel cesto |
| Sicurezza e reti | verde bosco, penombra, spie | l'armadio di rete | cavi ordinati da un lato, da finire dall'altro |
| Studio idee e codice | legno, tessuti, luce di finestra | la parete delle idee | una riunione finita con tre foglietti in terra |
| Divanetti e pausa | mattone, tessuti, lampade basse | la macchinetta del caffè | tazze, una partita lasciata a metà |

## Materiali

| Materiale | Ruvidità | Metallo | Deve avere |
| --- | --- | --- | --- |
| Legno oliato | 0,45–0,65 | 0 | venatura lungo la tavola, testata diversa, spigolo più chiaro |
| Plastica opaca | 0,5–0,7 | 0 | grana finissima, linea di stampo, incastri |
| Metallo verniciato | 0,35–0,5 | 0 | bordi consumati fino al metallo, viti |
| Metallo nudo | 0,2–0,4 | 1 | riflesso allungato, graffi leggeri |
| Gomma e tappetino | 0,8–0,95 | 0 | griglia o trama, polvere |
| Cemento | 0,7–0,9 | 0 | giunti, macchie, zone lucide dove si cammina |
| Tessuto | 0,85–1 | 0 | trama, cuciture, pieghe, bordi |
| Vetro | 0,05–0,15 | 0 | riflesso dell'ambiente, bordo visibile |

In ogni inquadratura almeno quattro materiali diversi e due livelli di lucentezza.

## Luce

- Una luce principale con una direzione chiara, calda (3.000–4.000 K); riempimento più freddo e debole; una luce di bordo che stacca il soggetto.
- Pozze di luce sui posti dove si fa qualcosa, penombra fra l'una e l'altra. Mai una stanza illuminata tutta uguale.
- Il punto più chiaro è dove il giocatore deve guardare. Nessuna area bianca bruciata, nessuna nera senza dettaglio.

## Personaggi

- Adulti credibili: 7–7,5 teste, collo, polsi, dita separate, spalle attaccate al busto. Corporature, età ed etnie diverse.
- Volto leggibile a tre metri: sopracciglia, palpebre, naso, labbra, iride. Sguardo che si muove e palpebre che battono.
- Capelli a ciocche con bordo irregolare, mai una calotta. Vestiti staccati dal corpo: colletto, cuciture, pieghe a gomiti e ginocchia, suola vera.
- La silhouette dice il mestiere. Le mascotte restano robot stilizzati, con gli stessi materiali del banco promosso.
- Movimento: `personaggi-vivi`.

## Quanto dettaglio

| Distanza | Che cosa si deve vedere |
| --- | --- |
| Mano, 0–1 m | viti, scritte, usura, spessori |
| Stanza, 1–6 m | costruzione, materiali, ombre di contatto |
| Fondo, oltre 6 m | silhouette e valori; dettaglio solo dipinto |

Spendi i triangoli su sagome e bordi, non sulle superfici piane. I tetti sono in `resa-tecnica`.

## Prima di modellare

Scrivi una scheda di cinque righe e falla approvare dall'agente `art-director`: a che cosa serve l'oggetto, misura vera, tre materiali,
un segno d'uso, da che distanza si guarda. Per una stanza aggiungi l'immagine bersaglio (vista dal giocatore, in grigio, con tre valori).
Riferimenti: foto e oggetti veri. Mai copiare un gioco, un marchio o un prodotto.

Poi: `environment-artist` e `set-dressing` per comporre, `blender-*` per costruire, `threejs-materials-lighting` e `cinematic-3d` per la resa.

## Dopo

Il giudizio è in [references/controllo-qualita.md](references/controllo-qualita.md): si applica a immagini del gioco vero, non a prove isolate.
