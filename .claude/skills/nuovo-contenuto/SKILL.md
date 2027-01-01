---
name: nuovo-contenuto
description: Il percorso unico per aggiungere a Cyber Garage un corso, un'attività, un caso, un favore, una scoperta, una sfida o un gioco arcade nascosto. Da usare prima di scrivere o costruire qualsiasi contenuto.
---

# Nuovo contenuto

Una strada sola, dalla scheda alla prova, anche per una cosa piccola. L'elenco di ciò che c'è nel gioco è `docs/catalogo.tsv`.

## Il percorso

| | Passo | Finito quando |
|---|---|---|
| 1 | **Scheda** | lo schema di `references/scheda.md` è pieno, con i numeri |
| | **Controllo 1: insegna o fa fare una cosa nuova?** | sì, altrimenti torna alla scheda |
| 2 | **Banco, oggetto o scena**, solo se serve | funziona nel gioco, dentro il peso |
| | **Controllo 2: regge accanto alle stanze promosse?** | `art-director`: nessun voto sotto 2, almeno tre 3, su immagini in alta **e** media |
| 3 | **Testi e dati** | si gioca dall'inizio al finale |
| | **Controllo 3: le prove lo finiscono da sole?** | `npm run verify` verde |
| | **Controllo 4: giocato come una persona** | `qa-browser`: da zero, sbagliando apposta, solo con la tastiera, e il finale fa uscire |
| | **Controllo 5: si capisce senza aiuto?** | chi non l'ha mai visto fa la prima cosa giusta entro dieci secondi e finisce il livello 1 al primo tentativo |
| 4 | **Catalogo** | la sua riga è nella stessa pull request |

- **Due corsie.** Bastano testi e dati? Si salta il passo 2. Se per un caso nuovo serve programma, il banco è sbagliato: si sistema quello.
- **Una pull request per lotto.** Un lotto è un corso intero o un gruppo di giochi, non una cosa alla volta.
- **Chi costruisce non giudica** il proprio lavoro nei controlli 2 e 4.

## Il catalogo

Una riga per ogni contenuto del gioco: `id`, `tipo`, `nome`, `dove`, separati da tabulazioni, in ordine di `id` dentro il suo tipo.

- L'`id` è lo stesso del contenuto nel codice. Una prova ferma ciò che è nel gioco e non nel catalogo, e viceversa.
- La riga arriva insieme al contenuto, mai prima: qui non si scrivono idee né programmi.
- I conti si fanno con `node scripts/catalogo.mjs`, mai a mano.

## Dove si scrive

I formati sono in `src/contracts/` (`courses.ts`, `activity.ts`, `minigame.ts`, `conditions.ts`), un esempio di ognuno in `tests/fixtures/example.ts`,
la spiegazione in `docs/architettura.md`. Né le stanze né il motore si toccano per aggiungere un contenuto.

| Tipo nel catalogo | File | Da sapere |
|---|---|---|
| corso | `src/content/courses/<id>.ts` | Senza `trialId` non risulta mai finito |
| guidata | `src/content/activities/<id>.ts` | Passi con le tre vie: da solo, mostrami, completa |
| caso | `src/content/activities/<id>.ts`, `kind: 'case'` | Un modulo; `setup` cambia la partenza, `goalParams` l'obiettivo, `stationId` il banco. Vale ogni soluzione giusta |
| prova | come sopra, `kind: 'trial'` | La indica il corso con `trialId` |
| sfida | come sopra, `kind: 'cross'` | Serve ciò che si sa di due materie |
| favore | `src/content/favours/<luogo>.ts` | Un dialogo lo offre con `offer`; se gli serve un'attività sua, `kind: 'favour'` |
| scoperta | `src/content/discoveries/<luogo>.ts` | Si trova con un'azione, restando in un punto (`stay`) o quando vale una condizione (`when`) |
| gioco | `src/content/minigames/<id>.ts` e `src/minigames/<id>/` | `index.ts` esporta la `MinigameFactory`; postazione con `secret: true` |
| oggetto | `src/content/objects/<id>.ts` | Con il suo modello |

