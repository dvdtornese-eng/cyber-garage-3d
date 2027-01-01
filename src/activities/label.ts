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
      let size = Math.round(canvas.height * 0.6);
      do pen.font = `700 ${size}px system-ui, sans-serif`;
      while (pen.measureText(text).width > canvas.width * 0.9 && (size -= 4) > 12);
      pen.fillStyle = ink;
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      pen.fillText(text, canvas.width / 2, canvas.height / 2);
      texture.needsUpdate = true;
    },
  };
}
