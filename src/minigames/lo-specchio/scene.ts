// La lavagna delle idee: ardesia in una cornice di noce, calamite lucide (quadre gialle, tonde azzurre), lo
// specchio piantato a metà, la mensola coi gessi e il cancellino. A memoria, un telo scende sul disegno.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { isGiven, type Game } from './logic';

/** Il passo della quadrettatura, e il bordo di ardesia intorno. */
const P = 0.5;
const EDGE = 0.07;
const FRAME = 0.12;
const DPI = 220;

export interface Region {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** L'ardesia: aloni di cancellino, polvere, e la quadrettatura tirata a mano col gesso. */
const slate = (game: Game, width: number, height: number) =>
  painted(Math.round(width * DPI), Math.round(height * DPI), (c) => {
    const { cols, rows, kind } = game.level;
    const w = c.canvas.width;
    const h = c.canvas.height;
    c.fillStyle = '#24352e';
    c.fillRect(0, 0, w, h);
    // Le passate del cancellino.
    for (let i = 0; i < 34; i++) {
      c.save();
      c.translate(scatter(i) * w, scatter(i + 20) * h);
      c.rotate(scatter(i + 40) - 0.5);
      c.scale(3.2, 1);
      const r = 30 + scatter(i + 60) * 60;
      const smear = c.createRadialGradient(0, 0, 0, 0, 0, r);
      smear.addColorStop(0, 'rgba(225,235,225,0.055)');
      smear.addColorStop(1, 'rgba(225,235,225,0)');
      c.fillStyle = smear;
      c.fillRect(-r, -r, r * 2, r * 2);
      c.restore();
    }
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = i % 3 ? 'rgba(235,240,230,0.09)' : 'rgba(0,0,0,0.14)';
      c.fillRect(scatter(i + 7) * w, scatter(i + 91) * h, 1 + scatter(i) * 2, 1.5);
    }
    const x0 = (w - cols * P * DPI) / 2;
    const y0 = (h - rows * P * DPI) / 2;
    const chalk = (ax: number, ay: number, bx: number, by: number, alpha: number, seed: number) => {
      for (let pass = 0; pass < 3; pass++) {
        c.strokeStyle = `rgba(232,238,226,${alpha * (1 - pass * 0.28)})`;
        c.lineWidth = 2.6 - pass * 0.6;
        c.setLineDash([26 + scatter(seed + pass) * 40, 2 + scatter(seed + pass + 5) * 5]);
        const wob = (n: number) => (scatter(seed * 3 + pass + n) - 0.5) * 4;
        c.beginPath();
        c.moveTo(ax + wob(1), ay + wob(2));
        c.quadraticCurveTo((ax + bx) / 2 + wob(3) * 2, (ay + by) / 2 + wob(4) * 2, bx + wob(5), by + wob(6));
        c.stroke();
      }
    };
    for (let i = 0; i <= cols; i++) {
      const x = x0 + i * P * DPI;
      chalk(x, y0 - 8, x, h - y0 + 8, 0.34, i + 3);
    }
    for (let i = 0; i <= rows; i++) {
      const y = y0 + i * P * DPI;
      chalk(x0 - 8, y, w - x0 + 8, y, 0.34, i + 31);
    }
    c.setLineDash([]);
    // Un puntino di gesso dove una calamita può andare.
    c.fillStyle = 'rgba(232,238,226,0.5)';
    for (let i = 0; i < cols * rows; i++) {
      if (isGiven(game.level, i)) continue;
      c.beginPath();
      c.arc(x0 + ((i % cols) + 0.5) * P * DPI, y0 + (Math.floor(i / cols) + 0.5) * P * DPI, 5, 0, 7);
      c.fill();
    }
    // Il mezzo giro: una freccia tonda segnata nel bordo, sopra e sotto il centro.
    if (kind === 'turn')
      for (const side of [0, 1]) {
        c.save();
        c.translate(w / 2, side ? h - y0 / 2 : y0 / 2);
        c.rotate(side * Math.PI);
        c.strokeStyle = c.fillStyle = '#ffd35a';
        c.lineWidth = 5;
        c.beginPath();
        c.ellipse(0, 10, 70, 18, 0, Math.PI * 1.08, Math.PI * 1.92);
        c.stroke();
        c.beginPath();
        c.moveTo(76, 8);
        c.lineTo(48, -10);
        c.lineTo(46, 12);
        c.fill();
        c.restore();
      }
  });

