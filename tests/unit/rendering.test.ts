import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { ModelDefinition } from '../../src/contracts';
import { disposeTree } from '../../src/rendering/dispose';
import { createModelCache } from '../../src/rendering/models';
import { createAutoQuality } from '../../src/rendering/quality';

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
