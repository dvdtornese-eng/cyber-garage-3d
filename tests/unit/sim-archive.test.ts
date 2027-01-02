import { describe, expect, it } from 'vitest';
import type { SimAction } from '../../src/contracts';
import archive, { type ArchiveState } from '../../src/simulation/archive';

const doc = (id: string, hour: number) => ({
  id,
  kind: 'photo',
  day: 1,
  hour,
  textKey: `archive.doc.${id}`,
  edited: false,
  read: false,
});
const start = (): ArchiveState => ({
  ...archive.initial(),
  documents: [doc('card', 9), doc('photo', 12), doc('receipt', 18)],
});
const run = (actions: SimAction[], from = start()) =>
  actions.reduce((state, action) => archive.apply(state, action).state, from);
const place = (id: string, slot: number) => ({ type: 'place', id, slot });
const edit = (id: string) => ({ type: 'edit', id, note: 'archive.note' });
const safe = (state: ArchiveState) => archive.check(state, 'original-safe', { ids: ['photo'], copies: true });

describe('archivio', () => {
  it('parte vuoto e senza obiettivi raggiunti', () => {
    expect(archive.initial()).toEqual({ documents: [], order: [], flags: [] });
    for (const goal of archive.goalIds) expect(archive.check(archive.initial(), goal).reached).toBe(false);
  });

  it('un’azione non valida lascia lo stato di prima', () => {
    const state = run([{ type: 'copy', id: 'photo' }, place('card', 0)]);
    const invalid: SimAction[] = [
      { type: 'read', id: 'nobody' },
      { type: 'burn', id: 'card' },
      { type: 'edit', id: 'card' },
      { type: 'restore', id: 'card' },
      { type: 'copy', id: 'photo' },
      { type: 'copy', id: 'photo-copy' },
      { type: 'flag', a: 'photo', b: 'photo-copy' },
      place('photo', 2),
      place('photo', -1),
      place('photo', 0.5),
    ];
    for (const action of invalid) {
      const result = archive.apply(state, action);
      expect(result.accepted).toBe(false);
      expect(result.state).toBe(state);
      expect(result.feedbackKey).toMatch(/^archive\./);
    }
  });

  it('modificare l’originale rompe l’obiettivo, e si può rimediare', () => {
    const copied = run([{ type: 'copy', id: 'photo' }]);
    const result = archive.apply(copied, edit('photo'));
    expect(result).toMatchObject({ accepted: true, feedbackKey: 'archive.original-touched' });
    expect(safe(result.state)).toEqual({ reached: false, feedbackKeys: ['archive.original-changed'] });
    expect(run([{ type: 'restore', id: 'photo' }], result.state)).toEqual(copied);
  });

  it('modificare la copia lascia l’originale com’era; la copia serve', () => {
    expect(safe(start()).feedbackKeys).toEqual(['archive.copy-missing']);
    const state = run([{ type: 'copy', id: 'photo' }, edit('photo-copy')]);
    expect(safe(state).reached).toBe(true);
    expect(state.documents.find((d) => d.id === 'photo')).toEqual(doc('photo', 12));
  });

  it('l’ordine giusto vale, anche con le copie; quello sbagliato no', () => {
    const goal = { sequence: ['card', 'photo', 'receipt'] };
    const wrong = run([place('photo', 0), place('card', 1), place('receipt', 2)]);
    expect(archive.check(wrong, 'ordered', goal).reached).toBe(false);
    expect(archive.check(run([place('card', 0)], wrong), 'ordered', goal).reached).toBe(true);
    const copies = run([{ type: 'copy', id: 'card' }, place('card-copy', 0)], wrong);
    expect(copies.order).toEqual(['card-copy', 'photo', 'receipt']);
    expect(archive.check(copies, 'ordered', goal).reached).toBe(true);
  });

  it('le contraddizioni valgono in tutti e due i versi', () => {
    const goal = { pairs: [['card', 'photo']] };
    const other = run([{ type: 'flag', a: 'card', b: 'receipt' }]);
    expect(archive.check(other, 'explained', goal).reached).toBe(false);
    const right = run([{ type: 'flag', a: 'photo', b: 'card', reason: 'archive.reason.time' }], other);
    expect(archive.check(right, 'explained', goal).reached).toBe(true);
    expect(archive.apply(right, { type: 'flag', a: 'card', b: 'photo' }).accepted).toBe(false);
  });

  it('non modifica lo stato ricevuto ed è deterministica', () => {
    const actions: SimAction[] = [
      { type: 'read', id: 'card' },
      { type: 'copy', id: 'card' },
      edit('card-copy'),
      { type: 'restore', id: 'card-copy' },
      place('card', 0),
      { type: 'flag', a: 'card', b: 'photo' },
    ];
    let state = start();
    for (const action of actions) {
      const before = structuredClone(state);
      const result = archive.apply(state, action);
      expect(result.accepted).toBe(true);
      expect(state).toEqual(before);
      state = result.state;
    }
    expect(run(actions)).toEqual(state);
  });
});