const walnut = () =>
  painted(512, 64, (c) => {
    c.fillStyle = '#7a5036';
    c.fillRect(0, 0, 512, 64);
    for (let i = 0; i < 60; i++) {
      c.strokeStyle = i % 4 ? 'rgba(40,20,8,0.4)' : 'rgba(225,175,120,0.3)';
      c.lineWidth = 0.8 + scatter(i) * 2;
      const y = scatter(i + 3) * 64;
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(170, y + scatter(i + 5) * 10 - 5, 340, y - scatter(i + 7) * 10 + 5, 512, y);
      c.stroke();
    }
  });

/** Il muro dello studio: intonaco caldo con la luce della finestra di traverso. */
const plaster = () =>
  painted(512, 288, (c) => {
    c.fillStyle = '#8f7d68';
    c.fillRect(0, 0, 512, 288);
    for (let i = 0; i < 2400; i++) {
      c.fillStyle = i % 2 ? 'rgba(255,240,215,0.05)' : 'rgba(40,25,10,0.05)';
      c.fillRect(scatter(i) * 512, scatter(i + 55) * 288, 1, 1);
    }
    c.fillStyle = 'rgba(255,225,170,0.16)';
    for (const x of [40, 104]) {
      c.beginPath();
      c.moveTo(x + 70, 0);
      c.lineTo(x + 122, 0);
      c.lineTo(x + 20, 288);
      c.lineTo(x - 32, 288);
      c.fill();
    }
    const shade = c.createRadialGradient(200, 100, 60, 256, 144, 320);
    shade.addColorStop(0, 'rgba(0,0,0,0.12)');
    shade.addColorStop(1, 'rgba(0,0,0,0.72)');
    c.fillStyle = shade;
    c.fillRect(0, 0, 512, 288);
  });

const felt = () =>
  painted(256, 256, (c) => {
    c.fillStyle = '#a5533a';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i += 4) {
      c.fillStyle = 'rgba(40,10,0,0.14)';
      c.fillRect(i, 0, 1.5, 256);
      c.fillStyle = 'rgba(255,215,180,0.08)';
      c.fillRect(0, i, 256, 1.5);
    }
    // Pieghe morbide e la cucitura intorno.
    for (let x = 30; x < 256; x += 64) {
      const fold = c.createLinearGradient(x - 24, 0, x + 24, 0);
      fold.addColorStop(0, 'rgba(0,0,0,0)');
      fold.addColorStop(0.5, 'rgba(0,0,0,0.22)');
      fold.addColorStop(1, 'rgba(255,210,170,0.1)');
      c.fillStyle = fold;
      c.fillRect(x - 24, 0, 48, 256);
    }
    c.strokeStyle = '#e8c9a0';
    c.lineWidth = 2;
    c.setLineDash([7, 6]);
    c.strokeRect(9, 9, 238, 238);
  });

