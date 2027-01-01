// Dopo finisci.mjs, per Elettronica: al posto delle foglie a rombo del cortile mette schede di foglie, con la luce che
// Blender ha cotto sulle foglie tolte. Il disegno della scheda è quello del rampicante della pergola.
// Uso: LIBRERIE=<cartella con node_modules> node foglie.mjs <stanza.glb>
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

const need = createRequire(resolve(process.env.LIBRERIE ?? '.', 'package.json'));
const { NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS } = need('@gltf-transform/extensions');
const { prune } = need('@gltf-transform/functions');

const GRASS = 8; // officina.py
const FULL = [0.105, 0.29, 0.051]; // il verde medio della scheda, lineare
const SUN = [0.56, 0.5, 0.3]; // foglie verde caldo, non menta
const [, , file] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.readBinary(new Uint8Array(gunzipSync(readFileSync(file))));
const root = doc.getRoot();
const node = root.listNodes().find((n) => n.getName() === 'vertici-cortile-colori');
const prim = node.getMesh().listPrimitives()[0];
const [position, surface, color, light] = ['POSITION', '_SURFACE', 'COLOR_0', '_LUCE'].map((name) =>
  prim.getAttribute(name),
);
const index = prim.getIndices().getArray();
const [move, grow] = [node.getTranslation(), node.getScale()];
const at = (i) => position.getElement(i, []).map((v, k) => v * grow[k] + move[k]);

// Ogni foglia è un quadrilatero: due triangoli di fila.
const kept = [];
const leaves = [];
for (let i = 0; i < index.length; i += 3) {
  const corners = [index[i], index[i + 1], index[i + 2]];
  if (surface.getScalar(corners[0]) !== GRASS) {
    kept.push(...corners);
    continue;
  }
  const points = corners.map(at);
  const middle = [0, 1, 2].map((k) => (points[0][k] + points[1][k] + points[2][k]) / 3);
  const long = Math.max(...points.map((p) => Math.hypot(...p.map((v, k) => v - points[0][k]))));
  leaves.push({
    middle,
    long,
    color: color.getElement(corners[0], []),
    light: light.getElement(corners[0], []),
  });
}
if (!leaves.length) throw new Error('Foglie già sostituite.');

let seed = 23;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const order = leaves.map((leaf) => [random(), leaf]).sort((a, b) => a[0] - b[0]);
const cards = [];
for (const [, leaf] of order) {
  const thin = leaf.long < 0.112; // i tralci
  const gap = thin ? 0.075 : 0.14;
  if (cards.some(({ middle }) => Math.hypot(...middle.map((v, k) => v - leaf.middle[k])) < gap)) continue;
  // La luce di una foglia sola macchia: si prende la media di quelle intorno.
  const near = leaves.filter(({ middle }) => Math.hypot(...middle.map((v, k) => v - leaf.middle[k])) < 0.14);
  const mean = (key) =>
    leaf[key].map((_, k) => near.reduce((sum, other) => sum + other[key][k], 0) / near.length);
  cards.push({
    middle: leaf.middle,
    size: thin ? 0.2 : Math.min(0.5, 0.2 + leaf.long * 1.25),
    own: leaf.color,
    color: mean('color'),
    light: mean('light'),
  });
}

