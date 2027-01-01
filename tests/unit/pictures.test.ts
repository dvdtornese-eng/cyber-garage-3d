import { Source } from 'three';
import { describe, expect, it } from 'vitest';
import { keyOf, once } from '../../src/rendering/pictures';

const file = (...bytes: number[]) => new Uint8Array(bytes).buffer;

describe('foto condivise', () => {
  it('riconosce il contenuto, fino all’ultimo byte', () => {
    expect(keyOf(file(1, 2, 3, 4, 5, 6))).toBe(keyOf(file(1, 2, 3, 4, 5, 6)));
    expect(keyOf(file(1, 2, 3, 4, 5, 6))).not.toBe(keyOf(file(1, 2, 3, 4, 5, 7)));
    expect(keyOf(file(1, 2, 3, 4, 5, 6))).not.toBe(keyOf(file(9, 2, 3, 4, 5, 6)));
  });

  it('apre una volta sola la stessa foto, anche se la chiedono insieme', async () => {
    let opened = 0;
    const open = async () => (opened++, new Source(null));
    const [a, b] = await Promise.all([once('foto', open), once('foto', open)]);
    expect(b).toBe(a);
    expect(await once('foto', open)).toBe(a);
    expect(opened).toBe(1);
  });

  it('se non si apre, si può ritentare', async () => {
    await expect(once('guasta', () => Promise.reject(new Error('rotta')))).rejects.toThrow('rotta');
    await expect(once('guasta', async () => new Source(null))).resolves.toBeInstanceOf(Source);
  });
});
