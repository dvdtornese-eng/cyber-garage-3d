import { Bone, BoxGeometry, Group, Mesh, MeshBasicMaterial, Skeleton, SkinnedMesh } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { ModelDefinition } from '../../src/contracts';
import { disposeTree } from '../../src/rendering/dispose';
import { createModelCache } from '../../src/rendering/models';
import { createAutoQuality, pixelRatioFor, startingLevel } from '../../src/rendering/quality';

const setup = () => {
  const geometry = new BoxGeometry();
  const disposed = vi.fn();
  geometry.addEventListener('dispose', disposed);
  const scene = new Group().add(new Mesh(geometry, new MeshBasicMaterial()));
  const load = vi.fn(async () => ({ scene, animations: [] }));
  const cache = createModelCache(
    new Map([['tree', { id: 'tree', url: 'tree.glb' } as ModelDefinition]]),
    load,
  );
  return { cache, load, disposed };
};

describe('modelli condivisi', () => {
  it('scarica una volta e libera solo quando nessuno li usa più', async () => {
    const { cache, load, disposed } = setup();
    const [first, second] = [cache.scope(), cache.scope()];
    const [a] = await Promise.all([first.load('tree'), first.load('tree'), second.load('tree')]);
    expect(load).toHaveBeenCalledOnce();
    disposeTree(a!.root);
    first.dispose();
    await Promise.resolve();
    expect(disposed).not.toHaveBeenCalled();
    second.dispose();
    await vi.waitFor(() => expect(disposed).toHaveBeenCalledOnce());
    expect(cache.size).toBe(0);
  });

  it('le parti di un personaggio hanno un solo scheletro, liberato anche se il modello è già fuori scena', async () => {
    const { cache, load } = setup();
    const bone = new Bone();
    const skeleton = new Skeleton([bone]);
    const parts = [0, 1].map(() => new SkinnedMesh(new BoxGeometry(), new MeshBasicMaterial()));
    const scene = new Group().add(bone, ...parts);
    parts.forEach((part) => part.bind(skeleton));
    load.mockResolvedValue({ scene: scene as never, animations: [] });
    const scope = cache.scope();
    const { root } = await scope.load('tree');
    const [, a, b] = root.children as [Bone, SkinnedMesh, SkinnedMesh];
    expect(a.skeleton).toBe(b.skeleton);
    expect(a.skeleton).not.toBe(skeleton);
    const freed = vi.spyOn(a.skeleton, 'dispose');
    root.removeFromParent();
    scope.dispose();
    expect(freed).toHaveBeenCalledOnce();
  });

  it('se un file manca mette un segnaposto e lo segnala', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const scope = setup().cache.scope();
    expect((await scope.load('nope')).placeholder).toBe(true);
    expect(error).toHaveBeenCalled();
    scope.dispose();
  });
});

describe('qualità automatica', () => {
  const run = (delta: number, frames: number) => {
    const adapt = createAutoQuality();
    let level: 'low' | 'medium' | 'high' = 'high';
    for (let i = 0; i < frames; i++) level = adapt(level, delta);
    return level;
  };
  it('resta alta se il computer regge', () => expect(run(1 / 60, 2000)).toBe('high'));
  it('scende un gradino dopo due finestre lente', () => expect(run(1 / 25, 180)).toBe('medium'));
  it('si ferma al minimo', () => expect(run(1 / 15, 5000)).toBe('low'));
  it('ignora le pause lunghe', () => expect(run(1, 5000)).toBe('high'));
});

describe('qualità di partenza', () => {
  it('è alta sui computer capaci e scende su quelli lenti', () => {
    expect(startingLevel('ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Pro)', 12)).toBe('high');
    expect(startingLevel('ANGLE (NVIDIA GeForce GTX 1650 Direct3D11)', 8)).toBe('high');
    expect(startingLevel('ANGLE (AMD Radeon RX 6600 Direct3D11)', 12)).toBe('high');
    for (const gpu of [
      'Intel(R) Iris(R) Xe Graphics',
      'AMD Radeon(TM) Graphics',
      'AMD Radeon(TM) Vega 8 Graphics',
    ])
      expect(startingLevel(`ANGLE (${gpu} Direct3D11)`, 8)).toBe('medium');
    expect(startingLevel('ANGLE (Intel(R) UHD Graphics 620 Direct3D11)', 8)).toBe('low');
    expect(startingLevel('ANGLE (Google, Vulkan (SwiftShader Device))', 8)).toBe('low');
    // Sul telefono si parte dal basso anche con una scheda grafica buona.
    expect(startingLevel('Apple GPU', 6, true)).toBe('low');
    expect(startingLevel('Apple GPU', 6, false)).toBe('high');
  });

  it('su uno schermo grande non disegna più punti del dovuto', () => {
    const low = { level: 'low', pixelRatio: 1 } as const;
    expect(pixelRatioFor(low, 1280, 720)).toBe(1);
    expect(pixelRatioFor(low, 3840, 2160) ** 2 * 3840 * 2160).toBeCloseTo(1.2e6);
  });
});
