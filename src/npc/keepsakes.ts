// Ciò che resta nel mondo dopo un favore o una scoperta: il porta-niente di Miro, il lampione di Amal, i
// turni di Lina sul tavolino, l'armadio che lampeggia a parole e il robottino che per un minuto segue.

import {
  CircleGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  type Material,
  type Object3D,
} from 'three';
import robotics, { CHARGERS } from '../content/rooms/garage-robotics';
import network, { SIGNAL } from '../content/rooms/garage-network';
import lounge, { COFFEE_TABLE } from '../content/rooms/garage-break';
import { createKit, type Kit } from '../explorer/kit';
import { canvasTexture } from '../world/garage/kit';
import type { GameContext, Id, Vec3 } from '../contracts';
import { FOLLOW_SECONDS, blinking, createTrail, type Trail } from './logic/keepsakes';

interface Piece {
  x: number;
  z: number;
  /** Quando esiste: finché è falso non si costruisce. */
  there(): boolean;
  make(): { object: Group; animate?(time: number): void };
  built?: { object: Group; animate?(time: number): void };
}

/** Testo su un cartello: righe centrate, la prima più grande. */
function card(
  width: number,
  height: number,
  lines: readonly string[],
  paper = '#f3e7c9',
  ink = '#241a10',
): Mesh {
  // Senza pagina non si scrive: resta il cartoncino.
  if (typeof document === 'undefined')
    return new Mesh(new PlaneGeometry(width, height), new MeshStandardMaterial({ side: DoubleSide }));
  const texture = canvasTexture(512, Math.round((512 * height) / width), (c) => {
    const { width: w, height: h } = c.canvas;
    c.fillStyle = paper;
    c.fillRect(0, 0, w, h);
    c.fillStyle = ink;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const row = h / (lines.length + 0.4);
    lines.forEach((line, i) => {
      c.font = `${i ? 600 : 800} ${Math.round(row * (i ? 0.6 : 0.68))}px system-ui, sans-serif`;
      c.fillText(line, w / 2, row * (i + 0.7), w * 0.94);
    });
  });
  return new Mesh(
    new PlaneGeometry(width, height),
    new MeshStandardMaterial({ map: texture, roughness: 0.8, side: DoubleSide }),
  );
}

const build = (draw: (kit: Kit) => void): Group => {
  const kit = createKit(1, 'high');
  draw(kit);
  return kit.build('keepsake');
};

/** Il porta-niente: un'asta con il braccio e il berretto di riserva appeso al gancio. */
function holder(): Group {
  return build((kit) => {
    kit.cylinder(0.22, 0.06, 0x3a2a1c, [0, 0.03, 0], 'matte', 24);
    kit.cylinder(0.025, 1.2, 0xc9ced4, [0, 0.66, 0], 'metal', 12);
    kit.tube(
      [
        [0, 1.24, 0],
        [0.28, 1.3, 0],
        [0.34, 1.2, 0],
        [0.3, 1.14, 0],
      ],
      0.014,
      0xc9ced4,
      'metal',
    );
    // Il berretto rosso con l'elichetta.
    kit.lathe(
      [
        [0.13, 0],
        [0.125, 0.05],
        [0.08, 0.11],
        [0, 0.13],
      ],
      0xc8412f,
      [0.31, 1.0, 0],
      'matte',
      20,
    );
    kit.cylinder(0.008, 0.06, 0x241a10, [0.31, 1.15, 0], 'matte', 8);
    kit.box([0.14, 0.006, 0.026], 0xffb21e, [0.31, 1.18, 0], 'gloss', 0);
  });
}

