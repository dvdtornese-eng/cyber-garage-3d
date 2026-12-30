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
