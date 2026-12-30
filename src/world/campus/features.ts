import {
  CircleGeometry,
  CylinderGeometry,
  DynamicDrawUsage,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { layout } from '../../content/areas/campus';
import { Batch, C, canvasTexture, random } from './kit';

/** Globo olografico: terre di fantasia a puntini su griglia, con due anelli. */
export function buildGlobe(world: Group): (time: number) => void {
  const map = canvasTexture(512, 256, (ctx) => {
    ctx.fillStyle = 'rgba(30, 120, 220, 0.55)';
    ctx.fillRect(0, 0, 512, 256);
    const rand = random(7);
    ctx.fillStyle = 'rgba(170, 245, 255, 0.95)';
    for (let land = 0; land < 11; land++) {
      const cx = rand() * 512;
      const cy = 50 + rand() * 156;
      const rx = 22 + rand() * 40;
      const ry = 14 + rand() * 28;
      for (let x = -rx; x < rx; x += 7)
        for (let y = -ry; y < ry; y += 7)
          if ((x / rx) ** 2 + (y / ry) ** 2 < 0.55 + rand() * 0.6) ctx.fillRect(cx + x, cy + y, 5, 5);
    }
    ctx.fillStyle = 'rgba(200, 250, 255, 0.8)';
    for (let x = 0; x < 512; x += 32) ctx.fillRect(x, 0, 2, 256);
    for (let y = 32; y < 256; y += 32) ctx.fillRect(0, y, 512, 2);
  });
  const [x, z] = layout.globe;
  const globe = new Group();
  globe.position.set(x, 3.3, z);
  globe.rotation.z = 0.2;
  const sphere = new Mesh(
    new SphereGeometry(1.75, 32, 20),
    new MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  );
  const rings = new Batch();
  rings.add(new TorusGeometry(2.3, 0.035, 4, 48).rotateX(Math.PI / 2 - 0.18), '#9ff0ff');
  rings.add(new TorusGeometry(2.6, 0.02, 4, 48).rotateX(Math.PI / 2 + 0.34), '#57c9f2');
  const ring = rings.mesh(new MeshBasicMaterial({ vertexColors: true }), 'none');
  globe.add(sphere, ring);
  world.add(globe);
  return (time) => {
    sphere.rotation.y = time * 0.22;
    ring.rotation.y = -time * 0.12;
  };
}

const JETS = 8;
const DROPS = 12;

/** Fontana: vasca, scultura di cristallo, acqua che scorre e zampilli. */
export function buildFountain(world: Group, solid: Batch, glass: Batch, glow: Batch): (time: number) => void {
  const [x, z] = layout.fountain;
  solid.add(new CylinderGeometry(3.2, 3.2, 0.6, 32, 1, true), C.stone, x, 0.3, z);
  // Parete interna: la scala negativa rovescia le facce, così si vede da dentro la vasca.
  solid.add(new CylinderGeometry(2.85, 2.85, 0.6, 32, 1, true).scale(-1, 1, 1), C.stone, x, 0.3, z);
  solid.add(new TorusGeometry(3.02, 0.18, 6, 32).rotateX(Math.PI / 2), C.trim, x, 0.6, z);
  solid.cylinder(0.85, 1.1, 1.1, C.trim, x, 0.55, z, 12);
  solid.cylinder(1.25, 0.8, 0.2, C.stone, x, 1.2, z, 16);
  glass.add(new OctahedronGeometry(0.75).scale(0.8, 2, 0.8), '#bfefff', x, 2.75, z);
  glass.add(new OctahedronGeometry(0.4).scale(0.8, 2, 0.8), '#8fdcf5', x + 0.55, 1.95, z + 0.2);
  glass.add(new OctahedronGeometry(0.32).scale(0.8, 2, 0.8), '#8fdcf5', x - 0.5, 1.8, z - 0.25);
  glow.add(new TorusGeometry(1.05, 0.045, 4, 32).rotateX(1.25), C.cyan, x, 3, z);

  const ripples = canvasTexture(
    128,
    128,
    (ctx) => {
      ctx.fillStyle = '#3aa9d6';
      ctx.fillRect(0, 0, 128, 128);
      const rand = random(3);
      ctx.strokeStyle = 'rgba(220, 250, 255, 0.28)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 34; i++) {
        ctx.beginPath();
        ctx.ellipse(16 + rand() * 96, 16 + rand() * 96, 5 + rand() * 9, 2 + rand() * 2, 0, 0, Math.PI);
        ctx.stroke();
      }
    },
    true,
  );
  ripples.repeat.set(2.5, 2.5);
  const water = new Mesh(
    new CircleGeometry(2.86, 32).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ map: ripples, roughness: 0.25 }),
  );
  water.position.set(x, 0.45, z);
  water.receiveShadow = true;
  world.add(water);

  const drops = new InstancedMesh(
    new IcosahedronGeometry(0.07, 0),
    new MeshBasicMaterial({ color: '#d8f6ff' }),
    JETS * DROPS,
  );
  drops.instanceMatrix.setUsage(DynamicDrawUsage);
  drops.position.set(x, 0, z);
  const dummy = new Object3D();
  const move = (time: number) => {
    ripples.offset.set(time * 0.03, Math.sin(time * 0.4) * 0.05);
    for (let j = 0; j < JETS; j++) {
      const a = (j / JETS) * Math.PI * 2;
      for (let i = 0; i < DROPS; i++) {
        const t = (i / DROPS + time * 0.7) % 1;
        const r = 1.15 + t * 1.25;
        dummy.position.set(Math.sin(a) * r, 1.3 + t * 2.4 - t * t * 3.2, Math.cos(a) * r);
        dummy.scale.setScalar(1 - t * 0.35);
        dummy.updateMatrix();
        drops.setMatrixAt(j * DROPS + i, dummy.matrix);
      }
    }
    drops.instanceMatrix.needsUpdate = true;
  };
  move(0);
  drops.computeBoundingSphere();
  world.add(drops);
  return move;
}