/** Il prototipo di Amal: base larga e pesante, pannello inclinato, la luce in cima. */
function lamp(): Group {
  const group = build((kit) => {
    kit.cylinder(0.34, 0.12, 0x5b6270, [0, 0.06, 0], 'brushed', 28);
    kit.cylinder(0.04, 1.35, 0x2b303c, [0, 0.79, 0], 'gloss', 14);
    kit.box([0.36, 0.08, 0.2], 0x2b303c, [0, 1.48, 0.04], 'gloss', 0.03);
    kit.box([0.3, 0.012, 0.15], 0xfff2c4, [0, 1.435, 0.04], 'glow', 0);
  });
  const panel = build((kit) => {
    kit.box([0.56, 0.025, 0.38], 0xc9ced4, [0, 0, 0], 'metal', 0.006);
    kit.box([0.52, 0.006, 0.34], 0x17406b, [0, 0.016, 0], 'gloss', 0);
    for (const x of [-0.13, 0, 0.13]) kit.box([0.006, 0.004, 0.34], 0x6fa9c9, [x, 0.021, 0], 'matte', 0);
  });
  panel.position.set(0, 1.6, -0.02);
  panel.rotation.x = 0.5;
  group.add(panel);
  return group;
}

/** Il robottino di scorta, gemello di quelli in carica. */
function rover(): Group {
  return build((kit) => {
    kit.box([0.36, 0.28, 0.44], 0x979ea5, [0, 0.28, 0], 'gloss', 0.06);
    kit.box([0.32, 0.04, 0.36], 0xfa9f0b, [0, 0.44, -0.02], 'gloss', 0.018);
    kit.box([0.26, 0.15, 0.04], 0x23262b, [0, 0.31, 0.215], 'gloss', 0.018);
    for (const x of [-0.06, 0.06]) kit.box([0.036, 0.055, 0.004], 0x38d0ff, [x, 0.33, 0.238], 'glow', 0);
    for (const side of [-1, 1])
      for (const z of [-0.15, 0, 0.15])
        kit.add(
          new CircleGeometry(0.075, 18).rotateY((side * Math.PI) / 2),
          0x2b2f34,
          [side * 0.215, 0.085, z],
          'rubber',
        );
    kit.box([0.3, 0.07, 0.4], 0x23262b, [0, 0.12, 0], 'matte', 0.018);
    kit.cylinder(0.005, 0.22, 0x23262b, [0.11, 0.57, -0.16], 'matte', 6);
    kit.cylinder(0.016, 0.02, 0xfa9f0b, [0.11, 0.69, -0.16], 'glow', 10);
  });
}

const dispose = (root: Object3D) =>
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    for (const material of [node.material].flat() as (Material & MeshStandardMaterial)[]) {
      material.map?.dispose();
      material.roughnessMap?.dispose();
      material.dispose();
    }
  });

