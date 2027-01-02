// Che segno ha ogni postazione e ogni persona, e quando si vede. Nessuna grafica: si prova senza Three.js.

import {
  activitiesAt,
  followedCourse,
  isDone,
  meetsAll,
  nextStep,
  type AreaDefinition,
  type Catalogue,
  type Id,
  type InteractableDefinition,
  type InteractionAction,
  type SaveState,
  type TextKey,
} from '../contracts';

/** Il tipo decide la forma: si vede da lontano, senza leggere il testo. */
export type SignKind = 'activity' | 'play' | 'discover' | 'talk' | 'go';

/**
 * open: da fare (una persona che ha un favore da chiedere, o una postazione aperta); busy: un'attività lasciata a
 * metà, in uso; done: già fatto; soon: non ancora aperto; locked: ancora chiuso; idle: una persona con cui si può
 * solo parlare.
 */
export type SignState = 'open' | 'busy' | 'done' | 'soon' | 'locked' | 'idle';

/** Metri entro cui un segno compare. I giochi nascosti si trovano girando: compaiono da più vicino. */
export const FAR_REACH = 30;
export const SECRET_REACH = 15;
/** Sopra il punto dell'etichetta (o della testa della persona), in metri. */
const LIFT = 0.18;
const NPC_LIFT = 0.1;
/** Altezza di partenza per i punti senza `labelHeight`: la stessa del motore. */
const DEFAULT_LABEL = 1.5;
/** Quanto una superficie può stare sopra la scritta e ancora contare come piano di appoggio, in metri. */
const SURFACE_REACH = 0.4;

/** Il tipo si sceglie dall'azione più impegnativa: un gioco batte un'attività, un'attività una scoperta. */
export function kindOf(actions: readonly InteractionAction[]): SignKind {
  if (actions.some((action) => action.kind === 'play')) return 'play';
  if (actions.some((action) => action.kind === 'activity' || action.kind === 'explore')) return 'activity';
  if (actions.some((action) => action.kind === 'discover')) return 'discover';
  if (actions.some((action) => action.kind === 'travel')) return 'go';
  if (actions.some((action) => action.kind === 'talk')) return 'talk';
  return 'activity';
}

/** Un favore da chiedere: non ancora accettato e non ancora fatto. Come in src/npc, dove compare il suo rombo. */
export function askingNpc(npcId: Id, save: SaveState, content: Catalogue): boolean {
  for (const favour of content.favours.values())
    if (favour.npcId === npcId && !save.favours.includes(favour.id) && !isDone(favour.target, save))
      return true;
  return false;
}

/** Fatto quando tutto ciò che la postazione offre è fatto e non ci sono attività nuove da proporre. */
export function stateOf(item: InteractableDefinition, save: SaveState, content: Catalogue): SignState {
  if (item.availability === 'soon') return 'soon';
  if (!meetsAll(item.requires, save, content)) return 'locked';
  const started = (id: Id | undefined) => id !== undefined && Boolean(save.activities[id]?.current);
  if (item.actions.some((action) => action.kind === 'activity' && started(action.activityId))) return 'busy';
  if (activitiesAt(item.id, save, content).some(({ id }) => started(id))) return 'busy';
  const doable = item.actions.filter((action) => action.kind !== 'talk' && action.kind !== 'travel');
  if (doable.length === 0) return 'open';
  if (activitiesAt(item.id, save, content).length > 0) return 'open';
  return doable.every((action) => isDone(action, save)) ? 'done' : 'open';
}

const VERB: Record<SignKind, TextKey> = {
  activity: 'sign.verb.open',
  play: 'sign.verb.play',
  discover: 'sign.verb.discover',
  talk: 'sign.verb.talk',
  go: 'sign.verb.go',
};

/** La parola accanto al segno che si guarda: che cosa succede premendo E, o perché non succede ancora. */
export function verbOf(kind: SignKind, state: SignState): TextKey {
  if (state === 'locked') return 'sign.verb.locked';
  if (state === 'soon') return 'sign.verb.soon';
  if (state === 'busy') return 'sign.verb.resume';
  if (state === 'done') return kind === 'play' ? 'sign.verb.replay' : 'sign.verb.review';
  return VERB[kind];
}

/** L'obiettivo della scheda di accoglienza: uno solo. `title` è il testo da mettere al posto di `{title}`. */
export interface Goal {
  key: TextKey;
  title?: TextKey;
}

/**
 * Il prossimo passo del corso seguito. Senza un corso (la prima volta): in piazza si va al Garage, altrove ci si
 * avvicina a un segno.
 */
export function goalOf(areaId: Id, save: SaveState, content: Catalogue): Goal {
  const course = followedCourse(save, content);
  const step = course && nextStep(course, save, content);
  if (course && step) {
    const activity = step.kind === 'activity' ? content.activities.get(step.activityId) : undefined;
    return { key: 'welcome.goal.step', title: activity?.titleKey ?? course.titleKey };
  }
  return { key: areaId === 'campus' ? 'welcome.goal.enter' : 'welcome.goal.sign' };
}

