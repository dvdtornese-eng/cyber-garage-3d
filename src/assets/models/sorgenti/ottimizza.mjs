// Alleggerisce i GLB (unisce i doppioni, toglie il superfluo, quantizza) senza estensioni che vogliono WebAssembly.
// Uso: LIBRERIE=<cartella con node_modules> node ottimizza.mjs <cartella in> <cartella out>
import { readdirSync, mkdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const richiedi = createRequire(resolve(process.env.LIBRERIE ?? '.', 'package.json'));
const { NodeIO, VertexLayout, getBounds } = richiedi('@gltf-transform/core');
const { ALL_EXTENSIONS } = richiedi('@gltf-transform/extensions');
const { dedup, prune, resample, weld, quantize } = richiedi('@gltf-transform/functions');

const [, , entrata, uscita] = process.argv;
mkdirSync(uscita, { recursive: true });
// Un attributo per blocco: intrecciati, la scheda grafica ne riceve una copia intera per ogni tipo di numero.
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).setVertexLayout(VertexLayout.SEPARATE);

// Toglie le tracce ferme sulla posa di riposo e scrive le rotazioni in interi a 16 bit (glTF di base).
function asciugaAnimazioni(doc) {
  const fatti = new Set();
  for (const a of doc.getRoot().listAnimations()) {
    for (const c of a.listChannels()) {
      if (c.getTargetPath() === 'weights') continue;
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
// La bocca parla e sorride dentro i movimenti: pesi delle forme «mouth-open» e «smile» (dove il modello le ha).
const VISO = {
  talk: { parla: 1, sorriso: 0.3 },
  'sit-talk': { parla: 1, sorriso: 0.3 },
  wave: { sorriso: 1 },
  cheer: { parla: 0.6, sorriso: 1 },
};
const PASSO = 1 / 24;

// Sillabe di durata e ampiezza diverse, con qualche pausa: sempre uguali per lo stesso nome.
function voce(durata, seme) {
  let stato = [...seme].reduce((t, c) => (t * 31 + c.charCodeAt(0)) >>> 0, 7);
  const caso = () => (stato = (Math.imul(stato, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const sillabe = [];
  for (let t = 0.06, n = 0; t < durata - 0.2; n++) {
    const lunga = 0.14 + 0.1 * caso();
    sillabe.push([t, lunga, 0.4 + 0.6 * caso()]);
    t += lunga + (n % 6 === 5 ? 0.22 : 0);
  }
  return (t) => {
    const s = sillabe.find(([da, lunga]) => t >= da && t < da + lunga);
    return s ? s[2] * Math.sin((Math.PI * (t - s[0])) / s[1]) : 0;
  };
}

// La mano rilassata diventa la posa di partenza delle dita, e nei movimenti che non le usano le tracce si tolgono:
// senza traccia l'osso resta com'è nel file. Dimezza quasi il peso di ogni movimento in più.
const DITA = /^(thumb|index|middle|ring|pinky)_/;
const DITA_VIVE = new Set(['talk', 'wave', 'sit-work', 'drink', 'sit-talk']);
function maniRilassate(doc) {
  const animazioni = doc.getRoot().listAnimations();
  const fermo = animazioni.find((a) => a.getName() === 'idle');
  if (!fermo) return;
  for (const c of fermo.listChannels()) {
    const nodo = c.getTargetNode();
    if (DITA.test(nodo.getName()) && c.getTargetPath() === 'rotation')
      nodo.setRotation(c.getSampler().getOutput().getElement(0, []));
  }
  for (const a of animazioni) {
    if (DITA_VIVE.has(a.getName())) continue;
    for (const c of a.listChannels()) {
      if (!DITA.test(c.getTargetNode().getName()) || c.getTargetPath() !== 'rotation') continue;
      const riposo = c.getTargetNode().getRotation();
      const out = c.getSampler().getOutput();
      const vicina = Array.from({ length: out.getCount() }, (_, i) => out.getElement(i, [])).every(
        (q) => Math.abs(q.reduce((t, x, k) => t + x * riposo[k], 0)) > Math.cos((8 * Math.PI) / 180),
      );
      if (vicina) c.dispose();
    }
  }
}

// Chi sta seduto e risponde resta seduto: «sit-talk» è «sit» con la bocca che parla (gli stessi dati, senza peso in più).
function parlaDaSeduto(doc) {
  const animazioni = doc.getRoot().listAnimations();
  const seduto = animazioni.find((a) => a.getName() === 'sit');
  if (!seduto || animazioni.some((a) => a.getName() === 'sit-talk')) return;
  const copia = doc.createAnimation('sit-talk');
  for (const c of seduto.listChannels()) {
    const s = c.getSampler();
    const campione = doc
      .createAnimationSampler()
      .setInput(s.getInput())
      .setOutput(s.getOutput())
      .setInterpolation(s.getInterpolation());
    copia
      .addSampler(campione)
      .addChannel(
        doc
          .createAnimationChannel()
          .setTargetNode(c.getTargetNode())
          .setTargetPath(c.getTargetPath())
          .setSampler(campione),
      );
  }
}

function animaViso(doc, nome) {
  const buffer = doc.getRoot().listBuffers()[0];
  for (const nodo of doc.getRoot().listNodes()) {
    const forme = nodo.getMesh()?.getExtras().targetNames;
    if (!forme?.includes('mouth-open')) continue;
    // il gioco chiama «npc-<id>» il contenitore della persona: nodo e maglia con lo stesso nome non riceverebbero i pesi
    if (nodo.getName().startsWith('npc-')) {
      nodo.getMesh().setName(`${nodo.getName()}-maglia`);
      nodo.setName(`${nodo.getName()}-corpo`);
    }
    // Forme sparse (si scrivono i soli punti che si muovono) e in virgola: gltf-transform 4 scrive zeri
    // nelle sparse a interi normalizzati.
    for (const p of nodo.getMesh().listPrimitives())
      for (const t of p.listTargets()) {
        const dati = t.getAttribute('POSITION');
        if (dati.getNormalized())
          dati.setArray(Float32Array.from(dati.getArray(), (x) => x / 32767)).setNormalized(false);
        dati.setSparse(true);
      }
    parlaDaSeduto(doc);
    for (const a of doc.getRoot().listAnimations()) {
      const come = VISO[a.getName()];
      if (!come) continue;
      const durata = Math.max(...a.listSamplers().map((s) => s.getInput().getMax([])[0]));
      const quanti = come.parla ? Math.round(durata / PASSO) + 1 : 2;
      const tempi = Float32Array.from({ length: quanti }, (_, i) => (durata * i) / (quanti - 1));
      const bocca = come.parla ? voce(durata, nome + a.getName()) : () => 0;
      const pesi = new Uint8Array(quanti * forme.length);
      tempi.forEach((t, i) => {
        pesi[i * forme.length + forme.indexOf('mouth-open')] = Math.round(255 * (come.parla ?? 0) * bocca(t));
        pesi[i * forme.length + forme.indexOf('smile')] = Math.round(255 * come.sorriso);
      });
      const campione = doc
        .createAnimationSampler()
        .setInput(doc.createAccessor().setArray(tempi).setBuffer(buffer))
        .setOutput(doc.createAccessor().setArray(pesi).setNormalized(true).setBuffer(buffer));
      a.addSampler(campione).addChannel(
        doc.createAnimationChannel().setTargetNode(nodo).setTargetPath('weights').setSampler(campione),
      );
    }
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
  maniRilassate(doc);
  asciugaAnimazioni(doc);
  await doc.transform(dedup(), prune({ keepLeaves: true, keepAttributes: true }));
  animaViso(doc, f);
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
