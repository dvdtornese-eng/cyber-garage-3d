// Riapre i modelli compressi dalla build (`scripts/impacca.mjs`): differenze per colonne dentro gzip, senza WebAssembly.

interface Head {
  size: number;
  /** Posizione, quanti, passo, componenti, byte per componente, 1 se sono indici. */
  numbers: [number, number, number, number, number, number][];
  /** Posizione, lunghezza e, se la foto sta nel file comune, dove. */
  raw: [number, number, number?][];
  json: object;
}

const MAGIC = 0x4b504743; // «CGPK»
const GLTF = 0x46546c67;

/** Il contenuto di un GLB, qualunque sia la forma in cui arriva. */
export async function unpack(file: ArrayBuffer, shared: () => Promise<Uint8Array>): Promise<ArrayBuffer> {
  let data = file;
  const [first, second] = new Uint8Array(data, 0, 2);
  if (first === 0x1f && second === 0x8b)
    data = await new Response(
      new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer();
  const start = new DataView(data);
  if (start.getUint32(0, true) !== MAGIC) return data;

  const packed = new Uint8Array(data);
  let from = 8 + start.getUint32(4, true);
  const { size, numbers, raw, json } = JSON.parse(new TextDecoder().decode(packed.subarray(8, from))) as Head;
  const text = new TextEncoder().encode(JSON.stringify(json));
  const length = Math.ceil(text.length / 4) * 4;
  const glb = new Uint8Array(28 + length + size);
  const header = new DataView(glb.buffer);
  [GLTF, 2, glb.length, length, 0x4e4f534a].forEach((value, i) => header.setUint32(i * 4, value, true));
  glb.fill(32, 20, 20 + length).set(text, 20);
  header.setUint32(20 + length, size, true);
  header.setUint32(24 + length, 0x004e4942, true);
  const bin = glb.subarray(28 + length);

  for (const [at, count, stride, parts, bytes, index] of numbers)
    for (let part = 0; part < parts; part++) {
      let last = 0;
      for (let i = 0; i < count; i++) {
        let code = 0;
        for (let b = 0; b < bytes; b++) code |= packed[from + b * count + i]! << (8 * b);
        const value = last + ((code >>> 1) ^ -(code & 1));
        if (!index) last = value;
        else if (code === 0) last++;
        for (let b = 0; b < bytes; b++) bin[at + i * stride + part * bytes + b] = value >>> (8 * b);
      }
      from += count * bytes;
    }
  const pictures = raw.some(([, , place]) => place !== undefined) ? await shared() : packed;
  for (const [at, size, place] of raw) {
    if (place === undefined) {
      bin.set(packed.subarray(from, from + size), at);
      from += size;
    } else bin.set(pictures.subarray(place, place + size), at);
  }
  return glb.buffer;
}
