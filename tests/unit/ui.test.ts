import { describe, expect, it } from 'vitest';
import texts from '../../src/content/texts/it/ui';
import campus from '../../src/content/areas/campus';
import worldTexts from '../../src/content/texts/it/world';
import { arrowDegrees, createProjection, footprint, placeNames, wrapName } from '../../src/ui/map';
import { avoid, BUBBLE_RANGE, placeAbove, showsBubble, type Box } from '../../src/ui/place';
import { createQueue, readingSeconds, type Notice } from '../../src/ui/queue';

/** Orologio finto: le attese si fanno scattare a mano. */
function setup() {
  const seen: Array<string | null> = [];
  const waits: Array<{ run: () => void; ms: number }> = [];
  const notify = createQueue(
    (notice) => seen.push(notice?.text ?? null),
    (run, ms) => {
      const wait = { run, ms };
      waits.push(wait);
      return () => void waits.splice(waits.indexOf(wait), 1);
    },
  );
  const flush = () => {
    while (waits.length) waits.shift()!.run();
  };
  return { seen, waits, notify, flush };
}
const note = (text: string, tone: Notice['tone'] = 'status'): Notice => ({ text, tone });

describe('notifiche', () => {
  it('una alla volta, in ordine, senza doppioni', () => {
    const { seen, notify, flush } = setup();
    notify(note('uno'));
    notify(note('due'));
    notify(note('uno'));
    expect(seen).toEqual(['uno']);
    flush();
    expect(seen).toEqual(['uno', 'due', null]);
  });

  it('un avviso passa subito davanti e la notizia interrotta ritorna', () => {
    const { seen, waits, notify, flush } = setup();
    notify(note('uno'));
    notify(note('due'));
    notify(note('attenzione', 'alert'));
    notify(note('ancora', 'alert'));
    expect(waits).toHaveLength(1);
    flush();
    expect(seen).toEqual(['uno', 'attenzione', 'ancora', 'uno', 'due', null]);
  });

  it('dura quanto chiesto, oppure in base al testo', () => {
    const { waits, notify } = setup();
    notify({ text: 'x', tone: 'status', seconds: 2 });
    expect(waits[0]!.ms).toBe(2000);
    expect(readingSeconds('breve')).toBe(3.5);
    expect(readingSeconds('x'.repeat(500))).toBe(9);
  });
});

describe('posizione di etichette e fumetti', () => {
  const box = (): Box => ({ x: 0, y: 0, width: 200, height: 80 });

  it('sta sopra il punto e dentro lo schermo', () => {
    const at = box();
    placeAbove(at, 400, 300, 800, 600);
    expect(at).toMatchObject({ x: 300, y: 206 });
    placeAbove(at, 5, 5, 800, 600);
    expect(at).toMatchObject({ x: 12, y: 12 });
    placeAbove(at, 900, 900, 800, 600);
    expect(at).toMatchObject({ x: 588, y: 508 });
  });

  it('due fumetti vicini non si coprono', () => {
    const first = { x: 100, y: 200, width: 200, height: 80 };
    const second = { x: 150, y: 210, width: 200, height: 80 };
    avoid(second, [first], 1);
    expect(second.y).toBe(112);
  });

  it('se in alto non c’è posto va sotto', () => {
    const first = { x: 100, y: 12, width: 200, height: 80 };
    const second = { x: 150, y: 12, width: 200, height: 80 };
    avoid(second, [first], 1);
    expect(second.y).toBe(100);
  });
});

describe('quando si vede un fumetto', () => {
  const near = { inView: true, distance: 3, above: false, prompted: false, talking: false };

  it('chi è inquadrato e vicino si legge', () => {
    expect(showsBubble(near)).toBe(true);
  });

  it('non copre la scena se chi parla è fuori campo, lontano o si guarda dall’alto', () => {
    expect(showsBubble({ ...near, inView: false })).toBe(false);
    expect(showsBubble({ ...near, distance: BUBBLE_RANGE + 0.1 })).toBe(false);
    expect(showsBubble({ ...near, above: true })).toBe(false);
  });

  it('con il cartellino «Premi E» resta solo il cartellino', () => {
    expect(showsBubble({ ...near, prompted: true })).toBe(false);
  });

  it('una battuta di conversazione fra persone resta anche col cartellino «Premi E»', () => {
    expect(showsBubble({ ...near, prompted: true, talking: true })).toBe(true);
    expect(showsBubble({ ...near, prompted: true, talking: true, distance: BUBBLE_RANGE + 0.1 })).toBe(false);
  });
});

