// I gesti di chi è al lavoro: saldare, montare, disegnare, pilotare, contare. Ognuno è una piccola partitura
// (dove vanno braccia, testa e busto col passare dei secondi) sommata al movimento in corso, come lo sguardo.

import { Quaternion, Vector3, type Object3D } from 'three';

export const GESTURES = [
  'solder',
  'type',
  'assemble',
  'draw',
  'sketch',
  'tend',
  'press',
  'sip',
  'pilot',
  'scan',
  'count',
  'paint',
  // Vizi di chi sta fermo: uno per persona.
  'glasses',
  'ponder',
  'scarf',
  'adjust',
  'wipe',
  'hips',
  'measure',
  'moustache',
  // Da fermi, per non ripetersi.
  'glance',
  'neck',
  'straighten',
  'watch',
  'feet',
  'perk',
  // Parlando: si sommano al movimento di chi parla, con le mani già davanti.
  'open',
  'stress',
  'point',
  'shrug',
  'weigh',
  // Ascoltando.
  'nod',
  'tilt',
  'agree',
  'interest',
  // Quando succede qualcosa.
  'clap',
  'cheer',
  'thumbs',
  'surprise',
] as const;
export type GestureName = (typeof GESTURES)[number];

/** Un braccio, in radianti: alzato in avanti, gomito piegato, verso il centro, polso, dita chiuse. */
export interface Arm {
  lift: number;
  bend: number;
  inward: number;
  wrist: number;
  grip: number;
  /** Gomito in fuori; l'avambraccio rientra di `tuck`. */
  out: number;
  tuck: number;
}

export interface GesturePose {
  left: Arm;
  right: Arm;
  /** Testa: giù positivo; verso sinistra positivo; inclinata. */
  nod: number;
  look: number;
  tilt: number;
  /** Busto in avanti. */
  lean: number;
  antenna: number;
}

const arm = (): Arm => ({ lift: 0, bend: 0, inward: 0, wrist: 0, grip: 0, out: 0, tuck: 0 });

export const restingPose = (): GesturePose => ({
  left: arm(),
  right: arm(),
  nod: 0,
  look: 0,
  tilt: 0,
  lean: 0,
  antenna: 0,
});

const smooth = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** Da 0 a 1 e ritorno, fra `from` e `to` di un giro lungo `period`; `edge` è il tempo per salire e scendere. */
const during = (t: number, period: number, from: number, to: number, edge: number): number => {
  const at = t % period;
  return smooth((at - from) / edge) - smooth((at - to) / edge);
};

const wave = (t: number, speed: number, shift = 0): number => Math.sin(t * speed + shift);

/** Un braccio lungo il fianco, per chi lavora con una mano sola partendo dalla posa a due mani. */
function lower({ left }: GesturePose): void {
  left.lift = -0.45;
  left.bend = -0.6;
}

/** Lo stesso per chi sta parlando: la sinistra parte più alta e più in dentro, quindi scende di più. */
function hang({ left }: GesturePose, amount: number): void {
  left.lift = -0.3 * amount;
  left.bend = -1.05 * amount;
  left.inward = -0.7 * amount;
  left.out = 0.28 * amount;
}

