// Riduce i triangoli degli originali con meshoptimizer. Le foto restano intere: le rimpicciolisce Blender una volta sola.
// Uso: LIBRERIE=<cartella con node_modules> node riduci.mjs elettronica.json <originali> <ridotti>
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const need = createRequire(resolve(process.env.LIBRERIE ?? '.', 'package.json'));
const { NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS } = need('@gltf-transform/extensions');
const { weld, simplifyPrimitive, prune, dedup } = need('@gltf-transform/functions');
const { MeshoptSimplifier } = need('meshoptimizer');
await MeshoptSimplifier.ready;
// I pezzetti staccati e minuscoli si tolgono: da un metro non si vedono.
const simplifier = {
  ready: MeshoptSimplifier.ready,
  simplify: (index, position, stride, count, error, flags = []) =>
    MeshoptSimplifier.simplify(index, position, stride, count, error, [...flags, 'Prune']),
};

const [, , list, from, to] = process.argv;
mkdirSync(to, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const trianglesOf = (prim) => (prim.getIndices() ?? prim.getAttribute('POSITION')).getCount() / 3;

for (const [name, { triangoli, da }] of Object.entries(JSON.parse(readFileSync(list, 'utf8')).modelli)) {
  // I modelli nostri sono già leggeri.
  if (da) {
    copyFileSync(da, join(to, `${name}.glb`));
    continue;
  }
  const doc = await io.read(join(from, name, `${name}.gltf`));
  await doc.transform(dedup(), weld());
  const prims = doc
    .getRoot()
    .listMeshes()
    .flatMap((mesh) => mesh.listPrimitives());
  const before = prims.reduce((sum, prim) => sum + trianglesOf(prim), 0);
  // Il terriccio è fatto di briciole, le foglie sono già essenziali.
  const share = (prim) => {
    const name = prim.getMaterial()?.getName() ?? '';
    const crumbs = trianglesOf(prim) > 40_000;
    return trianglesOf(prim) * (/leaves/.test(name) ? 2 : crumbs ? 0.02 : 1);
  };
  const total = prims.reduce((sum, prim) => sum + share(prim), 0);
  for (const prim of prims) {
    const target = Math.max(40, (triangoli * share(prim)) / total);
    simplifyPrimitive(prim, {
      simplifier,
      ratio: Math.min(1, target / trianglesOf(prim)),
      error: 0.1,
      lockBorder: false,
    });
  }
  await doc.transform(prune());
  await io.write(join(to, `${name}.glb`), doc);
  console.log(
    name,
    before,
    '→',
    prims.reduce((sum, prim) => sum + trianglesOf(prim), 0),
  );
}
