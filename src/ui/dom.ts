// Piccoli aiuti per costruire l'HUD. I testi entrano sempre come testo, mai come HTML.

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function svg(tag: string, attributes: Readonly<Record<string, string | number>> = {}): SVGElement {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

/** Icone a tratto, disegnate qui: nessun file esterno. */
const ICONS = {
  pin: ['M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z', 'M12 7a2.5 2.5 0 1 0 .01 0Z'],
  gear: [
    'M18.6 9.5L21.8 10.1L21.8 13.9L18.6 14.5L18.4 14.9L20.3 17.6L17.6 20.3L14.9 18.4L14.5 18.6L13.9 21.8L10.1 21.8L9.5 18.6L9.1 18.4L6.4 20.3L3.7 17.6L5.6 14.9L5.4 14.5L2.2 13.9L2.2 10.1L5.4 9.5L5.6 9.1L3.7 6.4L6.4 3.7L9.1 5.6L9.5 5.4L10.1 2.2L13.9 2.2L14.5 5.4L14.9 5.6L17.6 3.7L20.3 6.4L18.4 9.1Z',
    'M12 9a3 3 0 1 0 .01 0Z',
  ],
  check: ['M12 2.500a9.500 9.500 0 1 0 .01 0Z', 'm7.500 12.500 3 3 6-6.500'],
  alert: ['M12 3 2 20.500h20Z', 'M12 10v5M12 17.800v.1'],
  info: ['M12 2.500a9.500 9.500 0 1 0 .01 0Z', 'M12 11v6M12 7.300v.1'],
} as const;

export function icon(name: keyof typeof ICONS): SVGElement {
  const node = svg('svg', { viewBox: '0 0 24 24', class: 'cg-icon', 'aria-hidden': 'true' });
  node.append(...ICONS[name].map((d) => svg('path', { d })));
  return node;
}
