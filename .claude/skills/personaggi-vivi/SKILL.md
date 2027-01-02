---
name: personaggi-vivi
description: Come costruire e animare le persone di Cyber Garage. Uno scheletro solo, corpi e movimenti liberi, varianti credibili, sguardo, respiro e giornate dei personaggi. Da usare per avatar, personaggi non giocanti e le loro animazioni.
---

# Personaggi vivi

Aspetto e bocciature: `direzione-artistica`. Script di Blender: `blender-character-rigging`, `blender-animation`, `blender-facial-shapekeys`.
Fusioni e contatti in three.js: `threejs-character-animation`, `threejs-contact-rigging`.

## Una filiera sola

1. **Corpo**: MakeHuman (dati CC0) con proporzioni, età e corporature diverse.
2. **Scheletro**: uno per tutti, 53 ossa con i nomi `pelvis`, `spine_01`…`spine_03`, `upperarm_l`, `hand_l`, dita comprese.
3. **Vestiti e capelli**: CC0, adattati al corpo. Si elimina la pelle coperta.
4. **Movimenti**: librerie CC0 con gli stessi nomi di ossa (Quaternius Universal Animation Library, Mesh2Motion esclusi i personaggi con altra licenza).
5. **Esportazione**: un GLB per personaggio **senza** movimenti e una sola libreria di movimenti per tutti.

`scripts/porta_movimenti.py` fa i passi da 3 a 5 su un corpo già pronto: veste, toglie la pelle coperta, rientra nei triangoli e porta i
movimenti (13.896 triangoli e quattro movimenti in cinque secondi nella prova). È una base: volto, capelli e materiali vanno ancora rifiniti.
Nomi dei materiali, dei capelli e dei movimenti che il gioco si aspetta: `src/assets/models/sorgenti/README.md`.

Non usare Mixamo, ActorCore, Rokoko o raccolte «non commerciali»: i loro file non si possono ridistribuire in un repository pubblico.

## Peso

- 14.000 triangoli, una o due parti disegnate per persona. Quindici parti per persona sono quindici chiamate, trenta con l'ombra.
- La decimazione si ferma prima su mani e volto: prima si semplificano vestiti e scarpe.
- Lontano o fuori campo: movimento a 15 aggiornamenti al secondo o fermo, nessuna ombra dinamica.

## Movimento umano

- Ogni passaggio fra due movimenti è una dissolvenza di 0,2–0,35 s. Mai uno scatto.
- La velocità del passo segue la velocità reale: se il piede scivola, si corregge la velocità del movimento, non la posizione.
- Partenza, arresto e curva: il busto si inclina prima, i piedi arrivano dopo.
- Fermo non vuol dire immobile: due o tre pose che si alternano, con fase e velocità diverse da persona a persona (±8%).
- Seduto: bacino sul sedile, piedi a terra, mani appoggiate. Le mani nel vuoto o dentro le cosce bocciano il personaggio.
- Gesti sul busto sopra a una base (camminare, stare seduti), con maschera delle ossa.
- Con movimento ridotto restano le pose, senza oscillazioni.
- **Nessuno attraversa nessuno**: persone, mascotte e giocatore si vedono, rallentano, si spostano di lato. Chi è fermo in un passaggio si fa da parte.

## Sguardo, palpebre, respiro

Poche righe di codice, effetto enorme:

- **Palpebre**: un battito di 0,12 s ogni 2–6 s, a caso.
- **Occhi**: guardano chi parla o l'oggetto in uso; piccoli spostamenti ogni 1–3 s.
- **Testa**: segue gli occhi in ritardo, limiti ±60° in orizzontale e ±30° in verticale, ripartiti fra collo e testa.
- **Respiro**: petto e spalle, 12–16 al minuto, ampiezza minima.
- **Ascolto**: cenno o inclinazione mentre il giocatore legge.

Si applicano dopo il mixer, sulle ossa, senza creare oggetti nuovi.

## Giornate

- Ogni personaggio ha due o tre posti e un motivo per andarci: banco, scaffale, macchinetta, divano. I dati stanno nei contenuti, non nel codice.
- Un posto ha posizione, orientamento, posa e chi lo occupa. Due persone non scelgono lo stesso.
- I percorsi usano `src/navigation`. Chi parla con il giocatore si ferma, si gira e poi riprende da dove era.
- Non serve simulare chi è in un'altra stanza: quando si rientra lo si trova già in un posto plausibile.

## Varietà

- Una persona nuova cambia almeno quattro cose: corporatura, viso, capelli, vestiti, postura.
- La silhouette dice il ruolo: grembiule, camice, cuffie, cassetta. Nessun stereotipo, nessuna persona reale, nessun marchio.
- Mascotte: corpi propri, ma stessi materiali e stessa luce delle persone.

## Consegna

Foglio con fronte, tre quarti, profilo, volto da vicino e mani; poi video di dieci secondi **nel gioco**: parte, cammina, si ferma, saluta, si siede.
Lo giudica `art-director`.
