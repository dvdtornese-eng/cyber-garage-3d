import { button, el, openDialog } from '../app/dom';
import {
  activitiesAt,
  type AreaDefinition,
  type InteractableDefinition,
  type DiscoveryDefinition,
  type InteractionAction,
  type InteractionTarget,
  type Posture,
  type SystemFactory,
  type Vec3,
} from '../contracts';
import type { Scene } from 'three';
import { createHighlight, type Highlight } from './highlight';
import { handTarget } from './hand';
import { planar, select, type Candidate } from './logic/select';

const NPC_RADIUS = 2.2;
/** Passi, in metri, oltre i quali ciò che si è chiesto con «Portami lì» non ha più la precedenza. */
const LEAVE = 0.8;
/** Secondi fra un controllo e l'altro. */
const CHECK = 0.1;
/** L'anello sta sempre a terra, qualunque altezza abbia il bersaglio. */
const RING_Y = 0.03;

/** Anello largo quanto basta per uscire dall'ostacolo che contiene la postazione (un banco, per esempio). */
function ringSize(area: AreaDefinition, [x, , z]: Vec3): number {
  let size = 0.6;
  for (const c of area.colliders) {
    const dx = x - c.center[0];
    const dz = z - c.center[1];
    let reach = 0;
    if (c.kind === 'circle') {
      if (Math.hypot(dx, dz) < c.radius) reach = c.radius;
    } else {
      const cos = Math.cos(c.rotation ?? 0);
      const sin = Math.sin(c.rotation ?? 0);
      if (Math.abs(dx * cos - dz * sin) < c.size[0] / 2 && Math.abs(dx * sin + dz * cos) < c.size[1] / 2)
        reach = Math.hypot(...c.size) / 2;
    }
    if (reach > 0) size = Math.max(size, Math.min(reach, 1.8) + 0.1);
  }
  return size;
}

