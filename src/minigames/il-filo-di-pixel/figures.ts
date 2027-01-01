// I sei disegni di PIXEL, ognuno con un tratto solo. Coordinate sul foglio aperto, in centimetri,
// con l'origine al centro: x verso destra, y verso il basso.

export type Point = readonly [x: number, y: number];

const line = (x: number, y: number): Point[] => [[x, y]];

/** Un arco di ellisse, dall'angolo `from` a `to` (gradi, in senso orario sul foglio). */
function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number): Point[] {
  const steps = Math.max(4, Math.ceil(Math.abs(to - from) / 6));
  return Array.from({ length: steps + 1 }, (_, i): Point => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });
}

/** Il globo: il cerchio, l'equatore e un meridiano. */
const globe = [
  arc(0, 0, 6, 6, 90, 450),
  arc(0, 0, 2.6, 6, 90, 270),
  arc(0, 0, 6, 1.8, 270, 180),
  arc(0, 0, 6, 1.8, 180, 0),
];

/** BYTE: testa tonda, occhi, antenna e cingoli. */
const byte = [
  line(-4, 5),
  line(-4, -2),
  arc(-2, -2, 2, 2, 180, 270),
  line(-0.4, -4),
  line(0, -6),
  arc(0, -6.7, 0.7, 0.7, 90, 450),
  line(0.4, -4),
  line(2, -4),
  arc(2, -2, 2, 2, 270, 360),
  line(4, 5),
  arc(2.6, 5, 1.4, 1.1, 0, 180),
  line(-1.2, 5),
  arc(-2.6, 5, 1.4, 1.1, 0, 180),
  line(-3, 2),
  line(-2.6, -0.4),
  arc(-1.7, -0.9, 1, 1, 180, 540),
  line(0.7, -0.9),
  arc(1.7, -0.9, 1, 1, 180, 540),
  line(0.4, 2),
  line(-2, 2),
];

/** La fontana: la vasca, la colonna e due getti che si incrociano. */
const fountain = [
  line(-8, 2),
  arc(0, 2, 8, 2.2, 180, 0),
  line(5.5, 5),
  line(-5.5, 5),
  line(-8, 2),
  line(-1, 2),
  line(-1, -2),
  arc(-3.2, -2, 3.4, 4, 0, -180),
  line(-5.4, 0),
  line(-3.4, -2.6),
  arc(0, -2.6, 3.4, 3.6, 180, 360),
  line(5.4, 0),
  line(6.6, -2),
  arc(3.8, -2, 2.8, 4, 0, -180),
  line(1, 2),
  line(4, 2),
];

/** La bici: due ruote, il telaio e il manubrio. */
const bike = [
  arc(-6, 2, 4, 4, 0, 360),
  line(-6, 2),
  line(-1, 2),
  line(-3, -3),
  line(-4.4, -3.4),
  line(-1.8, -3.4),
  line(-3, -3),
  line(4, -3),
  line(-1, 2),
  line(4, -3),
  line(3.4, -5),
  line(5.2, -5.2),
  line(3.4, -5),
  line(6, 2),
  arc(6, 2, 4, 4, 180, 540),
];

/** Gino, il drone di Rocco: corpo, bracci, quattro eliche e le zampe. */
const drone = [
  line(-2, -1),
  line(-7, -4),
  arc(-7, -5, 3.2, 1, 90, 450),
  line(-7, -4),
  line(-2, 0),
  line(-7, 3),
  arc(-7, 2, 3.2, 1, 90, 450),
  line(-7, 3),
  line(-2, 1),
  arc(0, 1, 2.6, 2.4, 180, 0),
  line(3.4, 5),
  line(4.6, 5),
  line(2, 1),
  line(7, 3),
  arc(7, 2, 3.2, 1, 90, 450),
  line(7, 3),
  line(2, 0),
  line(7, -4),
  arc(7, -5, 3.2, 1, 90, 450),
  line(7, -4),
  line(2, -1),
  arc(0, -1, 2.4, 2.6, 0, -180),
];

/** Il Garage: i muri, il tetto, la serranda con le sue righe, le finestre e l'insegna. */
const garage = [
  line(-14, 7),
  line(-14, -4),
  line(-15, -4),
  line(-15, -5.6),
  line(-5, -5.6),
  line(-4, -8),
  line(4, -8),
  line(5, -5.6),
  line(15, -5.6),
  line(15, -4),
  line(14, -4),
  line(14, 7),
  line(12, 7),
  line(12, 2),
  line(7, 2),
  line(7, -2),
  line(12, -2),
  line(12, 2),
  line(9.5, 2),
  line(9.5, -2),
  line(9.5, 2),
  line(7, 2),
  line(7, 7),
  line(4, 7),
  line(4, -2),
  line(-4, -2),
  line(-4, 0),
  line(4, 0),
  line(4, 2),
  line(-4, 2),
  line(-4, 4),
  line(4, 4),
  line(4, 7),
  line(-4, 7),
  line(-4, 2),
  line(-7, 2),
  line(-7, -2),
  line(-12, -2),
  line(-12, 2),
  line(-9.5, 2),
  line(-9.5, -2),
  line(-9.5, 2),
  line(-7, 2),
  line(-7, 7),
  line(-9, 7),
  arc(-10.5, 5.4, 1.4, 1.4, 20, 380),
  line(-9, 7),
  line(-14, 7),
];

export const FIGURES: readonly (readonly Point[])[] = [globe, byte, fountain, bike, drone, garage].map(
  (parts) => parts.flat(),
);