const SCORES: Record<GestureName, (t: number, p: GesturePose) => void> = {
  // Piccoli punti con la destra, la sinistra tiene; ogni tanto alza il pezzo e controlla.
  solder(t, p) {
    const check = during(t, 8, 5.2, 7.2, 0.6);
    const fine = 1 - check;
    p.right.lift = 0.07 * wave(t, 5) * fine + 0.2 * check;
    p.right.bend = 0.09 * wave(t, 5, 1.6) * fine + 0.6 * check;
    p.right.wrist = 0.3 * wave(t, 2.5) * fine;
    p.right.inward = 0.12 * check;
    p.left.bend = 0.35 * check;
    p.left.inward = 0.08;
    p.nod = 0.2 - 0.14 * check;
    p.look = -0.15 * check;
    p.lean = 0.06 * fine;
  },
  // Le due mani battono a turno; poi guarda lo schermo.
  type(t, p) {
    const read = during(t, 6, 4, 5.4, 0.4);
    const busy = 1 - read;
    const left = Math.max(0, wave(t, 9));
    const right = Math.max(0, wave(t, 9, Math.PI));
    p.left.bend = 0.1 * left * busy;
    p.right.bend = 0.1 * right * busy;
    p.left.grip = 0.45 * left * busy;
    p.right.grip = 0.45 * right * busy;
    p.left.inward = 0.1 * wave(t, 1.3) * busy;
    p.right.inward = 0.1 * wave(t, 1.7, 2) * busy;
    p.nod = 0.16 - 0.24 * read;
  },
  // Accosta due pezzi, avvita, poi li solleva e li guarda.
  assemble(t, p) {
    const join = during(t, 7, 0.3, 3.2, 0.8);
    const screw = during(t, 7, 1.4, 3, 0.4);
    const check = during(t, 7, 4, 6.2, 0.7);
    p.left.inward = 0.28 * join + 0.12 * check;
    p.right.inward = 0.28 * join + 0.12 * check;
    p.right.wrist = 0.8 * wave(t, 6) * screw;
    p.left.bend = 0.12 * join + 0.65 * check;
    p.right.bend = 0.12 * join + 0.65 * check;
    p.left.wrist = 0.35 * wave(t, 2) * check;
    p.left.grip = 0.4 * join;
    p.right.grip = 0.4 * join;
    p.nod = 0.18 * (1 - check) - 0.05 * check;
    p.look = 0.2 * wave(t, 1.5) * check;
    p.lean = 0.08 * join;
  },
  // In piedi davanti alla parete: il braccio alto traccia linee, la testa lo segue.
  draw(t, p) {
    const back = during(t, 9, 6.5, 8.2, 0.8);
    const busy = 1 - back;
    lower(p);
    p.right.lift = 0.75 * busy + 0.24 * wave(t, 1.7) * busy;
    p.right.bend = 0.25 + 0.12 * wave(t, 3.1) * busy;
    p.right.inward = 0.32 * wave(t, 2.3) * busy;
    p.right.wrist = 0.25 * wave(t, 4) * busy;
    p.nod = -0.16 * busy + 0.05 * back;
    p.look = -0.2 * wave(t, 2.3) * busy;
    p.tilt = 0.16 * back;
    p.lean = -0.18 - 0.08 * back;
  },
  // Al tavolo: tratti corti con la destra, poi si raddrizza e giudica.
  sketch(t, p) {
    const judge = during(t, 8, 5.5, 7.3, 0.7);
    const busy = 1 - judge;
    p.right.inward = 0.22 * wave(t, 3.4) * busy;
    p.right.bend = 0.07 * wave(t, 6.8) * busy;
    p.left.inward = 0.06;
    p.nod = 0.2 * busy - 0.06 * judge;
    p.tilt = 0.2 * judge;
    p.lean = 0.05 * busy - 0.14 * judge;
  },
  // Si china sulla pianta, sfoltisce, si rialza.
  tend(t, p) {
    const dip = during(t, 6.5, 0.4, 4.4, 1.1);
    const snip = during(t, 6.5, 1.8, 3.8, 0.3);
    p.lean = 0.28 * dip;
    p.right.lift = -0.22 * dip;
    p.right.inward = 0.18 * wave(t, 2) * snip;
    p.right.grip = 0.8 * Math.abs(wave(t, 5)) * snip;
    p.left.bend = 0.25 * dip;
    p.nod = 0.1 + 0.18 * dip;
    p.look = 0.18 * wave(t, 1.2) * dip;
  },
  // Allunga la mano e tocca un tasto alla volta.
  press(t, p) {
    const reach = during(t, 5, 0.3, 3.8, 0.6);
    const tap = Math.max(0, wave(t, 5.5)) * during(t, 5, 1, 3.4, 0.2);
    p.right.lift = 0.9 * reach + 0.18 * tap;
    p.right.bend = 0.55 * reach - 0.12 * tap;
    p.right.inward = 0.12 * wave(t, 1.8) * reach;
    p.right.grip = 0.5 * reach;
    p.nod = 0.12 * reach;
  },
  // Porta la lattina alla bocca, beve, la riabbassa.
  sip(t, p) {
    const raise = during(t, 5.5, 1, 3.4, 0.7);
    const drink = during(t, 5.5, 1.9, 3, 0.4);
    p.right.lift = 0.15 + 0.65 * raise;
    p.right.bend = 0.75 + 1.3 * raise;
    p.right.inward = 0.12 + 0.35 * raise;
    p.right.grip = 0.7;
    p.nod = -0.24 * drink;
  },
  // Le mani sui comandi, gli occhi che seguono il drone per aria.
  pilot(t, p) {
    p.left.lift = p.right.lift = 0.28;
    p.left.bend = 1.15 + 0.07 * wave(t, 1.6);
    p.right.bend = 1.15 + 0.07 * wave(t, 2.1, 1);
    p.left.inward = p.right.inward = 0.3;
    p.left.wrist = 0.35 * wave(t, 1.1);
    p.right.wrist = 0.35 * wave(t, 1.7, 1);
    p.left.grip = p.right.grip = 0.6;
    p.look = 0.65 * wave(t, 0.55);
    p.nod = -0.3 + 0.12 * wave(t, 1.1);
    p.lean = -0.05;
  },
  // Guarda a sinistra, poi a destra, e registra: l'antenna freme.
  scan(t, p) {
    p.look = 0.75 * (during(t, 8, 0.8, 2.6, 0.5) - during(t, 8, 3.4, 5.4, 0.5));
    p.nod = 0.1 * during(t, 8, 6, 7.2, 0.4);
    p.antenna = 0.35 * wave(t, 18) * during(t, 8, 6.1, 7, 0.2);
  },
  // Conta col dito, un pezzo dopo l'altro.
  count(t, p) {
    const at = t % 6;
    const up = during(t, 6, 0.2, 4.4, 0.4);
    const piece = Math.min(4, Math.floor(Math.max(0, at - 0.6) / 0.7));
    const moving = smooth((at - 0.6 - piece * 0.7) / 0.3);
    const spot = (piece - 1 + moving - 2) / 2;
    const tap = Math.max(0, Math.sin((Math.PI * (at - 0.6 - piece * 0.7)) / 0.35)) * (at > 0.6 ? 1 : 0);
    p.right.lift = 0.9 * up;
    p.right.bend = 0.5 * up - 0.22 * tap * up;
    p.right.inward = 0.45 * Math.max(-1, spot) * up;
    p.nod = 0.18 * up;
    p.look = -0.35 * Math.max(-1, spot) * up;
    p.antenna = 0.35 * wave(t, 18) * during(t, 6, 4.7, 5.5, 0.2);
  },
  // Pennellate larghe, poi inclina la testa per vedere com'è venuto.
  paint(t, p) {
    const judge = during(t, 7, 4.6, 6.4, 0.6);
    const busy = 1 - judge;
    p.right.lift = 0.8 * busy + 0.25 * wave(t, 3) * busy;
    p.right.inward = 0.4 * wave(t, 2) * busy;
    p.right.wrist = 0.4 * wave(t, 4) * busy;
    p.nod = -0.08 * busy;
    p.look = -0.2 * wave(t, 2) * busy;
    p.tilt = 0.24 * judge;
    p.antenna = 0.2 * wave(t, 12) * judge;
  },
  // Due dita alla montatura, e un'occhiata sopra.
  glasses(t, p) {
    const up = during(t, 3.6, 0.1, 2.7, 0.7);
    lower(p);
    p.right.lift = 1.7 * up;
    p.right.bend = 1.1 * up;
    p.right.inward = 0.6 * up;
    p.right.grip = 0.4 * up;
    p.nod = 0.1 * up;
  },
  // La mano al mento, la testa di lato.
  ponder(t, p) {
    const up = during(t, 3.6, 0.1, 2.9, 0.7);
    p.left.inward = 0.5 * up;
    p.left.bend = 0.9 * up;
    p.right.lift = 1.3 * up;
    p.right.bend = 1.5 * up;
    p.right.inward = up;
    p.right.grip = 0.5 * up;
    p.tilt = 0.22 * up;
    p.nod = -0.08 * up;
  },
  // Le due mani al collo, a sistemare la sciarpa.
  scarf(t, p) {
    const up = during(t, 3.6, 0.1, 2.8, 0.7);
    const tug = Math.max(0, wave(t, 5)) * during(t, 3.6, 1, 2.4, 0.3);
    p.left.lift = p.right.lift = up - 0.08 * tug;
    p.left.bend = p.right.bend = 1.9 * up;
    p.left.inward = p.right.inward = 0.6 * up;
    p.left.grip = p.right.grip = 0.7 * up;
    p.nod = 0.14 * up;
  },
  // Una mano alla testa, a calcarsi il berretto.
  adjust(t, p) {
    const up = during(t, 3.6, 0.1, 2.6, 0.7);
    lower(p);
    p.right.lift = 1.7 * up;
    p.right.bend = 1.3 * up;
    p.right.inward = 0.6 * up;
    p.right.out = 0.6 * up;
    p.right.grip = 0.6 * up;
    p.tilt = -0.14 * up;
  },
  // Si pulisce le mani sul grembiule.
  wipe(t, p) {
    const up = during(t, 3.6, 0.1, 3, 0.6);
    p.left.lift = p.right.lift = 0.15 * up;
    p.left.bend = (0.75 + 0.2 * wave(t, 8)) * up;
    p.right.bend = (0.75 - 0.2 * wave(t, 8)) * up;
    p.left.inward = p.right.inward = 0.5 * up;
    p.nod = 0.18 * up;
    p.lean = 0.05 * up;
  },
  // Mani sui fianchi, gomiti larghi.
  hips(t, p) {
    const on = during(t, 3.6, 0.1, 3, 0.6);
    p.left.out = p.right.out = 0.75 * on;
    p.left.tuck = p.right.tuck = 1.5 * on;
    p.left.lift = p.right.lift = -0.25 * on;
    p.left.bend = p.right.bend = 0.5 * on;
    p.left.grip = p.right.grip = 0.4 * on;
    p.look = 0.3 * wave(t, 1.6) * on;
    p.lean = -0.06 * on;
  },
  // Le mani davanti, larghe quanto il pezzo, poi più strette.
  measure(t, p) {
    const up = during(t, 3.6, 0.1, 3, 0.6);
    const narrow = during(t, 3.6, 1.5, 2.6, 0.5);
    p.left.lift = p.right.lift = 0.5 * up;
    p.left.bend = p.right.bend = 1.05 * up;
    p.left.inward = p.right.inward = (-0.25 + 0.55 * narrow) * up;
    p.nod = 0.2 * up;
  },
  // Si liscia i baffi col pollice e l'indice.
  moustache(t, p) {
    const up = during(t, 3.6, 0.1, 2.9, 0.7);
    const stroke = during(t, 3.6, 0.9, 2.5, 0.3);
    lower(p);
    p.right.lift = 1.5 * up;
    p.right.bend = 1.2 * up;
    p.right.inward = (1 + 0.08 * wave(t, 7) * stroke) * up;
    p.right.out = 0.2 * up;
    p.right.grip = 0.6 * up;
    p.nod = 0.08 * up;
  },
  // Si guarda attorno: da una parte, poi dall'altra.
  glance(t, p) {
    p.look = 0.6 * (during(t, 4, 0.1, 1.4, 0.6) - during(t, 4, 1.9, 3.2, 0.6));
    p.nod = -0.08 * during(t, 4, 1.9, 3.2, 0.6);
  },
  // Scioglie il collo.
  neck(t, p) {
    p.tilt = 0.26 * (during(t, 3.6, 0.1, 1.2, 0.6) - during(t, 3.6, 1.7, 2.9, 0.6));
    p.nod = 0.1 * during(t, 3.6, 0.5, 2.7, 0.6);
  },
  // Raddrizza la schiena: petto in fuori, mento su.
  straighten(t, p) {
    const up = during(t, 3.6, 0.1, 2.6, 0.9);
    p.lean = -0.16 * up;
    p.nod = -0.2 * up;
    p.left.out = p.right.out = 0.22 * up;
  },
  // Il polso davanti agli occhi, a guardare l'ora.
  watch(t, p) {
    const up = during(t, 3.6, 0.1, 2.5, 0.7);
    p.left.lift = 0.5 * up;
    p.left.bend = 1.25 * up;
    p.left.inward = 0.7 * up;
    p.left.wrist = -0.4 * up;
    p.nod = 0.28 * up;
    p.look = 0.2 * up;
  },
  // Un'occhiata alle scarpe.
  feet(t, p) {
    const down = during(t, 3.6, 0.1, 2.5, 0.8);
    p.nod = 0.42 * down;
    p.lean = 0.07 * down;
    p.look = 0.22 * wave(t, 2.2) * down;
  },
  // Le mascotte: antenna che freme e testa su.
  perk(t, p) {
    const up = during(t, 3, 0.1, 2, 0.5);
    p.antenna = 0.35 * wave(t, 16) * during(t, 3, 0.4, 1.6, 0.3);
    p.nod = -0.2 * up;
    p.tilt = 0.16 * up;
  },
  // Apre le mani verso chi ascolta.
  open(t, p) {
    const up = during(t, 3.4, 0.1, 2.5, 0.7);
    // La sinistra di chi parla sta più al centro: per aprirsi alla pari fa più strada.
    p.left.inward = -0.8 * up;
    p.right.inward = -0.22 * up;
    p.left.out = 0.14 * up;
    p.tilt = 0.1 * up;
    p.lean = -0.05 * up;
  },
  // Una mano sola batte sul punto che conta.
  stress(t, p) {
    const up = during(t, 3.4, 0.1, 2.6, 0.6);
    const beat = Math.max(0, wave(t, 7)) * during(t, 3.4, 0.7, 2.4, 0.3);
    hang(p, up);
    p.right.bend = 0.24 * beat;
    p.right.lift = 0.1 * beat;
    p.nod = 0.09 * beat;
    p.lean = 0.05 * up;
  },
  // Indica, col braccio teso a metà.
  point(t, p) {
    const up = during(t, 3.2, 0.1, 2.2, 0.6);
    hang(p, up);
    p.right.lift = 0.4 * up;
    p.right.bend = -0.5 * up;
    p.right.inward = -0.12 * up;
    p.look = -0.12 * up;
  },
  // «Mah»: mani in fuori, testa di lato.
  shrug(t, p) {
    const up = during(t, 3, 0.1, 1.9, 0.6);
    p.left.inward = -0.9 * up;
    p.right.inward = -0.3 * up;
    p.left.lift = p.right.lift = -0.14 * up;
    p.left.out = 0.22 * up;
    p.left.wrist = p.right.wrist = 0.4 * up;
    p.tilt = 0.2 * up;
    p.nod = -0.07 * up;
  },
  // Da una parte, dall'altra.
  weigh(t, p) {
    const one = during(t, 3.6, 0.1, 1.4, 0.7);
    const other = during(t, 3.6, 1.6, 2.9, 0.7);
    p.left.lift = 0.22 * one - 0.18 * other;
    p.right.lift = 0.22 * other - 0.18 * one;
    p.left.inward = -0.3 * one;
    p.right.inward = -0.3 * other;
    p.tilt = 0.16 * (one - other);
  },
  // Due cenni di sì.
  nod(t, p) {
    const down = during(t, 2.4, 0.3, 0.5, 0.25) + during(t, 2.4, 0.9, 1.1, 0.25);
    p.nod = 0.22 * down - 0.1 * during(t, 2.4, 0.05, 0.25, 0.25);
  },
  // La testa di lato: «ah, ecco».
  tilt(t, p) {
    const on = during(t, 3, 0.1, 2.1, 0.6);
    p.tilt = 0.25 * on - 0.08 * during(t, 3, 2.3, 2.5, 0.25);
    p.nod = -0.05 * on;
  },
  // Un sì convinto, con la mano che accompagna.
  agree(t, p) {
    const hand = during(t, 2.8, 0.2, 1.7, 0.6);
    p.right.bend = 0.55 * hand;
    p.right.lift = 0.14 * hand;
    p.right.inward = 0.2 * hand;
    p.nod = 0.3 * during(t, 2.8, 0.5, 0.8, 0.35) - 0.07 * hand;
  },
  // Si sporge un poco: la cosa interessa.
  interest(t, p) {
    const on = during(t, 3, 0.1, 2.1, 0.7);
    p.lean = 0.13 * on;
    p.nod = -0.18 * on;
    p.tilt = -0.1 * on;
  },
  // Batte le mani: si somma al movimento di chi parla, che le ha già davanti e alla pari.
  clap(t, p) {
    const up = during(t, 2.4, 0, 1.8, 0.5);
    const apart = 0.5 - 0.5 * wave(t, 13, Math.PI / 2);
    p.left.inward = p.right.inward = (0.48 - 0.4 * apart) * up;
    p.left.bend = p.right.bend = 0.12 * up;
    p.nod = 0.07 * up;
  },
  // Su le braccia.
  cheer(t, p) {
    const up = during(t, 2.4, 0, 1.8, 0.55);
    const pump = wave(t, 9) * during(t, 2.4, 0.6, 1.6, 0.3);
    p.left.lift = p.right.lift = (1.9 + 0.12 * pump) * up;
    p.left.bend = p.right.bend = (0.5 - 0.2 * pump) * up;
    p.left.out = p.right.out = 0.12 * up;
    p.left.inward = p.right.inward = -0.5 * up;
    p.left.grip = p.right.grip = up;
    p.nod = -0.16 * up;
    p.lean = -0.07 * up;
  },
  // Pollice in su: le altre dita si chiudono.
  thumbs(t, p) {
    const up = during(t, 2.4, 0.05, 1.7, 0.5);
    p.right.lift = 0.65 * up;
    p.right.bend = 1 * up;
    p.right.inward = 0.12 * up;
    p.right.grip = 1.7 * up;
    p.nod = 0.12 * during(t, 2.4, 0.6, 0.9, 0.3);
    p.tilt = -0.09 * up;
  },
  // Un piccolo sobbalzo: mani al petto, testa indietro.
  surprise(t, p) {
    const up = during(t, 2, 0, 1.3, 0.35);
    p.left.lift = p.right.lift = 0.3 * up;
    p.left.bend = p.right.bend = 1.35 * up;
    p.left.out = p.right.out = 0.3 * up;
    p.lean = -0.13 * up;
    p.nod = -0.16 * up;
  },
};

