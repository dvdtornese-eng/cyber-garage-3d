# Licenze e dati

## Librerie nel gioco

| Libreria | Versione | Licenza |
| -------- | -------- | ------- |
| three    | 0.188.0  | MIT     |

Nel gioco c'è anche una parte delle icone [Tabler](https://tabler.io/icons) 3.64.0 (MIT, © Paweł Kuna), come SVG in
`src/ui/theme.css`, con il testo della licenza.

Le altre dipendenze servono solo allo sviluppo: Vite, Vitest, ESLint, typescript-eslint, Prettier (MIT);
TypeScript, Playwright, fake-indexeddb (Apache-2.0).

## Modelli e suoni

La licenza di ogni file sta nel campo `credit` in `src/content/models/` e `src/content/sounds/`. Sono ammessi solo file
originali, CC0, CC BY 4.0 (con autore e fonte), MIT e OFL.

## Dati

| Dato                                                             | Dove                                        | Perché               |
| ---------------------------------------------------------------- | ------------------------------------------- | -------------------- |
| avatar, impostazioni, attività, posizione nel campus, personaggi | IndexedDB `cyber-garage`, solo sul computer | riprendere a giocare |

Nessun cookie, nessun account, nessun invio. Le sole richieste di rete sono i file del gioco stesso.
«Azzera progressi» nelle impostazioni cancella tutto.
