// Sui lampioni: metà portano un totem digitale, metà uno stendardo di tela. Più la bacheca col manifesto.

import {
  DoubleSide,
  DynamicDrawUsage,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  TorusGeometry,
  type BufferGeometry,
} from 'three';
import { layout } from '../../content/areas/campus';
import { ALU, LIME, RUBBER, STEEL, bolt, cyl, frameAt, lit, rbox, rod, type Sinks } from './furniture-kit';
import { C, canvasTexture, merge, random } from './kit';
import { onPhone } from './phone';

/** Quali lampioni (indice in `layout.posts`) portano lo schermo: non a coppie ai lati del viale. */
const TOTEMS = [0, 2, 5, 7];
// I lampioni davanti all'arrivo sono bassi: lì non pendono stendardi.
const FABRIC = layout.posts.filter(([, z], i) => z < 12 && !TOTEMS.includes(i));

const totemYaw = (x: number): number => -Math.sign(x) * 0.3;

/** Cornici dei totem, bracci degli stendardi e bacheca. */
export function buildMounts({ glow, body, fine, shade }: Sinks): void {
  for (const i of TOTEMS) {
    const [x, z] = layout.posts[i]!;
    const frame = frameAt(x, 0, z, totemYaw(x));
    body.use(frame);
    fine.use(frame);
    fine.add(rbox(0.56, 0.11, 0.34, 0.02).translate(0, 0.055, 0.06), STEEL, 'metal');
    body.add(rbox(0.74, 2.04, 0.075, 0.026).translate(0, 1.18, 0.11), STEEL, 'metal');
    // Cornice di alluminio su tutte e due le facce.
    for (const [face, out] of [
      [0.152, 1],
      [0.068, -1],
    ] as const) {
      for (const sx of [-0.35, 0.35])
        fine.add(rbox(0.04, 2.02, 0.016, 0.006).translate(sx, 1.18, face), ALU, 'metal');
      for (const y of [0.18, 2.18])
        fine.add(rbox(0.68, 0.04, 0.016, 0.006).translate(0, y, face), ALU, 'metal');
      for (const sx of [-0.35, 0.35])
        for (const y of [0.21, 2.15])
          fine.add(
            bolt(0.009)
              .rotateX(Math.PI / 2)
              .translate(sx, y, face + out * 0.01),
            STEEL,
            'metal',
          );
      // Telecamerina e altoparlante a fessure.
      fine.add(
        cyl(0.008, 0.008, 0.005, 8)
          .rotateX(Math.PI / 2)
          .translate(0, 2.18, face + out * 0.01),
        RUBBER,
        'paint',
      );
    }
    lit(glow, frame, rbox(0.4, 0.008, 0.01, 0.002).translate(0, 0.075, 0.232), C.cyan);
    shade.rect(x, z + 0.06, 1.05, 0.66, totemYaw(x), 0.6);
  }
  for (const [x, z] of FABRIC) {
    body.use();
    fine.use();
    const out = Math.sign(x);
    for (const y of [4.02, 1.9]) {
      body.add(rod([x + out * 0.05, y, z], [x + out * 1.0, y, z], 0.022, 8), STEEL, 'metal');
      fine.add(rbox(0.04, 0.09, 0.15, 0.008).translate(x + out * 0.075, y, z), ALU, 'metal');
      fine.add(
        cyl(0.032, 0.032, 0.035, 8)
          .rotateZ(Math.PI / 2)
          .translate(x + out * 1.01, y, z),
        ALU,
        'metal',
      );
      // Anelli che tengono la tela al braccio.
      for (const u of [0.2, 0.54, 0.88])
        fine.add(
          new TorusGeometry(0.032, 0.006, 3, 6).rotateY(Math.PI / 2).translate(x + out * u, y - 0.022, z),
          ALU,
          'metal',
        );
    }
  }
  noticeBoard({ body, fine });
}

/** Posto della bacheca: sul lampione di destra più vicino all'arrivo, rivolta a chi entra. */
const BOARD = { x: 4.5, y: 1.52, z: -2.98, yaw: -0.3 };

