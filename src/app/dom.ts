type Attributes = Partial<{ class: string; type: string; id: string; role: string; for: string }>;

/** Crea un elemento con testo e figli. Il testo non è mai interpretato come HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Attributes = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

export function button(label: string, onClick: () => void, className = 'button'): HTMLButtonElement {
  const look = className.includes('primary') ? 'cg-btn cg-btn-primary' : 'cg-btn';
  const node = el('button', { type: 'button', class: `${className} ${look}` }, label);
  node.addEventListener('click', onClick);
  return node;
}

/** Finestra modale: Esc, tastiera e lettori di schermo li gestisce il browser. Si toglie da sola alla chiusura. */
export function openDialog(
  className: string,
  label: string,
  onClose: () => void = () => {},
): HTMLDialogElement {
  const dialog = el('dialog', { class: className });
  dialog.setAttribute('aria-label', label);
  dialog.addEventListener('close', () => {
    dialog.remove();
    onClose();
  });
  document.body.append(dialog);
  return dialog;
}

export function confirmDialog(question: string, yes: string, no: string): Promise<boolean> {
  return new Promise((resolve) => {
    let answer = false;
    const dialog = openDialog('sheet', question, () => resolve(answer));
    const choose = (value: boolean) => () => {
      answer = value;
      dialog.close();
    };
    dialog.append(
      el('p', {}, question),
      el('div', { class: 'row' }, button(no, choose(false)), button(yes, choose(true), 'button primary')),
    );
    dialog.showModal();
  });
}
