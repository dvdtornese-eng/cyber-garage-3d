// Vista dall'alto di un'area con stanze: il tetto sparisce, si clicca un punto e il personaggio ci va.

import { Matrix4, Plane, Quaternion, Raycaster, Vector2, Vector3, type PerspectiveCamera } from 'three';
import { CUT_HEIGHT, type AreaDefinition } from '../contracts';

/** Inclinazione della camera: quasi a piombo, ma le pareti in fondo si vedono di faccia. */
const TILT = 1.02;
const SECONDS = 0.8;
/** Quota da cui il taglio comincia a scendere: sopra il soffitto. */
const TOP = 5.4;
const WHOLE = 20;
/** Parte bassa dello schermo presa dalla barra delle istruzioni. */
export const BAR = 0.12;
const UP = new Vector3(0, 1, 0);

export interface Overview {
  readonly open: boolean;
  /** 0 = dietro le spalle, 1 = dall'alto. */
  readonly amount: number;
  toggle(): boolean;
  enter(area: AreaDefinition, cutaway: Plane | undefined): void;
  leave(): void;
  /** Trascinamento in pixel. */
  pan(dx: number, dy: number, height: number): void;
  zoom(factor: number): void;
  /** Punto del pavimento sotto il puntatore; null fuori dalla pianta. */
  pick(x: number, y: number, width: number, height: number): { x: number; z: number } | null;
  /** Dopo che la camera è stata messa dietro le spalle: la porta verso l'alto. */
  apply(delta: number, instant: boolean): void;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function createOverview(camera: PerspectiveCamera): Overview {
  let area: AreaDefinition | null = null;
  let cutaway: Plane | undefined;
  let open = false;
  let amount = 0;
  let scale = 1;
  const middle = new Vector3();
  const position = new Vector3();
  const aim = new Vector3();
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const ray = new Raycaster();
  const pointer = new Vector2();
  const floor = new Plane(UP, 0);
  const point = new Vector3();

  /** Distanza da cui la pianta intera sta nello schermo. */
  const fit = () => {
    if (!area) return 20;
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const width = area.bounds.max[0] - area.bounds.min[0] + 4;
    const depth = area.bounds.max[1] - area.bounds.min[1] + 2;
    // Il lato vicino è il più largo sullo schermo: si misura da lì.
    return (
      Math.max(width / (2 * half * camera.aspect), (depth * Math.sin(TILT)) / (2 * half * (1 - BAR))) +
      (Math.cos(TILT) * depth) / 2
    );
  };

  return {
    get open() {
      return open;
    },
    get amount() {
      return amount;
    },
    toggle() {
      if (!area) return false;
      open = !open;
      if (open) {
        scale = 1;
        middle.set(
          (area.bounds.min[0] + area.bounds.max[0]) / 2,
          0,
          // Un poco più a sud del centro: in basso c'è la barra dei comandi.
          (area.bounds.min[1] + area.bounds.max[1]) / 2 + (area.bounds.max[1] - area.bounds.min[1]) * 0.05,
        );
      }
      return open;
    },
    enter(next, plane) {
      area = next.rooms?.length ? next : null;
      cutaway = plane;
      open = false;
      amount = 0;
    },
    leave() {
      area = null;
      cutaway = undefined;
      open = false;
      amount = 0;
    },
    pan(dx, dy, height) {
      if (!area) return;
      const metres = (2 * fit() * scale * Math.tan((camera.fov * Math.PI) / 360)) / height;
      middle.x = clamp(middle.x - dx * metres, area.bounds.min[0], area.bounds.max[0]);
      middle.z = clamp(middle.z - (dy * metres) / Math.sin(TILT), area.bounds.min[1], area.bounds.max[1]);
    },
    zoom(factor) {
      scale = clamp(scale * factor, 0.35, 1.1);
    },
    pick(x, y, width, height) {
      if (!area) return null;
      ray.setFromCamera(pointer.set((x / width) * 2 - 1, 1 - (y / height) * 2), camera);
      if (!ray.ray.intersectPlane(floor, point)) return null;
      const { min, max } = area.bounds;
      if (point.x < min[0] - 1 || point.x > max[0] + 1 || point.z < min[1] - 1 || point.z > max[1] + 1)
        return null;
      return { x: clamp(point.x, min[0], max[0]), z: clamp(point.z, min[1], max[1]) };
    },
    apply(delta, instant) {
      const target = open ? 1 : 0;
      if (amount !== target)
        amount = instant ? target : clamp(amount + ((open ? 1 : -1) * delta) / SECONDS, 0, 1);
      // Dolce in partenza e in arrivo.
      const t = amount * amount * (3 - 2 * amount);
      if (cutaway) cutaway.constant = amount === 0 ? WHOLE : TOP + (CUT_HEIGHT - TOP) * Math.min(1, t * 1.6);
      if (amount === 0) return;
      const away = fit() * scale;
      // Si mira un poco più a sud: la pianta sale e la barra non ne copre il fondo.
      const under = (BAR * away * Math.tan((camera.fov * Math.PI) / 360)) / Math.sin(TILT);
      aim.set(middle.x, middle.y, middle.z + under);
      position.set(aim.x, Math.sin(TILT) * away, aim.z + Math.cos(TILT) * away);
      turn.setFromRotationMatrix(matrix.lookAt(position, aim, UP));
      camera.position.lerp(position, t);
      camera.quaternion.slerp(turn, t);
      // Le etichette dello stesso fotogramma si calcolano da qui.
      camera.updateMatrixWorld();
    },
  };
}
