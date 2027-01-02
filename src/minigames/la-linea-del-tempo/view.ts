// Il tavolo luminoso visto dall'alto: i posti numerati su due file, con il verso di lettura fra l'uno e
// l'altro, e il campanello.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { createPhotos, SHOT } from './photos';
import { cell, hhmm, PHONE, printed, type Puzzle, type Why } from './logic';

/** Un cartoncino: misure, e dove sta la sua immagine (dal centro, verso il basso). */
export const CARD = { w: 1, h: 1.46 };
const PICTURE = { w: 0.93, h: 1.085, z: -0.15 };
/** La striscia a sinistra di ogni posto, per il numero e il verso di lettura: di fianco c'è spazio, sopra no. */
const GUTTER = 0.32;
/** Passo fra due posti: di fianco e fra le due file, che hanno il centro a ±`z`. */
const PITCH = { x: CARD.w + GUTTER, z: 0.78 };
const PAPER = { w: 256, h: 374 };

export interface Layout {
  /** I pezzi nell'ordine dei posti; -1 è il posto che si sta aprendo. */
  line: readonly number[];
  /** Il pezzo sollevato, o -1. */
  lifted: number;
  /** Dove portarlo: un punto del tavolo, o niente (resta dov'è, solo più in alto). */
  drag: THREE.Vector3 | null;
  /** Il pezzo ingrandito, o -1. */
  zoom: number;
  /** Il segno della tastiera: un pezzo, un posto, o niente. */
  cursor: { piece: number } | { slot: number } | null;
}

export interface Words {
  names: readonly string[];
  after: string;
  before: string;
  first: string;
  last: string;
}

