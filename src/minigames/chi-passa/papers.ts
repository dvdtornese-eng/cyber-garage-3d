// Le carte del banco, disegnate qui: elenco, cartellino, calendario, orologio, segnale del tornello e targa.

import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Check, Turn } from './logic';
import { LEVELS } from './logic';
import type { ShellContext } from '../shell/types';

type Draw = CanvasRenderingContext2D;
type Text = ShellContext['t'];

export interface Sheet {
  texture: CanvasTexture;
  redraw(draw: (c: Draw, w: number, h: number) => void): void;
}

export function sheet(width: number, height: number): Sheet {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return {
    texture,
    redraw(draw) {
      const c = canvas.getContext('2d');
      if (!c) return;
      c.clearRect(0, 0, width, height);
      draw(c, width, height);
      texture.needsUpdate = true;
    },
  };
}

const INK = '#17212f';
const RED = '#c8261b';
const font = (size: number, weight = 700) => `${weight} ${size}px system-ui, sans-serif`;

function write(c: Draw, text: string, x: number, y: number, size: number, color = INK, wide?: number): void {
  c.font = font(size);
  c.fillStyle = color;
  c.fillText(text, x, y, wide);
}

/** La riga che non va: un riquadro rosso e, sul cartellino, una croce: non conta solo il colore. */
function wrong(c: Draw, x: number, y: number, w: number, h: number, cross = true): void {
  c.strokeStyle = RED;
  c.lineWidth = 7;
  c.strokeRect(x, y, w, h);
  if (!cross) return;
  c.beginPath();
  c.moveTo(x + w - h + 10, y + 10);
  c.lineTo(x + w - 10, y + h - 10);
  c.moveTo(x + w - 10, y + 10);
  c.lineTo(x + w - h + 10, y + h - 10);
  c.stroke();
}

export const nameOf = (t: Text, who: number): string => {
  const cast = ['ada', 'rocco', 'amal', 'miro', 'lina', 'teo', 'nives', 'tullio'][who];
  return cast ? t(`npc.${cast}.name`) : t(`mg-chi.guest.${who - 8}`);
};

const HEAD = 190;
/** L'elenco è alto quanto serve: con pochi nomi si legge più grande. */
export const listHeight = (turn: Turn): number => HEAD + turn.list.length * pitch(turn.list.length) + 16;

/** Dove sta, sull'elenco, la riga di chi porge il cartellino (0..1 dall'alto). */
export function rowHeight(turn: Turn, t: Text, who: number): number {
  const order = sorted(turn, t);
  const row = order.findIndex((permit) => permit.who === who);
  return row < 0 ? 0.12 : (HEAD + (row + 0.5) * pitch(order.length)) / listHeight(turn);
}

const pitch = (rows: number) => Math.min(66, (760 - HEAD) / rows);
const sorted = (turn: Turn, t: Text) =>
  [...turn.list].sort((a, b) => nameOf(t, a.who).localeCompare(nameOf(t, b.who), 'it'));

export function drawList(c: Draw, turn: Turn, t: Text, mark?: { who: number; check: Check }): void {
  const { checks } = LEVELS[turn.level]!;
  c.fillStyle = '#f6f2e6';
  c.fillRect(0, 0, 560, listHeight(turn));
  write(c, t('mg-chi.list'), 28, 70, 50);
  write(c, t(`mg-chi.day.${turn.day}`), 28, 120, 40, '#1f5f9a');
  write(c, t('mg-chi.name'), 28, 172, 28, '#5b6470');
  if (checks >= 3) write(c, t('mg-chi.hours'), 220, 172, 28, '#5b6470');
  if (checks >= 4) write(c, t('mg-chi.where'), 350, 172, 28, '#5b6470');
  c.fillStyle = INK;
  c.fillRect(20, 184, 520, 4);
  const order = sorted(turn, t);
  const tall = pitch(order.length);
  const size = Math.min(44, Math.round(tall * 0.86));
  order.forEach((permit, i) => {
    const top = HEAD + i * tall;
    const base = top + tall * 0.72;
    write(c, nameOf(t, permit.who), 28, base, size, INK, 185);
    if (checks >= 3) write(c, `${permit.from}–${permit.to}`, 220, base, size);
    if (checks >= 4) write(c, t(`mg-chi.room.${permit.room}`), 350, base, size - 4, INK, 195);
    c.fillStyle = '#c5cdd8';
    c.fillRect(20, top + tall - 1, 520, 2);
    if (mark?.who !== permit.who || mark.check === 'single') return;
    // Per l'orario e la stanza si cerchia la casella che non torna.
    const cell = { hour: [208, 132], room: [338, 214] }[mark.check as string] ?? [14, 532];
    wrong(c, cell[0]!, top + 3, cell[1]!, tall - 6, false);
  });
}

