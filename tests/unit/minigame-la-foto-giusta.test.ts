import { describe, expect, it } from 'vitest';
import area, { layout } from '../../src/content/areas/campus';
import texts from '../../src/content/texts/it/minigame-la-foto-giusta';
import {
  heading,
  judge,
  LEVELS,
  warmth,
  type Pose,
  type Shot,
} from '../../src/minigames/la-foto-giusta/logic';

const at = (shot: Shot, change: Partial<Pose> = {}, dx = 0, dz = 0): Pose => ({
  position: [shot.spot[0] + dx, 0, shot.spot[1] + dz],
  heading: heading(shot),
  crouched: Boolean(shot.crouched),
  ...change,
});

/** Dentro un ostacolo, con il giro del giocatore, non ci si può stare. */
const blocked = (x: number, z: number) =>
  area.colliders.some((c) =>
    c.kind === 'circle'
      ? Math.hypot(x - c.center[0], z - c.center[1]) < c.radius + 0.3
      : Math.abs(x - c.center[0]) < c.size[0] / 2 + 0.3 && Math.abs(z - c.center[1]) < c.size[1] / 2 + 0.3,
  );

describe('la foto giusta', () => {
  it('in ogni punto di scatto ci si può stare', () => {
    for (const { spot } of LEVELS) {
      expect(blocked(...spot), String(spot)).toBe(false);
      for (const axis of [0, 1] as const) {
        expect(spot[axis]).toBeGreaterThanOrEqual(area.bounds.min[axis]!);
        expect(spot[axis]).toBeLessThanOrEqual(area.bounds.max[axis]!);
      }
    }
    expect(layout.secrets.droneMark).toBeDefined();
  });

  it('gli errori concessi sono quelli della scheda, sempre più stretti', () => {
    expect(LEVELS.map((s) => s.reach)).toEqual([3, 2.5, 2, 2, 1.5, 1.5]);
    expect(LEVELS.map((s) => s.turn)).toEqual([25, 20, 20, 15, 15, 12]);
    expect(LEVELS[2]!.crouched).toBe(true);
  });

  it.each(LEVELS.map((shot, i) => [i + 1, shot] as const))(
    'livello %i: dal punto giusto si trova, altrimenti dice che cosa non torna',
    (_, shot) => {
      expect(judge(shot, at(shot))).toEqual({ kind: 'found' });
      expect(judge(shot, at(shot, {}, shot.reach * 0.6))).toEqual({ kind: 'found' });
      const turned = (shot.turn + 5) * (Math.PI / 180);
      expect(judge(shot, at(shot, { heading: heading(shot) - turned }))).toEqual({
        kind: 'turn',
        side: 'left',
      });
      expect(judge(shot, at(shot, { crouched: !shot.crouched }))).toEqual({
        kind: shot.crouched ? 'lower' : 'higher',
      });
      // Lontano dal posto, in otto direzioni, c'è sempre una frase scritta per intero.
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4;
        const far = shot.reach + 4;
        const verdict = judge(shot, at(shot, {}, Math.sin(angle) * far, Math.cos(angle) * far));
        expect(verdict.kind).not.toBe('found');
        if (!('a' in verdict)) continue;
        expect(texts).toHaveProperty([`mg-photo.mark.${verdict.a}`]);
        if (!('b' in verdict)) continue;
        const form = { order: 'of', apart: 'from', together: 'to' }[verdict.kind];
        expect(texts).toHaveProperty([`mg-photo.${form}.${verdict.b}`]);
      }
    },
  );

  it('se le due cose sono invertite, lo dice con la parte giusta', () => {
    const shot = LEVELS[1]!;
    // Nella foto l'albero è a sinistra del globo: cinque metri più in là passa a destra.
    expect(judge(shot, at(shot, {}, 0, -5))).toEqual({ kind: 'order', a: 'globe', b: 'tree', side: 'right' });
  });

  it('la cornice è grigia lontano, arancione vicino, verde dove è giusto', () => {
    const shot = LEVELS[0]!;
    expect(warmth(shot, at(shot, {}, shot.reach * 5))).toBe('cold');
    expect(warmth(shot, at(shot, {}, shot.reach * 2))).toBe('warm');
    expect(warmth(shot, at(shot, { heading: heading(shot) + Math.PI }))).toBe('warm');
    expect(warmth(shot, at(shot))).toBe('hot');
  });
});
