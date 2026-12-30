// Guscio di una stanza, dai suoi dati: pavimento, pareti con varchi, finestre, soffitto e bordo per la vista dall'alto.

import { PlaneGeometry, type Mesh, type Object3D } from 'three';
import { CUT_HEIGHT, DOOR_HEIGHT, type PlacedRoom, type RoomSide } from '../../contracts';
import { wallSpans } from '../../content/join-rooms';
import type { SurfaceKind } from '../../rendering/surfaces';
import { Batch, type Materials, type Triple } from './kit';

export const HEIGHT = 5.05;
/** Le facce dei muri stanno poco oltre i confini: gli arredi appoggiati non le toccano. */
const REVEAL = 0.1;
/** Metà dello spazio che resta fra le facce di due stanze vicine. */
const HALF_GAP = 0.1;

const PI = Math.PI;
const SIDES = ['north', 'south', 'east', 'west'] as const;

/** Una parete vista dall'interno: `u` scorre lungo la parete, `depth` la stacca dal muro. */
interface WallFrame {
  length: number;
  ry: number;
  at(u: number, y: number, depth: number): Triple;
  /** Verso di `u` rispetto all'asse della stanza. */
  sign: 1 | -1;
}
export type Walls = Record<RoomSide, WallFrame>;

export function wallsOf(room: PlacedRoom): Walls {
  const x = (room.max[0] - room.min[0]) / 2 + REVEAL;
  const z = (room.max[1] - room.min[1]) / 2 + REVEAL;
  return {
    north: { length: x * 2, ry: 0, at: (u, y, d) => [u, y, -z + d], sign: 1 },
    south: { length: x * 2, ry: PI, at: (u, y, d) => [-u, y, z - d], sign: -1 },
    west: { length: z * 2, ry: PI / 2, at: (u, y, d) => [-x + d, y, -u], sign: -1 },
    east: { length: z * 2, ry: -PI / 2, at: (u, y, d) => [x - d, y, u], sign: 1 },
  };
}

/** Rettangolo appeso a una parete: a una faccia, quindi da fuori non copre mai la vista. */
export function onWall(
  batch: Batch,
  { ry, at }: WallFrame,
  u: number,
  y: number,
  width: number,
  height: number,
  tint: string,
  depth: number,
  roll = 0,
  kind?: SurfaceKind,
): void {
  batch.add(new PlaneGeometry(width, height).rotateZ(roll), tint, at(u, y, depth), [0, ry, 0], kind);
}

export interface ShellStyle {
  floor: { tint: string; kind: SurfaceKind };
  /** Zoccolatura fino a 1,3 m. */
  base: { tint: string; kind: SurfaceKind };
  wall: string;
  /** Filetto luminoso sopra la zoccolatura. */
  line: string;
  ceiling: string;
  /** Finestre: posizione lungo ogni parete, dal centro. */
  windows?: Partial<Record<RoomSide, readonly number[]>>;
}

function windowAt(shell: Batch, glow: Batch, wall: WallFrame, u: number): void {
  onWall(shell, wall, u, 3.75, 2.5, 1.45, '#323a4c', 0.04);
  onWall(glow, wall, u, 3.45, 2.3, 0.65, '#d6ebf2', 0.06);
  onWall(glow, wall, u, 4.1, 2.3, 0.65, '#a4d0ee', 0.06);
  for (const offset of [-0.57, 0, 0.57]) onWall(shell, wall, u + offset, 3.775, 0.06, 1.31, '#323a4c', 0.08);
  // Sagome di tetti lontani.
  [0.34, 0.2, 0.42, 0.14, 0.28].forEach((h, i) =>
    onWall(glow, wall, u - 0.92 + i * 0.46, 3.125 + h / 2, 0.46, h, i % 2 ? '#93b0c4' : '#a5bfce', 0.07),
  );
  onWall(shell, wall, u, 2.99, 2.6, 0.08, '#d8cbb4', 0.08);
}

