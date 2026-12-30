// Scena da vicino: luci, ombra morbida e camera che gira attorno al soggetto, centrata nella zona libera.

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { GameContext, QualityProfile } from '../contracts';
import { disposeTree } from '../rendering/dispose';
import { createStudio } from './studio';

export interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Da restituire al motore: `contact` segue la misura del soggetto. */
  view: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; contact: number };
  /** Zona del gioco libera dai comandi, in pixel dall'angolo del canvas. */
  area: { x: number; y: number; width: number; height: number };
  /** Inquadra la sfera che contiene il soggetto, guardandola da `direction`. */
  frame(center: THREE.Vector3, radius: number, direction?: THREE.Vector3): void;
  rotate(yaw: number, pitch: number): void;
  zoom(factor: number): void;
  reset(): void;
  autoRotate(on: boolean): void;
  setControlsEnabled(on: boolean): void;
  update(delta: number): void;
  dispose(): void;
}

export interface StageOptions {
  /** Elemento che riceve mouse e rotella: la zona 3D del pannello. */
  element: HTMLElement;
  /** Il canvas su cui disegna il motore. */
  canvas: HTMLElement;
  reducedMotion: boolean;
  /** `game.environment`: riflessi e sfondo. Senza (nelle prove) restano solo le luci. */
  environment?: GameContext['environment'];
  quality?: QualityProfile;
}

export function createStage({ element, canvas, reducedMotion, environment, quality }: StageOptions): Stage {
  const scene = new THREE.Scene();
  const studio = createStudio(scene, {
    environment,
    detail: quality?.level === 'low' ? 'low' : 'high',
    shadowMapSize: quality?.shadowMapSize ?? 0,
  });

  const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.01, 50);
  const controls = new OrbitControls(camera, element);
  controls.enablePan = false;
  controls.enableDamping = !reducedMotion;
  controls.dampingFactor = 0.12;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.autoRotateSpeed = 1.6;

  const view = {
    center: new THREE.Vector3(),
    radius: 1,
    direction: new THREE.Vector3(0, 0.75, 1).normalize(),
  };
  const area = { x: 0, y: 0, width: 16, height: 9 };
  let full = { width: 16, height: 9 };
  let seen = '';
  const spherical = new THREE.Spherical();
  const offset = new THREE.Vector3();

  function distance(): number {
    const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const vertical = Math.atan((tangent * area.height) / full.height);
    const horizontal = Math.atan((tangent * area.width) / full.height);
    return view.radius / Math.sin(Math.max(0.05, Math.min(vertical, horizontal)));
  }

  /** Segue le dimensioni della finestra; true se sono cambiate. */
  function fit(): boolean {
    const key = `${canvas.clientWidth}x${canvas.clientHeight}x${element.clientWidth}x${element.clientHeight}`;
    if (key === seen) return false;
    seen = key;
    const whole = canvas.getBoundingClientRect();
    const free = element.getBoundingClientRect();
    full = { width: Math.max(1, whole.width), height: Math.max(1, whole.height) };
    area.x = free.left - whole.left;
    area.y = free.top - whole.top;
    area.width = Math.max(1, free.width);
    area.height = Math.max(1, free.height);
    camera.aspect = full.width / full.height;
    // Il centro dell'immagine si sposta al centro della zona libera dai comandi.
    camera.setViewOffset(
      full.width,
      full.height,
      full.width / 2 - (area.x + area.width / 2),
      full.height / 2 - (area.y + area.height / 2),
      full.width,
      full.height,
    );
    camera.updateProjectionMatrix();
    return true;
  }

  function reset(): void {
    const away = distance();
    controls.target.copy(view.center);
    camera.position.copy(view.direction).multiplyScalar(away).add(view.center);
    controls.minDistance = away * 0.4;
    controls.maxDistance = away * 1.8;
    controls.update();
  }

  /** Ruota e avvicina la camera attorno al centro, entro i limiti. */
  function orbit(yaw: number, pitch: number, factor: number): void {
    spherical.setFromVector3(offset.copy(camera.position).sub(controls.target));
    spherical.theta += yaw;
    spherical.phi = THREE.MathUtils.clamp(spherical.phi + pitch, 0.08, controls.maxPolarAngle);
    spherical.radius = THREE.MathUtils.clamp(
      spherical.radius * factor,
      controls.minDistance,
      controls.maxDistance,
    );
    camera.position.setFromSpherical(spherical).add(controls.target);
    controls.update();
  }

  const output = { scene, camera, contact: 0.1 };
  return {
    scene,
    camera,
    view: output,
    area,
    frame(center, radius, direction) {
      view.center.copy(center);
      view.radius = radius;
      if (direction) view.direction.copy(direction).normalize();
      studio.fit(center, radius);
      output.contact = radius * 0.1;
      fit();
      reset();
    },
    rotate: (yaw, pitch) => orbit(yaw, pitch, 1),
    zoom: (factor) => orbit(0, 0, factor),
    reset,
    autoRotate(on) {
      controls.autoRotate = on && !reducedMotion;
    },
    setControlsEnabled(on) {
      controls.enabled = on;
    },
    update(delta) {
      if (fit()) reset();
      controls.update(delta);
    },
    dispose() {
      controls.dispose();
      studio.dispose();
      disposeTree(scene);
    },
  };
}
