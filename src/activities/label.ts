// Una targhetta scritta nella scena 3D: si ridisegna sulla stessa texture, che libera la scena.

import * as THREE from 'three';

export interface Label {
  mesh: THREE.Mesh;
  write(text: string): void;
}

export function createLabel(width: number, height: number, ink = '#241a10', paper = '#f3e7c9'): Label {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.round((512 * height) / width);
  const pen = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  mesh.raycast = () => {};
  return {
    mesh,
    write(text) {
      pen.fillStyle = paper;
      pen.fillRect(0, 0, canvas.width, canvas.height);
      // Un «a capo» nel testo dà più righe, tutte della stessa misura.
      const rows = text.split('\n');
      const widest = () => Math.max(...rows.map((row) => pen.measureText(row).width));
      let size = Math.round((canvas.height * 0.6) / (rows.length > 1 ? rows.length * 0.75 : 1));
      do pen.font = `700 ${size}px system-ui, sans-serif`;
      while (widest() > canvas.width * 0.9 && (size -= 4) > 12);
      pen.fillStyle = ink;
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      const step = size * 1.15;
      rows.forEach((row, i) =>
        pen.fillText(row, canvas.width / 2, canvas.height / 2 + (i - (rows.length - 1) / 2) * step),
      );
      texture.needsUpdate = true;
    },
  };
}
