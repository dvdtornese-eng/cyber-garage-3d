import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import {
  createBreadboard,
  createLed,
  createResistor,
  createSource,
  createWire,
  WIRE_COLORS,
  wireCurve,
} from '../../src/activities/scenes/pieces';
import { createTray } from '../../src/activities/scenes/tray';
import {
  currentPath,
  halfRow,
  moveCursor,
  partnerOf,
  picksFor,
  shiftRow,
  TERMINALS,
  terminalPoint,
  snapToMarked,
} from '../../src/activities/scenes/layout';

const solved = {
  led: { anode: 'c5', cathode: 'c6' },
  resistor: { a: 'b2', b: 'b5' },
  redWire: ['pin-uscita', 'a2'] as const,
  blackWire: ['a6', 'pin-massa'] as const,
};

describe('banco di lavoro', () => {
  test('ogni foro e piedino ha il suo posto', () => {
    const places = new Set(TERMINALS.map((terminal) => terminalPoint(terminal).join()));
    expect(places.size).toBe(TERMINALS.length);
  });

  test('cinque fori di mezza riga stanno insieme', () => {
    expect(halfRow('c5')).toEqual(['a5', 'b5', 'c5', 'd5', 'e5']);
    expect(halfRow('h5')).toEqual(['f5', 'g5', 'h5', 'i5', 'j5']);
  });

  test('un pezzo preso dal vassoio resta sulla breadboard', () => {
    expect(shiftRow('c5', 1)).toBe('c6');
    expect(shiftRow('c10', 1)).toBe('c9');
    expect(shiftRow('b9', 3)).toBe('b6');
  });

  test('da tastiera si raggiungono tutti i fori e i due piedini', () => {
    const reached = new Set(['c5']);
    for (const from of reached) {
      for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])
        reached.add(moveCursor(from, key));
    }
    expect(reached.size).toBe(TERMINALS.length);
  });

  test('la corrente segue il giro chiuso, e solo nel verso del LED', () => {
    const path = currentPath(solved)!;
    expect(path[0]).toBe('pin-uscita');
    expect(path.at(-1)).toBe('pin-massa');
    expect(path).toEqual(expect.arrayContaining(['a2', 'b2', 'b5', 'c5', 'c6', 'a6']));
    expect(currentPath({ ...solved, led: { anode: 'c6', cathode: 'c5' } })).toBeNull();
    expect(currentPath({ ...solved, blackWire: null })).toBeNull();
  });

  test('su un piedino non si posa un pezzo a due gambe', () => {
    expect(partnerOf('pin-uscita', 'led')).toBeNull();
    expect(partnerOf('pin-massa', 'resistor')).toBeNull();
    expect(picksFor('tray', 'pin-uscita', 'led', null)).toEqual([]);
    expect(picksFor('tray', 'pin-uscita', 'red', null)).toEqual(['pin-uscita']);
  });

  test('trascinare unisce i due punti anche se un capo era già scelto', () => {
    expect(picksFor('a2', 'a2', 'red', 'b1')).toEqual(['a2']);
    expect(picksFor('a2', 'b5', 'red', null)).toEqual(['a2', 'b5']);
    expect(picksFor('a2', 'b5', 'red', 'a2')).toEqual(['b5']);
    expect(picksFor('a2', 'b5', 'red', 'c9')).toEqual(['c9', 'a2', 'b5']);
    expect(picksFor('tray', 'c5', 'led', null)).toEqual(['c5', 'c6']);
  });
});

/** Triangoli disegnati, contando le copie delle geometrie istanziate. */
function triangles(root: THREE.Object3D): number {
  let total = 0;
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!(node as THREE.Mesh).isMesh || (mesh.material as THREE.Material).visible === false) return;
    const { index, attributes } = mesh.geometry;
    const copies = (node as THREE.InstancedMesh).isInstancedMesh ? (node as THREE.InstancedMesh).count : 1;
    total += ((index ? index.count : attributes.position!.count) / 3) * copies;
  });
  return total;
}

describe('modelli del banco', () => {
  const entries = [
    { tool: 'led' as const, x: -2.7, label: 'LED' },
    { tool: 'resistor' as const, ohms: 10, x: -1.35, label: '10' },
    { tool: 'resistor' as const, ohms: 330, x: 0, label: '330' },
    { tool: 'resistor' as const, ohms: 10000, x: 1.35, label: '10 000' },
    { tool: 'red' as const, x: 2.7, label: 'rosso' },
    { tool: 'black' as const, x: 4.05, label: 'nero' },
  ];

  test('banco montato entro 180 mila triangoli, senza luci che fanno ombra', () => {
    const bench = new THREE.Group();
    bench.add(
      createBreadboard(),
      createSource().group,
      createTray(entries, 3.75).group,
      createLed('c5', 'c6').group,
      createResistor('b2', 'b5', 330),
      createWire('pin-uscita', 'a2', WIRE_COLORS.red),
      createWire('a6', 'pin-massa', WIRE_COLORS.black),
    );
    expect(triangles(bench)).toBeLessThan(180_000);
    bench.traverse((node) => expect((node as THREE.Light).isLight).toBeFalsy());
  });

  test('dal punto di trascinamento del vassoio si tocca il pezzo giusto', () => {
    const tray = createTray(entries, 3.75).group;
    tray.updateMatrixWorld(true);
    const eye = new THREE.Vector3(-0.45, 8, 10);
    entries.forEach((entry, index) => {
      const aim = new THREE.Vector3(entry.x, 0.2, 3.75).sub(eye).normalize();
      const hit = new THREE.Raycaster(eye, aim).intersectObject(tray, true)[0];
      expect(hit?.object.userData.tray).toBe(index);
    });
  });

  test('il filo ha la guaina che si disegna e i due connettori, fino ai punti scelti', () => {
    const wire = createWire('pin-uscita', 'a2', WIRE_COLORS.red);
    expect(wire.children).toHaveLength(3);
    expect(wire.children[0]!.userData.grow).toBe(true);
    const path = wireCurve('pin-uscita', 'a2');
    expect(path.getPoint(0).toArray()).toEqual([...terminalPoint('pin-uscita')]);
    expect(path.getPoint(1).distanceTo(new THREE.Vector3(...terminalPoint('a2')))).toBeLessThan(1e-6);
  });

  test('il LED si accende e si spegne', () => {
    const led = createLed('c5', 'c6');
    const sprites = () => led.group.children.filter((child) => (child as THREE.Sprite).isSprite);
    expect(sprites().every((sprite) => !sprite.visible)).toBe(true);
    led.glow(1);
    expect(sprites().every((sprite) => sprite.visible)).toBe(true);
  });
});

test('col dito: il tocco si aggancia al segno vicino, e un pezzo dal vassoio va sul primo', () => {
  const [x, , z] = terminalPoint('c6');
  // Un po' storto sul secondo foro del LED: i due segni sono vicini, vale il primo.
  expect(snapToMarked(['c5', 'c6'], x + 0.2, z + 0.2, false)).toBe('c5');
  // Resistenza: i due capi sono lontani. Il tocco vale dov'è, il trascinamento dal vassoio parte dal primo.
  const [bx, , bz] = terminalPoint('b5');
  expect(snapToMarked(['b2', 'b5'], bx - 0.3, bz, false)).toBe('b5');
  expect(snapToMarked(['b2', 'b5'], bx - 0.3, bz, true)).toBe('b2');
  // Lontano dai segni non si aggancia niente: si può ancora sbagliare.
  expect(snapToMarked(['c5', 'c6'], x + 2, z, true)).toBeNull();
});
