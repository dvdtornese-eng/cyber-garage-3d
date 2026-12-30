declare module 'n8ao' {
  import type { Camera, Scene, WebGLRenderTarget } from 'three';
  import type { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
  export class N8AOPass extends Pass {
    constructor(scene: Scene, camera: Camera, width?: number, height?: number);
    scene: Scene;
    camera: Camera;
    autoDetectTransparency: boolean;
    beautyRenderTarget: WebGLRenderTarget;
    configuration: Record<string, number | boolean>;
  }
}
