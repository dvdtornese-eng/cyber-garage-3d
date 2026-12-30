import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { content } from '../../src/content';
import type { ModelDefinition } from '../../src/contracts';
import { checkGlb } from './glb';

const FOLDER = 'src/assets/models';
const files = existsSync(FOLDER)
  ? readdirSync(FOLDER, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.glb'))
  : [];
const pathOf = (model: ModelDefinition) =>
  decodeURIComponent(model.url).replace(/^\//, '').replace(/\?.*$/, '');

describe('file GLB', () => {
  it.each([...content.models.values()].map((model) => [model.id, model] as const))(
    '%s rispetta la definizione',
    (_id, model) => {
      expect(checkGlb(readFileSync(pathOf(model)), model)).toEqual([]);
    },
  );

  it('sono tutti dichiarati, con licenza', () => {
    const declared = new Set([...content.models.values()].map((model) => basename(pathOf(model))));
    expect(files.filter((file) => !declared.has(basename(join(FOLDER, file))))).toEqual([]);
  });
});

describe('controllo dei GLB', () => {
  const glb = (json: object) => {
    const text = Buffer.from(JSON.stringify(json));
    const header = Buffer.alloc(20);
    header.write('glTF', 'latin1');
    header.writeUInt32LE(2, 4);
    header.writeUInt32LE(20 + text.length, 8);
    header.writeUInt32LE(text.length, 12);
    header.write('JSON', 16, 'latin1');
    return Buffer.concat([header, text]);
  };
  const model = {
    id: 'x',
    url: '',
    kind: 'prop',
    credit: { author: 'original', license: 'original' },
    budget: { triangles: 10, kilobytes: 10, textureSize: 512 },
    nodes: ['lid'],
    animations: ['open'],
  } satisfies ModelDefinition;

  it('accetta un file giusto', () => {
    const file = glb({
      nodes: [{ name: 'lid', mesh: 0 }],
      meshes: [{ primitives: [{ indices: 0, attributes: {} }] }],
      accessors: [{ count: 30 }],
      animations: [{ name: 'open' }],
    });
    expect(checkGlb(file, model)).toEqual([]);
  });

  it('segnala peso, estensioni, texture, nodi e animazioni', () => {
    const file = glb({
      extensionsUsed: ['KHR_draco_mesh_compression'],
      nodes: [{ mesh: 0 }, { mesh: 0 }],
      meshes: [{ primitives: [{ indices: 0, attributes: {} }] }],
      accessors: [{ count: 30 }],
      images: [{ mimeType: 'image/png', bufferView: 0 }],
    });
    expect(checkGlb(file, model)).toHaveLength(5);
  });
});
