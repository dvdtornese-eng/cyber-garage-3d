import type { AnimationClip, Object3D, PerspectiveCamera, Plane, Scene, Texture, WebGLRenderer } from 'three';
import type { Condition } from './conditions';
import type { Floor } from './acting';
import type { GameContent } from './content';
import type { Id, Pose, TextKey, Vec3 } from './common';
import type { AnchorTarget, GameEvents, ScreenAnchor } from './events';
import type { SaveState } from './save';
import type { AreaDefinition, InteractionTarget } from './world';

/** Tutto ciò che un modulo può usare. Con ModelInstance e i minigiochi, l'unico contratto che conosce Three.js. */
export interface GameContext {
  readonly renderer: WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  /** Contenitore HTML sopra la scena, per HUD ed etichette. */
  readonly overlay: HTMLElement;
  readonly content: GameContent;
  readonly events: EventBus;
  readonly save: SaveSession;
  readonly quality: QualityProfile;
  /** Camera del mondo: la muove un solo modulo, src/player. */
  readonly camera: PerspectiveCamera;
  readonly reducedMotion: boolean;
  /** 'experience' quando è aperto un oggetto, un'attività o un dialogo: il mondo si vede ma non riceve comandi. */
  readonly mode: 'menu' | 'world' | 'experience';
  /** C'è un'esperienza accesa mentre si cammina (`ExperiencePanel.walk`). */
  readonly walking: boolean;
  /** Una foto del posto in cui si è, scattata da `from` verso `to`, senza l'avatar. */
  snapshot(from: Vec3, to: Vec3, width: number, height: number): HTMLCanvasElement;
  /** Riflessi e luce diffusa pronti per `scene.environment`. Appartengono al gioco: non si liberano. */
  environment(name: EnvironmentName): Texture;
  /**
   * Riflessi presi dal vero, da un punto di ciò che `subject` mostra. Si scattano la prima volta che si chiede `name`
   * e restano pronti per il ritorno: appartengono al gioco, non si liberano.
   */
  photograph(name: Id, at: Vec3, subject: () => readonly Object3D[]): Texture;
  text(key: TextKey, values?: Readonly<Record<string, string | number>>): string;
  travel(areaId: Id, spawnId?: Id): Promise<void>;
  open(target: InteractionTarget): Promise<void>;
  /** Le condizioni valgono adesso. */
  meets(conditions: readonly Condition[] | undefined): boolean;
  /**
   * «Portami lì»: mette il giocatore davanti alla postazione o alla persona. Falso se non ci si può ancora arrivare.
   * Solo dal mondo: prima si chiude la finestra da cui lo si chiede.
   */
  goTo(target: InteractionTarget): Promise<boolean>;
  /** Segna una scoperta e lo annuncia con `discovery:found`. */
  discover(discoveryId: Id): void;
  /** Mette un favore nel Libretto e lo annuncia con `favour:offered`. */
  offer(favourId: Id): void;
  /** Registra chi sa dove si trova un personaggio, una postazione o una parte. Restituisce la funzione che annulla. */
  provideAnchor(kind: AnchorTarget['kind'], locate: (id: Id) => Vec3 | null): () => void;
  /** Posizione nel mondo, dagli stessi fornitori di `provideAnchor`. */
  locate(target: AnchorTarget): Vec3 | null;
  /** La stessa posizione, a schermo. */
  anchor(target: AnchorTarget): ScreenAnchor | null;
}

/** Pomeriggio all'aperto, officina, oggetto visto da vicino. */
export type EnvironmentName = 'day' | 'workshop' | 'studio';

export interface EventBus {
  on<K extends keyof GameEvents>(type: K, listener: (event: GameEvents[K]) => void): () => void;
  emit<K extends keyof GameEvents>(type: K, event: GameEvents[K]): void;
}

export interface SaveSession {
  readonly state: Readonly<SaveState>;
  /** 'memory': il browser non permette di salvare, si gioca fino alla chiusura della pagina. */
  readonly persistence: 'device' | 'memory';
  /** Modifica lo stato e prenota la scrittura. */
  update(change: (draft: SaveState) => void): void;
  /** Scrive subito ciò che è in attesa. */
  flush(): Promise<void>;
  reset(): Promise<void>;
  /** La partita come testo, da scaricare come copia di sicurezza. */
  copy(): string;
  /**
   * Sostituisce la partita con una copia. Se va bene il salvataggio si chiude: si ricarica subito la pagina.
   * 'memory': qui il browser non salva, quindi non si può riprendere.
   */
  restore(copy: string): Promise<'ok' | 'corrupt' | 'newer' | 'memory'>;
}

export interface QualityProfile {
  readonly level: 'low' | 'medium' | 'high';
  readonly pixelRatio: number;
  readonly shadows: boolean;
  readonly shadowMapSize: number;
  readonly maxNpcs: number;
  readonly drawDistance: number;
}

