import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { pack, sharedPictures } from '../../scripts/impacca.mjs';
import { unpack } from '../../src/rendering/unpack';

const FOLDER = 'src/assets/models/';
const files = readdirSync(FOLDER).filter((name) => name.endsWith('.glb'));
const read = (name: string) => readFileSync(FOLDER + name);
const { places, file } = sharedPictures(files.filter((name) => name.startsWith('room-')).map(read));

interface Json {
  accessors: {
    bufferView?: number;
    byteOffset?: number;
    count: number;
    type: string;
    componentType: number;
  }[];
  bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number }[];
}
const SIZE: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const BYTES: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

/** Il JSON e, in fila, tutti i byte che contano: quelli di riempimento fra una colonna e l'altra no. */
function contents(glb: Buffer) {
  const length = glb.readUInt32LE(12);
  const json = JSON.parse(glb.toString('utf8', 20, 20 + length)) as Json;
  const bin = glb.subarray(28 + length);
  const numeric = new Set(json.accessors.map((accessor) => accessor.bufferView));
  const pieces = json.bufferViews
    .filter((_, i) => !numeric.has(i))
    .map(({ byteOffset: at = 0, byteLength }) => bin.subarray(at, at + byteLength));
  for (const { bufferView, byteOffset = 0, count, type, componentType } of json.accessors) {
    // Un accessor sparso non ha una colonna sua: i suoi blocchi sono già fra quelli copiati interi.
    if (bufferView === undefined) continue;
    const view = json.bufferViews[bufferView]!;
    const size = SIZE[type]! * BYTES[componentType]!;
    for (let i = 0; i < count; i++) {
      const at = (view.byteOffset ?? 0) + byteOffset + i * (view.byteStride ?? size);
      pieces.push(bin.subarray(at, at + size));
    }
  }
  return { json, bytes: Buffer.concat(pieces) };
}

describe('modelli compressi', () => {
  it.each(files)('%s torna identico', async (name) => {
    const source = read(name);
    const packed = pack(source, places);
    expect(packed.length).toBeLessThan(source.length);
    const data = new Uint8Array(packed).buffer;
    const back = contents(Buffer.from(await unpack(data, () => Promise.resolve(new Uint8Array(file)))));
    const original = contents(source[0] === 0x1f ? gunzipSync(source) : source);
    expect(back.json).toEqual(original.json);
    expect(back.bytes.equals(original.bytes)).toBe(true);
  });
});
