import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

const FOLDER = 'src/assets/models';
/** Le mascotte hanno un modello nuovo in arrivo da un altro lavoro: si riscrivono con quello. */
const LATER = ['byte.glb', 'pixel.glb'];

interface Gltf {
  accessors: { bufferView?: number; componentType: number }[];
  bufferViews: { byteStride?: number }[];
}

describe('i vertici dei modelli', () => {
  // Attributi di tipo diverso intrecciati nello stesso blocco: three.js manda alla scheda una copia intera del blocco
  // per ogni tipo, e il Garage occupava quasi il triplo.
  it.each(readdirSync(FOLDER).filter((name) => name.endsWith('.glb') && !LATER.includes(name)))(
    'di %s stanno un tipo per blocco',
    (name) => {
      let file = readFileSync(`${FOLDER}/${name}`);
      if (file[0] === 0x1f) file = gunzipSync(file);
      const { accessors, bufferViews } = JSON.parse(
        file.toString('utf8', 20, 20 + file.readUInt32LE(12)),
      ) as Gltf;
      const types = new Map<number, Set<number>>();
      for (const { bufferView, componentType } of accessors)
        // Solo i blocchi con un passo sono intrecciati: gli altri si leggono ognuno per il suo tratto.
        if (bufferView !== undefined && bufferViews[bufferView]!.byteStride !== undefined)
          types.set(bufferView, (types.get(bufferView) ?? new Set()).add(componentType));
      const mixed = [...types.values()].filter((found) => found.size > 1);
      expect(mixed).toEqual([]);
    },
  );
});
