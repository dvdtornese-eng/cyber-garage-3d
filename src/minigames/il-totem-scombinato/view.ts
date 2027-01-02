// Il totem vero del viale: sopra il suo schermo i tasselli della mappa, solidi, con il buco; accanto, su un
// piantone, la mappa com'era.

import {
  BoxGeometry,
  BufferAttribute,
  Color,
  CylinderGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
  type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { QualityProfile, TextKey, Vec3 } from '../../contracts';
import { layout } from '../../content/areas/campus';
import { canvasTexture } from '../../world/campus/kit';
import { clearPeople, dimPiazza, piazzaStage } from '../../world/campus/stage';
import { gapOf, LEVELS, solved, type Run } from './logic';
import { drawMap } from './map';

/** Di quanto il totem è girato verso il viale (come in `world/campus/furniture-screens.ts`). */
const TURN = 0.3;
/** Lato di un tassello e fessura fra due. */
const TILE = 0.205;
const SEAM = 0.007;
const DEEP = 0.02;
/** Altezza del centro della mappa, e piani (in avanti) di schermo, dorso e faccia dei tasselli. */
const MIDDLE = 1.25;
const SCREEN = 0.158;
const BACK = 0.161;
const FACE = BACK + DEEP + 0.001;
/** La mappa intera, a sinistra. */
const WHOLE = { x: -0.62, width: 0.42, title: 0.075 };
const AWAY = 1.6;
/** Pixel per casella e la striscia bianca sotto, da cui prendono colore i bordi dei tasselli. */
const PX = 256;
const STRIP = 16;

type Setup = { quality: QualityProfile; reflections: Texture; t(key: TextKey): string };

/** Un pezzo a tinta unita che usa il materiale dei tasselli: il suo disegno è il punto bianco della striscia. */
function flat(geometry: BufferGeometry, color: string, v: number): BufferGeometry {
  const tint = new Color(color);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < count; i++) {
    colors.set([tint.r, tint.g, tint.b], i * 3);
    uv.setXY(i, 0.5, v);
  }
  return geometry.setAttribute('color', new BufferAttribute(colors, 3));
}

function join(parts: BufferGeometry[]): BufferGeometry {
  const geometry = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return geometry;
}