export function createKeepsakes(game: GameContext) {
  let pieces: Piece[] = [];
  let sees: (x: number, z: number) => boolean = () => true;
  let follower: { scene: Object3D; trail: Trail; object?: Group } | null = null;
  let stage: Object3D | null = null;
  let waited = 0;
  let clock = 0;

  const completed = (activityId: Id) => () => game.save.state.activities[activityId]?.completed === true;
  const found = (discoveryId: Id) => Boolean(game.save.state.discoveries[discoveryId]);

  const dock: Vec3 = [robotics.center[0] + CHARGERS.x[1], 0, robotics.center[1] + CHARGERS.z - 0.95];

  function place(object: Group, x: number, y: number, z: number, turn = 0): Group {
    object.position.set(x, y, z);
    object.rotation.y = turn;
    return object;
  }

  function campus(): Piece[] {
    return [
      {
        x: 11.5,
        z: 8.9,
        there: completed('nothing-holder'),
        make: () => ({ object: place(holder(), 11.5, 0, 8.9, -0.5) }),
      },
      {
        x: 7.7,
        z: 9.2,
        there: completed('lamp-choice'),
        make: () => ({ object: place(lamp(), 7.7, 0, 9.2, 0.4) }),
      },
    ];
  }

  function turns(x: number, z: number): Group {
    const group = new Group();
    const sheet = card(0.34, 0.22, [
      game.text('break.turns.board'),
      game.text('break.turns.t10'),
      game.text('break.turns.t11'),
      game.text('break.turns.t12'),
    ]);
    sheet.position.set(0, 0.11, 0);
    // Inclinato come un segnaposto, rivolto verso chi arriva dal centro della stanza.
    sheet.rotation.set(-0.35, Math.PI, 0, 'YXZ');
    group.add(sheet);
    return place(group, x, 0.43, z);
  }

  /** La legenda sopra gli armadi e la luce che dice la parola. */
  function signal(x: number, z: number) {
    const group = new Group();
    // Scuro con la scritta lime, come gli altri schermi: chiaro si brucia sotto le luci della stanza.
    const legend = card(
      0.9,
      0.34,
      [
        game.text('network.legend.title'),
        game.text('network.legend.rule'),
        game.text('network.legend.letters'),
      ],
      '#11160c',
      '#b8ff3a',
    );
    // Staccata dagli armadi, davanti alle guide dei cavi.
    legend.position.set(0, 2.5, -0.5);
    legend.rotation.y = Math.PI;
    const light = new Mesh(new CircleGeometry(0.06, 20), new MeshBasicMaterial({ toneMapped: false }));
    light.name = 'signal-light';
    light.position.set(0, 2.22, 0);
    light.rotation.y = Math.PI;
    group.add(legend, light);
    return {
      object: place(group, x, 0, z),
      // Con il movimento ridotto lampeggia a metà velocità: è il messaggio, quindi non si spegne.
      animate: (time: number) => {
        light.material.color.set(blinking(game.reducedMotion ? time / 2 : time) ? '#8fff3a' : '#1c2a12');
      },
    };
  }

  function garage(): Piece[] {
    const board = [
      lounge.center[0] + COFFEE_TABLE.x - 0.12,
      lounge.center[1] + COFFEE_TABLE.z + 0.06,
    ] as const;
    const panel = [network.center[0] + SIGNAL[0], network.center[1] + SIGNAL[1]] as const;
    return [
      {
        x: board[0],
        z: board[1],
        there: completed('break-turns'),
        make: () => ({ object: turns(...board) }),
      },
      { x: panel[0], z: panel[1], there: () => true, make: () => signal(...panel) },
    ];
  }

  function follow(): void {
    if (!follower) return;
    if (!follower.object) {
      follower.object = rover();
      follower.object.name = 'follower';
      follower.object.visible = false;
      follower.scene.add(follower.object);
    }
    follower.trail.start();
  }

  game.events.on('discovery:found', ({ discoveryId }) => {
    if (discoveryId === 'il-robottino-carico') follow();
  });

  return {
    entered(areaId: Id, scene: Object3D, visible?: (x: number, z: number) => boolean): void {
      sees = visible ?? (() => true);
      pieces = areaId === 'campus' ? campus() : areaId === 'garage' ? garage() : [];
      // Parte fra le due piazzole, non sotto i piedi di chi lo ha svegliato.
      const berth: Vec3 = [dock[0] - 0.52, 0, dock[2] + 0.15];
      if (areaId === 'garage') follower = { scene, trail: createTrail(berth, FOLLOW_SECONDS) };
      stage = scene;
      waited = 0;
    },

    leaving(): void {
      for (const { built } of pieces) {
        if (!built) continue;
        built.object.removeFromParent();
        dispose(built.object);
      }
      if (follower?.object) {
        follower.object.removeFromParent();
        dispose(follower.object);
      }
      pieces = [];
      follower = null;
      stage = null;
    },

    update(delta: number, player: Vec3 | null): void {
      clock += delta;
      for (const piece of pieces) {
        const there = piece.there();
        if (there && !piece.built) {
          piece.built = piece.make();
          piece.built.object.name ||= 'keepsake';
          stage?.add(piece.built.object);
        }
        if (!piece.built) continue;
        piece.built.object.visible = there && sees(piece.x, piece.z);
        if (piece.built.object.visible) piece.built.animate?.(clock);
      }
      if (!follower || !player || game.mode !== 'world') return;
      // Chi lo ha già trovato lo richiama aspettando di nuovo accanto alla piazzola.
      const atDock = Math.hypot(player[0] - dock[0], player[2] - dock[2]) < 0.7;
      waited = atDock ? waited + delta : 0;
      if (waited >= 5 && !follower.trail.active && found('il-robottino-carico')) follow();
      const at = follower.trail.step(delta, player);
      if (!follower.object) return;
      follower.object.visible = at !== null && sees(at.x, at.z);
      if (at) {
        follower.object.position.set(at.x, 0, at.z);
        follower.object.rotation.y = at.heading;
      }
    },
  };
}
