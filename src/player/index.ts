import { Vector3, type Object3D } from 'three';
import {
  roomAt,
  type AreaDefinition,
  type Collider,
  type GameSystem,
  type Posture,
  type SystemFactory,
  type Vec3,
  type Id,
  type Floor,
  type Footfall,
} from '../contracts';
import { createNavigator, follow as walk, type Mover, type Navigator, type Travel } from '../navigation';
import { createAvatar, type Avatar, type Stance } from './avatar';
import { aside } from './logic/aside';
import {
  angleDiff,
  approach,
  armLength,
  clearance,
  closeUp,
  damp,
  insideWalls,
  swing,
  type Arm,
  type CloseUp,
} from './logic/camera';
import { keepApart, PLAYER_RADIUS, resolve } from './logic/collision';
import { fall, jump, STEP, type Vertical } from './logic/jump';
import { blankFraming, chooseShot, clutter, frameSpeaker, type Screen, type Shot } from './framing';
import { clearSight, surfacesNear } from './sightline';
import { profiles, type Profile } from './obstacles';
import { inside, occluders } from './occluders';
import { createOverview } from './overview';
import { createTouch } from './touch';
import { REACH as CLEAR, seeThrough, thinScene } from '../rendering/see-through';
import { glance, type Glance } from './stations';

const WALK = 2.2;
const RUN = 4.8;
/** Passo svelto di chi segue il percorso scelto dall'alto. */
const ROUTE = 3.6;
const HEAD = 1.45;
const CHEST = 0.95;
const SNEAK = 1.4;
/** Quanto si abbassa lo sguardo da accovacciati. */
const DUCK = 0.5;
/** Altezza del corpo in piedi e accovacciato: ciò che pende fra le due si passa solo da bassi. */
const TALL = 1.75;
const LOW = 1.2;
/** Fin dove si cerca ciò che può finire davanti a chi parla, in metri. */
const AROUND_SPEAKER = 2;
/** Un salto premuto un attimo prima di toccare terra vale lo stesso, in secondi. */
const BUFFER = 0.12;
const ZOOM = { min: 2.5, max: 8, start: 4.2 };
const PITCH = { min: 0.05, max: 1.2, start: 0.28 };
const CEILING = 4.4;
/** Quanto è decisa la camera a tornare alle spalle: in circa un secondo è arrivata. */
const BEHIND = 5.5;
/** Secondi che la camera aspetta dopo che la si è spostata a mano. */
const HAND = 1.5;
/** Con «riduci movimento» la camera non ruota: dopo una svolta netta fa uno stacco solo. */
const CUT = { after: 0.5, beyond: 0.5 };
/** Contro un muro la camera sale invece di incollarsi alla testa. */
const NEAR = 2.4;
/** Spazio di lato che basta per guardare da sopra quella spalla, e quanto si resta staccati dal muro. */
const ROOMY = 0.54;
const SHY = 0.22;

const KEYS: Record<string, 'up' | 'down' | 'left' | 'right' | 'run'> = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  ShiftLeft: 'run',
  ShiftRight: 'run',
};

