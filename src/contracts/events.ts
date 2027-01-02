import type { Footfall, MouthPose, PlayerActRequest } from './acting';
import type { HelpMode } from './activity';
import type { SoundCue, WorldSound } from './audio';
import type { Id, Pose, TextKey, Vec3 } from './common';
import type { Posture } from './courses';
import type { InteractionTarget } from './world';

/** Posizione a schermo in pixel CSS, dall'angolo in alto a sinistra del gioco. */
export interface ScreenAnchor {
  x: number;
  y: number;
  /** false se il punto è dietro la camera o fuori dallo schermo. */
  visible: boolean;
}

/** Punto del mondo a cui l'interfaccia può agganciare un'etichetta o un fumetto. */
export type AnchorTarget =
  | { kind: 'npc'; id: Id }
  | { kind: 'interactable'; id: Id }
  | { kind: 'part'; id: Id }
  | { kind: 'room'; id: Id }
  | { kind: 'player' };

/** Com'è andata una cosa appena fatta: suono, scintille e camera rispondono insieme. */
export interface Feedback {
  /** Dove, nelle coordinate della scena che si vede in quel momento. Assente: vale per tutto lo schermo. */
  at?: Vec3;
  /** 0..1: quanto conta. Un pezzo al suo posto 0,3; un livello vinto 1. */
  strength: number;
}

/** Il solo elenco di eventi: chi li emette non conosce chi li ascolta. */
export interface GameEvents {
  'area:entered': { areaId: Id };
  'area:left': { areaId: Id };
  /** Postazione o personaggio a portata; entrambi null quando ci si allontana. */
  'interaction:focus': { interactableId: Id | null; npcId: Id | null };
  'interaction:chosen': { target: InteractionTarget };
  'experience:opened': { target: InteractionTarget };
  'experience:closed': { target: InteractionTarget };
  'dialogue:line': { npcId: Id; dialogueId: Id; nodeId: Id };
  'dialogue:ended': { npcId: Id; dialogueId: Id };
  /** Dove sta la testa di chi parla e dove guarda: la camera lo inquadra fino a `dialogue:ended`. */
  'dialogue:framing': { head: Vec3; heading: number };
  /** Fa sedere il giocatore in un posto, inquadrato da `view`; si rialza al primo tasto di movimento. */
  'player:sit': { position: Vec3; heading: number; view: number };
  /** Lo fa alzare senza aspettare un tasto. In piedi non fa niente. */
  'player:stand': Record<string, never>;
  /** Un gesto del giocatore. Ne fa uno alla volta: l'ultimo chiesto vince. Li ascolta solo src/player. */
  'player:act': PlayerActRequest;
  /** Fine del gesto che dura. Anche muoversi lo finisce. */
  'player:rest': Record<string, never>;
  /**
   * Mette in mano al giocatore un oggetto di chi lo emette (un Object3D di three, tenuto dritto con la faccia +z
   * in avanti); null la svuota. Lasciando
   * l'area la mano si svuota da sola.
   */
  'player:hold': { item: object | null };
  /** Sposta il giocatore in un punto della stessa area: lo usa `game.goTo`. */
  'player:place': Pose;
  /** Il giocatore è stato portato davanti a ciò che ha chiesto: resta quello il bersaglio finché non si allontana. */
  'player:brought': { interactableId: Id | null; npcId: Id | null; position: Vec3 };
  'player:posture': { posture: Posture };
  /** Frase breve detta passando, senza aprire un dialogo. */
  'npc:bark': { npcId: Id; textKey: TextKey };
  /**
   * La bocca di chi parla, a ogni fotogramma finché la voce suona; l'ultimo è tutto a zero. L'oggetto è sempre lo
   * stesso: chi lo riceve legge i valori subito, non lo tiene. Si applica dopo il movimento del corpo.
   */
  'npc:mouth': MouthPose;
  'step:completed': { activityId: Id; moduleId: Id; stepId: Id; mode: HelpMode };
  'module:completed': { activityId: Id; moduleId: Id };
  /** A ogni passata finita: `first` solo la prima volta. Il salvataggio è già aggiornato. */
  'activity:completed': { activityId: Id; first: boolean };
  /** Con l'attività appena finita si è chiuso anche un corso. Arriva subito dopo `activity:completed`. */
  'course:completed': { courseId: Id };
  /** Qualcuno ha chiesto un favore e il giocatore ha detto sì. */
  'favour:offered': { favourId: Id };
  /** `first` falso: la si riguarda. */
  'discovery:found': { discoveryId: Id; first: boolean };
  /** La prima volta che si apre un minigioco. */
  'minigame:found': { minigameId: Id };
  /** `level` da 0. `record`: risultato migliore di prima. */
  'minigame:finished': { minigameId: Id; level: number; won: boolean; score: number; record: boolean };
  /** Il salvataggio è già aggiornato. */
  'achievement:earned': { achievementId: Id };
  /** Chiede di aprire il Libretto, per esempio dal finale di un'attività. */
  'journal:open': { courseId?: Id };
  /** Scritta a schermo. 'status' è annunciata con calma, 'alert' subito. */
  notify: { textKey: TextKey; tone: 'status' | 'alert'; seconds?: number };
  /** `at`: nel punto del mondo in cui nasce. Assente: uguale dappertutto, come i suoni dei comandi. */
  sound: { cue: SoundCue; at?: Vec3 };
  'sound:world': WorldSound;
  'foot:down': Footfall;
  /** Il comando è stato preso: il pulsante scende, il pezzo è in mano. */
  'feedback:touch': Feedback;
  'feedback:success': Feedback;
  /** Non era quello: si capisce senza spaventare. */
  'feedback:error': Feedback;
  /**
   * Una piccola spinta alla camera, 0..1, che torna ferma da sola. `from`: da dove arriva il colpo.
   * Chi muove la camera la ignora con il movimento ridotto. Chi manda un `feedback` non la chiede: ci pensa già chi ascolta.
   */
  'camera:impulse': { strength: number; from?: Vec3 };
  /** Il giocatore è entrato in un'altra stanza della stessa area. */
  'room:entered': { areaId: Id; roomId: Id };
  /** Chiede di aprire o chiudere la vista dall'alto, solo nelle aree con stanze. */
  'overview:toggle': Record<string, never>;
  'overview:changed': { open: boolean };
  'settings:changed': Record<string, never>;
}
