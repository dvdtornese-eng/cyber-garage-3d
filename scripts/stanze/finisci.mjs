// Quantizza la stanza uscita da Blender, senza estensioni che vogliono WebAssembly.
// Uso: LIBRERIE=<cartella con node_modules> node finisci.mjs <entrata.glb> <uscita.glb>
import { statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const need = createRequire(resolve(process.env.LIBRERIE ?? '.', 'package.json'));
const { NodeIO, VertexLayout } = need('@gltf-transform/core');
const { ALL_EXTENSIONS } = need('@gltf-transform/extensions');
const { dedup, prune, quantize, weld } = need('@gltf-transform/functions');

const [, , from, to] = process.argv;
// Un attributo per blocco: intrecciati, la scheda grafica ne riceve una copia intera per ogni tipo di numero.
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).setVertexLayout(VertexLayout.SEPARATE);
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
// I vetri restano in metri: il motore ne legge gli angoli per sapere da dove si guarda fuori.
for (const node of root.listNodes()) {
  if (!node.getName().startsWith('vetro')) continue;
  const matrix = node.getWorldMatrix();
  for (const prim of node.getMesh().listPrimitives()) {
    const stored = prim.getAttribute('POSITION');
    const metres = new Float32Array(stored.getCount() * 3);
    for (let i = 0; i < stored.getCount(); i++) {
      const [x, y, z] = stored.getElement(i, []);
      for (let k = 0; k < 3; k++)
        metres[i * 3 + k] = matrix[k] * x + matrix[4 + k] * y + matrix[8 + k] * z + matrix[12 + k];
    }
    prim.setAttribute('POSITION', stored.clone().setNormalized(false).setArray(metres));
  }
  node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
}
await doc.transform(prune({ keepAttributes: true }));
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
