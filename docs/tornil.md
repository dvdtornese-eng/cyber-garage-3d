# Pubblicazione autonoma e Tornil

Cyber Garage è una web app autonoma. Il suo repository carica via FTP soltanto la propria cartella,
`_privato/apps/cyber-garage/`, e il sito Tornil la mostra come le altre web app. Aggiornare il gioco non richiede di
modificare o pubblicare il sito. Finché non si decide di metterlo online, si prova in locale con il file unico.

## Come si pubblica

Azione «Pubblica su Aruba» (`.github/workflows/pubblica.yml`), solo a mano e solo da `main`: verifica, costruisce, carica `dist/`
con `.github/carica.py` (FTPS con certificato controllato, solo i file cambiati) e rilegge dal server la versione.
La prima volta si spunta «primo caricamento»: la cartella deve ancora non esistere.

Servono tre Secrets nel repository: `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD`. Finché mancano l'azione controlla e non carica.
Nessuna credenziale sta nel codice.

## Nel sito

Il sito mostra ogni web app in un iframe dello stesso indirizzo, con `allow="fullscreen; autoplay; gamepad; clipboard-write"`
con un `sandbox` che comprende `allow-same-origin`. Salvataggio e audio quindi funzionano. Menu del sito, commenti e condivisione non fanno parte del gioco.

## Due uscite

`npm run build` produce `dist/`, la cartella per il sito, e `dist-portable/index.html`, un solo file con tutto dentro che si apre
con un doppio clic e senza internet. In quel file modelli, immagini e suoni sono scritti in modo denso e il codice è compresso (`scripts/denso.mjs`): sta sotto i 25 MB. Sul sito va la cartella: le sue regole vietano gli script scritti nella pagina.

## Regole del sito rispettate dalla build

- Percorsi relativi: funziona in `/apps/<nome>/`, `/app/<nome>/` e `/p/<nome>/`.
- Nessuno script dentro l'HTML, nessuna risorsa da altri siti.
- Nessun file `.json`, `.svg`, `.txt` o `.map` richiesto dalla pagina: il sito non li consegna. I contenuti stanno nel JavaScript.
- Nessun WebAssembly: non serve `'wasm-unsafe-eval'`.
- Una sola eccezione: `connect-src blob:`, richiesta dalle texture contenute nei GLB.

## Che cosa deve conoscere Tornil

Il gioco è già registrato nel sito, una volta per tutte: `cyber-garage`, sezione «garage». Gli aggiornamenti caricano solo la
cartella del gioco. L'immagine di vetrina è `public/copertina.webp`. La registrazione, se servisse rifarla, è fatta così: la voce qui sotto in `apps/apps.json`, un'immagine di vetrina e la cartella
`_privato/apps/cyber-garage/` nell'elenco `strumenti/ftp-esclusi.txt`, così il sito non la tocca quando si pubblica.

```json
{
  "slug": "cyber-garage",
  "nome": "Cyber Garage",
  "descrizione": "Un campus tecnologico in 3D da esplorare: smonti oggetti, costruisci circuiti e impari giocando.",
  "tag": ["3d", "imparare", "creare"],
  "forma": "voxel",
  "tinta": 205,
  "aggiornata": "2026-12-30",
  "schema": 1,
  "sezione": "garage",
  "stato": "in_prova",
  "vede": "admin",
  "csp": { "connect-src": ["blob:"] },
  "nodo": {
    "telefono": "no",
    "tablet": "no",
    "desktop": "completo",
    "comandi": ["mouse", "tastiera"],
    "salvataggio": "dispositivo",
    "costruito_da": "code",
    "tre_d": "pieno",
    "senza_3d": "Senza WebGL il gioco non parte e lo spiega con un messaggio.",
    "licenza": "Three.js (MIT)"
  }
}
```

La sezione si cambia dalla Regia del sito: non è scritta nel gioco.

## Limite noto

In un iframe con `sandbox` senza `allow-same-origin` i moduli JavaScript e il salvataggio verrebbero bloccati dal browser.
