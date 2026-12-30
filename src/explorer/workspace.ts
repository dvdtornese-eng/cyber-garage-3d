// Il pannello dell'esperienza copre tutto il gioco: a sinistra la zona 3D che riceve mouse e tastiera,
// a destra la colonna dei comandi.

import './workspace.css';

export interface Workspace {
  surface: HTMLElement;
  side: HTMLElement;
  dispose(): void;
}

export function createWorkspace(body: HTMLElement, label: string): Workspace {
  const root = document.createElement('div');
  root.className = 'workspace';
  const surface = document.createElement('div');
  surface.className = 'workspace-surface';
  surface.tabIndex = 0;
  surface.setAttribute('role', 'application');
  surface.setAttribute('aria-label', label);
  const side = document.createElement('div');
  side.className = 'workspace-side cg-frame';
  root.append(surface, side);
  body.append(root);
  return { surface, side, dispose: () => root.remove() };
}

export interface Tool {
  icon: string;
  label: string;
  onClick(button: HTMLButtonElement): void;
}

/** Comandi di vista a icone, appoggiati in basso sulla scena. */
export function addToolbar(surface: HTMLElement, tools: readonly Tool[]): Map<string, HTMLButtonElement> {
  const bar = document.createElement('div');
  bar.className = 'cg-toolbar workspace-toolbar';
  const buttons = new Map<string, HTMLButtonElement>();
  for (const { icon, label, onClick } of tools) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cg-btn cg-tool';
    button.dataset.icon = icon;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.addEventListener('click', () => onClick(button));
    bar.append(button);
    buttons.set(icon, button);
  }
  // Premere un comando non deve toccare l'oggetto che gli sta dietro.
  for (const type of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'keydown'] as const) {
    bar.addEventListener(type, (event) => {
      if (type !== 'keydown' || (event as KeyboardEvent).key !== 'Escape') event.stopPropagation();
    });
  }
  surface.append(bar);
  return buttons;
}
