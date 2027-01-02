# Cyber Garage 3D

Gioco 3D educativo per computer, giocabile anche dal browser del telefono: campus esplorabile, oggetti da smontare, attività guidate. Web app autonoma: build statica, pubblicata da questo repository.

## Prima di iniziare

1. Leggi `docs/architettura.md` e i soli contratti che ti servono in `src/contracts/`.
2. Usa le skill in `.claude/skills/` adatte al compito. Quelle in inglese sono di terzi (`TERZE-PARTI.md`): se non concordano, vincono questo file e le skill in italiano.
3. Lavora in un tuo clone o worktree, su un ramo, nelle sole cartelle assegnate.

## Regole di prodotto

- Prima il computer, con mouse e tastiera. Poi il telefono, in orizzontale e a tocco: nulla di ciò che si fa per il telefono cambia il computer.
- Computer (mouse e tastiera) e telefono dal browser (tocco): ciò che si fa con l'uno si fa anche con l'altro.
  Sul tocco il documento ha `data-input="touch"`; i comandi del corpo stanno in `src/player/touch.ts`.
- Gratis: niente account, pubblicità, tracciamento, server o AI durante il gioco.
- Nessuna richiesta fuori dalla cartella del gioco, nessun WebAssembly, nessuno script nell'HTML.
- Parole dell'interfaccia: mappa, moduli, sfide, attività, casi, favori (chiesti dalle persone), giochi (arcade nascosti). Mai «missioni».
- Ogni contenuto nuovo segue la skill `nuovo-contenuto` e ha la sua riga in `docs/catalogo.tsv`.
- Soggetti generici: «scheda elettronica». Nessun marchio o prodotto reale, nei testi e nei modelli.
- Il nome del gioco sta solo in `app.name` (`src/content/texts/it/app.ts`) e nel titolo di `index.html`.
- Ogni passo guidato: «Provo da solo», «Mostrami come si fa», «Completalo per me». Nessuna penalità, errori spiegati con gentilezza.
- Tutto si usa anche da tastiera; movimento ridotto e contrasto rispettati.
- Realismo stilizzato, leggero e fluido su computer modesti. Il livello da raggiungere è in `.claude/skills/direzione-artistica/`: niente
  manichini, giocattoli, forme geometriche colorate o low-poly generico. Nulla di visibile è finito senza il controllo qualità.

## Regole di codice

- I testi stanno in `src/content/texts/it/<modulo>.ts`, mai nel codice.
- I moduli non si importano fra loro: `GameContext` ed eventi.
- `src/contracts/`, `src/core/`, `src/app/`, `src/rendering/`, `src/storage/` e i file di configurazione li cambia solo l'integratore.
- Nessuna dipendenza nuova senza l'integratore.
- Niente oggetti nuovi dentro `update()`. Ciò che si crea si libera.
- Un difetto corretto lascia una prova automatica.

## Verifica

`npm run verify` prima di consegnare: lint, prove, build, prove nel browser. Guarda le immagini, non solo gli esiti.
Mai dichiarare una prova non eseguita.

## Consegna

Una sola pull request per lavoro, pochi commit sensati, un solo integratore che unisce.
Il repository è pubblico: niente dati personali, percorsi locali, note di lavoro, conversazioni o credenziali.

## Pubblicazione

Il gioco vive da solo: questo repository carica via FTP soltanto la propria cartella (`pubblica.yml`), il sito Tornil la mostra
come le altre web app. Il sito non si modifica e non si pubblica per il gioco. Vedi `docs/tornil.md`.
Si prova in locale con il file unico. Il caricamento si lancia a mano e solo con un'autorizzazione esplicita.