const low = [0, 1, 2].map((k) => Math.min(...cards.map((c) => c.middle[k] - c.size)));
const high = [0, 1, 2].map((k) => Math.max(...cards.map((c) => c.middle[k] + c.size)));
const centre = low.map((v, k) => (v + high[k]) / 2);
const half = Math.max(...low.map((v, k) => (high[k] - v) / 2));
const out = { POSITION: [], NORMAL: [], TEXCOORD_0: [], COLOR_0: [], _LUCE: [] };
const faces = [];
const back = Math.min(...cards.map((c) => c.middle[0]));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => a.map((v) => v / Math.hypot(...a));
cards.forEach((card, i) => {
  // Verso la stanza (+X), un po' in su, ognuna storta a modo suo.
  const normal = unit([1, 0.25 + (random() - 0.5) * 1.1, (random() - 0.5) * 1.3]);
  const side = unit(cross([0, 1, 0], normal));
  const up = cross(normal, side);
  const turn = random() * Math.PI * 2;
  const axis = [Math.cos(turn), Math.sin(turn)];
  // In fondo è scuro, le punte verso la stanza prendono il sole.
  const depth = Math.min(1, Math.max(0, (card.middle[0] - back) / 0.2));
  const shade = (0.3 + 0.7 * depth) * (0.75 + random() * 0.4);
  const tint = SUN.map((v, k) =>
    Math.min(1, (v * shade * (card.color[k] * 0.5 + card.own[k] * 0.5)) / FULL[k]),
  );
  for (const [u, v] of [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]) {
    const [a, b] = [(u - 0.5) * card.size, (v - 0.5) * card.size];
    const [x, y] = [a * axis[0] - b * axis[1], a * axis[1] + b * axis[0]];
    for (let k = 0; k < 3; k++) {
      const metres = card.middle[k] + side[k] * x + up[k] * y;
      out.POSITION.push(Math.round(((metres - centre[k]) / half) * 32767));
      out.NORMAL.push(Math.round(normal[k] * 127));
      out.COLOR_0.push(Math.round(tint[k] * 255));
    }
    out.COLOR_0.push(255);
    out.TEXCOORD_0.push(u * 65535, v * 65535);
    out._LUCE.push(...card.light.map((value) => Math.round(value * 255)));
  }
  faces.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
});

const buffer = root.listBuffers()[0];
const lightType = light.getType();
const accessor = (name, type, Array_, normalized = true) =>
  doc
    .createAccessor(name)
    .setType(type)
    .setArray(Array_.from(out[name]))
    .setNormalized(normalized)
    .setBuffer(buffer);
const leafy = doc
  .createMaterial('foglie')
  .setAlphaMode('MASK')
  .setAlphaCutoff(0.45)
  .setDoubleSided(true)
  .setRoughnessFactor(0.8)
  .setMetallicFactor(0);
const patch = doc
  .createPrimitive()
  .setMaterial(leafy)
  .setIndices(
    doc.createAccessor('faces').setType('SCALAR').setArray(Uint16Array.from(faces)).setBuffer(buffer),
  )
  .setAttribute('POSITION', accessor('POSITION', 'VEC3', Int16Array))
  .setAttribute('NORMAL', accessor('NORMAL', 'VEC3', Int8Array))
  .setAttribute('TEXCOORD_0', accessor('TEXCOORD_0', 'VEC2', Uint16Array))
  .setAttribute('COLOR_0', accessor('COLOR_0', 'VEC4', Uint8Array))
  .setAttribute('_LUCE', accessor('_LUCE', lightType, Uint8Array));
const name = 'vertici-cortile-foglie';
const added = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(patch));
added.setTranslation(centre).setScale([half, half, half]);
(node.getParentNode() ?? root.listScenes()[0]).addChild(added);

// I vertici delle foglie tolte se ne vanno con loro.
const used = [...new Set(kept)].sort((a, b) => a - b);
const renamed = new Map(used.map((old, i) => [old, i]));
for (const semantic of prim.listSemantics()) {
  const stored = prim.getAttribute(semantic);
  const wide = stored.getElementSize();
  const array = new (stored.getArray().constructor)(used.length * wide);
  used.forEach((old, i) => {
    for (let k = 0; k < wide; k++) array[i * wide + k] = stored.getArray()[old * wide + k];
  });
  prim.setAttribute(semantic, stored.clone().setArray(array));
}
prim.setIndices(
  prim
    .getIndices()
    .clone()
    .setArray(Uint16Array.from(kept.map((old) => renamed.get(old)))),
);
await doc.transform(prune({ keepAttributes: true }));
writeFileSync(file, gzipSync(await io.writeBinary(doc), { level: 9 }));
console.log(`${leaves.length / 2} foglie tolte, ${cards.length} schede`);
