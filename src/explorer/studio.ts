// L'ambiente attorno al soggetto: l'officina sfocata sullo sfondo, il banco con il tappetino, qualche
// attrezzo e la luce della lampada. Riflessi e curva dei toni sono quelli comuni del gioco.

import * as THREE from 'three';
import type { GameContext } from '../contracts';
import type { Detail } from './kit';
import { createWorktable } from './worktable';

export interface Studio {
  /** Da chiamare quando il soggetto cambia misura: banco e luci seguono. */
  fit(center: THREE.Vector3, radius: number): void;
  dispose(): void;
}

export interface StudioOptions {
  /** `game.environment`; senza (nelle prove) restano solo le luci. */
  environment?: GameContext['environment'] | undefined;
  detail: Detail;
  shadowMapSize: number;
}

export function createStudio(scene: THREE.Scene, options: StudioOptions): Studio {
  const { environment, detail, shadowMapSize } = options;

  const key = new THREE.DirectionalLight(0xffdcae, 1.6);
  key.castShadow = shadowMapSize > 0;
  key.shadow.mapSize.setScalar(shadowMapSize || 1);
  key.shadow.radius = 4;
  key.shadow.bias = -0.0005;
  const rim = new THREE.DirectionalLight(0xffb45e, 0.7);
  // In qualità bassa niente riflessi né sfondo sfocato: senza scheda grafica costano più di tutto il resto.
  const reflections = detail === 'high' ? environment : undefined;
  // Con i riflessi la luce diffusa arriva già da loro.
  const fill = new THREE.HemisphereLight(0xfff1dd, 0x40302a, reflections ? 0.15 : 2);
  scene.add(key, key.target, rim, rim.target, fill);

  const bench = createWorktable(detail);
  scene.add(bench);

  if (reflections) {
    scene.environment = reflections('studio');
    // Più forte di così le plastiche chiare superano il bianco e fanno alone.
    scene.environmentIntensity = 0.62;
    scene.background = reflections('workshop');
    scene.backgroundBlurriness = 0.2;
    scene.backgroundIntensity = 0.55;
  } else {
    scene.background = new THREE.Color(0x2b221a);
  }

  let size = 0;
  return {
    fit(center, radius) {
      // Il banco cambia misura solo quando cambia il soggetto, non quando si apre in vista esplosa.
      if (size === 0 || radius / size > 1.7 || radius / size < 0.6) {
        size = radius;
        bench.scale.setScalar(size);
        bench.position.set(center.x, -0.002 * size, center.z);
      }
      key.position.set(center.x - radius * 2, radius * 3.6, center.z + radius * 1.4);
      key.target.position.set(center.x, 0, center.z);
      rim.position.set(center.x + radius * 2.5, radius * 2, center.z - radius * 2.5);
      rim.target.position.set(center.x, 0, center.z);
      const reach = radius * 1.7;
      Object.assign(key.shadow.camera, {
        left: -reach,
        right: reach,
        top: reach,
        bottom: -reach,
        near: radius * 0.5,
        far: radius * 9,
      });
      key.shadow.camera.updateProjectionMatrix();
      key.shadow.normalBias = radius * 0.006;
    },
    dispose() {
      // Gli ambienti appartengono al gioco: si staccano e basta.
      scene.environment = null;
      scene.background = null;
    },
  };
}
