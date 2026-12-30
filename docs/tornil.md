# Integrazione in Tornil

Il sito mostra ogni web app in un iframe dello stesso indirizzo, con `allow="fullscreen; autoplay; gamepad; clipboard-write"`
e senza attributo `sandbox`. Salvataggio e audio quindi funzionano. Menu del sito, commenti e condivisione non fanno parte del gioco.

## Due uscite

`npm run build` produce `dist/`, la cartella per il sito, e `dist-portable/index.html`, un solo file con tutto dentro che si apre
con un doppio clic e senza internet. Sul sito va la cartella: le sue regole vietano gli script scritti nella pagina.

## Regole del sito rispettate dalla build

- Percorsi relativi: funziona in `/apps/<nome>/`, `/app/<nome>/` e `/p/<nome>/`.
- Nessuno script dentro l'HTML, nessuna risorsa da altri siti.
- Nessun file `.json`, `.svg`, `.txt` o `.map` richiesto dalla pagina: il sito non li consegna. I contenuti stanno nel JavaScript.
- Nessun WebAssembly: non serve `'wasm-unsafe-eval'`.
- Una sola eccezione: `connect-src blob:`, richiesta dalle texture contenute nei GLB.

## Voce per `apps/apps.json`

```json
{
  "slug": "cyber-garage-3d",
  "nome": "Cyber Garage",
  "descrizione": "Un campus tecnologico in 3D da esplorare: smonti oggetti, costruisci circuiti e impari giocando.",
  "tag": ["3d", "imparare", "creare"],
  "forma": "voxel",
  "tinta": 205,
  "aggiornata": "2026-12-30",
  "stato": "in_sviluppo",
  "vede": "admin",
  "csp": { "connect-src": ["blob:"] },
  "nodo": {
    "telefono": "nessuno",
    "tablet": "nessuno",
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

La sezione del sito (Cyber Garage, Giochi, App, Corsi) si sceglie nella Regia: non è scritta nel gioco.

## Limite noto

In un iframe con `sandbox` senza `allow-same-origin` i moduli JavaScript e il salvataggio verrebbero bloccati dal browser.
