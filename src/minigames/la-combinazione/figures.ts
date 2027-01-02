// I segni incisi sui rulli: gli stessi disegni sul metallo e sulle striscette. Riquadro 24×24.

export const FIGURES = [
  {
    name: 'chiave',
    path: 'M8 3a5 5 0 1 0 0 10a5 5 0 1 0 0-10zM8 6a2 2 0 1 1 0 4a2 2 0 1 1 0-4zM11.5 9.5L21 19v3h-4v-2h-2v-2h-2l-3.5-3.5z',
  },
  {
    name: 'foglia',
    path: 'M21 3C10 3 4 8 4 15c0 1.2.2 2.2.6 3.2L2.5 20.6L4 22l2.2-2.3c1 .6 2.1.8 3.3.8C17 20.5 21 14 21 3zM7.5 18C10 12.5 13 10 17 7.5c-3.5 3.5-5.5 6-8 11z',
  },
  { name: 'goccia', path: 'M12 2C9 8 5 11.5 5 15.5a7 7 0 0 0 14 0C19 11.5 15 8 12 2z' },
  {
    name: 'stella',
    path: 'M12 2l2.9 6.5l7.1.7l-5.3 4.8l1.5 7L12 17.4L5.8 21l1.5-7L2 9.2l7.1-.7z',
  },
  { name: 'luna', path: 'M15 2.5a10 10 0 1 0 7 14.5a8.5 8.5 0 0 1-7-14.5z' },
  { name: 'fulmine', path: 'M13.5 2L5 13.5h5L8.5 22L19 9.5h-5.5L16 2z' },
  {
    name: 'campana',
    path: 'M12 2a2 2 0 0 1 2 2c3 1 4 3.5 4 7c0 3.5 1 4.5 3 6.5H3c2-2 3-3 3-6.5c0-3.5 1-6 4-7a2 2 0 0 1 2-2zM9.5 19h5a2.5 2.5 0 0 1-5 0z',
  },
  {
    name: 'ancora',
    path: 'M12 1.5a3.2 3.2 0 0 1 1.5 6V9.5H17v3h-3.5v6c2.2-.5 3.8-1.8 4.5-3.5l-2-.2L20 11l3 4.8l-1.8-.2C20 19.8 16.5 22.5 12 22.5S4 19.8 2.8 15.6L1 15.8L4 11l4 3.8l-2 .2c.7 1.7 2.3 3 4.5 3.5v-6H7v-3h3.5V7.5a3.2 3.2 0 0 1 1.5-6zm0 2.2a1 1 0 1 0 0 2a1 1 0 0 0 0-2z',
  },
] as const;

const SVG = 'http://www.w3.org/2000/svg';

export function figure(index: number): SVGSVGElement {
  const node = document.createElementNS(SVG, 'svg');
  node.setAttribute('viewBox', '0 0 24 24');
  node.setAttribute('class', 'cb-figure');
  node.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', FIGURES[index]!.path);
  path.setAttribute('fill-rule', 'evenodd');
  node.append(path);
  return node;
}
