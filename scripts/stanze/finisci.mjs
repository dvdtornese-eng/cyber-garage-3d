// Quantizza la stanza uscita da Blender, senza estensioni che vogliono WebAssembly.
// Uso: LIBRERIE=<cartella con node_modules> node finisci.mjs <entrata.glb> <uscita.glb>
import { statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const need = createRequire(resolve(process.env.LIBRERIE ?? '.', 'package.json'));
const { NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS } = need('@gltf-transform/extensions');
const { dedup, prune, quantize, weld } = need('@gltf-transform/functions');

const [, , from, to] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(from);
const root = doc.getRoot();
// L'occlusione e la luce propria sono già nella luce cotta.
for (const material of root.listMaterials()) material.setOcclusionTexture(null);
await doc.transform(
  dedup(),
  weld(),
  prune({ keepAttributes: true }),
  quantize({
    quantizePosition: 14,
    quantizeNormal: 8,
    quantizeTexcoord: 13,
    quantizeColor: 8,
    quantizeGeneric: 8,
  }),
);
for (const material of root.listMaterials()) {
  for (const extension of material.listExtensions()) material.setExtension(extension.extensionName, null);
}
for (const extension of root.listExtensionsUsed())
  if (extension.extensionName.startsWith('KHR_materials')) extension.dispose();
for (const mesh of root.listMeshes())
  for (const prim of mesh.listPrimitives()) {
    // L'indice della superficie è un numero piccolo e intero.
    const kind = prim.getAttribute('_SURFACE');
    kind?.setArray(Uint8Array.from(kind.getArray()));
  }
await doc.transform(prune({ keepAttributes: true }));
writeFileSync(to, gzipSync(await io.writeBinary(doc), { level: 9 }));

const kb = (bytes) => `${Math.round(bytes / 1024)} KB`;
const pictures = root.listTextures().reduce((sum, texture) => sum + texture.getImage().byteLength, 0);
let triangles = 0;
for (const mesh of root.listMeshes())
  for (const prim of mesh.listPrimitives())
    triangles += (prim.getIndices() ?? prim.getAttribute('POSITION')).getCount() / 3;
console.log(
  `${kb(statSync(to).size)}, foto ${kb(pictures)}, ${triangles} triangoli, ${root.listMeshes().length} disegni`,
);
console.log(
  root
    .listExtensionsUsed()
    .map((extension) => extension.extensionName)
    .join(' '),
);
