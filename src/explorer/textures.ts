// Texture di dettaglio generate in codice (nessun file): grana, spazzolatura, ombra di contatto.

import * as THREE from 'three';

/** Rumore ripetibile e senza giunte: stesso seme, stessa grana. */
function valueNoise(seed: number, cells: number, rows = cells): (u: number, v: number) => number {
  const values = new Float32Array(cells * rows);
  let state = seed * 2654435761;
  for (let i = 0; i < values.length; i++) {
    state = (Math.imul(state ^ (state >>> 15), 2246822507) + 0x6d2b79f5) | 0;
    values[i] = (state >>> 0) / 4294967295;
  }
  const at = (x: number, y: number) =>
    values[(((y % rows) + rows) % rows) * cells + (((x % cells) + cells) % cells)]!;
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (u, v) => {
    const x = u * cells;
    const y = v * rows;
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

/**
 * Legno visto dall'alto, senza giunte: venature ondulate e rade, fasce chiare e scure, pori corti e
 * qualche nodo. Le venature corrono lungo u. È un grigio: il colore lo dà ogni asse.
 */
export function wood(seed = 2, size = 1024): THREE.DataTexture {
  const bend = valueNoise(seed, 3, 5);
  const ripple = valueNoise(seed + 1, 9, 24);
  const band = valueNoise(seed + 2, 3, 14);
  const fibre = valueNoise(seed + 3, 24, 220);
  const pore = valueNoise(seed + 4, 96, 420);
  const knots = [
    [0.18, 0.31],
    [0.63, 0.77],
    [0.86, 0.12],
  ] as const;
  const around = (d: number) => d - Math.round(d);
  const texture = grayTexture(size, (u, v) => {
    let knot = 0;
    let push = 0;
    for (const [ku, kv] of knots) {
      const [du, dv] = [around(u - ku) * 9, around(v - kv) * 26];
      const d = du * du + dv * dv;
      knot += Math.exp(-d * 2.2);
      push += dv * Math.exp(-d * 0.35) * 0.02;
    }
    const at = v + push + (bend(u, v) - 0.5) * 0.11 + (ripple(u, v) - 0.5) * 0.012;
    // Anelli a passo irregolare: scuri e sottili, mai una riga uguale all'altra.
    const ring = Math.pow(0.5 + 0.5 * Math.sin((at * 11 + band(u, at) * 2.6) * Math.PI * 2), 7);
    const ringStrength = 0.05 + band(u + 0.37, at) * 0.13;
    const dots = Math.max(0, pore(u, at) - 0.66) * 0.3;
    return (
      0.84 +
      (band(u, at) - 0.5) * 0.2 +
      (fibre(u, at) - 0.5) * 0.09 -
      ring * ringStrength -
      dots -
      knot * 0.34
    );
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