describe('mappa', () => {
  const bounds = { min: [-10, -8], max: [10, 8] } as const;

  it('quella rotonda sta nel cerchio, angoli compresi', () => {
    const view = createProjection(bounds, true);
    expect(view.x(0)).toBeCloseTo(50);
    expect(view.y(0)).toBeCloseTo(50);
    expect(Math.hypot(view.x(10) - 50, view.y(8) - 50)).toBeCloseTo(44);
    expect(view.x(999)).toBe(view.x(10));
  });

  it('quella grande tiene le proporzioni', () => {
    const view = createProjection(bounds, false);
    expect([view.width, view.height]).toEqual([100, 80]);
    expect([view.x(-10), view.y(8)]).toEqual([0, 80]);
  });

  it('gli ostacoli hanno la misura della pianta, ruotati come in scena', () => {
    const view = createProjection(bounds, false);
    expect(footprint(view, { kind: 'circle', center: [0, 0], radius: 2 })).toEqual([
      'circle',
      { cx: 50, cy: 40, r: 10 },
    ]);
    expect(footprint(view, { kind: 'box', center: [0, 0], size: [4, 2], rotation: Math.PI / 2 })).toEqual([
      'rect',
      { x: 40, y: 35, width: 20, height: 10, transform: 'rotate(-90 50 40)' },
    ]);
  });

  it('nella piazza ogni luogo ha il suo nome sulla mappa', () => {
    const view = createProjection(campus.bounds, false);
    // I nascondigli non stanno sulla mappa.
    const shown = campus.interactables.filter((item) => !('secret' in item));
    const spots = shown.map(({ position, labelKey }) => ({
      x: view.x(position[0]),
      y: view.y(position[2]),
      text: worldTexts[labelKey as keyof typeof worldTexts],
    }));
    expect(placeNames(spots, view, 4.2)).not.toContain(null);
  });

  it('due nomi nello stesso punto vanno sopra e sotto, il terzo resta nell’elenco', () => {
    const spot = { x: 50, y: 40, text: 'Banco' };
    const [a, b, c] = placeNames([spot, spot, spot], { width: 100 }, 4);
    expect(a!.y).toBeLessThan(40);
    expect(b!.y).toBeGreaterThan(40);
    expect(c).toBeNull();
  });

  it('sulle piante delle stanze i nomi si spostano ai fianchi e vanno a capo', () => {
    const spot = { x: 50, y: 40, text: 'Banco' };
    const placed = placeNames([spot, spot, spot, spot], { width: 100 }, 4, [], true);
    expect(placed).not.toContain(null);
    expect(new Set(placed.map((at) => `${at!.x} ${at!.y}`)).size).toBe(4);
    expect(wrapName('Laboratorio di elettronica', 30, 3)).toEqual(['Laboratorio di', 'elettronica']);
    expect(wrapName('Robotica', 5, 3)).toEqual(['Robotica']);
  });

  it('la freccia segue la direzione del gioco', () => {
    expect(arrowDegrees(0)).toBe(180); // +Z, in basso
    expect(arrowDegrees(Math.PI / 2)).toBeCloseTo(90); // +X, a destra
    expect(arrowDegrees(Math.PI)).toBeCloseTo(0); // -Z, in alto
  });
});

it('i testi dell’interfaccia hanno il loro prefisso e le parole giuste', () => {
  for (const [key, text] of Object.entries(texts)) {
    expect(key).toMatch(/^ui\./);
    expect(text).not.toMatch(/mission[ei]\b/i);
  }
});