/** Carica i modelli di un'area o di un'esperienza e li libera tutti insieme. */
export interface ModelScope {
  /** Copia pronta da aggiungere alla scena. Se il file manca, un segnaposto visibile e un errore in console. */
  load(modelId: Id): Promise<ModelInstance>;
  dispose(): void;
}

export interface ModelInstance {
  root: Object3D;
  animations: readonly AnimationClip[];
  placeholder: boolean;
}

/** src/world/<id area>/index.ts: `export default` di una AreaFactory. Caricato solo quando serve. */
export type AreaFactory = (setup: {
  game: GameContext;
  definition: AreaDefinition;
  models: ModelScope;
}) => Promise<AreaInstance>;

export interface AreaInstance {
  /** Contiene anche luci, sfondo e nebbia. */
  scene: Scene;
  update?(delta: number): void;
  /** Fin dove si vede, in metri, se non dipende dal livello di qualità. */
  reach?: number;
  /** Falso se da dove sta la camera un muro copre di sicuro quel punto. Assente: si vede tutto. */
  sees?(x: number, z: number): boolean;
  /** Il pavimento in quel punto. Assente: cemento. */
  floor?(x: number, z: number): Floor;
  /** Taglia tutto ciò che supera la sua quota: la vista dall'alto lo abbassa a CUT_HEIGHT. */
  cutaway?: Plane;
  /** Solo ciò che non sta nella scena: geometrie, materiali e texture della scena li libera il motore. */
  dispose?(): void;
}

/**
 * L'esterno leggero che si vede dalle finestre del Garage: src/world/outlook.ts, `export default`.
 * È la piazza che si esplora, nelle sue stesse coordinate e senza il palazzo del Garage. Il motore la mette dietro
 * i vetri, toglie ciò che cadrebbe dentro le stanze e la disegna solo con una finestra in vista. Le lampade del
 * Garage non la toccano: i materiali si preparano con `underTheSun` (`src/rendering/daylight.ts`).
 */
export type OutlookFactory = (game: GameContext) => Outlook | Promise<Outlook>;

export interface Outlook {
  object: Object3D;
  /** La parte di `object` che si spegne quando il vetro è lontano. */
  details: Object3D;
  /** Solo mentre si vede e con il movimento acceso. `time` in secondi. */
  update?(time: number): void;
}

/**
 * Sistema sempre attivo: src/{player,interaction,npc,ui,audio,voce,segni}/index.ts, `export default` di una SystemFactory.
 * Il motore trova i file da solo: aggiungere un sistema non richiede modifiche altrove.
 */
export type SystemFactory = (game: GameContext) => GameSystem;

export interface GameSystem {
  /** `arrival`: punto di arrivo, oppure la posizione salvata quando si riprende. */
  areaEntered?(
    area: AreaInstance,
    definition: AreaDefinition,
    arrival: Pose,
    models: ModelScope,
  ): void | Promise<void>;
  areaLeaving?(): void;
  /** Chiamato a ogni fotogramma, anche con un'esperienza aperta: controllare `game.mode`. */
  update?(delta: number): void;
}

/**
 * Esperienza aperta da una postazione: src/{explorer,activities,dialogue,minigames}/index.ts,
 * `export default` di una ExperienceFactory.
 */
export type ExperienceFactory = (setup: {
  game: GameContext;
  targetId: Id;
  target: InteractionTarget;
  models: ModelScope;
  /** Pannello HTML accessibile già aperto, con titolo, tasto Chiudi, Esc e focus gestiti dal motore. */
  panel: ExperiencePanel;
}) => Promise<ExperienceInstance>;

export interface ExperiencePanel {
  /** Copre tutta l'area di gioco sotto il titolo: qui vanno i comandi e si ascolta il mouse (per esempio per ruotare). */
  readonly body: HTMLElement;
  setTitle(title: string): void;
  /** `next`: ciò che si apre subito dopo, per esempio la prossima attività. */
  close(next?: InteractionTarget): void;
  /**
   * La finestra si fa da parte: si cammina davvero nel mondo e l'esperienza resta accesa in un riquadro.
   * Le postazioni tacciono, così E è dell'esperienza. Viaggiare la chiude.
   */
  walk(): void;
}

export interface ExperienceInstance {
  /** Scena propria, disegnata al posto del mondo. Assente: il mondo resta visibile dietro il pannello. */
  /** Il motore tiene aggiornate le proporzioni della camera. */
  /** `contact`: raggio delle ombre di contatto in metri, circa un decimo del soggetto. */
  view?: { scene: Scene; camera: PerspectiveCamera; contact?: number };
  /** Il pannello copre quasi tutto: il mondo dietro resta fermo all'ultima immagine e non si ridisegna. */
  still?: boolean;
  update?(delta: number): void;
  dispose?(): void;
}

/** src/explorer/builders/<id>.ts: `export default` di una funzione che costruisce il modello in codice. */
export type ObjectBuilder = () => Object3D;