export function createBoard(
  context: Pick<ShellContext, 'environment' | 'quality' | 'canvas' | 'reducedMotion'>,
  game: Game,
) {
  const { cols, rows, kind, memory } = game.level;
  const count = cols * rows;
  const still = context.reducedMotion;
  const inner = { w: cols * P + EDGE * 2, h: rows * P + EDGE * 2 };
  const halfW = inner.w / 2;
  const halfH = inner.h / 2;
  const cellX = (i: number) => (i % cols) * P - (cols * P) / 2 + P / 2;
  const cellY = (i: number) => (rows * P) / 2 - Math.floor(i / cols) * P - P / 2;

  const stage = createStage(context, true);
  const { scene, camera, keep, mesh, standard } = stage;
  camera.fov = 22;
  scene.background = new THREE.Color('#1a1411');
  scene.environmentIntensity = 0.5;
  const reflections = context.environment('studio');
  const shiny = (color: string, roughness: number, metalness: number) => {
    const material = standard(color, roughness, metalness);
    material.envMap = reflections;
    return material;
  };
  const textured = (texture: THREE.Texture, roughness: number) => {
    const material = standard('#ffffff', roughness);
    material.map = keep(texture);
    return material;
  };
  const block = (w: number, h: number, d: number, r = 0.02) => new RoundedBoxGeometry(w, h, d, 2, r);

  mesh(new THREE.PlaneGeometry(14, 8), textured(plaster(), 0.9), [0, 0, -0.35]);

  // La lavagna e la cornice.
  mesh(new THREE.PlaneGeometry(inner.w, inner.h), textured(slate(game, inner.w, inner.h), 0.82), [0, 0, 0]);
  const wood = textured(walnut(), 0.48);
  const brass = shiny('#d3a552', 0.28, 0.9);
  for (const side of [-1, 1]) {
    mesh(block(inner.w + FRAME * 2, FRAME, 0.16, 0.035), wood, [0, side * (halfH + FRAME / 2), 0]);
    const post = mesh(block(inner.h, FRAME, 0.15, 0.035), wood, [side * (halfW + FRAME / 2), 0, 0]);
    post.rotation.z = Math.PI / 2;
  }
  const screw = keep(new THREE.CylinderGeometry(0.026, 0.032, 0.03, 14).rotateX(Math.PI / 2));
  const slot = keep(new THREE.BoxGeometry(0.04, 0.008, 0.005));
  const dark = standard('#171310', 0.6, 0.3);
  [-1, 1].forEach((sx, i) =>
    [-1, 1].forEach((sy, j) => {
      const x = sx * (halfW + FRAME / 2);
      const y = sy * (halfH + FRAME / 2);
      mesh(screw, brass, [x, y, 0.085]);
      mesh(slot, dark, [x, y, 0.101]).rotation.z = i * 1.1 + j * 0.7;
    }),
  );

  // La mensola coi gessi, il cancellino e due calamite di scorta.
  const ledge = -halfH - FRAME - 0.015;
  mesh(block(inner.w * 0.86, 0.05, 0.24), wood, [0, ledge, 0.09]);
  ['#f1f0e6', '#f2c94c', '#7cc4e4', '#f1f0e6'].forEach((color, i) => {
    const long = 0.2 - (i % 3) * 0.04;
    const chalk = mesh(
      new THREE.CylinderGeometry(0.022, 0.025, long, 10).rotateZ(Math.PI / 2),
      standard(color, 0.95),
      [-halfW * 0.62 + i * 0.22, ledge + 0.055, 0.12 + (i % 2) * 0.05],
    );
    chalk.rotation.y = (scatter(i + 2) - 0.5) * 0.7;
  });
  const rubber = mesh(block(0.34, 0.07, 0.13), wood, [halfW * 0.55, ledge + 0.1, 0.12]);
  rubber.rotation.y = -0.18;
  mesh(block(0.34, 0.045, 0.13, 0.012), standard('#3d362c', 1), [0, -0.055, 0], rubber);

  // Le calamite: corpo bombato; quadre le gialle, tonde le azzurre.
  const square = keep(new RoundedBoxGeometry(0.37, 0.37, 0.11, 4, 0.05));
  const round = keep(
    new THREE.LatheGeometry(
      [
        [0, -0.05],
        [0.2, -0.05],
        [0.205, 0.01],
        [0.185, 0.045],
        [0.14, 0.062],
        [0, 0.07],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      32,
    ).rotateX(Math.PI / 2),
  );
  const paints = [shiny('#f5b20d', 0.24, 0.12), shiny('#2e9ad0', 0.24, 0.12)];
  const dimple = keep(new THREE.TorusGeometry(0.085, 0.009, 6, 28));
  const magnet = (x: number, y: number, z: number) => {
    const body = mesh(square, paints[0]!, [x, y, z]);
    mesh(dimple, paints[0]!, [0, 0, 0.056], body);
    return body;
  };
  const dress = (body: THREE.Mesh, value: number) => {
    body.geometry = value === 2 ? round : square;
    body.material = paints[value - 1]!;
    const ring = body.children[0] as THREE.Mesh;
    ring.material = body.material;
    ring.position.z = value === 2 ? 0.068 : 0.056;
  };
  const tilt = (i: number) => (scatter(i + 17) - 0.5) * 0.11;
  const magnets = Array.from({ length: count }, (_, i) => {
    const body = magnet(cellX(i), cellY(i), 0.056);
    body.rotation.z = tilt(i);
    body.visible = false;
    return body;
  });
  for (const [value, x] of [
    [1, halfW * 0.08],
    [game.level.colors, halfW * 0.08 + 0.2],
  ] as const) {
    const spare = magnet(x, ledge + 0.055, 0.11);
    dress(spare, value);
    spare.scale.setScalar(0.55);
    spare.rotation.x = -Math.PI / 2;
  }

  // Lo specchio piantato a metà, o il perno del mezzo giro.
  if (kind === 'turn') {
    mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.08, 24).rotateX(Math.PI / 2), brass, [0, 0, 0.04]);
    mesh(new THREE.SphereGeometry(0.045, 16, 10), shiny('#d8322a', 0.25, 0.2), [0, 0, 0.1]);
    mesh(block(0.018, inner.h - 0.05, 0.012, 0.005), brass, [0, 0, 0.006]);
  } else {
    const long = (kind === 'side' ? inner.h : inner.w) + 0.08;
    const strip = new THREE.Group();
    if (kind === 'down') strip.rotation.z = Math.PI / 2;
    scene.add(strip);
    const silver = shiny('#e4f2f8', 0.04, 1);
    silver.envMapIntensity = 1.7;
    mesh(block(0.07, long, 0.06), brass, [0, 0, 0.03], strip);
    mesh(block(0.034, long - 0.08, 0.15, 0.008), silver, [0, 0, 0.09], strip);
    for (const side of [-1, 1]) mesh(block(0.11, 0.1, 0.19), brass, [0, (side * long) / 2, 0.08], strip);
  }

  // Il telo: sta arrotolato al suo bastone, e scende sulla metà disegnata.
  let cloth: THREE.Mesh | null = null;
  let roll: THREE.Mesh | null = null;
  const drop = inner.h + 0.02;
  if (memory) {
    const wide = halfW - 0.05;
    const x = -halfW / 2 - 0.02;
    cloth = mesh(new THREE.PlaneGeometry(wide, drop).translate(0, -drop / 2, 0), textured(felt(), 0.95), [
      x,
      halfH,
      0.23,
    ]);
    const pole = keep(new THREE.CylinderGeometry(0.045, 0.045, wide + 0.12, 16).rotateZ(Math.PI / 2));
    mesh(pole, wood, [x, halfH + 0.02, 0.22]);
    roll = mesh(pole, cloth.material as THREE.Material, [x, halfH, 0.25]);
    roll.scale.set(wide / (wide + 0.12), 1.35, 1.35);
  }
  /** 0 arrotolato, 1 tutto giù. */
  let down = memory ? 1 : 0;
  let aim = down;
  function hang(): void {
    if (!cloth || !roll) return;
    cloth.scale.y = Math.max(0.001, down);
    cloth.visible = down > 0.01;
    roll.position.y = halfH - drop * down;
  }

  /** Per ogni casella: quanto manca alla calamita per posarsi. */
  const falling = new Float32Array(count);
  const trembling = new Uint8Array(count);
  let time = 0;
  let party = 0;

  function set(i: number, animate: boolean): void {
    const value = game.cells[i]!;
    const body = magnets[i]!;
    body.visible = value > 0;
    if (!value) return;
    dress(body, value);
    falling[i] = animate && !still ? 1 : 0;
    body.position.z = 0.056 + falling[i]! * 0.3;
  }
  for (let i = 0; i < count; i++) set(i, false);
  hang();

  // L'inquadratura: lavagna, cornice e mensola dentro il riquadro libero, appena dall'alto.
  const direction = new THREE.Vector3(0, Math.sin(0.11), Math.cos(0.11));
  const corners = [-1, 1].flatMap((side) => [
    new THREE.Vector3(side * (halfW + FRAME), halfH + FRAME + 0.02, 0.1),
    new THREE.Vector3(side * (halfW + FRAME), ledge - 0.02, 0.2),
  ]);
  const middle = new THREE.Vector3(0, (halfH + FRAME + ledge) / 2, 0);
  const projected = new THREE.Vector3();
  let distance = 9;

  function aimCamera(): void {
    camera.position.copy(direction).multiplyScalar(distance).add(middle);
    camera.lookAt(middle);
    camera.updateMatrixWorld();
  }

  /** Dove finisce sullo schermo, in pixel della finestra, un punto della scena. */
  function onScreen(point: THREE.Vector3, all: DOMRect): readonly [number, number] {
    projected.copy(point).project(camera);
    return [all.left + ((projected.x + 1) / 2) * all.width, all.top + ((1 - projected.y) / 2) * all.height];
  }

  function frame(region: Region): void {
    const all = context.canvas.getBoundingClientRect();
    if (!all.width || !region.width || !region.height) return;
    camera.aspect = region.width / region.height;
    camera.setViewOffset(
      region.width,
      region.height,
      all.left - region.left,
      all.top - region.top,
      all.width,
      all.height,
    );
    for (let turn = 0; turn < 5; turn++) {
      aimCamera();
      let worst = 0;
      for (const corner of corners) {
        const [px, py] = onScreen(corner, all);
        worst = Math.max(
          worst,
          Math.abs(px - region.left - region.width / 2) / (region.width / 2),
          Math.abs(py - region.top - region.height / 2) / (region.height / 2),
        );
      }
      distance *= worst;
    }
    aimCamera();
  }

  const spot = new THREE.Vector3();
  return {
    scene,
    camera,
    frame,
    set,
    /** Dove sta sullo schermo una casella, e quanto è grande. */
    cellAt(i: number): { x: number; y: number; wide: number; high: number } {
      const all = context.canvas.getBoundingClientRect();
      const [x, y] = onScreen(spot.set(cellX(i), cellY(i), 0.05), all);
      const [beside] = onScreen(spot.set(cellX(i) + P, cellY(i), 0.05), all);
      const [, below] = onScreen(spot.set(cellX(i), cellY(i) - P, 0.05), all);
      return { x, y, wide: beside - x, high: below - y };
    },
    /** Il centro della metà disegnata. */
    drawing(): THREE.Vector3 {
      return kind === 'down' ? spot.set(0, halfH / 2, 0.1) : spot.set(-halfW / 2, 0, 0.1);
    },
    tremble(i: number, on: boolean): void {
      trembling[i] = Number(on);
      if (!on) magnets[i]!.rotation.z = tilt(i);
    },
    /** Il telo giù o su. */
    cover(on: boolean, snap: boolean): void {
      aim = Number(on);
      if (!snap && !still) return;
      down = aim;
      hang();
    },
    /** Finito: le calamite saltano una dopo l'altra. */
    celebrate(): void {
      if (!still) party = 1.6;
    },
    update(delta: number): void {
      time += delta;
      if (down !== aim) {
        down = aim > down ? Math.min(aim, down + delta * 3) : Math.max(aim, down - delta * 3);
        hang();
      }
      party = Math.max(0, party - delta);
      for (let i = 0; i < count; i++) {
        const body = magnets[i]!;
        if (trembling[i]) body.rotation.z = tilt(i) + (still ? 0.3 : Math.sin(time * 22 + i) * 0.16);
        if (falling[i]) {
          falling[i] = Math.max(0, falling[i]! - delta * 5);
          body.position.z = 0.056 + falling[i]! * falling[i]! * 0.3;
        } else {
          const wave = party ? 1.6 - party - ((i % cols) + Math.floor(i / cols)) * 0.07 : 0;
          body.position.z = 0.056 + (wave > 0 && wave < 0.35 ? Math.sin((wave / 0.35) * Math.PI) * 0.18 : 0);
        }
      }
    },
    dispose: stage.dispose,
  };
}