/** Un riquadro sullo schermo, in pixel. */
export interface ScreenBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Dove va la punta del segno che si guarda perché l'etichetta della postazione non lo copra: appena sopra
 * l'etichetta; se sopra non c'è posto, alla sua sinistra. Scrive in `tip`, senza creare oggetti.
 */
export function tipBeside(
  box: ScreenBox,
  width: number,
  height: number,
  tip: { x: number; y: number },
): void {
  const above = box.top - 4;
  if (above - height >= 8) {
    tip.x = (box.left + box.right) / 2;
    tip.y = above;
  } else {
    tip.x = box.left - width / 2 - 6;
    tip.y = box.bottom;
  }
}

export interface SignVisibility {
  state: SignState;
  secret: boolean;
  distance: number;
  /** Impostazione «Segni sugli oggetti». */
  on: boolean;
  /**
   * Si vede dal punto in cui è la camera (`AreaInstance.sees`): un muro in mezzo o un'altra stanza non contano.
   * Senza `sees` nell'area (il campus) si vede tutto. Assente: si considera visto.
   */
  seen?: boolean;
}

/**
 * Un segno compare da lontano se si vede; un gioco nascosto compare da più vicino, anche chiuso (spento, con la
 * lente), così chi gira sa che lì c'è qualcosa.
 */
export function shows({ secret, distance, on, seen = true }: SignVisibility): boolean {
  if (!on || !seen) return false;
  return distance <= (secret ? SECRET_REACH : FAR_REACH);
}

/**
 * Grandezza del segno: cresce con la distanza, così da lontano resta leggibile e da vicino non copre la scena.
 * In metri.
 */
export function sizeAt(distance: number): number {
  return Math.min(0.6, Math.max(0.12, distance * 0.04));
}

/**
 * Due postazioni sullo stesso punto (per esempio un gioco e una scoperta che lo precede) non si sovrappongono:
 * la seconda sale di un passo. Restituisce l'altezza aggiuntiva per ogni punto, nello stesso ordine.
 */
export function stackOffsets(points: readonly (readonly [x: number, z: number])[], step = 0.42): number[] {
  const seen = new Map<string, number>();
  return points.map(([x, z]) => {
    const key = `${Math.round(x * 5)}:${Math.round(z * 5)}`;
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    return count * step;
  });
}

/** Un segno da disegnare, prima che il gioco ne calcoli lo stato e la posizione. */
export interface PlannedSign {
  key: string;
  kind: SignKind;
  secret: boolean;
  /** Postazione; assente per una persona, che si misura dove sta. */
  station?: InteractableDefinition;
  npcId?: Id;
  /** Punto a terra della postazione, in metri. */
  base: [x: number, z: number];
  /** Altezza del segno sopra il punto a terra. */
  height: number;
  /** Altezza della scritta della postazione, e sfasamento se sta sopra un'altra: servono a ricalcolare `height`. */
  label: number;
  offset: number;
  /** Sfasamento dell'ondeggiamento, perché non battano tutti insieme. */
  phase: number;
}

/** Quanto più in alto della scritta si cerca una superficie di appoggio (pali, scaffali): oltre non conta. */
export const surfaceTop = (label: number): number => label + SURFACE_REACH;

/**
 * Altezza del segno sopra il punto a terra. `surface` è la superficie più alta sotto il punto, fino a `surfaceTop`:
 * se c'è, il segno la supera sempre; un palo o un'illuminazione appesa più in alto non conta.
 */
export function heightOf(label: number, surface: number, offset: number): number {
  return Math.max(label, surface <= label + SURFACE_REACH ? surface : 0) + LIFT + offset;
}

/** Tutto ciò che in un'area ha un segno: ogni postazione, e ogni persona che ha una conversazione. */
export function planSigns(
  definition: Pick<AreaDefinition, 'interactables' | 'npcIds'>,
  hasDialogue: (npcId: Id) => boolean,
): PlannedSign[] {
  const stations = definition.interactables;
  const offsets = stackOffsets(stations.map(({ position }) => [position[0], position[2]] as const));
  const list: PlannedSign[] = stations.map((item, index) => {
    const [x, , z] = item.position;
    const label = item.labelHeight ?? DEFAULT_LABEL;
    return {
      key: `i:${item.id}`,
      kind: kindOf(item.actions),
      secret: item.secret === true,
      station: item,
      base: [x, z],
      label,
      offset: offsets[index]!,
      // Senza superficie nota la quota è quella della scritta: la superficie si cerca dopo, nell'area (`index.ts`).
      height: heightOf(label, 0, offsets[index]!),
      phase: index * 1.7,
    };
  });
  for (const id of definition.npcIds) {
    if (!hasDialogue(id)) continue;
    list.push({
      key: `n:${id}`,
      kind: 'talk',
      secret: false,
      npcId: id,
      base: [0, 0],
      label: 0,
      offset: 0,
      height: NPC_LIFT,
      phase: list.length * 1.7,
    });
  }
  return list;
}