Ogni attività scrive in `learnedKeys` le frasi «adesso sai che…» del finale. Ciò che si raccoglie è una scoperta: chi la mostra ha
`requires` con `not`, chi si apre dopo ha `requires` con `discovered`. Una porta con più chiavi usa `any`.

## Non è una fotocopia

Due contenuti simili devono avere **almeno due differenze** fra: che cosa si capisce, da dove si parte, quale errore si corregge, quale gesto si
fa. Cambiare solo i numeri, i colori o i nomi non vale. Per i giochi arcade basta un gesto già usato per dire di no.

## Spiegare, per chi non sa niente

Vale per giochi, attività e favori. La forma è una sola e la mostra il guscio comune: il contenuto dà solo le parole.

1. **Obiettivo**: una frase, al massimo 60 caratteri, che dice che cosa si vuole ottenere. «Fai combaciare l'ombra con la sagoma sul muro.»
2. **Passi**: da uno a tre, al massimo 45 caratteri, un gesto ciascuno, nell'ordine in cui si fanno. «Trascina l'oggetto.»
3. **Tasti**: disegnati come tasti, in una riga a parte. Mai dentro la frase.
4. **Adesso**: una riga sola sempre in vista, che dice il prossimo gesto e cambia quando cambia il gesto.
5. **Aiuto**: dopo venti secondi fermi, una frase che dice dove guardare.

- **La prova guidata** si fa sulla scena vera: un segno sul punto esatto da toccare, finché il gesto non è fatto. Non si può perdere.
- **Livello 1**: senza tempo e senza errori contati. Una regola nuova per livello, annunciata in una riga prima di cominciare.
- **Parole di tutti**: «scatola», non «pacchetto»; «la lucina», poi «si chiama LED». Il termine tecnico arriva dopo il gesto, in «Di più».
- **Niente numeri che non servono a giocare**: gradi, metri, rimbalzi. Lo stato si legge dal disegno; si conta solo ciò che manca.
- **Un compito, un'azione.** Se nella frase c'è «poi» o una seconda «e», sono due passi.
- Se dopo tre passi non è chiaro, **si semplifica il gioco**, non si allunga il testo.

## Giochi arcade nascosti

- Un minuto, una regola in una frase, **un comando solo**, sei livelli. Ogni livello cambia qualcosa che si nota, non solo la velocità.
- **Nascosto** è il posto, non l'oggetto: da vicino ogni cosa che si può usare ha il segno comune sopra, e il cartellino entro 1,6 m. Il segno non
  dice che gioco è. Una volta trovato, sta nel Libretto.
- Si trova guardando, facendo una cosa curiosa, portando un oggetto, ascoltando una battuta o tornando più tardi. Mai obbligatorio.
- «Senza fretta» c'è sempre, è scritto nella scheda con i valori, e vale uguale.
- Se vive dentro uno schermo del mondo è grafica da schermo con una cornice vera. Se vive su un oggetto è una scena 3D con i materiali del gioco.
  Mai forme geometriche colorate su fondo piatto.
- Nomi, suoni, grafica e livelli nostri. Mai la copia di un gioco esistente.
- **Regole pure e seme:** `logic.ts` non conosce né scena né DOM, e lo stesso seme dà la stessa partita.
- **Prima i numeri, poi il disegno.** Un programma genera e vince ogni livello prima che si costruisca la scena. Se un giocatore semplice,
  con 0,2 secondi di ritardo, non vince mai, il livello è sbagliato.
- Il finale lo fa il guscio comune. Il gioco dice solo se è andata, con quale risultato e con quale frase.

## Testi

Italiano semplice, frasi corte, niente gergo senza spiegazione. Chi sbaglia legge che cosa è successo e che cosa provare, mai «sbagliato».
Ogni finale dice tre cose: che cosa hai fatto, che cosa sai adesso, che cosa puoi fare dopo. Un fatto tecnico si controlla su una fonte.

## Errori già visti

- Una scoperta che apre qualcosa che nel gioco non c'è ancora.
- Un gioco pensato per chi comincia, ma dietro una porta chiusa.
- Giudizi dati solo in alta: un difetto si vedeva solo in media.
- Un gioco bello da vedere in cui non si capiva quale squadra fosse la propria.
- Istruzioni con mouse, tastiera e regola nella stessa frase: troppo da leggere prima di giocare.
