import { readFileSync } from 'node:fs';
import { BoxGeometry, Group, Mesh, Scene, SphereGeometry, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { createBend } from '../../src/animation/bend';
import { footBones } from '../../src/animation/gait';
import type { Collider } from '../../src/contracts';
import { PLAYER_RADIUS, resolve } from '../../src/player/logic/collision';
import { fall, jump, type Vertical } from '../../src/player/logic/jump';
import { profiles } from '../../src/player/obstacles';

describe('il salto', () => {
  it('sale di mezzo metro, ricade in meno di un secondo e non raddoppia per aria', () => {
    const body: Vertical = { y: 0, vy: 0, grounded: true };
    expect(jump(body)).toBe(true);
    expect(jump(body)).toBe(false);
    let top = 0;
    let time = 0;
    while (!fall(body, 0, 1 / 60)) {
      top = Math.max(top, body.y);
      time += 1 / 60;
    }
    expect(top).toBeGreaterThan(0.5);
    expect(top).toBeLessThan(0.6);
    expect(time).toBeGreaterThan(0.55);
    expect(time).toBeLessThan(0.8);
    expect(body).toEqual({ y: 0, vy: 0, grounded: true });
  });

  it('scende da un gradino camminando e cade da una panchina', () => {
    const body: Vertical = { y: 0.15, vy: 0, grounded: true };
    fall(body, 0, 0.016);
    expect(body).toMatchObject({ y: 0, grounded: true });
    body.y = 0.5;
    fall(body, 0, 0.016);
    expect(body.grounded).toBe(false);
    expect(body.y).toBeGreaterThan(0.49);
  });
});

const box = (x: number, z: number, w: number, d: number, wall?: true): Collider => ({
  kind: 'box',
  center: [x, z],
  size: [w, d],
  ...(wall && { wall }),
});

function slab(scene: Scene, w: number, h: number, d: number, x: number, y: number, z: number) {
  const mesh = new Mesh(new BoxGeometry(w, h, d));
  mesh.position.set(x, y, z);
  scene.add(mesh);
}

describe('gli ostacoli visti dalla scena', () => {
  const scene = new Scene();
  // Panchina con schienale, tavolo, vaso con arbusto, trave sospesa, parete.
  slab(scene, 0.6, 0.07, 2.1, 0, 0.45, 0);
  slab(scene, 0.07, 0.4, 2.1, 0.33, 0.8, 0);
  slab(scene, 1.2, 0.06, 1.2, 5, 0.75, 0);
  slab(scene, 1, 0.5, 1, 10, 0.25, 0);
  const bush = new Mesh(new SphereGeometry(0.5));
  bush.position.set(10, 1.1, 0);
  scene.add(bush);
  slab(scene, 2, 0.2, 0.4, 15, 1.4, 0);
  slab(scene, 0.4, 0.5, 4, 20, 0.25, 0);
  const bench = box(0, 0, 0.8, 2.2);
  const table = box(5, 0, 1.2, 1.2);
  const planter = box(10, 0, 1, 1);
  const beam = box(15, 0, 2, 0.4);
  const wall = box(20, 0, 0.4, 4, true);
  const empty = box(25, 0, 1, 1);
  const shapes = profiles(scene, [bench, table, planter, beam, wall, empty]);

  it('si sale sulla panchina; tavolo, arbusto, muro e ciò che non si vede restano ostacoli', () => {
    expect(shapes.get(bench)!.top).toBeCloseTo(0.485, 1);
    expect(shapes.get(table)!.top).toBeNull();
    expect(shapes.get(planter)!.top).toBeNull();
    expect(shapes.has(wall)).toBe(false);
    expect(shapes.has(empty)).toBe(false);
  });

  it('la trave sospesa si riconosce dal suo punto più basso', () => {
    expect(shapes.get(beam)!.under).toBeCloseTo(1.3, 1);
    expect(shapes.get(table)!.under).toBeCloseTo(0.72, 1);
  });

  it('un ostacolo si attraversa solo quando è scavalcato', () => {
    const area = { bounds: { min: [-30, -30] as const, max: [30, 30] as const }, colliders: [bench] };
    const point = { x: -0.5, z: 0 };
    resolve(point, area);
    expect(point.x).toBeCloseTo(-0.4 - PLAYER_RADIUS);
    point.x = -0.5;
    resolve(point, area, PLAYER_RADIUS, () => true);
    expect(point.x).toBe(-0.5);
  });
});

describe('piegare il corpo di un modello', () => {
  it('abbassa la testa, lascia i piedi a terra e rimette tutto a posto', async () => {
    const file = readFileSync('src/assets/models/avatar-male.glb');
    const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
    const { scene } = await new GLTFLoader().parseAsync(bytes, '');
    // Il personaggio è girato: la piega deve seguire lui, non il mondo.
    const turned = new Group();
    turned.rotation.y = 2;
    turned.add(scene);
    const head = scene.getObjectByName('head')!;
    const feet = footBones(scene);
    const where = () => {
      turned.updateMatrixWorld(true);
      return [head, ...feet].map((bone) => turned.worldToLocal(bone.getWorldPosition(new Vector3())));
    };
    const bend = createBend(scene);
    const before = where();
    bend.apply(0.85, 1, 0.55, 0.2);
    const crouched = where();
    expect(before[0]!.y - crouched[0]!.y).toBeGreaterThan(0.3);
    expect(crouched[0]!.z).toBeGreaterThan(before[0]!.z + 0.1);
    for (const i of [1, 2]) {
      expect(Math.abs(crouched[i]!.y - before[i]!.y)).toBeLessThan(0.02);
      expect(crouched[i]!.distanceTo(before[i]!)).toBeLessThan(0.15);
    }
    bend.restore();
    for (const [i, point] of where().entries()) expect(point.distanceTo(before[i]!)).toBeLessThan(1e-6);
  });
});