/** La posa del gesto dopo `t` secondi, scritta dentro `pose`. */
export function poseAt(name: GestureName, t: number, pose: GesturePose): GesturePose {
  for (const side of [pose.left, pose.right])
    side.lift = side.bend = side.inward = side.wrist = side.grip = side.out = side.tuck = 0;
  pose.nod = pose.look = pose.tilt = pose.lean = pose.antenna = 0;
  SCORES[name](t, pose);
  return pose;
}

/** Secondi per prendere e lasciare un gesto: non si comincia e non si smette di colpo. */
export const GESTURE_EASE = 0.5;

export interface Gesturer {
  /** Di quanto il gesto sta muovendo la testa, in radianti: chi guarda qualcuno lo somma allo sguardo. */
  readonly head: { nod: number; look: number };
  /** Prima di aggiornare il movimento. */
  restore(): void;
  /** Dopo il movimento. `name` null: lascia il gesto in corso un poco alla volta. */
  apply(delta: number, name: GestureName | null): void;
}

interface Side {
  upper: Object3D[];
  fore: Object3D[];
  hand: Object3D[];
  fingers: Object3D[];
  /** Da che parte è il centro del corpo, girando attorno alla verticale. */
  sign: number;
}

const SIDE_BONES = {
  upper: /^upperarm[._]?([lr])$/i,
  fore: /^lowerarm[._]?([lr])$/i,
  hand: /^hand[._]?([lr])$/i,
  fingers: /^(?:index|middle|ring|pinky)_0[12]_([lr])$/i,
};