export function createView(
  puzzle: Puzzle,
  context: Pick<ShellContext, 'environment' | 'quality' | 'reducedMotion'>,
  words: Words,
) {
  const stage = createStage(context, true);
  const { scene, camera, keep } = stage;
  const photos = createPhotos(context.environment('workshop'), keep);
  const n = puzzle.pieces.length;
  const { cols } = cell(0, n);
  const width = cols * PITCH.x + GUTTER;
  const colX = (col: number) => (col - (cols - 1) / 2) * PITCH.x;
  /** Il centro del posto `k`. */
  const slot = (k: number) => {
    const { col, row } = cell(k, n);
    return { x: colX(col), z: row ? PITCH.z : -PITCH.z };
  };
  const top = -PITCH.z - CARD.h / 2 - 0.05;
  const low = PITCH.z + CARD.h / 2 + 0.05;

  const add = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = scene,
  ) => {
    const mesh = stage.mesh(geometry, material, [x, y, z], parent);
    // Le ombre sono dipinte: qui niente passata in più.
    mesh.castShadow = mesh.receiveShadow = false;
    return mesh;
  };
  const plane = (w: number, h: number) => new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2);
  const ink = (map: THREE.Texture, extra: THREE.MeshBasicMaterialParameters = {}) =>
    keep(new THREE.MeshBasicMaterial({ map: keep(map), toneMapped: false, ...extra }));

  // Il banco di noce, la cornice e il vetro acceso.
  const walnut = painted(512, 512, (c) => {
    c.fillStyle = '#3a271c';
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 150; i++) {
      const y = scatter(i) * 512;
      c.strokeStyle = i % 4 ? 'rgba(18,9,4,0.4)' : 'rgba(146,100,66,0.3)';
      c.lineWidth = 1 + scatter(i + 20) * 3;
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(160, y + scatter(i + 2) * 22 - 11, 350, y - scatter(i + 4) * 16, 512, y);
      c.stroke();
    }
  });
  walnut.wrapS = walnut.wrapT = THREE.RepeatWrapping;
  walnut.repeat.set(5, 5);
  add(plane(32, 32), keep(new THREE.MeshStandardMaterial({ map: keep(walnut), roughness: 0.5 })), 0, -0.2, 0);
  const deep = low - top + 0.16;
  const middle = (low + top) / 2;
  add(
    new RoundedBoxGeometry(width + 0.28, 0.2, deep + 0.3, 3, 0.07),
    stage.standard('#23262b', 0.35, 0.6),
    0,
    -0.12,
    middle,
  );
  const glow = painted(256, 128, (c) => {
    const light = c.createRadialGradient(128, 64, 10, 128, 64, 150);
    light.addColorStop(0, '#ede9df');
    light.addColorStop(0.65, '#c6bfae');
    light.addColorStop(1, '#8a8273');
    c.fillStyle = light;
    c.fillRect(0, 0, 256, 128);
  });
  add(plane(width + 0.08, deep + 0.12), ink(glow), 0, -0.015, middle);

  // I posti: uno per foto, tratteggiati e numerati (il numero grande si legge quando il posto è libero).
  const label = (c: CanvasRenderingContext2D, size: number) => {
    c.font = `800 ${size}px system-ui, sans-serif`;
    c.textBaseline = 'middle';
    c.textAlign = 'center';
  };
  /** La striscia accanto a un posto: il numero, la freccia e, agli estremi, «PRIMA» e «DOPO». */
  const beside = (x: number, z: number, number: string, word: string) => {
    const text = painted(64, 292, (c) => {
      c.fillStyle = '#33261a';
      label(c, 46);
      c.fillText(number, 32, 34);
      c.fillText('▸', 32, 92);
      c.translate(32, 204);
      c.rotate(-Math.PI / 2);
      label(c, 40);
      c.fillText(word, 0, 0, 160);
    });
    add(plane(GUTTER, CARD.h), ink(text, { transparent: true }), x, -0.008, z);
  };
  const offset = (CARD.w + GUTTER) / 2;
  for (let k = 0; k < n; k++) {
    const place = painted(128, 180, (c) => {
      c.fillStyle = 'rgba(74,60,40,0.1)';
      c.fillRect(0, 0, 128, 180);
      c.strokeStyle = 'rgba(64,50,32,0.85)';
      c.lineWidth = 5;
      c.setLineDash([14, 9]);
      c.strokeRect(3, 3, 122, 174);
      c.fillStyle = 'rgba(64,50,32,0.6)';
      label(c, 72);
      c.fillText(`${k + 1}`, 64, 92);
    });
    const { x, z } = slot(k);
    add(plane(CARD.w + 0.09, CARD.h + 0.09), ink(place, { transparent: true }), x, -0.008, z);
    beside(x - offset, z, `${k + 1}`, k ? '' : words.first);
    if (k === n - 1) beside(x + offset, z, '', words.last);
  }
  const wood = stage.standard('#6e4527', 0.45);
  const brass = stage.standard('#c79a45', 0.28, 0.9);

  // Il campanello.
  const bell = new THREE.Vector3();
  const bellGroup = new THREE.Group();
  scene.add(bellGroup);
  const ringer = [
    add(new THREE.CylinderGeometry(0.34, 0.36, 0.1, 32), wood, 0, 0.05, 0, bellGroup),
    add(
      new THREE.LatheGeometry(
        [
          [0.31, 0],
          [0.28, 0.04],
          [0.25, 0.17],
          [0.15, 0.27],
          [0.04, 0.3],
          [0.075, 0.34],
          [0.06, 0.39],
          [0, 0.41],
        ].map(([x, y]) => new THREE.Vector2(x, y)),
        32,
      ),
      brass,
      0,
      0.1,
      0,
      bellGroup,
    ),
  ];

  // I cartoncini.
  const paperGeometry = keep(plane(CARD.w, CARD.h));
  const photoShots: Parameters<typeof photos.shoot>[1][number][] = [];
  const iconShots: Parameters<typeof photos.shoot>[2][number][] = [];
  const icons = new Map<number, THREE.Material>();
  /** Il disegnino di una cosa: si scatta una volta e si riusa. */
  const icon = (thing: number) => {
    let made = icons.get(thing);
    if (!made) {
      const into = photos.target(144, 144);
      iconShots.push({ thing, into });
      // L'immagine ha già il colore moltiplicato per la trasparenza.
      made = keep(
        new THREE.MeshBasicMaterial({
          map: into.texture,
          transparent: true,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
        }),
      );
      icons.set(thing, made);
    }
    return made;
  };
  /** Un rettangolo sul cartoncino, dato in punti della sua carta. */
  const onPaper = (card: THREE.Object3D, material: THREE.Material, x: number, y: number, size: number) => {
    const side = size / PAPER.w;
    add(plane(side, side), material, x / PAPER.w - 0.5, 0.006, (y / PAPER.h - 0.5) * CARD.h, card);
  };

  function mark(c: CanvasRenderingContext2D, shape: number, x: number, y: number): void {
    c.fillStyle = ['#1f5fae', '#1d7a3f', '#6b3aa0', '#222'][shape]!;
    c.beginPath();
    if (shape === 0) c.arc(x, y, 21, 0, Math.PI * 2);
    else if (shape === 1) {
      c.moveTo(x, y - 24);
      c.lineTo(x + 25, y + 20);
      c.lineTo(x - 25, y + 20);
    } else if (shape === 2) c.rect(x - 20, y - 20, 40, 40);
    else c.roundRect(x - 16, y - 27, 32, 54, 7);
    c.fill();
    if (shape !== PHONE) return;
    c.fillStyle = '#f6f3ea';
    c.fillRect(x - 11, y - 18, 22, 34);
  }

  const cards = puzzle.pieces.map((piece, i) => {
    const card = new THREE.Group();
    const texture = painted(PAPER.w, PAPER.h, (c) => {
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = piece.note ? '#f7e9a8' : '#f6f3ea';
      c.fillRect(0, 0, PAPER.w, PAPER.h);
      c.strokeStyle = 'rgba(60,45,25,0.35)';
      c.lineWidth = 3;
      c.strokeRect(1.5, 1.5, PAPER.w - 3, PAPER.h - 3);
      c.fillStyle = '#20242c';
      if (piece.note) {
        const hand = (size: number) => `italic 700 ${size}px "Segoe Print", "Bradley Hand", cursive`;
        const put = (text: string, x: number, y: number, size: number, max: number) => {
          c.font = hand(size);
          c.fillText(text, x, y, max);
        };
        put(words.names[piece.thing]!, 128, 150, 48, 240);
        c.fillRect(14, 182, 228, 3);
        c.fillRect(127, 194, 2, 166);
        const beside = [puzzle.pieces[i - 1], puzzle.pieces[i + 1]];
        [words.after, words.before].forEach((label, k) => {
          const other = beside[k];
          if (!other) return;
          const x = 64 + k * 128;
          c.fillStyle = '#8c2418';
          put(label, x, 213, 34, 124);
          c.fillStyle = '#20242c';
          put(words.names[other.thing]!, x, 343, 36, 122);
        });
      } else if (puzzle.stamped) {
        mark(c, puzzle.marks[piece.machine]!, 38, 338);
        c.fillStyle = '#b8400f';
        c.font = '700 66px ui-monospace, "Courier New", monospace';
        c.fillText(hhmm(printed(puzzle, i)), 156, 340, 184);
      }
    });
    add(paperGeometry, ink(texture), 0, 0, 0, card);
    if (piece.note) {
      onPaper(card, icon(piece.thing), 128, 68, 120);
      [puzzle.pieces[i - 1], puzzle.pieces[i + 1]].forEach((other, k) => {
        if (other) onPaper(card, icon(other.thing), 64 + k * 128, 280, 98);
      });
    } else {
      const into = photos.target(SHOT.w, SHOT.h);
      photoShots.push({ piece, into });
      const print = keep(new THREE.MeshBasicMaterial({ map: into.texture }));
      print.color.setScalar(1.12);
      add(plane(PICTURE.w, PICTURE.h), print, 0, 0.005, PICTURE.z, card);
    }
    scene.add(card);
    return { node: card, to: new THREE.Vector3(), lean: 0, size: 1 };
  });
  const papers = cards.map((card) => card.node.children[0]!);

  // L'appoggio di ogni cartoncino, in una passata sola.
  const blur = painted(64, 64, (c) => {
    c.shadowColor = 'rgba(10,18,30,0.8)';
    c.shadowBlur = 9;
    c.shadowOffsetX = 64;
    c.fillRect(-54, 10, 44, 44);
  });
  const shades = new THREE.InstancedMesh(
    keep(plane(CARD.w * 1.4, CARD.h * 1.35)),
    ink(blur, { transparent: true, depthWrite: false }),
    n,
  );
  shades.frustumCulled = false;
  scene.add(keep(shades));

  const solid = (color: string) =>
    keep(new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, depthWrite: false }));
  const frame = plane(CARD.w + 0.13, CARD.h + 0.13);
  const cursor = add(frame, solid('#ff9a1f'), 0, 0, 0);
  const wrong = [0, 1].map(() => add(frame.clone(), solid('#e02d1b'), 0, 0, 0));
  const circles = [0, 1].map(() => {
    const circle = add(
      new THREE.RingGeometry(0.2, 0.25, 40).rotateX(-Math.PI / 2),
      solid('#e02d1b'),
      0,
      0.02,
      0,
    );
    circle.renderOrder = 2;
    return circle;
  });
  const spotOn = (part: 'mug' | 'pens') => {
    const at = photos.where(part);
    return new THREE.Vector3((at.x * PICTURE.w) / 2, 0.012, PICTURE.z - (at.y * PICTURE.h) / 2);
  };
  const clueAt = {
    mug: spotOn('mug'),
    pens: spotOn('pens'),
    stamp: new THREE.Vector3(0.1, 0.012, CARD.h / 2 - 0.15),
  };
  for (const node of [cursor, ...wrong, ...circles]) node.visible = false;

  let pair: readonly number[] = [];
  const subject = Array.from({ length: 4 }, () => new THREE.Vector3());

  // La camera guarda quasi dall'alto. Il campanello sta sotto la guida o, sugli schermi bassi, di fianco:
  // dove le foto restano più grandi.
  const HIGH = THREE.MathUtils.degToRad(72);
  const out = new THREE.Vector3(0, Math.sin(HIGH), Math.cos(HIGH));
  const centre = new THREE.Vector3();
  let distance = 10;
  let aside = false;
  const seen = [0, 0, 0, 0];
  function fit(screenW: number, screenH: number, freeW: number, freeH: number): void {
    if (!screenH || !freeH) return;
    if (seen[0] === screenW && seen[1] === screenH && seen[2] === freeW && seen[3] === freeH) return;
    seen[0] = screenW;
    seen[1] = screenH;
    seen[2] = freeW;
    seen[3] = freeH;
    // Unità del tavolo per punto dello schermo, nei due modi.
    const need = (w: number, deep: number) => Math.max(w / (freeW - 16), (deep * 0.96) / (freeH - 10));
    const under = need(width + 0.3, low + 0.85 - top);
    const beside = need(width + 1.8, low + 0.06 - top);
    aside = beside < under;
    const left = -(width + 0.3) / 2;
    const right = aside ? width / 2 + 1.55 : -left;
    const bottom = aside ? low + 0.06 : low + 0.85;
    bell.set(aside ? width / 2 + 0.75 : -0.5, 0.2, aside ? PITCH.z - 0.3 : low + 0.48);
    bellGroup.position.set(bell.x, -0.2, bell.z);
    subject.forEach((point, i) => point.set(i < 2 ? left : right, 0, i % 2 ? top : bottom));
    centre.set((left + right) / 2, 0, (top + bottom) / 2);
    distance = (Math.min(under, beside) * screenH) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    camera.position.copy(out).multiplyScalar(distance).add(centre);
    camera.lookAt(centre);
    camera.updateMatrixWorld();
  }

  let zoomed = -1;
  function arrange(state: Layout): void {
    zoomed = state.zoom;
    cards.forEach((card, i) => {
      const at = state.line.indexOf(i);
      // Chi è in viaggio non è nella fila: la sua meta la dà il dito, più sotto.
      if (at >= 0) card.to.set(slot(at).x, 0.03, slot(at).z);
      card.lean = 0;
      card.size = 1;
      if (i === state.lifted) {
        if (state.drag) card.to.set(state.drag.x, 0.4, state.drag.z);
        else card.to.y = 0.4;
        card.size = 1.07;
      }
      if (i === state.zoom) {
        // Davanti all'obiettivo, di faccia, grande quanto sta nella finestra.
        const near = distance * 0.62;
        card.to.copy(out).multiplyScalar(near).add(centre);
        card.size = (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (distance - near) * 1.25) / CARD.h;
        card.lean = Math.PI / 2 - HIGH;
      }
    });
    const mark = state.cursor;
    cursor.visible = !!mark;
    if (mark && 'slot' in mark) cursor.position.set(slot(mark.slot).x, 0, slot(mark.slot).z);
    else if (mark) cursor.position.copy(cards[mark.piece]!.to).setY(cards[mark.piece]!.to.y - 0.008);
  }

  const dummy = new THREE.Object3D();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const table = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.2);
  const hit = new THREE.Vector3();
  function ray(x: number, y: number, canvas: HTMLElement): THREE.Raycaster {
    const box = canvas.getBoundingClientRect();
    pointer.set(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2);
    raycaster.setFromCamera(pointer, camera);
    return raycaster;
  }

  let ding = 0;
  let placed = false;
  function step(delta: number): void {
    const ease = context.reducedMotion || !placed ? 1 : 1 - Math.exp(-delta * 15);
    placed = true;
    cards.forEach((card, i) => {
      const node = card.node;
      node.position.lerp(card.to, ease);
      node.rotation.x += (card.lean - node.rotation.x) * ease;
      node.scale.setScalar(node.scale.x + (card.size - node.scale.x) * ease);
      const high = node.position.y;
      dummy.position.set(node.position.x + high * 0.2, 0, node.position.z + high * 0.25);
      dummy.scale.setScalar(i === zoomed ? 0 : node.scale.x);
      dummy.updateMatrix();
      shades.setMatrixAt(i, dummy.matrix);
    });
    shades.instanceMatrix.needsUpdate = true;
    pair.forEach((i, k) => {
      const node = cards[i]!.node;
      wrong[k]!.position.copy(node.position).setY(node.position.y - 0.006);
      const circle = circles[k]!;
      const part = circle.userData.part as THREE.Vector3 | null;
      if (part) circle.position.copy(part).applyQuaternion(node.quaternion).add(node.position);
    });
    ding = Math.max(0, ding - delta);
    bellGroup.rotation.z = Math.sin(ding * 60) * ding * 0.3;
  }

  // Al primo disegno si scattano le foto; dietro la scheda del gioco, che sta fermo, si apparecchia lo stesso.
  let shot = false;
  scene.onBeforeRender = (renderer) => {
    if (!shot) photos.shoot(renderer, photoShots, iconShots);
    shot = true;
    if (placed) return;
    const { clientWidth, clientHeight } = renderer.domElement;
    fit(clientWidth, clientHeight, clientWidth * 0.94, clientHeight * 0.66);
    step(0);
    placed = false;
    seen[0] = 0;
    scene.updateMatrixWorld();
  };

  return {
    view: { scene, camera },
    subject,
    bell,
    n,
    /** Il posto più vicino a un punto del piano; -1 lontano dai posti. */
    slotAt(x: number, z: number): number {
      if (Math.abs(x) > width / 2 + 0.6 || z < top - 0.5 || z > low + 0.4) return -1;
      const col = Math.max(0, Math.min(cols - 1, Math.round(x / PITCH.x + (cols - 1) / 2)));
      return Math.min(n - 1, col + (z > 0 ? cols : 0));
    },
    arrange,
    fit,
    /** Il campanello è di fianco: il tasto gli va sotto. */
    get aside(): boolean {
      return aside;
    },
    update: step,
    ring(): void {
      ding = context.reducedMotion ? 0 : 0.5;
    },
    /** Segna la coppia al contrario e, sulle foto, l'indizio che la smentisce. Senza argomenti toglie i segni. */
    flag(x?: number, y?: number, reason?: Why): void {
      pair = x === undefined || y === undefined ? [] : [x, y];
      const part =
        reason === 'ora' ? 'stamp' : reason === 'ombra' ? 'pens' : reason === 'foglietto' ? null : 'mug';
      wrong.forEach((node, k) => {
        node.visible = k < pair.length;
        const circle = circles[k]!;
        circle.visible = node.visible && !!part && !puzzle.pieces[pair[k]!]!.note;
        circle.userData.part = part && clueAt[part];
      });
    },
    /** Il cartoncino sotto il dito (-1: nessuno). */
    pick(x: number, y: number, canvas: HTMLElement): number {
      const found = ray(x, y, canvas).intersectObjects(papers, false)[0];
      return found ? papers.indexOf(found.object) : -1;
    },
    onBell(x: number, y: number, canvas: HTMLElement): boolean {
      return ray(x, y, canvas).intersectObjects(ringer, false).length > 0;
    },
    /** Il punto del piano sotto il dito. */
    point(x: number, y: number, canvas: HTMLElement): THREE.Vector3 | null {
      return ray(x, y, canvas).ray.intersectPlane(table, hit);
    },
    at: (i: number) => cards[i]!.node.position,
    dispose(): void {
      scene.onBeforeRender = () => {};
      stage.dispose();
    },
  };
}