/** Stipiti, architrave e soglia di un varco. Lo disegna una sola delle due stanze. */
function frame(shell: Batch, glow: Batch, wall: WallFrame, u: number, width: number): void {
  const steel = '#333a48';
  const depth = -HALF_GAP;
  const thick = HALF_GAP * 2 + 0.2;
  const turned = Math.abs(Math.sin(wall.ry)) > 0.5;
  const box = (w: number, h: number, d: number, tint: string, du: number, y: number) =>
    shell.box(turned ? [d, h, w] : [w, h, d], tint, wall.at(u + du, y, depth));
  for (const side of [-1, 1]) {
    box(0.14, DOOR_HEIGHT, thick, steel, side * (width / 2 + 0.03), DOOR_HEIGHT / 2);
    for (const face of [0.105, -HALF_GAP * 2 - 0.105])
      glow.box(turned ? [0.01, DOOR_HEIGHT - 0.3, 0.03] : [0.03, DOOR_HEIGHT - 0.3, 0.01], '#2fb8cc', [
        ...wall.at(u + side * (width / 2 + 0.03), DOOR_HEIGHT / 2, face),
      ]);
  }
  box(width + 0.2, 0.16, thick, steel, 0, DOOR_HEIGHT + 0.08);
  box(width, 0.02, thick, '#7b8494', 0, 0);
}

export interface Shell {
  objects: Object3D[];
  /** Bordo superiore dei muri tagliati: si mostra solo dall'alto. */
  rim: Mesh;
}

export function buildShell(room: PlacedRoom, style: ShellStyle, materials: Materials): Shell {
  const walls = wallsOf(room);
  const width = walls.north.length;
  const depth = walls.east.length;
  const center = [(room.min[0] + room.max[0]) / 2, (room.min[1] + room.max[1]) / 2] as const;
  const ground = new Batch();
  const shell = new Batch();
  const glow = new Batch();
  const rim = new Batch();

  ground.plane(width, depth, style.floor.tint, [0, 0, 0], [-PI / 2, 0, 0], style.floor.kind);
  shell.plane(width, depth, style.ceiling, [0, HEIGHT, 0], [PI / 2, 0, 0], 'plaster');

  for (const side of SIDES) {
    const wall = walls[side];
    const middle = center[side === 'north' || side === 'south' ? 0 : 1];
    const doors = room.openings
      .filter((opening) => opening.side === side)
      .map(({ at, width: size }) => ({ u: (at - middle) * wall.sign, size }));
    for (const [start, end] of wallSpans(room, side)) {
      const from = Math.max(start - middle, -wall.length / 2);
      const to = Math.min(end - middle, wall.length / 2);
      const u = ((from + to) / 2) * wall.sign;
      const length = to - from;
      // Fasce una sull'altra: zoccolo, zoccolatura, filetto, intonaco.
      onWall(shell, wall, u, 0.09, length, 0.18, '#2b303c', 0);
      onWall(shell, wall, u, 0.74, length, 1.12, style.base.tint, 0, 0, style.base.kind);
      onWall(glow, wall, u, 1.325, length, 0.05, style.line, 0);
      onWall(shell, wall, u, (1.35 + HEIGHT) / 2, length, HEIGHT - 1.35, style.wall, 0, 0, 'plaster');
      const turned = side === 'east' || side === 'west';
      const cap = [length + HALF_GAP * 2, HALF_GAP * 2] as const;
      rim.plane(
        turned ? cap[1] : cap[0],
        turned ? cap[0] : cap[1],
        '#e9e3d6',
        wall.at(u, CUT_HEIGHT - 0.01, -HALF_GAP),
        [-PI / 2, 0, 0],
      );
    }
    for (const { u, size } of doors) {
      onWall(
        shell,
        wall,
        u,
        (DOOR_HEIGHT + HEIGHT) / 2,
        size,
        HEIGHT - DOOR_HEIGHT,
        style.wall,
        0,
        0,
        'plaster',
      );
      if (side === 'north' || side === 'west') frame(shell, glow, wall, u, size);
    }
    // Pilastri in acciaio, lontano dai varchi.
    const bays = Math.round(wall.length / 4);
    for (let i = 0; i <= bays; i++) {
      const u = -wall.length / 2 + 0.12 + ((wall.length - 0.24) * i) / bays;
      if (doors.every((door) => Math.abs(door.u - u) > door.size / 2 + 0.25))
        onWall(shell, wall, u, HEIGHT / 2, 0.24, HEIGHT, '#3a4254', 0.02);
    }
    for (const at of style.windows?.[side] ?? []) windowAt(shell, glow, wall, at * wall.sign);
  }

  const edge = rim.mesh(materials.matte);
  edge.visible = false;
  return {
    objects: [
      ground.mesh(materials.matte, 'receive'),
      shell.mesh(materials.matte, 'receive'),
      glow.mesh(materials.glow),
      edge,
    ],
    rim: edge,
  };
}
