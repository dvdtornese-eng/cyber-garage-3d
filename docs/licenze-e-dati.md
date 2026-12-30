# Licenze e dati

## Librerie nel gioco

| Libreria | Versione | Licenza |
| -------- | -------- | ------- |
| three    | 0.188.0  | MIT     |
| n8ao     | 2.1.2    | CC0     |

Nel gioco c'è anche una parte delle icone [Tabler](https://tabler.io/icons) 3.64.0 (MIT, © Paweł Kuna), come SVG in
`src/ui/theme.css`, con il testo della licenza.

I caratteri Barlow, Archivo Narrow e Share Tech Mono (SIL Open Font License 1.1) stanno in `src/assets/fonts/`, con il
testo della licenza: il gioco non li chiede a nessun server.

Le altre dipendenze servono solo allo sviluppo: Vite, Vitest, ESLint, typescript-eslint, Prettier (MIT);
TypeScript, Playwright, fake-indexeddb (Apache-2.0).

## Superfici

`src/assets/textures/superfici.webp` nasce da `scripts/superfici.mjs` con texture di [Poly Haven](https://polyhaven.com)
(CC0): concrete_floor_worn_001, painted_plaster_wall, garage_floor, rectangular_paving, granular_concrete,
oak_veneer_01, poly_wool_herringbone, leafy_grass, bark_willow, painted_brick. Il metallo spazzolato è generato.

## Stanze

`src/assets/models/room-*.glb` e `src/assets/rooms/` nascono da `scripts/stanze/`: arredi e cielo di
[Poly Haven](https://polyhaven.com) (CC0), elencati in `scripts/stanze/elettronica.json` e `centrale.json`; il resto è
originale. `room-break.glb` è tutto originale (`scripts/stanze/pausa.py`).

## Modelli e suoni

La licenza di ogni file sta nel campo `credit` in `src/content/models/` e `src/content/sounds/`. Sono ammessi solo file
originali, CC0, CC BY 4.0 (con autore e fonte), MIT e OFL.

## Dati

| Dato                                                             | Dove                                        | Perché               |
| ---------------------------------------------------------------- | ------------------------------------------- | -------------------- |
| avatar, impostazioni, attività, posizione nel campus, personaggi | IndexedDB `cyber-garage`, solo sul computer | riprendere a giocare |

Nessun cookie, nessun account, nessun invio. Le sole richieste di rete sono i file del gioco stesso.
«Azzera progressi» nelle impostazioni cancella tutto.
