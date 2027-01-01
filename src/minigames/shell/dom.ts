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

export function key(label: string, id: string, onClick: () => void, className = 'cg-btn'): HTMLButtonElement {
  const node = make('button', className, label);
  node.type = 'button';
  node.dataset.key = id;
  node.addEventListener('click', onClick);
  return node;
}
