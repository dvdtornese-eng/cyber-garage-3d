// Alleggerisce i GLB (unisce i doppioni, toglie il superfluo, quantizza) senza estensioni che vogliono WebAssembly.
// Uso: LIBRERIE=<cartella con node_modules> node ottimizza.mjs <cartella in> <cartella out>
import { readdirSync, mkdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const richiedi = createRequire(resolve(process.env.LIBRERIE ?? '.', 'package.json'));
const { NodeIO, getBounds } = richiedi('@gltf-transform/core');
const { ALL_EXTENSIONS } = richiedi('@gltf-transform/extensions');
const { dedup, prune, resample, weld, quantize } = richiedi('@gltf-transform/functions');

const [, , entrata, uscita] = process.argv;
mkdirSync(uscita, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

// Toglie le tracce ferme sulla posa di riposo e scrive le rotazioni in interi a 16 bit (glTF di base).
function asciugaAnimazioni(doc) {
  const fatti = new Set();
  for (const a of doc.getRoot().listAnimations()) {
    for (const c of a.listChannels()) {
      const nodo = c.getTargetNode(),
        via = c.getTargetPath(),
        s = c.getSampler(),
        out = s.getOutput();
      const riposo =
        via === 'translation'
          ? nodo.getTranslation()
          : via === 'rotation'
            ? nodo.getRotation()
            : nodo.getScale();
      const v = [];
      let fermo = true;
      for (let i = 0; i < out.getCount() && fermo; i++) {
        out.getElement(i, v);
        const segno = via === 'rotation' && v.reduce((t, x, k) => t + x * riposo[k], 0) < 0 ? -1 : 1;
        fermo = v.every((x, k) => Math.abs(x * segno - riposo[k]) < 1e-4);
      }
      if (fermo) {
        c.dispose();
        continue;
      }
      if (via === 'rotation' && !fatti.has(out) && out.getComponentType() === 5126) {
        fatti.add(out);
        const interi = Int16Array.from(out.getArray(), (x) =>
          Math.round(Math.max(-1, Math.min(1, x)) * 32767),
        );
        out.setArray(interi).setNormalized(true);
      }
    }
    for (const s of a.listSamplers())
      if (s.listParents().every((p) => p.propertyType !== 'AnimationChannel')) s.dispose();
  }
}
for (const f of readdirSync(entrata)
  .filter((f) => f.endsWith('.glb'))
  .sort()) {
  const doc = await io.read(join(entrata, f));
  await doc.transform(
    dedup(),
    resample({ tolerance: 0.001 }),
    weld(),
    quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8, quantizeWeight: 8 }),
  );
  asciugaAnimazioni(doc);
  await doc.transform(dedup(), prune({ keepLeaves: true, keepAttributes: true }));
  await io.write(join(uscita, f), doc);
  let tri = 0;
  for (const m of doc.getRoot().listMeshes())
    for (const p of m.listPrimitives()) tri += (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3;
  const b = getBounds(doc.getRoot().listScenes()[0]);
  console.log(
    f,
    'triangoli',
    tri,
    'KB',
    Math.ceil(statSync(join(uscita, f)).size / 1024),
    'estensioni',
    doc
      .getRoot()
      .listExtensionsUsed()
      .map((e) => e.extensionName)
      .join(',') || '-',
    'ingombro',
    b.min.map((v) => v.toFixed(1)).join(' '),
    '/',
    b.max.map((v) => v.toFixed(1)).join(' '),
  );
}
