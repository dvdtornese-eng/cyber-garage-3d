// Texture di dettaglio generate in codice (nessun file): grana, spazzolatura, ombra di contatto.

import * as THREE from 'three';

/** Rumore ripetibile e senza giunte: stesso seme, stessa grana. */
function valueNoise(seed: number, cells: number): (u: number, v: number) => number {
  const values = new Float32Array(cells * cells);
  let state = seed * 2654435761;
  for (let i = 0; i < values.length; i++) {
    state = (Math.imul(state ^ (state >>> 15), 2246822507) + 0x6d2b79f5) | 0;
    values[i] = (state >>> 0) / 4294967295;
  }
  const at = (x: number, y: number) =>
    values[(((y % cells) + cells) % cells) * cells + (((x % cells) + cells) % cells)]!;
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (u, v) => {
    const x = u * cells;
    const y = v * cells;
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [ease(x - ix), ease(y - iy)];
    const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * fx;
    const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * fx;
    return top + (bottom - top) * fy;
  };
}

/** Texture ripetuta, con mipmap, da una funzione che dà un grigio 0..1 per ogni punto. */
export function grayTexture(size: number, shade: (u: number, v: number) => number): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const value = Math.round(THREE.MathUtils.clamp(shade(x / size, y / size), 0, 1) * 255);
      data.set([value, value, value, 255], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Grana fine con qualche macchia larga: rilievo e ruvidità di plastica, vernice, gomma. */
export function grain(seed = 1, size = 128): THREE.DataTexture {
  const fine = valueNoise(seed, 64);
  const wide = valueNoise(seed + 7, 6);
  return grayTexture(size, (u, v) => 0.72 + fine(u, v) * 0.2 + wide(u, v) * 0.14);
}

/** Righe sottili in una direzione: metallo spazzolato. */
export function brushed(seed = 3, size = 128): THREE.DataTexture {
  const lines = valueNoise(seed, 48);
  const wear = valueNoise(seed + 11, 5);
  return grayTexture(size, (u, v) => 0.7 + lines(u * 0.06, v) * 0.28 + wear(u, v) * 0.1);
}

/** Ombra morbida di un rettangolo dagli angoli tondi: sta sotto un pezzo appoggiato. */
export function softRect(size = 64, edge = 0.28): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = Math.max(0, Math.abs((x + 0.5) / size - 0.5) - (0.5 - edge));
      const dy = Math.max(0, Math.abs((y + 0.5) / size - 0.5) - (0.5 - edge));
      const fade = Math.max(0, 1 - Math.hypot(dx, dy) / edge);
      data.set([0, 0, 0, Math.round(fade * fade * 255)], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