export function drawCard(c: Draw, turn: Turn, at: number, t: Text, mark?: Check): void {
  const { checks } = LEVELS[turn.level]!;
  const arrival = turn.arrivals[at]!;
  c.fillStyle = '#f7f3e8';
  c.fillRect(0, 0, 512, 310);
  c.fillStyle = '#1f3a5f';
  c.fillRect(0, 0, 512, 66);
  write(c, t('mg-chi.card'), 24, 47, 36, '#ffffff');
  write(c, nameOf(t, arrival.who), 24, 154, 82, INK, 460);
  const line = (label: string, value: string, y: number) => {
    write(c, t(label), 24, y, 34, '#5b6470');
    write(c, value, 170, y, 44, INK, 320);
  };
  if (checks >= 2) line('mg-chi.valid', t(`mg-chi.day.${arrival.day}`), 228);
  if (checks >= 4) line('mg-chi.going', t(`mg-chi.room.${arrival.room}`), 286);
  if (mark === 'name') wrong(c, 12, 80, 488, 96);
  if (mark === 'day') wrong(c, 12, 186, 488, 56);
  if (mark === 'room') wrong(c, 12, 246, 488, 56);
}

export function drawCalendar(c: Draw, day: number, t: Text): void {
  c.fillStyle = '#f6f2e6';
  c.fillRect(0, 0, 256, 288);
  c.fillStyle = '#b3362a';
  c.fillRect(0, 0, 256, 78);
  c.textAlign = 'center';
  write(c, t('mg-chi.today'), 128, 56, 46, '#ffffff');
  write(c, t(`mg-chi.day.${day}`), 128, 150, 52, INK, 236);
  write(c, `${11 + day}`, 128, 252, 96);
  c.textAlign = 'start';
}

export function drawClock(c: Draw, hour: number): void {
  c.fillStyle = '#f4f1e8';
  c.beginPath();
  c.arc(128, 128, 120, 0, Math.PI * 2);
  c.fill();
  const spoke = (turn: number, from: number, to: number, width: number) => {
    const a = turn * Math.PI * 2;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(128 + Math.sin(a) * from, 128 - Math.cos(a) * from);
    c.lineTo(128 + Math.sin(a) * to, 128 - Math.cos(a) * to);
    c.stroke();
  };
  c.strokeStyle = INK;
  for (let i = 0; i < 12; i++) spoke(i / 12, i % 3 ? 104 : 94, 114, i % 3 ? 5 : 10);
  c.lineCap = 'round';
  spoke((hour % 12) / 12, -10, 62, 14);
  spoke(0, -10, 92, 8);
  c.fillStyle = '#10181f';
  c.fillRect(30, 262, 196, 76);
  c.textAlign = 'center';
  write(c, `${hour}:00`, 128, 320, 60, '#c6ff6b');
  c.textAlign = 'start';
}

/** Verde con la freccia: passa. Rosso con la sbarra: fermo. La forma dice quanto il colore. */
export function drawSignal(c: Draw, state: 'idle' | 'open' | 'stop', x = 64, y = 64, r = 52): void {
  c.fillStyle = { idle: '#3b4652', open: '#1f9d4d', stop: '#c8261b' }[state];
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = state === 'idle' ? '#8795a5' : '#ffffff';
  c.lineWidth = r * 0.24;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(x - r * 0.52, y);
  c.lineTo(x + r * 0.52, y);
  if (state === 'open') {
    c.moveTo(x + r * 0.1, y - r * 0.45);
    c.lineTo(x + r * 0.55, y);
    c.lineTo(x + r * 0.1, y + r * 0.45);
  }
  c.stroke();
}
