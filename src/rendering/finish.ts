// L'ultimo passaggio della qualità alta: ombre di contatto, alone sulle sole sorgenti di luce,
// tonalità da pellicola e bordi puliti. Nelle altre qualità si disegna direttamente.

import {
  HalfFloatType,
  Vector2,
  WebGLRenderTarget,
  type Camera,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { N8AOPass } from 'n8ao';

export interface Finish {
  /** `reach`: quanto si allargano le ombre di contatto, in metri. */
  render(scene: Scene, camera: Camera, reach: number): void;
  resize(width: number, height: number, pixelRatio: number): void;
  dispose(): void;
}

export function createFinish(renderer: WebGLRenderer, scene: Scene, camera: Camera): Finish {
  const { x, y } = renderer.getSize(new Vector2());
  const composer = new EffectComposer(
    renderer,
    new WebGLRenderTarget(x, y, { type: HalfFloatType, depthBuffer: false }),
  );
  const contact = new N8AOPass(scene, camera, x, y);
  contact.beautyRenderTarget.samples = 4;
  Object.assign(contact.configuration, {
    halfRes: true,
    aoSamples: 12,
    denoiseSamples: 6,
    denoiseRadius: 8,
    distanceFalloff: 1,
    intensity: 3,
    gammaCorrection: false,
  });
  contact.autoDetectTransparency = false;
  contact.configuration.transparencyAware = false;
  composer.addPass(contact);
  composer.addPass(new UnrealBloomPass(new Vector2(x, y), 0.22, 0.6, 1));
  composer.addPass(new OutputPass());

  return {
    render(nextScene, nextCamera, reach) {
      contact.scene = nextScene;
      contact.camera = nextCamera;
      contact.configuration.aoRadius = reach;
      composer.render();
    },
    resize(width, height, pixelRatio) {
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
    },
    dispose() {
      for (const pass of composer.passes) pass.dispose();
      composer.dispose();
    },
  };
}
