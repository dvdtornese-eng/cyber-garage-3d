// La piazza sul telefono: meno triangoli e disegni più piccoli. Al computer ogni funzione qui restituisce
// il valore del computer e non tocca niente.

import { CanvasTexture, type Object3D, type Texture } from 'three';
import { isPhone } from '../../rendering/device';

/** Il valore del computer, o quello ridotto sul telefono. */
export const onPhone = <T>(desktop: T, phone: T): T => (isPhone() ? phone : desktop);

/** Il lato più lungo di un disegno sul telefono, dove `userData.phoneSide` non ne chiede un altro. */
const SIDE = 512;
/** Fino a qui la riduzione comune dei disegni non interviene. */
const UNTOUCHED = 256;

/**
 * Porta i disegni su tela alla misura da telefono. Va chiamata prima del primo disegno della scena (anche
 * della fotografia per i riflessi): una texture già in memoria grafica non si può più restringere. La tela
 * nuova è una `OffscreenCanvas`, che la riduzione comune del telefono lascia com'è.
 */
export function slimTextures(root: Object3D): void {
  if (!isPhone() || typeof OffscreenCanvas === 'undefined') return;
  const textures = new Set<Texture>();
  root.traverse((node) => {
    const { material } = node as { material?: object | object[] };
    for (const item of Array.isArray(material) ? material : [material])
      if (item)
        for (const value of Object.values(item)) if (value instanceof CanvasTexture) textures.add(value);
  });
  for (const texture of textures) {
    const image = texture.image as unknown;
    if (!(image instanceof HTMLCanvasElement)) continue;
    const { width, height } = image;
    const long = Math.max(width, height);
    if (long <= UNTOUCHED) continue;
    const side = (texture.userData.phoneSide as number | undefined) ?? SIDE;
    const scale = Math.min(1, side / long);
    const small = new OffscreenCanvas(
      Math.max(1, Math.round(width * scale)),
      Math.max(1, Math.round(height * scale)),
    );
    const ctx = small.getContext('2d');
    if (!ctx) continue;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, small.width, small.height);
    // Chi ridisegna più tardi (l'insegna, quando arriva il carattere) usa ancora le misure di partenza.
    ctx.setTransform(small.width / width, 0, 0, small.height / height, 0, 0);
    texture.source.data = small;
    texture.needsUpdate = true;
  }
}
