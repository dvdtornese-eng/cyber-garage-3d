// Toglie la compressione meshopt dai movimenti di Mesh2Motion, che Blender non legge.
// Uso: LIBRERIE=<cartella con @gltf-transform e meshoptimizer> node movimenti.mjs <uscita> <file.glb ...>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { basename } from 'node:path';
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const [out, ...files] = process.argv.slice(2);
for (const f of files) {
  const d = await io.read(f);
  for (const e of d.getRoot().listExtensionsUsed())
    if (e.extensionName === 'EXT_meshopt_compression') e.dispose();
  await io.write(out + '/' + basename(f), d);
}
