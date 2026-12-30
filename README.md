# Cyber Garage 3D

Un piccolo campus tecnologico in 3D da esplorare nel browser del computer. Dentro il Cyber Garage si
osservano e si smontano oggetti, e si costruiscono circuiti con l'aiuto che si preferisce.

Gratuito, senza account, senza pubblicità e senza tracciamento. I progressi restano sul dispositivo.

## Comandi

| Comando            | Cosa fa                                                                                                         |
| ------------------ | --------------------------------------------------------------------------------------------------------------- |
| `npm ci`           | installa le dipendenze (Node 22.12 o più recente)                                                               |
| `npm run dev`      | avvia il gioco in sviluppo                                                                                      |
| `npm run build`    | controlla i tipi e scrive `dist/` (sito) e `dist-portable/index.html` (file unico da aprire con un doppio clic) |
| `npm run serve`    | mostra `dist/` con le stesse regole del sito, anche in iframe                                                   |
| `npm run lint`     | controlla stile e regole del codice                                                                             |
| `npm test`         | prove della logica e dei contenuti                                                                              |
| `npm run test:e2e` | prove nel browser sulla build (serve Google Chrome)                                                             |
| `npm run verify`   | tutto quanto sopra, in ordine                                                                                   |

## Documenti

- [Architettura e moduli](docs/architettura.md)
- [Integrazione in Tornil](docs/tornil.md)
- [Licenze e dati](docs/licenze-e-dati.md)
