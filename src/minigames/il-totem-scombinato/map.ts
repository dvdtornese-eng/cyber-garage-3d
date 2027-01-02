// La mappa del campus, disegnata dagli stessi numeri della piazza: Garage, viale, globo, fontana, pergola, prati.
// La cornice chiara tutto attorno aiuta a riconoscere i tasselli del bordo.

import type { TextKey } from '../../contracts';
import { layout } from '../../content/areas/campus';

type Draw = CanvasRenderingContext2D;

export function drawMap(c: Draw, t: (key: TextKey) => string, w: number, h: number): void {
  const x = (metres: number) => ((metres + 30) / 60) * w;
  const y = (metres: number) => ((metres + 31) / 61) * h;
  /** Un metro, per ciò che deve restare tondo anche sulla mappa alta. */
  const m = Math.min(w / 60, h / 61);

  const rect = (left: number, top: number, right: number, bottom: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(x(left), y(top), x(right) - x(left), y(bottom) - y(top));
  };
  const disc = (cx: number, cy: number, radius: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(cx, cy, radius, 0, Math.PI * 2);
    c.fill();
  };
  const line = (points: readonly (readonly [number, number])[], color: string, width: number) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    for (const [px, py] of points) c.lineTo(px, py);
    c.stroke();
  };
  /** Il nome di un posto, su una targhetta. */
  const label = (key: TextKey, cx: number, cy: number) => {
    c.font = '800 38px system-ui, sans-serif';
    const wide = c.measureText(t(key)).width + 16;
    c.fillStyle = 'rgba(255,253,244,0.94)';
    c.beginPath();
    c.roundRect(cx - wide / 2, cy - 23, wide, 46, 10);
    c.fill();
    c.fillStyle = '#17212f';
    c.fillText(t(key), cx, cy + 2);
  };

  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // Prati, piazza lastricata, viale, vialetti.
  rect(-30, -31, 30, 30, '#6f9f57');
  rect(-20, -19, 17, 30, '#d9cbaa');
  for (let metres = -18; metres < 30; metres += 4)
    line(
      [
        [x(-20), y(metres)],
        [x(17), y(metres)],
      ],
      'rgba(120,100,70,0.16)',
      3,
    );
  rect(-30, -17, 30, -13.5, '#c9b78e');
  rect(-30, 17, 30, 19.8, '#c9b78e');
  rect(-4.2, -19, 4.2, 30, '#f4ecd6');
  c.setLineDash([22, 20]);
  line(
    [
      [x(0), y(-18)],
      [x(0), y(29)],
    ],
    '#c7983f',
    7,
  );
  c.setLineDash([]);
  rect(-30, -31, 30, -29.4, '#8b93a0');

  // Il Garage, col tetto a falde.
  rect(-13, -29, 13, -19, '#2a5a8c');
  rect(-13, -29, 13, -26.4, '#1d4570');
  for (let metres = -10; metres <= 10; metres += 5)
    line(
      [
        [x(metres), y(-29)],
        [x(metres), y(-19)],
      ],
      'rgba(255,255,255,0.18)',
      4,
    );
  rect(-2.8, -20.4, 2.8, -19, '#f2a93b');
  label('mg-totem.map.garage', x(0), y(-23.6));

  // Il globo, con i suoi meridiani.
  const [gx, gy] = [x(layout.globe[0]), y(layout.globe[1])];
  disc(gx, gy, 4.8 * m, '#f4ecd6');
  disc(gx, gy, 3.9 * m, '#2f7fc4');
  disc(gx - 1.2 * m, gy - 1.1 * m, 1.5 * m, '#6fbf5a');
  disc(gx + 1.4 * m, gy + 1 * m, 1.2 * m, '#6fbf5a');
  c.strokeStyle = 'rgba(255,255,255,0.75)';
  c.lineWidth = 3;
  for (const radius of [1.5, 3.9]) {
    c.beginPath();
    c.ellipse(gx, gy, radius * m, 3.9 * m, 0, 0, Math.PI * 2);
    c.stroke();
  }
  line(
    [
      [gx - 3.9 * m, gy],
      [gx + 3.9 * m, gy],
    ],
    'rgba(255,255,255,0.75)',
    3,
  );
  label('mg-totem.map.globe', gx, gy + 6.4 * m);

  // La fontana, con gli anelli d'acqua.
  const [fx, fy] = [x(layout.fountain[0]), y(layout.fountain[1])];
  disc(fx, fy, 5 * m, '#9aa3ad');
  disc(fx, fy, 4.1 * m, '#37a6da');
  for (const [radius, width] of [
    [2.8, 5],
    [1.5, 7],
  ] as const) {
    c.strokeStyle = '#e8fbff';
    c.lineWidth = width;
    c.beginPath();
    c.arc(fx, fy, radius * m, 0, Math.PI * 2);
    c.stroke();
  }
  disc(fx, fy, 0.6 * m, '#ffffff');
  label('mg-totem.map.fountain', fx, fy + 7 * m);

  // La pergola: travi di legno e tavolini.
  const [lx, lz] = layout.lounge.center;
  const [lw, ld] = layout.lounge.size;
  rect(lx - lw / 2, lz - ld / 2, lx + lw / 2, lz + ld / 2, '#b9773c');
  for (let metres = -4; metres <= 4; metres += 2)
    line(
      [
        [x(lx + metres), y(lz - ld / 2)],
        [x(lx + metres), y(lz + ld / 2)],
      ],
      '#e2ac6c',
      9,
    );
  for (const [dx, dz] of layout.tables) disc(x(lx + dx), y(lz + dz), 1.1 * m, '#fff4dc');
  label('mg-totem.map.pergola', x(lx - 2.5), y(lz + ld / 2 + 3));

  // Alberi, fioriere, panchine.
  for (const [pw, pz, width, depth] of layout.planters)
    rect(pw - width / 2, pz - depth / 2, pw + width / 2, pz + depth / 2, '#47794a');
  for (const [bx, bz] of layout.benches) rect(bx - 0.6, bz - 1.4, bx + 0.6, bz + 1.4, '#7a4a2e');
  for (const [tx, tz, scale] of layout.trees) {
    disc(x(tx), y(tz), 2 * scale * m, '#2f6b39');
    disc(x(tx) - 0.5 * m, y(tz) - 0.6 * m, 1.1 * scale * m, '#53964c');
  }

  // Le biciclette nelle rastrelliere.
  for (const [bx, bz] of layout.bikes) {
    const [px, py] = [x(bx), y(bz)];
    disc(px, py, 3.4 * m, '#fff4dc');
    c.strokeStyle = '#17212f';
    c.lineWidth = 5;
    for (const side of [-1.5, 1.5]) {
      c.beginPath();
      c.arc(px + side * m, py + 0.5 * m, 1.2 * m, 0, Math.PI * 2);
      c.stroke();
    }
    line(
      [
        [px - 1.5 * m, py + 0.5 * m],
        [px - 0.3 * m, py - 1.2 * m],
        [px + 0.3 * m, py + 0.5 * m],
        [px + 1.5 * m, py + 0.5 * m],
        [px + 0.8 * m, py - 1.5 * m],
      ],
      '#d6452f',
      5,
    );
  }
  label('mg-totem.map.bikes', x(layout.bikes[1][0]), y(layout.bikes[1][1] + 5.4));
  label('mg-totem.map.park', x(23), y(23));

  // Dove sta il totem: uno spillo rosso.
  const [hx, hy] = [x(layout.secrets.totem[0]), y(layout.secrets.totem[1])];
  c.fillStyle = '#d8322a';
  c.beginPath();
  c.moveTo(hx, hy + 34);
  c.bezierCurveTo(hx - 44, hy - 14, hx - 24, hy - 44, hx, hy - 44);
  c.bezierCurveTo(hx + 24, hy - 44, hx + 44, hy - 14, hx, hy + 34);
  c.fill();
  disc(hx, hy - 16, 11, '#ffffff');
  label('mg-totem.map.here', hx + 14, hy + 94);

  // La rosa dei venti.
  const [nx, ny] = [x(23), y(-24)];
  disc(nx, ny, 4.6 * m, '#fff4dc');
  c.fillStyle = '#d8322a';
  c.beginPath();
  c.moveTo(nx, ny - 4 * m);
  c.lineTo(nx + 1.5 * m, ny);
  c.lineTo(nx - 1.5 * m, ny);
  c.fill();
  c.fillStyle = '#17212f';
  c.beginPath();
  c.moveTo(nx, ny + 4 * m);
  c.lineTo(nx + 1.5 * m, ny);
  c.lineTo(nx - 1.5 * m, ny);
  c.fill();

  c.strokeStyle = '#fff4dc';
  c.lineWidth = 22;
  c.strokeRect(11, 11, w - 22, h - 22);
}
