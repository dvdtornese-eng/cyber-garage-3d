// Sposta i nodi finché nessun cavo si incrocia: si trascinano, oppure frecce sul nodo scelto.

import './cavi.css';
import { make } from '../../dom';
import type { MinigameEngine } from '../../types';
import { clampToField, createTangle, FIELD, tangled, type Point } from './logic';

interface Level {
  nodes: number;
  cables: number;
  seed: number;
}

const SVG = 'http://www.w3.org/2000/svg';
const STEP = 0.04;
const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

function shape<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

const engine: MinigameEngine = {
  best: 'low',
  timed: false,
  start(host, data) {
    const { nodes, cables, seed } = data as unknown as Level;
    const { edges, start } = createTangle(nodes, cables, seed);
    const points: Point[] = start.map((p) => ({ ...p }));
    let dragging: number | null = null;

    const line = make('p', 'mg-line');
    const svg = shape('svg', { viewBox: `0 0 ${FIELD.width} ${FIELD.height}`, class: 'cv-board' });
    // Ogni cavo: ombra, guaina e riflesso.
    const wires = edges.map(() => {
      const group = shape('g', { class: 'cv-wire' });
      group.append(shape('line', { class: 'cv-shadow' }), shape('line', { class: 'cv-sheath' }));
      group.append(shape('line', { class: 'cv-shine' }));
      svg.append(group);
      return group;
    });
    const plugs = points.map((_, i) => {
      const plug = shape('g', {
        class: 'cv-node',
        tabindex: 0,
        role: 'button',
        'data-node': i + 1,
        'aria-label': host.text('mg.cables.node', { n: i + 1 }),
      });
      plug.append(
        shape('circle', { class: 'cv-shadow', r: 0.055, cy: 0.012 }),
        shape('circle', { class: 'cv-shell', r: 0.052 }),
        shape('circle', { class: 'cv-socket', r: 0.032 }),
      );
      const label = shape('text', { class: 'cv-number', y: 0.016 });
      label.textContent = String(i + 1);
      plug.append(label);
      plug.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        dragging = i;
        plug.focus();
        svg.setPointerCapture(event.pointerId);
      });
      plug.addEventListener('keydown', (event) => {
        const arrow = ARROWS[event.key];
        if (!arrow) return;
        event.preventDefault();
        const step = event.shiftKey ? STEP * 3 : STEP;
        move(i, { x: points[i]!.x + arrow[0] * step, y: points[i]!.y + arrow[1] * step });
        check(true);
      });
      svg.append(plug);
      return plug;
    });
    host.surface.append(line, svg);

    function move(i: number, to: Point): void {
      points[i] = clampToField(to);
      draw();
    }

    function draw(): void {
      const bad = tangled(points, edges);
      edges.forEach(([a, b], i) => {
        wires[i]!.classList.toggle('cv-bad', bad.has(i));
        for (const part of wires[i]!.children) {
          part.setAttribute('x1', String(points[a]!.x));
          part.setAttribute('y1', String(points[a]!.y));
          part.setAttribute('x2', String(points[b]!.x));
          part.setAttribute('y2', String(points[b]!.y));
        }
      });
      plugs.forEach((plug, i) =>
        plug.setAttribute('transform', `translate(${points[i]!.x} ${points[i]!.y})`),
      );
      line.textContent = host.text('mg.cables.left', { n: bad.size });
    }

    /** A gesto finito: se non si incrocia più niente, è fatta. */
    function check(aloud: boolean): void {
      if (aloud) host.say(line.textContent ?? '');
      if (tangled(points, edges).size > 0) return;
      svg.classList.add('cv-done');
      host.finish({ won: true });
    }

    svg.addEventListener('pointermove', (event) => {
      if (dragging === null) return;
      const matrix = svg.getScreenCTM();
      if (!matrix) return;
      const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      move(dragging, at);
    });
    const drop = () => {
      if (dragging === null) return;
      dragging = null;
      host.sound('part-place');
      check(true);
    };
    svg.addEventListener('pointerup', drop);
    svg.addEventListener('pointercancel', drop);
    draw();
    plugs[0]!.focus();

    return { dispose: () => void (dragging = null) };
  },
};

export default engine;