/** Si crea con il corpo nella posa di partenza. Null se non ha braccia. `prop` si mostra mentre si beve. */
export function createGesturer(root: Object3D, prop?: Object3D): Gesturer | null {
  const left: Side = { upper: [], fore: [], hand: [], fingers: [], sign: -1 };
  const right: Side = { upper: [], fore: [], hand: [], fingers: [], sign: 1 };
  const head: Object3D[] = [];
  const spine: Object3D[] = [];
  const antenna: Object3D[] = [];
  root.traverse((node) => {
    for (const [kind, pattern] of Object.entries(SIDE_BONES)) {
      const side = pattern.exec(node.name)?.[1]?.toLowerCase();
      if (side) (side === 'l' ? left : right)[kind as keyof typeof SIDE_BONES].push(node);
    }
    if (node.name === 'head') head.push(node);
    else if (/^(spine_?02|body)$/.test(node.name)) spine.push(node);
    else if (node.name === 'antenna') antenna.push(node);
  });
  if (left.upper.length === 0 || right.upper.length === 0) return null;

  const touched = [
    ...spine,
    ...head,
    ...antenna,
    ...[left, right].flatMap((side) => [...side.upper, ...side.fore, ...side.hand, ...side.fingers]),
  ];
  const kept = touched.map((bone) => bone.quaternion.clone());
  const pose = restingPose();
  const axis = { x: new Vector3(), y: new Vector3(), z: new Vector3() };
  const body = new Quaternion();
  const parent = new Quaternion();
  const turn = new Quaternion();
  let current: GestureName | null = null;
  let weight = 0;
  let time = 0;
  let applied = false;
  const headed = { nod: 0, look: 0 };

  /** Gira le ossa di `angle` attorno a un asse del corpo. */
  const rotate = (bones: Object3D[], around: Vector3, angle: number) => {
    if (angle === 0) return;
    for (const bone of bones) {
      bone.parent!.getWorldQuaternion(parent);
      turn.setFromAxisAngle(around, angle).multiply(parent);
      bone.quaternion.premultiply(parent.invert().multiply(turn));
    }
  };

  const moveSide = (bones: Side, values: Arm, amount: number) => {
    rotate(bones.upper, axis.x, -values.lift * amount);
    rotate(bones.upper, axis.z, -bones.sign * values.out * amount);
    rotate(bones.upper, axis.y, bones.sign * values.inward * amount * 0.5);
    rotate(bones.fore, axis.x, -values.bend * amount);
    rotate(bones.fore, axis.z, bones.sign * values.tuck * amount);
    rotate(bones.fore, axis.y, bones.sign * values.inward * amount * 0.5);
    rotate(bones.hand, axis.z, bones.sign * values.wrist * amount);
    rotate(bones.fingers, axis.x, values.grip * amount * 0.6);
  };

  return {
    head: headed,
    restore() {
      if (!applied) return;
      applied = false;
      touched.forEach((bone, i) => bone.quaternion.copy(kept[i]!));
    },
    apply(delta, name) {
      // Per cambiare gesto si lascia prima quello di adesso.
      if (weight === 0 && name) {
        current = name;
        time = 0;
      }
      const wanted = name !== null && name === current;
      weight = Math.min(1, Math.max(0, weight + (wanted ? delta : -delta) / GESTURE_EASE));
      if (prop) prop.visible = current === 'sip' && weight > 0.5;
      headed.nod = headed.look = 0;
      if (weight === 0 || !current) return;
      time += delta;
      poseAt(current, time, pose);
      const amount = smooth(weight);
      headed.nod = pose.nod * amount;
      headed.look = pose.look * amount;
      touched.forEach((bone, i) => kept[i]!.copy(bone.quaternion));
      applied = true;
      root.updateWorldMatrix(true, false);
      root.getWorldQuaternion(body);
      axis.x.set(1, 0, 0).applyQuaternion(body);
      axis.y.set(0, 1, 0).applyQuaternion(body);
      axis.z.set(0, 0, 1).applyQuaternion(body);
      // Dal busto alle dita: ogni osso gira su quello che lo porta, già spostato.
      rotate(spine, axis.x, pose.lean * amount);
      rotate(head, axis.x, pose.nod * amount);
      rotate(head, axis.y, pose.look * amount);
      rotate(head, axis.z, pose.tilt * amount);
      rotate(antenna, axis.z, pose.antenna * amount);
      moveSide(left, pose.left, amount);
      moveSide(right, pose.right, amount);
    },
  };
}

/** Un posto di lavoro: chi, dove, che gesto fa e con quale movimento di base, se non è quello della sosta. */
export interface Post {
  npc: string;
  at: readonly [number, number, number];
  gesture: GestureName;
  clip?: string;
}

export const post = (npc: string, at: Post['at'], gesture: GestureName, clip?: string): Post => ({
  npc,
  at,
  gesture,
  ...(clip ? { clip } : {}),
});
