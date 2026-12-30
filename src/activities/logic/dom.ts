export function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function group(className: string, ...children: Node[]): HTMLDivElement {
  const node = make('div', className);
  node.append(...children);
  return node;
}

export function button(
  label: string,
  id: string,
  onClick: () => void,
  className = 'cg-btn',
): HTMLButtonElement {
  const node = make('button', className, label);
  node.type = 'button';
  node.dataset.key = id;
  node.addEventListener('click', onClick);
  return node;
}
