---
name: resa-tecnica
description: Come ottenere la qualità del banco di riferimento dentro three.js 0.188, senza WebAssembly e con i tetti di peso del gioco. Luce cotta, ombre di contatto, colore per zona, atmosfera, texture, esportazione GLB, livelli di qualità. Da usare per materiali, luci, shader, esportazione e prestazioni.
---

# Resa tecnica

La direzione è in `direzione-artistica`. Qui c'è come arrivarci spendendo poco.

## Ordine di spesa

Si passa alla riga dopo solo quando quella prima è a posto.

1. Forma: smussi, spessori, dettagli costruiti.
2. Materiali: ruvidità diverse, texture leggere, usura.
3. Luce rimbalzata e occlusione **cotte in Blender**, per stanza.
4. Ombre di contatto sotto tutto ciò che poggia.
5. Ambiente per stanza (`src/rendering/environment.ts`).
6. Colore finale per zona.
7. Atmosfera: nebbia, pulviscolo, coni di luce.
8. Effetti a schermo, solo in qualità alta.

Un effetto a schermo non ripara una forma sbagliata.

## Luce cotta

- Oggetti fermi: seconda serie di coordinate UV e un atlante per stanza, 1024 px, WebP. Script: `blender-texture-baking`.
- In three: `texture.channel = 1`, `material.lightMap`, `aoMap` con intensità non oltre 1. Il formato glTF non trasporta le lightmap: si assegnano nel codice della stanza.
- Una cottura contiene solo la luce indiretta e quella delle lampade fisse. Il sole e la lampada principale restano dinamici, altrimenti la luce si conta due volte.
- Oggetti mobili e personaggi prendono il colore della stanza dalla sua mappa ambiente. `LightProbeGridWebGL` è un'alternativa: cuoce e disegna su 0.188, ma va misurata sul gioco prima di adottarla.
- Se cambia la posizione di un arredo fisso, la cottura si rifà. Script e scena sorgente stanno nel repository.

## Ombre

- Una sola luce con ombra dinamica, area stretta attorno al giocatore. Nessuna ombra dalle luci puntiformi: moltiplicano le chiamate.
- Contatto: disco sfumato o occlusione cotta, in **tutti** i livelli di qualità, anche senza ombre dinamiche.
- Puntinatura visibile sul pavimento = raggio troppo largo per la risoluzione. Si stringe l'area prima di alzare la mappa.

## Materiali e texture

- Superfici ripetute: `src/rendering/surfaces.ts`. Oggetti protagonisti: texture propria, 512 px, 1024 solo se si guarda da vicino.
- Densità uguale fra oggetti vicini: circa 512 px al metro nelle stanze, il doppio su ciò che si tocca.
- Etichette, scritte e segni d'uso: un atlante di decalcomanie per stanza.
- Occlusione, ruvidità e metallo in una sola immagine (R, G, B). Mappe normali solo dove il rilievo si vede.
- Colore in sRGB, tutto il resto lineare.

## Colore finale

- Una mano sola su tutto il gioco: stesso tono e stessa esposizione, poi una piccola correzione per zona (`LUTPass`, 32 passi, generata nel codice).
- Prima di cambiare la curva dei toni confronta ACES, AgX e Neutral sulle stesse immagini, banco promosso compreso: quello non deve peggiorare.

## Atmosfera

- Nebbia del colore del fondo. Coni di luce additivi e pulviscolo istanziato solo vicino alle lampade.
  Ogni materiale additivo ha `fog: false`: la nebbia si somma anche dove la texture è nera e da lontano si vede il riquadro.
- Profondità di campo solo nei primi piani e nei dialoghi, mai mentre si cammina.
- `game.reducedMotion`: pulviscolo fermo, nessuna oscillazione.

## Effetti sugli oggetti

- Oggetto utilizzabile: contorno arancione sottile; attivo o riuscito: lime. Non solo il colore: anche forma o etichetta.
- Oggetto che copre il giocatore: dissolvenza a retino, non trasparenza.
- Ritocchi agli shader con `onBeforeCompile` e `customProgramCacheKey`, pochi e isolati.

## Tetti

| Cosa | Tetto |
| --- | --- |
| Inquadratura, qualità media | 200 chiamate, 300.000 triangoli |
| Personaggio o mascotte | 14.000 triangoli, 900 KB, 1024 px |
| Oggetto piccolo | 3.000 triangoli, 300 KB, 512 px |
| Mobile o edificio | 20.000 triangoli, 1.500 KB, 1024 px |
| Stanza intera, scaricata | 3 MB |
| Primo avvio | 6 MB |
| File unico | 25 MB |

I limiti dei modelli sono in `src/contracts/assets.ts` e le prove li controllano: se la tabella e il file non concordano, vale il file.

- Personaggi e arredi: poche parti per oggetto. Ogni materiale in più è una chiamata, ogni ombra la raddoppia.
- Fondere per stanza, non tutto insieme, o si perde il taglio di ciò che è fuori campo.

## Esportare

- GLB con quantizzazione e WebP. Draco, KTX2 e Meshopt con WebAssembly no.
- Riduzione automatica dei triangoli: mai su lamiere sottili, paralumi, cassette forate, bordi di vestiti. Si strappano: rifarli come solidi semplici.
  I tondi che si guardano da vicino restano sopra i 20 lati, tavoli e tappeti sopra i 32.
- Compressione del file unico: `gzip` con `DecompressionStream`, già nei browser.
- Prima di consegnare: scala in metri, Y in alto, origine a terra e al centro, nomi parlanti, nessuna luce o camera dentro, licenza annotata.

## Livelli di qualità

| | Bassa | Media | Alta |
| --- | --- | --- | --- |
| Luce cotta e contatto | sì | sì | sì |
| Ombra dinamica | no | 1024 | 2048 |
| Occlusione a schermo e alone | no | no | sì |
| Atmosfera | nebbia | nebbia, coni | tutto |

La qualità media deve **sembrare lo stesso gioco**: se la stanza regge solo in alta, è bocciata.

## Costi da ricordare

- Il numero di luci resta costante: si cambia l'intensità, non la visibilità, o gli shader si ricompilano.
- Prima di aprire una porta: `renderer.compileAsync` sulla stanza nuova.
- Contano i fotogrammi peggiori (p95), non la media.
- `GTAOPass`, `SSAOPass` e `SSRPass` non esistono più per WebGL in 0.188. Molti esempi in rete li usano ancora.