const createInteraction: SystemFactory = (game) => {
  const { canvas } = game;
  let area: AreaDefinition | null = null;
  let highlight: Highlight | null = null;
  let scene: Scene | null = null;
  /** La mano è in viaggio verso ciò che si è scelto: un altro «Usa» aspetta. */
  let reaching = false;
  let focused: string | null = null;
  let wait = 0;
  let down: { x: number; y: number } | null = null;
  /** Ciò davanti a cui il giocatore si è fatto portare, e da dove. */
  let asked: { key: string; x: number; z: number; there: boolean } | null = null;
  // Riusati a ogni controllo.
  const pool: Candidate[] = [];
  const candidates: Candidate[] = [];

  // Dall'alto il clic sceglie dove andare.
  let above = false;
  game.events.on('overview:changed', ({ open }) => (above = open));

  // Con un'esperienza a piedi le postazioni tacciono: E è sua.
  const active = () => game.mode === 'world' && !game.walking && !document.querySelector('dialog[open]');
  const station = (key: string) => area?.interactables.find((item) => `i:${item.id}` === key);

  const consider = (key: string, position: Vec3, x: number, z: number, radius: number) => {
    const candidate = (pool[candidates.length] ??= { key, distance: 0, radius });
    candidate.key = key;
    candidate.radius = radius;
    candidate.distance = planar(x, z, position);
    candidates.push(candidate);
  };

  // Le chiavi si compongono una volta sola, all'ingresso nell'area.
  let stations: { key: string; item: InteractableDefinition }[] = [];
  let npcs: { key: string; id: string }[] = [];

  const choose = (): string | null => {
    const player = game.locate({ kind: 'player' });
    if (!area || !player || game.mode !== 'world' || game.walking) return null;
    // Copiati subito: il fornitore può riusare lo stesso array.
    const x = player[0];
    const z = player[2];
    candidates.length = 0;
    for (const { key, item } of stations)
      if (game.meets(item.requires)) consider(key, item.position, x, z, item.radius);
    for (const { key, id } of npcs) {
      const position = game.locate({ kind: 'npc', id });
      if (position) consider(key, position, x, z, NPC_RADIUS);
    }
    if (asked) {
      // Lo spostamento si vede dal fotogramma dopo: ci si allontana solo da dove si è già arrivati.
      if (Math.hypot(x - asked.x, z - asked.z) <= LEAVE) asked.there = true;
      else if (asked.there) asked = null;
    }
    return select(candidates, focused, asked?.key);
  };

  const focus = (key: string | null) => {
    if (key === focused) return;
    focused = key;
    const item = key ? station(key) : undefined;
    const npcId = key?.startsWith('n:') ? key.slice(2) : null;
    if (item)
      highlight?.show(ringSize(area!, item.position), item.availability === 'soon', item.highlightNode);
    else if (npcId) highlight?.show(0.55, false);
    else highlight?.hide();
    if (item) highlight?.ring.position.set(item.position[0], RING_Y, item.position[2]);
    game.events.emit('interaction:focus', { interactableId: item?.id ?? null, npcId });
    if (key) game.events.emit('sound', { cue: 'prompt-near' });
  };

  game.events.on('player:brought', ({ interactableId, npcId, position: [x, , z] }) => {
    asked = { key: interactableId ? `i:${interactableId}` : `n:${npcId}`, x, z, there: false };
    wait = 0;
  });

  /** Si apre quando la mano è arrivata sull'oggetto; a una persona si parla subito, salutando. */
  const run = (target: InteractionTarget, item?: InteractableDefinition) => {
    if (reaching) return;
    game.events.emit('interaction:chosen', { target });
    if (target.kind === 'talk' || !item || game.reducedMotion) {
      void game.open(target);
      return;
    }
    reaching = true;
    const player = game.locate({ kind: 'player' });
    const node = item.highlightNode ? scene?.getObjectByName(item.highlightNode) : undefined;
    const at = player ? handTarget(player, item.position, node) : undefined;
    game.events.emit('player:act', {
      act: 'reach',
      ...(at ? { at } : {}),
      contact: () => {
        reaching = false;
        void game.open(target);
      },
    });
  };

  /** Le azioni fisse, precedute da ciò che i contenuti propongono a questa postazione. */
  const actionsOf = (item: InteractableDefinition): readonly InteractionAction[] => {
    const offered = activitiesAt(item.id, game.save.state, game.content);
    if (offered.length === 0) return item.actions;
    return [
      ...offered.map(({ id, titleKey }) => ({
        labelKey: titleKey,
        kind: 'activity' as const,
        activityId: id,
      })),
      ...item.actions.filter(
        (action) => action.kind !== 'activity' || !offered.some(({ id }) => id === action.activityId),
      ),
    ];
  };

  const chooser = (item: InteractableDefinition, actions: readonly InteractionAction[]) => {
    const label = game.text(item.labelKey);
    const dialog = openDialog('sheet', label);
    dialog.append(
      el('h2', {}, label),
      el(
        'div',
        { class: 'stack' },
        ...actions.map((action, index) =>
          button(
            game.text(action.labelKey),
            () => {
              dialog.close();
              run(action, item);
            },
            index === 0 ? 'button primary' : 'button',
          ),
        ),
        button(game.text('common.close'), () => dialog.close()),
      ),
    );
    dialog.showModal();
  };

  const activate = (): boolean => {
    if (!active()) return false;
    focus(choose());
    if (!focused) return false;
    if (focused.startsWith('n:')) {
      run({ kind: 'talk', npcId: focused.slice(2) });
      return true;
    }
    const item = station(focused);
    if (!item) return false;
    if (item.availability === 'soon')
      game.events.emit('notify', { textKey: 'interaction.soon', tone: 'status' });
    else {
      const actions = actionsOf(item);
      if (actions.length === 1) run(actions[0]!, item);
      else chooser(item, actions);
    }
    return true;
  };

  // Le scoperte che si trovano stando in un posto, o quando valgono certe condizioni.
  let posture: Posture = 'stand';
  game.events.on('player:posture', (event) => (posture = event.posture));
  const waiting = [...game.content.discoveries.values()].filter(({ trigger }) => trigger.kind !== 'found');
  const stayed = new Map<string, number>();
  const ripe = ({ id, trigger }: DiscoveryDefinition, x: number, z: number): boolean => {
    if (trigger.kind === 'when') return game.meets(trigger.conditions);
    if (trigger.kind === 'found') return false;
    const here =
      trigger.areaId === area?.id &&
      (trigger.posture ?? posture) === posture &&
      planar(x, z, trigger.position) <= trigger.radius;
    const time = here ? (stayed.get(id) ?? 0) + CHECK : 0;
    stayed.set(id, time);
    return here && time >= (trigger.seconds ?? 0);
  };
  const look = () => {
    const player = game.locate({ kind: 'player' });
    if (!player || !active()) return;
    const [x, , z] = player;
    for (const discovery of waiting)
      if (!(discovery.id in game.save.state.discoveries) && ripe(discovery, x, z)) {
        game.discover(discovery.id);
        // Una alla volta: la prossima al giro dopo.
        return;
      }
  };

  addEventListener('keydown', (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const enter = event.code === 'Enter' || event.code === 'NumpadEnter';
    if (!enter && event.code !== 'KeyE') return;
    // Su un pulsante a fuoco Invio deve premere il pulsante.
    const target = event.target;
    const controls = enter ? 'input, select, textarea, button, a' : 'input, select, textarea';
    if (target instanceof HTMLElement && target.closest(controls)) return;
    // Senza preventDefault lo stesso Invio premerebbe subito un pulsante della finestra appena aperta.
    if (activate()) event.preventDefault();
  });
  canvas.addEventListener('pointerdown', (event) => {
    down = event.button === 0 && active() ? { x: event.clientX, y: event.clientY } : null;
  });
  canvas.addEventListener('pointerup', (event) => {
    if (
      down &&
      !above &&
      event.button === 0 &&
      Math.hypot(event.clientX - down.x, event.clientY - down.y) < 5
    )
      activate();
    down = null;
  });

  return {
    areaEntered(instance, definition) {
      area = definition;
      scene = instance.scene;
      reaching = false;
      highlight = createHighlight(instance.scene);
      stations = definition.interactables.map((item) => ({ key: `i:${item.id}`, item }));
      npcs = definition.npcIds
        .filter((id) => game.content.npcs.get(id)?.dialogueId)
        .map((id) => ({ key: `n:${id}`, id }));
      wait = 0;
    },
    areaLeaving() {
      focus(null);
      asked = null;
      highlight = null;
      scene = null;
      area = null;
    },
    update(delta) {
      if (!area) return;
      wait -= delta;
      if (wait <= 0 || game.mode !== 'world') {
        wait = CHECK;
        focus(choose());
        look();
      }
      // Un personaggio cammina: l'anello lo segue.
      if (focused?.startsWith('n:')) {
        const position = game.locate({ kind: 'npc', id: focused.slice(2) });
        if (position) highlight?.ring.position.set(position[0], RING_Y, position[2]);
      }
      highlight?.update(delta, game.reducedMotion);
    },
  };
};

export default createInteraction;