const createPlayer: SystemFactory = (game) => {
  const { canvas, camera } = game;
  const held = new Set<string>();
  const point = { x: 0, z: 0 };
  const feet: [number, number, number] = [0, 0, 0];
  const velocity = { x: 0, z: 0 };
  const focus = { x: 0, z: 0 };
  let area: AreaDefinition | null = null;
  let avatar: Avatar | null = null;
  /** Confini e soli ostacoli alti: ciò che può fermare la camera. */
  let sight: Pick<AreaDefinition, 'bounds' | 'colliders'> | null = null;
  let heading = 0;
  let yaw = 0;
  let pitch = PITCH.start;
  let zoom = ZOOM.start;
  /** La distanza scelta con la rotella, raggiunta senza scatti. */
  let away = ZOOM.start;
  let reach = 0;
  const arm: Arm = { soft: 0, hard: 0 };
  /** Le pareti dell'area: la camera non le attraversa mai. */
  let walls: readonly Collider[] = [];
  const nearby: CloseUp = { lift: 0, push: 0, drop: 0, side: 0, widen: 0 };
  /** Da quale spalla si guarda quando manca lo spazio: 1 destra, -1 sinistra. */
  let shoulder = 1;
  let sway = 1;
  /** Lo sguardo verso la postazione davanti, e quanto ci si è già spostati. */
  const seen: Glance = { weight: 0, target: [0, 0, 0] };
  let lean = 0;
  const isOpen = (station: { requires?: Parameters<typeof game.meets>[0] }) => game.meets(station.requires);
  let lift = 0;
  let blend = 0;
  let sinceSave = 0;
  let sinceDrag = 10;
  /**
   * La visuale di riferimento dei tasti: resta quella di quando li si è premuti. La camera può così girare
   * alle spalle mentre si tiene «indietro» o «di lato» senza far cambiare strada.
   */
  let basis = 0;
  let pressed = '';
  /** La camera sta tornando alle spalle, e a che velocità gira. */
  let returning = false;
  let turning = 0;
  /** Da quanto la camera non è alle spalle, per lo stacco. */
  let astray = 0;
  let drag: number | null = null;
  /** Le dita sulla scena, dove sono: una guarda, due avvicinano. */
  const fingers = new Map<number, { x: number; y: number }>();
  let gap = 0;
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  /** Sotto i piedi della levetta: per quale direzione si è fissato l'avanti. */
  let pushed: number | null = null;
  const overview = createOverview(camera);
  let navigator: Navigator | null = null;
  /** Percorso scelto dall'alto con un clic. */
  let route: Travel | null = null;
  const mover: Mover = { x: 0, z: 0, heading: 0 };
  let press: { x: number; y: number } | null = null;
  let roomId: string | null = null;
  /** Ostacoli dell'area più i varchi ancora chiusi. */
  let solid: Pick<AreaDefinition, 'bounds' | 'colliders'> | null = null;
  /** La scena dell'area, per sapere se qualcosa copre il viso di chi parla. */
  let stage: Object3D | null = null;
  /** Da seduti: dove si era in piedi, per rialzarsi (e da salvare al posto della sedia). */
  let stood: { x: number; z: number } | null = null;
  /** Quanto manca per essere in piedi, ancora al posto a sedere. */
  let rising = 0;
  /** Le persone dell'area da non attraversare, e dove sono adesso. */
  let neighbours: { kind: 'npc'; id: Id }[] = [];
  const places: (Vec3 | null)[] = [];

  /** L'obiettivo di quando si cammina. */
  const wide = camera.fov;
  /** Dove deve andare la camera su chi parla, e dove è: la segue con morbidezza. */
  const framing = blankFraming();
  const shown = blankFraming();
  let shot: Shot | null = null;
  let talking = false;
  /** 0 camera alle spalle, 1 su chi parla. */
  let close = 0;
  const screen: Screen = { width: 1280, height: 720, wide };
  /** Col dito il riquadro cambia posto e misura da schermo a schermo: si guarda dov'è davvero. */
  const measurePanel = () => {
    screen.panel = screen.below = undefined;
    if (document.documentElement.dataset.input !== 'touch') return;
    const box = document.querySelector('.cg-dialogue')?.getBoundingClientRect();
    if (!box?.height) return;
    // Largo quasi quanto lo schermo: sta sotto. Altrimenti di fianco.
    if (box.left < screen.width * 0.15) screen.below = screen.height - box.top;
    else screen.panel = screen.width - box.left;
  };
  game.events.on('dialogue:framing', ({ head, heading: facing }) => {
    if (!area || !sight || !stage) return;
    screen.width = globalThis.innerWidth || 1280;
    screen.height = globalThis.innerHeight || 720;
    measurePanel();
    // La parte si sceglie una volta sola, all'inizio: poi si segue soltanto la testa.
    if (!talking || !shot) {
      const walls = area.rooms !== undefined;
      const [room, scene, skip] = [sight, stage, avatar!.root];
      const around = surfacesNear(scene, head, AROUND_SPEAKER, skip);
      shot = chooseShot(
        head,
        facing,
        screen,
        (position, eyes) => {
          const dx = position[0] - head[0];
          const dz = position[2] - head[2];
          const length = Math.hypot(dx, dz);
          return (
            clearance(head[0], head[2], dx / length, dz / length, room, walls) >= length &&
            clearSight(scene, game.camera!, eyes, position, skip)
          );
        },
        (view) => clutter(around, view, head, screen),
      );
      frameSpeaker(shown, head, facing, shot, screen);
    }
    frameSpeaker(framing, head, facing, shot, screen);
    talking = true;
  });
  game.events.on('dialogue:ended', () => (talking = false));

  /** Chi o che cosa il personaggio ha davanti: lo guarda. */
  const spoken = new Vector3();
  const gaze = new Vector3();
  let person: Id | null = null;
  let station: Vec3 | null = null;
  game.events.on('dialogue:framing', ({ head }) => spoken.set(...head));
  game.events.on('interaction:focus', ({ interactableId, npcId }) => {
    person = npcId;
    station = area?.interactables.find((item) => item.id === interactableId)?.position ?? null;
  });
  const lookAt = (): Vector3 | null => {
    if (talking) return spoken;
    if (person) {
      const at = game.locate({ kind: 'npc', id: person });
      return at ? gaze.set(at[0], at[1] + HEAD, at[2]) : null;
    }
    // Sotto i piedi non si guarda.
    if (!station || Math.hypot(station[0] - point.x, station[2] - point.z) < 0.6) return null;
    return gaze.set(station[0], ground + 0.95, station[2]);
  };

  /** Il gesto chiesto, subito o, se il corpo non c'è ancora, con la mano già arrivata. */
  let acted = false;
  let chose = false;
  /** Da che parte girarsi per il gesto chiesto, stando fermi. */
  let turnTo: number | null = null;
  game.events.on('player:act', (request) => {
    acted = true;
    if (request.at) {
      const dx = request.at[0] - feet[0];
      const dz = request.at[2] - feet[2];
      if (Math.hypot(dx, dz) > 0.1) turnTo = Math.atan2(dx, dz);
    }
    if (avatar && area) avatar.act(request);
    else request.contact?.();
  });
  game.events.on('player:rest', () => avatar?.rest());
  // Riuscita o no, il corpo lo dice: subito se si gioca a piedi, altrimenti appena la finestra si chiude.
  let mood: 'cheer' | 'surprised' | null = null;
  const react = () => {
    if (mood && game.mode === 'world') {
      avatar?.act({ act: mood });
      mood = null;
    }
  };
  game.events.on('minigame:finished', ({ won }) => {
    mood = won ? 'cheer' : 'surprised';
    react();
  });
  game.events.on('activity:completed', () => {
    mood = 'cheer';
    react();
  });
  game.events.on('experience:closed', react);
  game.events.on('player:hold', ({ item }) => avatar?.hold(item as Object3D | null));
  // Ogni «Usa» si vede: se nessuno chiede un gesto suo, la mano va avanti; a chi si incontra si fa un cenno.
  let greet = false;
  game.events.on('interaction:chosen', ({ target }) => {
    if (target.kind === 'travel') return;
    chose = true;
    greet = target.kind === 'talk';
  });

  /** Un piede ha toccato terra: il passo si sente in quel momento, col suono di ciò che si calpesta. */
  let pace = 0;
  let sinceStep = 1;
  let surface: ((x: number, z: number) => Floor) | undefined;
  const footfall = (at: Vector3, gait?: Footfall['gait']) => {
    if (sinceStep < 0.15) return;
    sinceStep = 0;
    game.events.emit('sound', { cue: 'footstep' });
    game.events.emit('foot:down', {
      who: 'player',
      at: [at.x, at.y, at.z],
      floor: surface?.(at.x, at.z) ?? 'concrete',
      gait: gait ?? (crouched ? 'crouch' : pace > 3.2 ? 'run' : 'walk'),
    });
  };
  const lens = (fov: number) => {
    if (camera.fov === fov) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  };

  /** Quota dei piedi sopra il pavimento dell'area. */
  const body: Vertical = { y: 0, vy: 0, grounded: true };
  const stance: Stance = { crouch: 0, air: 0, dip: 0, takeoff: 0, height: 0 };
  let ground = 0;
  let floor = 0;
  let eye = 0;
  let crouched = false;
  let wanted = 0;
  let shapes = new Map<Collider, Profile>();

  const hangs = (profile: Profile) => profile.under >= LOW && profile.under < TALL;
  const passable = (collider: Collider) => {
    const shape = shapes.get(collider);
    if (!shape) return false;
    return (shape.top !== null && shape.top <= body.y + STEP) || (crouched && hangs(shape));
  };
  /** Il ripiano più alto sotto i piedi, fra quelli che si possono già calpestare. */
  const support = () => {
    let height = 0;
    for (const [collider, { top }] of shapes)
      if (top !== null && top <= body.y + STEP && inside(collider, point.x, point.z, PLAYER_RADIUS - 0.05))
        height = Math.max(height, top);
    return height;
  };
  /** Ci si rialza solo se sopra la testa c'è spazio. */
  const headroom = () => {
    for (const [collider, shape] of shapes)
      if (hangs(shape) && inside(collider, point.x, point.z, PLAYER_RADIUS)) return false;
    return true;
  };
  const stand = () => {
    if (crouched && headroom()) crouched = false;
    return !crouched;
  };

  /** Appena posati in un punto: al primo fotogramma utile si controlla di non essere addosso a qualcuno. */
  let arriving = false;
  const free = (x: number, z: number) => {
    const trial = { x, z };
    resolve(trial, solid!, PLAYER_RADIUS, passable);
    return Math.hypot(trial.x - x, trial.z - z) < 0.01;
  };
  const makeRoom = () => {
    arriving = false;
    const people: Vec3[] = [];
    for (const id of game.content.npcs.keys()) {
      const at = game.locate({ kind: 'npc', id });
      if (at) people.push(at);
    }
    if (!aside(point, heading, people, free)) return;
    feet[0] = focus.x = point.x;
    feet[2] = focus.z = point.z;
    avatar?.root.position.set(...feet);
    savePose();
    follow(0);
  };

  const standUp = () => {
    if (!stood || rising > 0) return;
    // Con il movimento per alzarsi si resta sul sedile finché non è finito; poi si torna dov'era in piedi.
    rising = game.reducedMotion ? 0 : (avatar?.riseSeconds ?? 0);
    if (rising === 0) leaveSeat();
  };
  const leaveSeat = () => {
    if (!stood) return;
    point.x = stood.x;
    point.z = stood.z;
    stood = null;
    rising = 0;
  };
  game.events.on('player:stand', standUp);
  /** La spinta di un colpo: la camera trema un attimo e torna ferma. */
  const jolt = { strength: 0, age: 0, x: 0, z: 1 };
  game.events.on('camera:impulse', ({ strength, from }) => {
    if (game.reducedMotion) return;
    const dx = from ? camera.position.x - from[0] : 0;
    const dz = from ? camera.position.z - from[2] : 1;
    const length = Math.hypot(dx, dz) || 1;
    Object.assign(jolt, { strength: Math.min(1, strength), age: 0, x: dx / length, z: dz / length });
  });
  game.events.on('player:sit', ({ position, heading: facing, view }) => {
    if (!area) return;
    stood ??= { x: point.x, z: point.z };
    rising = 0;
    point.x = position[0];
    point.z = position[2];
    heading = facing;
    yaw = view;
    pitch = PITCH.start;
    // La visuale scelta per la seduta non va riportata alle spalle.
    returning = false;
    turning = 0;
    route = null;
    velocity.x = velocity.z = blend = 0;
    body.y = body.vy = 0;
    body.grounded = true;
    crouched = false;
  });

  game.events.on('player:place', ({ position, heading: facing }) => {
    if (!area) return;
    stood = null;
    rising = 0;
    point.x = focus.x = position[0];
    point.z = focus.z = position[2];
    heading = yaw = facing;
    pitch = PITCH.start;
    returning = false;
    turning = astray = 0;
    route = null;
    velocity.x = velocity.z = blend = 0;
    body.y = body.vy = 0;
    body.grounded = true;
    crouched = false;
    setOverview(false);
    savePose();
    follow(0);
    arriving = true;
  });
  let posture: Posture = 'stand';
  const tellPosture = () => {
    const now: Posture = stood ? 'sit' : crouched ? 'crouch' : 'stand';
    if (now === posture) return;
    posture = now;
    game.events.emit('player:posture', { posture });
  };

  // Con una finestra davanti, anche la mappa grande, non si cammina.
  const active = () =>
    game.mode === 'world' && !document.querySelector('dialog[open], [role="dialog"]:not([hidden])');
  const release = () => {
    held.clear();
    drag = null;
    fingers.clear();
    touch.release();
  };

  const setOverview = (open: boolean) => {
    if (!area || open === overview.open) return;
    if (overview.toggle() !== open) return;
    release();
    game.events.emit('overview:changed', { open });
  };
  game.events.on('overview:toggle', () => {
    if (active()) setOverview(!overview.open);
  });

  /** I varchi si aprono quando le loro condizioni valgono: si controlla entrando e dopo ogni esperienza. */
  const updateGates = () => {
    if (!area) return;
    const closed = (area.gates ?? []).filter((gate) => !game.meets(gate.requires));
    solid = { bounds: area.bounds, colliders: [...area.colliders, ...closed.map((gate) => gate.collider)] };
    for (const gate of area.gates ?? [])
      navigator?.setObstacle(gate.id, closed.includes(gate) ? gate.collider : null);
  };
  game.events.on('experience:closed', updateGates);

  const savePose = () => {
    sinceSave = 0;
    if (!area) return;
    const at = stood ?? point;
    const saved = game.save.state.location;
    if (
      saved?.areaId === area.id &&
      Math.hypot(saved.position[0] - at.x, saved.position[2] - at.z) < 0.05 &&
      Math.abs(angleDiff(saved.heading, heading)) < 0.05
    )
      return;
    const areaId = area.id;
    game.save.update((draft) => {
      // Si salva il punto a terra: chi era su una panchina riparte accanto.
      draft.location = { areaId, position: [at.x, ground, at.z], heading };
    });
  };

  /** Salto e accovacciata: un colpo per pressione, solo mentre si cammina. */
  const moving = () => area !== null && active() && !talking && !overview.open;
  const act = (code: string) => {
    if (!moving()) return;
    route = null;
    if (stood) return standUp();
    if (code === 'KeyC') {
      if (crouched) stand();
      else crouched = true;
    } else if (stand()) wanted = BUFFER;
  };
  const touch = createTouch(game, act);
  const gesture = (event: KeyboardEvent) => {
    if (!moving() || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    // Su un pulsante la barra spaziatrice resta del pulsante.
    if (
      target instanceof HTMLElement &&
      target.closest('button, a, input, select, textarea, [contenteditable]')
    )
      return;
    event.preventDefault();
    if (!event.repeat) act(event.code);
  };

  addEventListener('keydown', (event) => {
    if (event.code === 'Space' || event.code === 'KeyC') return gesture(event);
    const action = KEYS[event.code];
    if (event.ctrlKey || event.metaKey || event.altKey) return release();
    // Durante un caricamento il tasto si ricorda: chi lo tiene premuto riparte appena l'area è pronta.
    if (!action || document.querySelector('dialog[open]')) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest('input, select, textarea, [contenteditable]')) return;
    held.add(event.code);
    if (event.code.startsWith('Arrow')) event.preventDefault();
  });
  addEventListener('keyup', (event) => held.delete(event.code));
  const leave = () => {
    release();
    if (game.mode === 'world') savePose();
  };
  addEventListener('blur', leave);
  addEventListener('pagehide', leave);
  document.addEventListener('visibilitychange', () => document.hidden && leave());

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointerdown', (event) => {
    if ((event.button !== 0 && event.button !== 2) || !active()) return;
    if (event.pointerType === 'touch') {
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      canvas.setPointerCapture(event.pointerId);
      if (fingers.size > 1) {
        gap = spread();
        press = drag = null;
        return;
      }
    }
    drag = event.pointerId;
    press = event.button === 0 ? { x: event.offsetX, y: event.offsetY } : null;
    canvas.setPointerCapture(event.pointerId);
  });
  /** La rotella, o due dita che si stringono o si allargano. */
  const closer = (factor: number) => {
    if (overview.open) return overview.zoom(factor);
    zoom = Math.min(ZOOM.max, Math.max(ZOOM.min, zoom * factor));
  };
  canvas.addEventListener('pointermove', (event) => {
    const finger = fingers.get(event.pointerId);
    let { movementX, movementY } = event;
    if (finger) {
      // Col dito lo spostamento si misura qui: non tutti i browser lo danno.
      movementX = event.clientX - finger.x;
      movementY = event.clientY - finger.y;
      finger.x = event.clientX;
      finger.y = event.clientY;
      if (fingers.size > 1 && active()) {
        const now = spread();
        if (gap && now) closer(gap / now);
        gap = now;
        return;
      }
    }
    if (drag !== event.pointerId || !active()) return;
    if (event.buttons === 0) return void (drag = null);
    // Un dito che tocca si muove sempre un poco: gli serve più margine di un clic.
    const slack = finger ? 12 : 5;
    if (press && Math.hypot(event.offsetX - press.x, event.offsetY - press.y) >= slack) press = null;
    if (overview.open) {
      if (!press) overview.pan(movementX, movementY, canvas.clientHeight);
      return;
    }
    // A mano comanda chi guarda: la visuale porta con sé anche la direzione dei tasti.
    yaw -= movementX * 0.005;
    basis -= movementX * 0.005;
    returning = false;
    pitch = Math.min(PITCH.max, Math.max(PITCH.min, pitch + movementY * 0.004));
    sinceDrag = 0;
  });
  const endDrag = () => (drag = null);
  canvas.addEventListener('pointerup', (event) => {
    fingers.delete(event.pointerId);
    const at = press;
    press = null;
    endDrag();
    if (!at || !overview.open || !navigator || !active()) return;
    const target = overview.pick(at.x, at.y, canvas.clientWidth, canvas.clientHeight);
    if (!target) return;
    const { points } = navigator.findPath(point, target);
    route = points.length ? { points, index: 0 } : null;
    if (route) game.events.emit('sound', { cue: 'ui-select' });
  });
  canvas.addEventListener('pointercancel', (event) => {
    fingers.delete(event.pointerId);
    endDrag();
  });
  canvas.addEventListener(
    'wheel',
    (event) => {
      if (!active()) return;
      event.preventDefault();
      // deltaMode 1: righe invece di pixel.
      const pixels = event.deltaY * (event.deltaMode === 1 ? 33 : 1);
      closer(Math.exp(pixels * 0.001));
    },
    { passive: false },
  );

  game.provideAnchor('player', () => (area ? feet : null));

  const follow = (delta: number) => {
    if (!area || !avatar || !sight) return;
    const instant = game.reducedMotion || delta === 0;
    const t = instant ? 1 : damp(14, delta);
    focus.x += (point.x - focus.x) * t;
    focus.z += (point.z - focus.z) * t;

    const indoors = area.rooms !== undefined;
    const dx = -Math.sin(yaw);
    const dz = -Math.cos(yaw);
    away += (zoom - away) * (instant ? 1 : damp(12, delta));
    const free = away * Math.cos(pitch);
    armLength(arm, focus.x, focus.z, yaw, free, sight, indoors);
    // Ci si avvicina svelti ma senza scatti (mai dentro un muro), ci si allontana con calma.
    reach = instant ? arm.soft : approach(reach, arm, delta);
    let wantedLift = away * Math.sin(pitch);
    if (reach < free)
      wantedLift = Math.max(wantedLift, Math.sqrt(Math.max(0, Math.min(away, NEAR) ** 2 - reach ** 2)));
    if (indoors) wantedLift = Math.min(wantedLift, CEILING - HEAD);
    lift += (wantedLift - lift) * (instant ? 1 : damp(8, delta));

    // Lo sguardo segue salto e accovacciata con morbidezza; con «riduci movimento» non sobbalza col salto.
    const level = (game.reducedMotion ? ground + floor : feet[1]) + HEAD - (crouched ? DUCK : 0);
    eye += (level - eye) * (delta === 0 ? 1 : damp(10, delta));
    const y = eye;
    // Con le spalle al muro si guarda da sopra una spalla; dall'alto no.
    closeUp(nearby, reach + (free - reach) * overview.amount, free, lift);
    // La destra dello schermo è (-cos, sin).
    const rightX = -Math.cos(yaw);
    const rightZ = Math.sin(yaw);
    let side = 0;
    if (nearby.side > 0) {
      // Lo spazio si misura da dove sta la camera, non dal giocatore: in un angolo i muri si stringono.
      const behindX = focus.x + dx * reach;
      const behindZ = focus.z + dz * reach;
      const right = clearance(behindX, behindZ, rightX, rightZ, sight, indoors);
      const left = clearance(behindX, behindZ, -rightX, -rightZ, sight, indoors);
      // Si cambia spalla solo se da questa manca il posto e dall'altra ce n'è di più.
      const [here, there] = shoulder > 0 ? [right, left] : [left, right];
      if (here < ROOMY && there > here) shoulder = -shoulder;
      sway += (shoulder - sway) * (instant ? 1 : damp(4, delta));
      side = sway * Math.min(nearby.side, (sway > 0 ? right : left) - SHY);
    }
    const sideX = rightX * side;
    const sideZ = rightZ * side;
    const backX = dx * reach + sideX;
    const backZ = dz * reach + sideZ;
    const kept = insideWalls(focus.x, focus.z, focus.x + backX, focus.z + backZ, walls);
    camera.position.set(focus.x + backX * kept, y + nearby.lift, focus.z + backZ * kept);
    if (jolt.strength > 0.002) {
      jolt.age += delta;
      jolt.strength *= Math.exp(-9 * delta);
      const push = Math.cos(jolt.age * 38) * jolt.strength * 0.07;
      camera.position.x += jolt.x * push;
      camera.position.y += push * 0.5;
      camera.position.z += jolt.z * push;
    }
    // Guardare un poco sopra la testa lascia il giocatore in basso e mostra cosa c'è davanti.
    const ahead = y + Math.min(0.2, reach * 0.05) - nearby.drop;
    const onX = focus.x + sideX - dx * nearby.push;
    const onZ = focus.z + sideZ - dz * nearby.push;
    // Vicino a una postazione lo sguardo si sposta un poco verso di lei.
    if (game.reducedMotion || stood) seen.weight = 0;
    else glance(seen, area.interactables, feet, yaw, isOpen);
    lean += (seen.weight - lean) * (delta === 0 ? 1 : damp(3, delta));
    const lookX = onX + (seen.target[0] - onX) * lean;
    const lookY = ahead + (seen.target[1] - ahead) * lean;
    const lookZ = onZ + (seen.target[2] - onZ) * lean;
    camera.lookAt(lookX, lookY, lookZ);
    overview.apply(delta, instant);
    // Dall'alto e nei dialoghi nulla si dirada.
    seeThrough.value.set(feet[0], feet[1] + CHEST, feet[2], overview.open || talking ? 0 : CLEAR);

    const base = wide + nearby.widen * (1 - overview.amount);
    const wanted = talking && !overview.open ? 1 : 0;
    close += (wanted - close) * (instant ? 1 : damp(6, delta));
    if (close < 0.001) close = 0;
    if (close > 0) {
      const follow = instant ? 1 : damp(5, delta);
      for (const i of [0, 1, 2] as const) {
        shown.position[i] += (framing.position[i] - shown.position[i]) * follow;
        shown.target[i] += (framing.target[i] - shown.target[i]) * follow;
      }
      shown.fov += (framing.fov - shown.fov) * follow;
      const { position, target, fov } = shown;
      camera.position.set(
        camera.position.x + (position[0] - camera.position.x) * close,
        camera.position.y + (position[1] - camera.position.y) * close,
        camera.position.z + (position[2] - camera.position.z) * close,
      );
      camera.lookAt(
        lookX + (target[0] - lookX) * close,
        lookY + (target[1] - lookY) * close,
        lookZ + (target[2] - lookZ) * close,
      );
      lens(base + (fov - base) * close);
    } else lens(base);
    // Da vicino l'avatar coprirebbe chi parla.
    avatar.body.visible =
      close < 0.3 && (overview.amount > 0.2 || Math.hypot(reach, nearby.lift, side) > 0.6);
  };

  const system: GameSystem = {
    async areaEntered(instance, definition, arrival, models) {
      drag = null;
      const created = await createAvatar(game, models, footfall);
      sight = { bounds: definition.bounds, colliders: occluders(instance.scene, definition.colliders) };
      walls = definition.colliders.filter((collider) => collider.wall);
      area = definition;
      neighbours = definition.npcIds.map((id) => ({ kind: 'npc', id }));
      places.length = 0;
      avatar = created;
      navigator = definition.rooms ? createNavigator(definition) : null;
      route = null;
      stood = null;
      talking = false;
      shot = null;
      stage = instance.scene;
      surface = instance.floor?.bind(instance);
      person = station = null;
      chose = false;
      rising = 0;
      close = 0;
      roomId = null;
      pressed = '';
      returning = false;
      overview.enter(definition, instance.cutaway);
      thinScene(instance.scene, arrival.position[1]);
      updateGates();
      point.x = arrival.position[0];
      point.z = arrival.position[2];
      shapes = profiles(instance.scene, definition.colliders);
      body.y = body.vy = floor = wanted = 0;
      body.grounded = true;
      crouched = false;
      stance.crouch = stance.air = stance.dip = stance.takeoff = stance.height = 0;
      resolve(point, solid!, PLAYER_RADIUS, passable);
      feet[0] = focus.x = point.x;
      feet[1] = ground = arrival.position[1];
      feet[2] = focus.z = point.z;
      heading = yaw = arrival.heading;
      pitch = PITCH.start;
      velocity.x = velocity.z = blend = sinceSave = 0;
      avatar.root.position.set(...feet);
      avatar.root.rotation.y = heading;
      // Il nome serve a toglierlo dalle foto (Game.snapshot).
      avatar.root.name = 'player';
      instance.scene.add(avatar.root);
      follow(0);
      arriving = true;
    },

    areaLeaving() {
      drag = null;
      seeThrough.value.w = 0;
      if (overview.open) game.events.emit('overview:changed', { open: false });
      overview.leave();
      navigator = null;
      route = null;
      avatar?.dispose();
      avatar = null;
      area = null;
    },

    update(delta) {
      if (!area || !avatar || !solid) return;
      const enabled = active();
      if (!enabled) release();
      else if (arriving) makeRoom();

      let forward = 0;
      let side = 0;
      let run = false;
      for (const code of held) {
        const action = KEYS[code];
        if (action === 'up') forward = 1;
        else if (action === 'down') forward -= 1;
        else if (action === 'right') side = 1;
        else if (action === 'left') side -= 1;
        else run = true;
      }
      // La levetta, se è toccata, vale al posto dei tasti: quanto la si spinge, tanto si va.
      touch.update(enabled && !talking && !overview.open, crouched);
      const amount = Math.hypot(touch.push.forward, touch.push.side);
      if (amount > 0) ({ forward, side } = touch.push);
      run ||= touch.run;
      // Si resta seduti finché non si sceglie di muoversi.
      if (forward !== 0 || side !== 0 || route) standUp();
      // Un tasto di movimento riprende la guida.
      if (forward !== 0 || side !== 0) {
        route = null;
        setOverview(false);
      }
      if (amount > 0) {
        // Un dito trema: l'avanti si rifà solo quando la direzione cambia davvero.
        const toward = Math.atan2(side, forward);
        if (pushed === null || Math.abs(angleDiff(toward, pushed)) > 0.35) {
          pushed = toward;
          basis = yaw;
        }
        pressed = '';
      } else {
        pushed = null;
        const keys = `${forward},${side}`;
        if (keys !== pressed) {
          pressed = keys;
          basis = yaw;
        }
      }
      // Avanti è dove guardava la camera; la destra dello schermo è (-cos, sin).
      let wx = Math.sin(basis) * forward - Math.cos(basis) * side;
      let wz = Math.cos(basis) * forward + Math.sin(basis) * side;
      const length = Math.hypot(wx, wz);
      const max = crouched ? SNEAK : run ? RUN : WALK;
      if (length > 0) {
        const pace = (max * (amount || 1)) / length;
        wx *= pace;
        wz *= pace;
      }
      // Per aria la spinta resta quella dello stacco, con poca correzione.
      const t = damp(!body.grounded ? 2 : length > 0 ? 9 : 14, delta);
      velocity.x += (wx - velocity.x) * t;
      velocity.z += (wz - velocity.z) * t;
      if (length === 0 && Math.hypot(velocity.x, velocity.z) < 0.05) velocity.x = velocity.z = 0;

      const fromX = point.x;
      const fromZ = point.z;
      if (route && enabled) {
        mover.x = point.x;
        mover.z = point.z;
        if (walk(mover, route, ROUTE * delta)) route = null;
        point.x = mover.x;
        point.z = mover.z;
      } else {
        point.x += velocity.x * delta;
        point.z += velocity.z * delta;
      }
      // Il posto a sedere sta dentro un mobile: lì le collisioni non valgono.
      if (!stood) {
        resolve(point, solid, PLAYER_RADIUS, passable);
        for (let i = 0; i < neighbours.length; i++) places[i] = game.locate(neighbours[i]!);
        // Spinti fuori da una persona non si deve finire in un muro.
        if (keepApart(point, places)) resolve(point, solid, PLAYER_RADIUS, passable);
      }
      const moved = stood ? 0 : Math.hypot(point.x - fromX, point.z - fromZ);
      const speed = delta > 0 ? moved / delta : 0;
      const moving = speed > 0.2;
      feet[0] = point.x;
      feet[2] = point.z;
      tellPosture();

      // Salto e caduta.
      if (route) stand();
      wanted = enabled ? Math.max(0, wanted - delta) : 0;
      if (wanted > 0 && jump(body)) {
        wanted = 0;
        stance.takeoff = 1;
      }
      floor = stood ? 0 : support();
      if (fall(body, floor, delta)) {
        stance.dip = 1;
        sinceStep = 1;
        footfall(gaze.set(point.x, ground + floor, point.z), 'land');
      }
      feet[1] = ground + body.y;
      stance.crouch += ((crouched ? 1 : 0) - stance.crouch) * damp(10, delta);
      stance.air += ((body.grounded ? 0 : 1) - stance.air) * damp(14, delta);
      stance.dip = Math.max(0, stance.dip - delta / 0.25);
      stance.takeoff = Math.max(0, stance.takeoff - delta / 0.25);
      stance.height = body.y - floor;

      if (route) heading += angleDiff(mover.heading, heading) * damp(12, delta);
      if (length > 0) heading += angleDiff(Math.atan2(wx, wz), heading) * damp(12, delta);
      if (length > 0 || route) turnTo = null;
      else if (turnTo !== null) heading += angleDiff(turnTo, heading) * damp(12, delta);
      blend += ((moving ? 1 : 0) - blend) * damp(10, delta);

      sinceDrag = drag === null ? sinceDrag + delta : 0;
      const room = roomAt(area.rooms, point.x, point.z);
      if (room && room.id !== roomId) {
        roomId = room.id;
        game.events.emit('room:entered', { areaId: area.id, roomId });
      }
      // Camera alle spalle dopo ogni svolta, anche a tasto lasciato, ma non subito dopo il mouse.
      if (length > 0 || route) returning = true;
      if (returning && sinceDrag > HAND && !game.reducedMotion) {
        [yaw, turning] = swing(yaw, turning, heading, BEHIND, delta);
        returning = length > 0 || route !== null || Math.abs(angleDiff(heading, yaw)) > 0.01;
      } else turning = 0;
      const behindIsFar = Math.abs(angleDiff(heading, yaw)) > CUT.beyond;
      astray = game.reducedMotion && returning && sinceDrag > HAND && behindIsFar ? astray + delta : 0;
      if (astray >= CUT.after) {
        yaw = heading;
        astray = 0;
      }

      sinceSave += delta;
      if (game.mode === 'world' && (moving ? sinceSave >= 2 : velocity.x === 0 && velocity.z === 0))
        savePose();

      avatar.root.position.set(...feet);
      avatar.root.rotation.y = heading;
      pace = speed;
      sinceStep += delta;
      // Dopo tutti gli ascolti: se nessuno ha chiesto un gesto per la scelta appena fatta, lo fa il corpo.
      if (chose) {
        chose = false;
        if (!acted) avatar.act({ act: greet ? 'wave' : 'reach' });
      }
      acted = false;
      avatar.look(lookAt());
      if (rising > 0 && (rising -= delta) <= 0) leaveSeat();
      avatar.animate(delta, blend, speed, game.reducedMotion, stood !== null && rising <= 0, stance);
      follow(delta);
    },
  };
  return system;
};

export default createPlayer;
