// Saracinesca di un varco chiuso: doghe d'acciaio, fascia di sicurezza e un lucchetto acceso sulle due facce.
// La parete di pannelli, per una stanza che non c'è ancora, è fatta delle stesse doghe: niente lucchetto né scritte.

import {
  BoxGeometry,
  CanvasTexture,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Shape,
} from 'three';
import { DOOR_HEIGHT, type Collider } from '../../contracts';
import { canvasTexture } from './kit';

const THICK = 0.09;
const SLAT = 0.145;

/** Profilo delle doghe, bombate su tutte e due le facce, estruso per la larghezza del varco. */
function slats(width: number): ExtrudeGeometry {
  const count = Math.round(DOOR_HEIGHT / SLAT);
  const step = DOOR_HEIGHT / count;
  const profile = new Shape();
  profile.moveTo(-THICK / 3, 0);
  for (let i = 0; i < count; i++)
    profile.quadraticCurveTo(-THICK * 0.68, (i + 0.5) * step, -THICK / 3, (i + 1) * step);
  profile.lineTo(THICK / 3, DOOR_HEIGHT);
  for (let i = count; i > 0; i--)
    profile.quadraticCurveTo(THICK * 0.68, (i - 0.5) * step, THICK / 3, (i - 1) * step);
  return new ExtrudeGeometry(profile, { depth: width, bevelEnabled: false, curveSegments: 5 })
    .translate(0, 0, -width / 2)
    .rotateY(Math.PI / 2);
}

function padlock(): CanvasTexture {
  return canvasTexture(256, 256, (c) => {
    c.fillStyle = '#0c1a28';
    c.beginPath();
    c.roundRect(6, 6, 244, 244, 40);
    c.fill();
    c.strokeStyle = c.fillStyle = c.shadowColor = '#fa9f0b';
    c.shadowBlur = 18;
    c.lineWidth = 9;
    c.beginPath();
    c.roundRect(16, 16, 224, 224, 32);
    c.stroke();
    c.lineWidth = 18;
    c.beginPath();
    c.moveTo(92, 128);
    c.lineTo(92, 96);
    c.arc(128, 96, 36, Math.PI, 0);
    c.lineTo(164, 128);
    c.stroke();
    c.beginPath();
    c.roundRect(72, 120, 112, 84, 14);
    c.fill();
    c.shadowBlur = 0;
    c.fillStyle = '#0c1a28';
    c.fillRect(121, 146, 14, 34);
  });
}

function hazard(): CanvasTexture {
  const texture = canvasTexture(64, 64, (c) => {
    c.fillStyle = '#1d2024';
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = '#e0a51a';
    for (const x of [-32, 32]) {
      c.beginPath();
      c.moveTo(x, 64);
      c.lineTo(x + 32, 64);
      c.lineTo(x + 64, 0);
      c.lineTo(x + 32, 0);
      c.fill();
    }
  });
  texture.wrapS = RepeatWrapping;
  return texture;
}

/** I materiali sono gli stessi per tutti i varchi. */
export function createShutter() {
  const steel = new MeshStandardMaterial({ color: '#66727f', roughness: 0.42, metalness: 0.75 });
  const sign = new MeshBasicMaterial({ map: padlock(), transparent: true });
  const stripes = new MeshStandardMaterial({ map: hazard(), roughness: 0.6 });

  return (collider: Collider): Group => {
    const [w, d] = collider.kind === 'box' ? collider.size : [1, 1];
    const width = Math.max(w, d);
    const door = new Mesh(slats(width), steel);
    door.receiveShadow = true;
    const group = new Group().add(door);
    const band = new PlaneGeometry(width, 0.16);
    const uv = band.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * width) / 0.16);
    for (const side of [1, -1]) {
      const plate = new Mesh(new PlaneGeometry(0.46, 0.46), sign);
      plate.position.set(0, 1.62, side * THICK * 0.62);
      const strip = new Mesh(band, stripes);
      strip.position.set(0, 0.1, side * THICK * 0.6);
      plate.rotation.y = strip.rotation.y = side > 0 ? 0 : Math.PI;
      group.add(plate, strip);
    }
    group.position.set(collider.center[0], 0, collider.center[1]);
    if (d > w) group.rotation.y = Math.PI / 2;
    return group;
  };
}

/** Pannelli lisci da stipite a stipite, con una fuga scura al centro e uno zoccolo: una parete che poi si apre. */
export function createPanel() {
  const skin = new MeshStandardMaterial({ color: '#8a8f99', roughness: 0.7, metalness: 0.15 });
  const seam = new MeshStandardMaterial({ color: '#2b303c', roughness: 0.6, metalness: 0.4 });

  return (collider: Collider): Group => {
    const [w, d] = collider.kind === 'box' ? collider.size : [1, 1];
    const width = Math.max(w, d);
    const group = new Group();
    const add = (sizeX: number, height: number, depth: number, x: number, y: number, material = skin) => {
      const mesh = new Mesh(new BoxGeometry(sizeX, height, depth), material);
      mesh.position.set(x, y, 0);
      mesh.receiveShadow = true;
      group.add(mesh);
    };
    for (const side of [-1, 1])
      add(width / 2 - 0.01, DOOR_HEIGHT, THICK, (side * width) / 4, DOOR_HEIGHT / 2);
    add(0.02, DOOR_HEIGHT, THICK * 0.5, 0, DOOR_HEIGHT / 2, seam);
    add(width, 0.18, THICK + 0.02, 0, 0.09, seam);
    add(width, 0.025, THICK + 0.01, 0, 1.325, seam);
    group.position.set(collider.center[0], 0, collider.center[1]);
    if (d > w) group.rotation.y = Math.PI / 2;
    return group;
  };
}
