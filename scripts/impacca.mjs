// Comprime un GLB senza perdere niente e senza WebAssembly: ogni colonna di numeri diventa la differenza dal valore
// precedente, un byte alla volta, e poi gzip. Le foto che tornano in più stanze stanno una volta sola in un file comune.
// Lo usa la build (`vite.config.ts`); nel gioco riapre tutto `src/rendering/unpack.ts`.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

const MAGIC = 'CGPK';
const PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

const digest = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 12);

function open(source) {
  const glb = source[0] === 0x1f && source[1] === 0x8b ? gunzipSync(source) : source;
  const length = glb.readUInt32LE(12);
  const json = JSON.parse(glb.toString('utf8', 20, 20 + length));
  return { glb, json, bin: glb.subarray(28 + length) };
}

/** Riscrive i numeri di un accessor come differenze, prima tutti i byte bassi e poi gli alti. */
function columns(bin, at, [count, stride, parts, bytes, index]) {
  const out = Buffer.alloc(count * parts * bytes);
  const spare = 32 - bytes * 8;
  for (let part = 0; part < parts; part++) {
    let last = 0;
    for (let i = 0; i < count; i++) {
      const value = bin.readUIntLE(at + i * stride + part * bytes, bytes);
      const delta = ((value - last) << spare) >> spare;
      // Negli indici un vertice nuovo è quasi sempre il successivo: vale 0.
      if (!index) last = value;
      else if (value === last) last++;
      const code = (delta << 1) ^ (delta >> 31);
      for (let b = 0; b < bytes; b++) out[(part * bytes + b) * count + i] = (code >>> (8 * b)) & 255;
    }
  }
  return out;
}

/** `shared`: impronta → posizione delle foto nel file comune. */
export function pack(source, shared = new Map()) {
  const { glb, json, bin } = open(source);
  const { accessors = [], bufferViews = [], meshes = [] } = json;
  // Un GLB con dati che non sappiamo riordinare resta com'è, solo compresso.
  if (accessors.some((accessor) => (accessor.bufferView === undefined) !== Boolean(accessor.sparse)))
    return gzipSync(glb, { level: 9 });

  const indices = new Set(meshes.flatMap((mesh) => mesh.primitives.map((prim) => prim.indices)));
  const numeric = new Set(accessors.map((accessor) => accessor.bufferView));
  const blocks = new Map();
  const pieces = [];
  accessors.forEach((accessor, i) => {
    // Le forme del viso sono sparse: indici e valori si copiano come sono, con gli altri blocchi.
    if (accessor.sparse) return;
    const view = bufferViews[accessor.bufferView];
    const [parts, bytes] = [PARTS[accessor.type], BYTES[accessor.componentType]];
    const at = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    if (blocks.has(at)) return;
    const block = [accessor.count, view.byteStride ?? parts * bytes, parts, bytes, indices.has(i) ? 1 : 0];
    blocks.set(at, block);
    pieces.push(columns(bin, at, block));
  });
  const raw = [];
  bufferViews.forEach(({ byteOffset: at = 0, byteLength }, i) => {
    if (numeric.has(i)) return;
    const bytes = bin.subarray(at, at + byteLength);
    const place = shared.get(digest(bytes));
    raw.push(place === undefined ? [at, byteLength] : [at, byteLength, place]);
    if (place === undefined) pieces.push(bytes);
  });
  const head = Buffer.from(
    JSON.stringify({ size: bin.length, numbers: [...blocks].map((b) => b.flat()), raw, json }),
  );
  const start = Buffer.alloc(8);
  start.write(MAGIC);
  start.writeUInt32LE(head.length, 4);
  return gzipSync(Buffer.concat([start, head, ...pieces]), { level: 9 });
}

/** Le foto presenti in almeno due dei file dati, in fila, e dove si trova ognuna. */
export function sharedPictures(sources) {
  const found = new Map();
  for (const source of sources) {
    const { json, bin } = open(source);
    const views = new Set((json.images ?? []).map((image) => image.bufferView));
    for (const view of views) {
      const { byteOffset: at = 0, byteLength } = json.bufferViews[view];
      const bytes = bin.subarray(at, at + byteLength);
      const key = digest(bytes);
      found.set(key, { bytes, times: (found.get(key)?.times ?? 0) + 1 });
    }
  }
  const places = new Map();
  const pieces = [];
  let at = 0;
  for (const [key, { bytes, times }] of found) {
    if (times < 2) continue;
    places.set(key, at);
    pieces.push(bytes);
    at += bytes.length;
  }
  return { places, file: Buffer.concat(pieces) };
}

const EMPTY = '\0foto-comuni';

/** Plugin: nella build ogni `*.glb?url` diventa la sua copia compressa e `foto-comuni.bin?url` il file comune. */
export function packedModels(folder) {
  const cache = resolve('node_modules/.cache/modelli');
  let building = false;
  let common;
  const store = (name, bytes) => {
    const path = join(cache, digest(bytes), name);
    if (!existsSync(path)) {
      mkdirSync(dirname(path), { recursive: true });
      // Due build insieme non devono leggere un file scritto a metà.
      writeFileSync(`${path}.${process.pid}`, bytes);
      renameSync(`${path}.${process.pid}`, path);
    }
    return `${path}?url`;
  };
  const pictures = () =>
    (common ??= sharedPictures(
      readdirSync(folder)
        .filter((name) => name.startsWith('room-') && name.endsWith('.glb'))
        .sort()
        .map((name) => readFileSync(join(folder, name))),
    ));
  return {
    name: 'modelli-compressi',
    enforce: 'pre',
    configResolved(config) {
      building = config.command === 'build';
    },
    resolveId(id, importer) {
      if (id.endsWith('/foto-comuni.bin?url')) {
        // Fuori dalla build i modelli hanno le loro foto dentro.
        return building ? store('foto-comuni.bin', pictures().file) : EMPTY;
      }
      if (!building || !importer || !id.endsWith('.glb?url') || id.startsWith(cache)) return null;
      const path = resolve(dirname(importer), id.slice(0, -4));
      return store(basename(path), pack(readFileSync(path), pictures().places));
    },
    load: (id) => (id === EMPTY ? "export default ''" : null),
  };
}
