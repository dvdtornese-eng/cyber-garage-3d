// I ritratti di BYTE e PIXEL per l'interfaccia, presi dai modelli del gioco.
// Si rilancia quando i modelli cambiano: node scripts/ui/portraits.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('../../', import.meta.url));
const SIZE = 192;

const page = `<!doctype html><canvas></canvas>
<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js",
"three/addons/":"/node_modules/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('canvas'), alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(${SIZE}, ${SIZE});
const loader = new GLTFLoader();
window.portrait = async (id) => {
  const { scene: model, animations } = await loader.loadAsync('/src/assets/models/' + id + '.glb');
  // La posa di riposo: braccia lungo i fianchi invece che aperte.
  const mixer = new THREE.AnimationMixer(model);
  mixer.clipAction(THREE.AnimationClip.findByName(animations, 'idle')).play();
  mixer.update(0.4);
  model.updateMatrixWorld(true);
  const scene = new THREE.Scene();
  scene.add(model, new THREE.HemisphereLight(0xdcecff, 0x33405c, 2.2));
  const key = new THREE.DirectionalLight(0xfff0d8, 2.4);
  key.position.set(-2, 3, 3);
  scene.add(key);
  // Mezzo busto: la metà alta della figura riempie il quadrato.
  const box = new THREE.Box3().setFromObject(model, true);
  const height = box.max.y - box.min.y;
  const span = height * 0.7;
  const camera = new THREE.PerspectiveCamera(24, 1, 0.01, 50);
  const distance = span / 2 / Math.tan((camera.fov * Math.PI) / 360);
  const target = new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y - span / 2 + height * 0.04, 0);
  camera.position.set(target.x + distance * 0.25, target.y + distance * 0.06, target.z + distance);
  camera.lookAt(target);
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/webp', 0.9);
};
window.ready = true;
</script>`;

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});
const tab = await browser.newPage();
await tab.route('http://ritratti/**', async (route) => {
  const path = new URL(route.request().url()).pathname;
  if (path === '/') return route.fulfill({ contentType: 'text/html', body: page });
  const type = path.endsWith('.js') ? 'text/javascript' : 'model/gltf-binary';
  return route.fulfill({ contentType: type, body: await readFile(root + path.slice(1)) });
});
await tab.goto('http://ritratti/');
await tab.waitForFunction(() => window.ready);
for (const id of ['byte', 'pixel']) {
  const url = await tab.evaluate((name) => window.portrait(name), id);
  await writeFile(`${root}src/assets/ui/${id}.webp`, Buffer.from(url.split(',')[1], 'base64'));
}
await browser.close();