export function createTotemView(run: Run, level: number, setup: Setup, reducedMotion: boolean) {
  const { t } = setup;
  const { cols, rows, bolt } = run;
  const blank = cols * rows - 1;
  const wide = cols * TILE;
  const tall = rows * TILE;
  const top = MIDDLE + tall / 2;
  const [px, pz] = layout.secrets.totem;

  const holder = new Group();
  holder.position.set(px, 0, pz);
  holder.rotation.y = TURN;
  holder.updateMatrixWorld();
  const toWorld = (v: Vector3) => v.applyMatrix4(holder.matrixWorld);

  const cardHigh = (WHOLE.width * rows) / cols;
  const wholeTop = top;
  const wholeBottom = wholeTop - cardHigh - WHOLE.title - 0.04;
  const left = WHOLE.x - WHOLE.width / 2 - 0.03;
  const right = wide / 2 + 0.035;
  const centre = (left + right) / 2;

  /** Il campo che mostra, in altezza, `high` metri alla distanza della mappa. */
  const field = (high: number) => (2 * Math.atan(high / 2 / AWAY) * 180) / Math.PI;
  const camera = new PerspectiveCamera(field(tall * 1.16), 16 / 9, 0.1, 400);
  camera.position.copy(toWorld(new Vector3(centre, MIDDLE, FACE + AWAY)));
  camera.lookAt(toWorld(new Vector3(centre, MIDDLE, FACE)));
  camera.updateMatrixWorld();

  const stage = piazzaStage({ camera, ...setup });
  const { scene } = stage;
  const restoreLight = dimPiazza(scene, 0.75);
  const people = clearPeople(scene, (x, z) => Math.hypot(x - px, z - pz - 1) < 3.5);
  people.update();
  scene.add(holder);

  const textures: Texture[] = [];
  const keep = <T extends Texture>(texture: T): T => (textures.push(texture), texture);
  const add = (geometry: BufferGeometry, material: Material): Mesh => {
    const mesh = new Mesh(geometry, material);
    holder.add(mesh);
    return mesh;
  };
  const lit = (map: Texture) => new MeshBasicMaterial({ map, toneMapped: false });

  // Lo schermo: copre quello di prima, con l'incavo dove scorrono i tasselli. In alto niente scritte: lì
  // sta la targhetta del livello.
  const screen = keep(
    canvasTexture(330, 960, (c) => {
      const sky = c.createLinearGradient(0, 0, 0, 960);
      sky.addColorStop(0, '#163a5a');
      sky.addColorStop(1, '#07121f');
      c.fillStyle = sky;
      c.fillRect(0, 0, 330, 960);
      /** Da metri (come sul totem) a pixel di questo disegno. */
      const y = (metres: number) => (2.14 - metres) * 500;
      c.fillStyle = '#02070d';
      c.fillRect(165 - wide * 250 - 5, y(top) - 5, wide * 500 + 10, tall * 500 + 10);
      c.fillStyle = '#38c6e8';
      for (let i = 0; i < 3; i++) c.fillRect(143 + i * 18, y(MIDDLE - tall / 2 - 0.08), 8, 8);
    }),
  );
  const panel = add(new PlaneGeometry(0.66, 1.92), lit(screen));
  panel.position.set(0, 1.18, SCREEN);

  // I tasselli: dorso e faccia in un pezzo solo, con il loro quadrato di mappa.
  const mapHigh = rows * PX;
  const full = mapHigh + STRIP;
  const white = STRIP / 2 / full;
  const numbers = LEVELS[level]!.numbers;
  const map = keep(
    canvasTexture(cols * PX, full, (c) => {
      drawMap(c, t, cols * PX, mapHigh);
      c.fillStyle = '#ffffff';
      c.fillRect(0, mapHigh, cols * PX, STRIP);
      if (!numbers) return;
      c.font = '800 38px system-ui, sans-serif';
      for (let i = 0; i < blank + 1; i++) {
        const x = (i % cols) * PX + 74;
        const y = Math.floor(i / cols) * PX + 40;
        c.fillStyle = '#17212f';
        c.beginPath();
        c.arc(x, y, 27, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#ffffff';
        c.fillText(String(i + 1), x, y + 2);
      }
    }),
  );
  const skin = new MeshBasicMaterial({ map, vertexColors: true, toneMapped: false });
  const side = TILE - SEAM;

  function tileGeometry(tile: number): BufferGeometry {
    const body = flat(new BoxGeometry(side, side, DEEP), '#8d99a8', white).translate(0, 0, DEEP / 2);
    const face = new PlaneGeometry(side - 0.006, side - 0.006);
    const uv = face.getAttribute('uv');
    const col = tile % cols;
    const row = Math.floor(tile / cols);
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (col + uv.getX(i)) / cols, 1 - ((row + 1 - uv.getY(i)) * PX) / full);
    face.setAttribute('color', new BufferAttribute(new Float32Array(uv.count * 3).fill(1), 3));
    face.translate(0, 0, DEEP + 0.001);
    const parts = [body, face];
    if (run.bolt === tile) {
      const z = DEEP + 0.002;
      // Un telaio d'acciaio e quattro viti: si capisce che non va da nessuna parte.
      for (const s of [-1, 1]) {
        parts.push(
          flat(new BoxGeometry(side, 0.012, 0.006), '#5b6573', white).translate(0, s * (side / 2 - 0.006), z),
          flat(new BoxGeometry(0.012, side - 0.024, 0.006), '#5b6573', white).translate(
            s * (side / 2 - 0.006),
            0,
            z,
          ),
        );
        for (const u of [-1, 1]) {
          const at = [u * (side / 2 - 0.019), s * (side / 2 - 0.019)] as const;
          parts.push(
            flat(new CylinderGeometry(0.016, 0.016, 0.007, 16), '#3a4250', white)
              .rotateX(Math.PI / 2)
              .translate(at[0], at[1], z + 0.002),
            flat(new CylinderGeometry(0.012, 0.012, 0.011, 16), '#dfe5ec', white)
              .rotateX(Math.PI / 2)
              .translate(at[0], at[1], z + 0.004),
            flat(new BoxGeometry(0.019, 0.0045, 0.002), '#2b313b', white)
              .rotateZ(u * s * 0.7)
              .translate(at[0], at[1], z + 0.01),
          );
        }
      }
    }
    return join(parts);
  }

  /** Il centro di una casella, nelle misure del totem. */
  const place = (at: number, out: Vector3, z = BACK) =>
    out.set(((at % cols) - (cols - 1) / 2) * TILE, top - (Math.floor(at / cols) + 0.5) * TILE, z);

  const tiles = Array.from({ length: cols * rows }, (_, tile) => add(tileGeometry(tile), skin));
  run.cells.forEach((tile, at) => place(at, tiles[tile]!.position));
  // Il pezzo che manca arriva solo quando il resto è a posto.
  tiles[blank]!.visible = false;

  // Il buco ha un filo di luce attorno.
  const rim = add(
    join(
      [-1, 1].flatMap((s) => [
        new BoxGeometry(side, 0.006, 0.004).translate(0, s * (side / 2 - 0.003), 0),
        new BoxGeometry(0.006, side - 0.012, 0.004).translate(s * (side / 2 - 0.003), 0, 0),
      ]),
    ),
    new MeshBasicMaterial({ color: '#59d8f0', toneMapped: false }),
  );

  // La mappa com'era: un quadro sul suo piantone.
  const cardAt = wholeTop - 0.02 - (cardHigh + WHOLE.title) / 2;
  const steel = (geometry: BufferGeometry) => geometry.translate(WHOLE.x, 0, BACK);
  add(
    join([
      steel(
        new BoxGeometry(WHOLE.width + 0.04, cardHigh + WHOLE.title + 0.04, 0.035).translate(0, cardAt, 0),
      ),
      steel(new CylinderGeometry(0.022, 0.022, wholeBottom, 12).translate(0, wholeBottom / 2, -0.005)),
      steel(new CylinderGeometry(0.14, 0.16, 0.035, 20).translate(0, 0.017, -0.005)),
    ]),
    new MeshStandardMaterial({ color: '#aeb7c2', roughness: 0.4, metalness: 0.75 }),
  );
  const cardPx = cols * PX;
  const titlePx = Math.round((cardPx * WHOLE.title) / WHOLE.width);
  const whole = keep(
    canvasTexture(cardPx, titlePx + mapHigh, (c) => {
      c.fillStyle = '#17212f';
      c.fillRect(0, 0, cardPx, titlePx);
      c.save();
      c.translate(0, titlePx);
      drawMap(c, t, cardPx, mapHigh);
      if (numbers) {
        c.font = '800 54px system-ui, sans-serif';
        for (let i = 0; i < blank + 1; i++) {
          const x = (i % cols) * PX + 74;
          const y = Math.floor(i / cols) * PX + 48;
          c.fillStyle = '#17212f';
          c.beginPath();
          c.arc(x, y, 36, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = '#ffffff';
          c.fillText(String(i + 1), x, y + 3);
        }
      }
      c.restore();
      c.fillStyle = '#ffffff';
      c.font = `800 ${Math.round(titlePx * 0.62)}px system-ui, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(t('mg-totem.whole'), cardPx / 2, titlePx / 2 + 3);
    }),
  );
  const card = add(new PlaneGeometry(WHOLE.width, cardHigh + WHOLE.title), lit(whole));
  card.position.set(WHOLE.x, cardAt, BACK + 0.019);

  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const ray = raycaster.ray.clone();
  const inverse = new Matrix4().copy(holder.matrixWorld).invert();
  const spot = new Vector3();
  const goal = new Vector3();
  /** Quanto è arrivato il pezzo che mancava, da 0 a 1. */
  let filled = 0;

  const corner = (x: number, y: number) => toWorld(new Vector3(x, y, FACE));

  return {
    scene,
    camera,
    contact: 0.3,
    /** Ciò che non deve mai uscire dallo schermo: la mappa intera, i tasselli, e il posto del conto. */
    subject: [
      corner(left, wholeTop),
      corner(left, wholeBottom - 0.09),
      corner(right, top + 0.015),
      corner(right, MIDDLE - tall / 2 - 0.015),
    ] as readonly Vector3[],
    /** La casella sotto il punto dello schermo (da -1 a 1), o -1. */
    pick(x: number, y: number): number {
      camera.updateMatrixWorld();
      raycaster.setFromCamera(pointer.set(x, y), camera);
      ray.copy(raycaster.ray).applyMatrix4(inverse);
      const along = (FACE - ray.origin.z) / ray.direction.z;
      ray.at(along, spot);
      const col = Math.floor((spot.x + wide / 2) / TILE);
      const row = Math.floor((top - spot.y) / TILE);
      return col >= 0 && col < cols && row >= 0 && row < rows ? row * cols + col : -1;
    },
    /** Il centro di una casella nel mondo. */
    at(cell: number): Vector3 {
      return toWorld(place(cell, goal, FACE));
    },
    point(cell: number): Vec3 {
      toWorld(place(cell, goal, FACE));
      return [goal.x, goal.y, goal.z];
    },
    /** Il centro del quadro con la mappa intera. */
    wholeSpot(): Vector3 {
      return toWorld(goal.set(WHOLE.x, cardAt, FACE));
    },
    /** Sotto il quadro: lì va il conto delle mosse. */
    countSpot(): Vector3 {
      return toWorld(goal.set(WHOLE.x, wholeBottom - 0.045, FACE));
    },
    /**
     * Un passo indietro, per quando sotto c'è l'esito: sugli schermi bassi la mappa deve poter diventare
     * piccola quanto basta per stargli sopra (l'inquadratura da sola si stringe solo fino a un certo punto).
     */
    stepBack(): void {
      const fov = field(tall * 1.9);
      if (camera.fov === fov) return;
      camera.fov = fov;
      camera.updateProjectionMatrix();
    },
    dim(): void {
      skin.color.setScalar(0.45);
    },
    draw(delta: number): void {
      people.update();
      const step = reducedMotion ? 1 : (TILE / 0.13) * delta;
      let moving = false;
      run.cells.forEach((tile, at) => {
        if (tile === blank) return;
        const node = tiles[tile]!;
        place(at, spot);
        const gone = node.position.distanceTo(spot);
        if (gone <= step) node.position.copy(spot);
        else {
          node.position.lerp(spot, step / gone);
          moving = true;
        }
      });
      const done = solved(run);
      rim.visible = !done && run.cells[bolt] !== blank;
      place(gapOf(run.cells), rim.position, BACK);
      if (!done || moving) return;
      // Il pezzo mancante scende al suo posto e le fessure si chiudono.
      filled = Math.min(1, filled + delta * (reducedMotion ? 99 : 1.8));
      const last = tiles[blank]!;
      last.visible = true;
      place(blank, last.position, BACK + (1 - filled) ** 2 * 0.25);
      const closed = 1 + (TILE / side - 1) * Math.max(0, filled * 2 - 1);
      for (const node of tiles) node.scale.set(closed, closed, 1);
    },
    dispose(): void {
      people.restore();
      restoreLight();
      scene.remove(holder);
      holder.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        node.geometry.dispose();
        (node.material as Material).dispose();
      });
      for (const texture of textures) texture.dispose();
      stage.release();
    },
  };
}