function noticeBoard({ body, fine }: Pick<Sinks, 'body' | 'fine'>): void {
  const frame = frameAt(BOARD.x, BOARD.y, BOARD.z, BOARD.yaw);
  body.use(frame);
  fine.use(frame);
  body.add(rbox(0.66, 0.86, 0.04, 0.012), '#a2774d', 'wood');
  for (const sx of [-0.335, 0.335]) fine.add(rbox(0.03, 0.9, 0.055, 0.008).translate(sx, 0, 0), ALU, 'metal');
  for (const y of [-0.44, 0.44]) fine.add(rbox(0.7, 0.03, 0.055, 0.008).translate(0, y, 0), ALU, 'metal');
  body.use();
  for (const dy of [-0.3, 0.3])
    body.add(rod([4.95, BOARD.y + dy, -3], [BOARD.x + 0.2, BOARD.y + dy, -3.04], 0.016), STEEL, 'metal');
}

/** Tela: trama, orli cuciti, occhielli, emblema di fantasia. */
function banner(ctx: CanvasRenderingContext2D): void {
  const gradient = ctx.createLinearGradient(0, 0, 0, 640);
  gradient.addColorStop(0, '#25598f');
  gradient.addColorStop(1, '#152f52');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 640);
  const rand = random(5);
  for (let y = 0; y < 640; y += 3) {
    ctx.fillStyle = `rgba(255,255,255,${0.02 + rand() * 0.04})`;
    ctx.fillRect(0, y, 256, 1);
  }
  for (let x = 0; x < 256; x += 3) {
    ctx.fillStyle = `rgba(0,0,0,${0.03 + rand() * 0.06})`;
    ctx.fillRect(x, 0, 1, 640);
  }
  // Orli in alto e in basso, ripiegati e cuciti due volte; cuciture ai lati.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(0, 0, 256, 34);
  ctx.fillRect(0, 606, 256, 34);
  ctx.strokeStyle = 'rgba(225,238,250,0.75)';
  ctx.lineWidth = 2;
  ctx.setLineDash([9, 6]);
  for (const y of [30, 40, 600, 610]) {
    ctx.beginPath();
    ctx.moveTo(4, y);
    ctx.lineTo(252, y);
    ctx.stroke();
  }
  for (const x of [11, 245]) {
    ctx.beginPath();
    ctx.moveTo(x, 34);
    ctx.lineTo(x, 606);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const x of [20, 128, 236])
    for (const y of [17, 623]) {
      ctx.fillStyle = '#c3ccd4';
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0b1420';
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  ctx.strokeStyle = '#8fe3f5';
  ctx.fillStyle = '#8fe3f5';
  ctx.lineWidth = 10;
  const corner = (i: number, r: number): [number, number] => [
    128 + Math.sin((i * Math.PI) / 3) * r,
    200 - Math.cos((i * Math.PI) / 3) * r,
  ];
  ctx.beginPath();
  for (let i = 0; i < 6; i++) ctx.lineTo(...corner(i, 88));
  ctx.closePath();
  ctx.stroke();
  for (const i of [0, 2, 4]) {
    ctx.beginPath();
    ctx.moveTo(128, 200);
    ctx.lineTo(...corner(i, 50));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(...corner(i, 50), 15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#eef6fb';
  ctx.font = '700 40px Archivo, system-ui, sans-serif';
  ctx.fillText('CAMPUS', 128, 370);
  ctx.fillText('APERTO', 128, 414);
  ctx.fillStyle = '#f2a93b';
  ctx.fillRect(40, 452, 176, 14);
  ctx.fillRect(68, 484, 120, 14);
}

/** Stendardi di tela: pieghe nella forma, fermi in alto e in basso, gonfiati dal vento. */
export function fabricBanners(): { mesh: InstancedMesh; sway: (time: number) => void } {
  const front = new PlaneGeometry(0.8, 2.05, onPhone(8, 6), onPhone(14, 9));
  // Due facce, così la scritta si legge da tutti e due i lati.
  const geometry = merge([front, front.clone().rotateY(Math.PI)]);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i) / 0.8 + 0.5;
    const v = position.getY(i) / 2.05 + 0.5;
    const hang = Math.sin(v * Math.PI) ** 0.6;
    const folds = Math.sin(u * Math.PI * 4 + v * 1.6) * 0.022 + Math.sin(v * 17 + u * 5) * 0.006;
    const side = i < position.count / 2 ? 0.0015 : -0.0015;
    position.setZ(i, (folds + Math.sin(u * Math.PI) * 0.05) * hang + side);
    // La tela si ritira un poco ai lati fra un anello e l'altro.
    position.setX(i, position.getX(i) * (1 - Math.sin(v * Math.PI) * 0.035));
  }
  geometry.computeVertexNormals();
  geometry.translate(0, -1.025, 0);
  const mesh = new InstancedMesh(
    geometry,
    new MeshStandardMaterial({ map: canvasTexture(256, 640, banner), roughness: 0.95 }),
    FABRIC.length,
  );
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.receiveShadow = true;
  const dummy = new Object3D();
  const sway = (time: number) => {
    FABRIC.forEach(([x, z], i) => {
      dummy.position.set(x + Math.sign(x) * 0.54, 3.985, z);
      dummy.scale.z = 0.85 + Math.sin(time * 1.3 + i * 1.7) * 0.55 + Math.sin(time * 3.1 + i) * 0.15;
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  sway(0);
  mesh.computeBoundingSphere();
  return { mesh, sway };
}

const W = 256;
const H = 744;

/** Quattro schermate di fantasia, una accanto all'altra. */
function screens(ctx: CanvasRenderingContext2D): void {
  const text = (value: string, x: number, y: number, size: number, color = '#dff6ff', weight = 600) => {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px Archivo, system-ui, sans-serif`;
    ctx.fillText(value, x, y);
  };
  const card = (x: number, y: number, w: number, h: number, color = 'rgba(95,159,196,0.16)') => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
  };
  const titles = [
    ['MAPPA', 'sei nel viale'],
    ['OGGI', 'al Garage'],
    ['ARIA', 'stazione 2'],
    ['RETE', 'del campus'],
  ] as const;
  titles.forEach(([title, sub], n) => {
    const x = n * W;
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#12314c');
    sky.addColorStop(1, '#07121f');
    ctx.fillStyle = sky;
    ctx.fillRect(x, 0, W, H);
    text('18:42', x + 20, 34, 20, '#9fd4e8', 500);
    ctx.fillStyle = LIME;
    ctx.beginPath();
    ctx.arc(x + W - 28, 27, 7, 0, Math.PI * 2);
    ctx.fill();
    text(title, x + 20, 100, 52, '#ffffff', 800);
    text(sub, x + 20, 132, 24, C.cyan);
    ctx.fillStyle = C.cyan;
    ctx.fillRect(x + 20, 150, 60, 5);
    card(x + 16, 180, W - 32, 320);
    if (n === 0) {
      ctx.strokeStyle = 'rgba(150,220,245,0.55)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 92, 200, 72, 40);
      ctx.strokeRect(x + 112, 240, 32, 240);
      for (const [dx, dy, r] of [
        [62, 300, 24],
        [196, 350, 28],
        [56, 420, 18],
      ] as const) {
        ctx.beginPath();
        ctx.arc(x + dx, dy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#fa9f0b';
      ctx.beginPath();
      ctx.arc(x + 128, 440, 10, 0, Math.PI * 2);
      ctx.fill();
      text('TU', x + 146, 447, 18, '#fa9f0b', 800);
      text('GARAGE', x + 92, 195, 17);
    } else if (n === 1) {
      (
        [
          ['11:00', 'Saldatura base'],
          ['14:30', 'Volo dei droni'],
          ['16:00', 'Reti sicure'],
          ['18:00', 'Mostra stampe'],
        ] as const
      ).forEach(([time, what], i) => {
        card(x + 26, 194 + i * 76, W - 52, 66, i === 0 ? 'rgba(143,220,20,0.2)' : 'rgba(10,30,50,0.6)');
        text(time, x + 38, 222 + i * 76, 22, i === 0 ? LIME : C.cyan, 800);
        text(what, x + 38, 248 + i * 76, 19);
      });
    } else if (n === 2) {
      text('21°', x + 54, 290, 92, '#ffffff', 300);
      text('sereno, vento lieve', x + 38, 326, 18, '#9fd4e8', 500);
      ctx.strokeStyle = C.cyan;
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i <= 10; i++) ctx.lineTo(x + 30 + i * 19.6, 440 - Math.sin(i * 0.7) * 34 - i * 4);
      ctx.stroke();
      text('CO₂  412 ppm', x + 38, 488, 18);
    } else {
      const nodes = [
        [128, 340],
        [66, 250],
        [192, 236],
        [56, 420],
        [196, 432],
        [130, 214],
        [128, 466],
      ] as const;
      ctx.strokeStyle = 'rgba(56,198,232,0.7)';
      ctx.lineWidth = 3;
      for (const [dx, dy] of nodes.slice(1)) {
        ctx.beginPath();
        ctx.moveTo(x + 128, 340);
        ctx.lineTo(x + dx, dy);
        ctx.stroke();
      }
      nodes.forEach(([dx, dy], i) => {
        ctx.fillStyle = i ? (i === 4 ? '#fa9f0b' : C.cyan) : '#ffffff';
        ctx.beginPath();
        ctx.arc(x + dx, dy, i ? 12 : 22, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    for (let i = 0; i < 14; i++) {
      const h = 16 + ((i * 37 + n * 23) % 60);
      ctx.fillStyle = i % 5 === 3 ? LIME : 'rgba(56,198,232,0.75)';
      ctx.fillRect(x + 22 + i * 15.4, 590 - h, 9, h);
    }
    text('attività del laboratorio', x + 20, 616, 17, '#9fd4e8', 500);
    ctx.fillStyle = 'rgba(56,198,232,0.5)';
    ctx.fillRect(x + 22, 656, W - 44, 2);
    text('campus aperto · 8–22', x + 22, 694, 18, '#9fd4e8', 500);
  });
}

export function totemScreens(): Mesh {
  const quads: BufferGeometry[] = [];
  TOTEMS.forEach((post, i) => {
    const [x, z] = layout.posts[post]!;
    for (const side of [0, 1]) {
      const quad = new PlaneGeometry(0.66, 1.92);
      const uv = quad.getAttribute('uv');
      const page = (i + side * 2) % 4;
      for (let k = 0; k < uv.count; k++) uv.setX(k, (page + uv.getX(k)) / 4);
      if (side) quad.rotateY(Math.PI);
      quad.translate(0, 1.18, side ? 0.0715 : 0.1485);
      quads.push(quad.applyMatrix4(frameAt(x, 0, z, totemYaw(x))));
    }
  });
  const map = canvasTexture(W * 4, H, screens);
  map.userData.phoneSide = 768;
  const material = new MeshBasicMaterial({ map });
  material.color.setScalar(1.15);
  return new Mesh(merge(quads), material);
}

/** Il manifesto, con l'angolo in basso staccato e il nastro sugli altri. */
export function poster(): Mesh {
  const map = canvasTexture(384, 512, (ctx) => {
    ctx.fillStyle = '#f1e8d4';
    ctx.fillRect(0, 0, 384, 512);
    ctx.fillStyle = '#16335c';
    ctx.fillRect(22, 22, 340, 196);
    ctx.strokeStyle = '#8fe3f5';
    ctx.lineWidth = 5;
    // Un drone disegnato a tratto.
    for (const x of [112, 272])
      for (const y of [78, 162]) {
        ctx.beginPath();
        ctx.moveTo(192, 120);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(x, y - 8, 46, 11, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    ctx.fillStyle = '#f2a93b';
    ctx.fillRect(160, 100, 64, 40);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1d2733';
    ctx.font = '800 58px Archivo, system-ui, sans-serif';
    ctx.fillText('SERATA', 192, 290);
    ctx.fillText('PROTOTIPI', 192, 350);
    ctx.font = '500 23px Archivo, system-ui, sans-serif';
    ctx.fillText('Venerdì, ore 18, al Garage', 192, 402);
    ctx.fillText('Porta quello che non funziona', 192, 440);
    ctx.fillStyle = '#d8322a';
    ctx.fillRect(132, 466, 120, 10);
    ctx.fillStyle = 'rgba(214, 196, 140, 0.75)';
    for (const [x, y, a] of [
      [20, 18, -0.7],
      [364, 18, 0.7],
      [20, 492, 0.7],
    ] as const) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.fillRect(-36, -12, 72, 24);
      ctx.restore();
    }
  });
  const geometry = new PlaneGeometry(0.56, 0.75, onPhone(14, 8), onPhone(18, 10));
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    // Quanto il punto è dentro l'angolo in basso a destra: lì la carta si arriccia in fuori.
    const peel = Math.max(0, (x - y - 0.36) / 0.3);
    position.setXYZ(
      i,
      x - peel * peel * 0.09,
      y + peel * peel * 0.11,
      peel * peel * 0.14 + Math.sin(x * 23) * 0.0016,
    );
  }
  geometry.computeVertexNormals();
  geometry.translate(0, 0, 0.024).applyMatrix4(frameAt(BOARD.x, BOARD.y, BOARD.z, BOARD.yaw));
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ map, roughness: 0.9, side: DoubleSide }));
  mesh.receiveShadow = true;
  return mesh;
}
