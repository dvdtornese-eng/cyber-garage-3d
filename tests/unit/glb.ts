import { gunzipSync } from 'node:zlib';
import { GLB_EXTENSIONS, type ModelDefinition } from '../../src/contracts';

interface Gltf {
  extensionsUsed?: string[];
  nodes?: { name?: string; mesh?: number }[];
  meshes?: { primitives: { indices?: number; attributes: Record<string, number>; mode?: number }[] }[];
  accessors?: { count: number }[];
  animations?: { name?: string }[];
  images?: { mimeType?: string; bufferView?: number; uri?: string }[];
  bufferViews?: { byteOffset?: number; byteLength: number }[];
}

function readGlb(file: Buffer): { json: Gltf; binary: Buffer } {
  if (file.toString('latin1', 0, 4) !== 'glTF') throw new Error('non è un GLB');
  const length = file.readUInt32LE(12);
  return {
    json: JSON.parse(file.toString('utf8', 20, 20 + length)) as Gltf,
    binary: file.subarray(28 + length),
  };
}

/** Lato più lungo di un'immagine WebP, nei tre formati possibili. */
export function webpSize(image: Buffer): number {
  const kind = image.toString('latin1', 12, 16);
  if (kind === 'VP8X') return Math.max(image.readUIntLE(24, 3), image.readUIntLE(27, 3)) + 1;
  if (kind === 'VP8 ') return Math.max(image.readUInt16LE(26) & 0x3fff, image.readUInt16LE(28) & 0x3fff);
  if (kind === 'VP8L') {
    const bits = image.readUInt32LE(21);
    return Math.max(bits & 0x3fff, (bits >> 14) & 0x3fff) + 1;
  }
  throw new Error('WebP non riconosciuto');
}

/** Confronta un file GLB vero con la sua definizione. */
export function checkGlb(file: Buffer, model: ModelDefinition): string[] {
  // Il peso conta com'è sul disco, cioè quanto si scarica.
  const { json, binary } = readGlb(file[0] === 0x1f ? gunzipSync(file) : file);
  const problems: string[] = [];

  const kilobytes = Math.ceil(file.length / 1024);
  if (kilobytes > model.budget.kilobytes)
    problems.push(`pesa ${kilobytes} KB, massimo ${model.budget.kilobytes}`);

  let triangles = 0;
  for (const node of json.nodes ?? []) {
    if (node.mesh === undefined) continue;
    for (const { indices, attributes, mode = 4 } of json.meshes?.[node.mesh]?.primitives ?? []) {
      if (mode !== 4) problems.push('contiene primitive diverse dai triangoli');
      triangles += (json.accessors?.[indices ?? attributes.POSITION ?? -1]?.count ?? 0) / 3;
    }
  }
  if (triangles > model.budget.triangles)
    problems.push(`ha ${triangles} triangoli, massimo ${model.budget.triangles}`);

  for (const extension of json.extensionsUsed ?? [])
    if (!(GLB_EXTENSIONS as readonly string[]).includes(extension))
      problems.push(`usa ${extension}, non ammessa`);

  for (const image of json.images ?? []) {
    const view = json.bufferViews?.[image.bufferView ?? -1];
    if (!view || image.mimeType !== 'image/webp') {
      problems.push('ha una texture che non è WebP dentro il file');
      continue;
    }
    const size = webpSize(binary.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength));
    if (size > model.budget.textureSize)
      problems.push(`ha una texture da ${size} px, massimo ${model.budget.textureSize}`);
  }

  const nodes = new Set(json.nodes?.map((node) => node.name));
  for (const name of model.nodes ?? []) if (!nodes.has(name)) problems.push(`manca il nodo «${name}»`);
  const animations = new Set(json.animations?.map((animation) => animation.name));
  for (const name of model.animations ?? [])
    if (!animations.has(name)) problems.push(`manca l'animazione «${name}»`);
  return problems;
}
