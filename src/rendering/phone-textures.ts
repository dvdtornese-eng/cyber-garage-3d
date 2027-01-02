import type { Object3D, Texture } from 'three';

/**
 * Il lato più lungo di una texture sul telefono. Su uno schermo così piccolo 256 px si leggono ancora bene, e la memoria
 * grafica cala di quattro volte rispetto a 512. La qualità va verificata su un telefono vero.
 */
export const PHONE_TEXTURE_SIDE = 256;
/** Le mappe di luce cotte tengono più dettaglio: sul telefono arrivano a 512 px. */
export const PHONE_LIGHTMAP_SIDE = 512;

/** Riduce una texture che supera `side` sul lato più lungo. Va chiamata prima che la texture vada in memoria grafica. */
export async function capTexture(texture: Texture, side = PHONE_TEXTURE_SIDE): Promise<void> {
  const image = texture.image as ImageBitmap | HTMLImageElement | HTMLCanvasElement | undefined;
  if (!(
    image instanceof ImageBitmap ||
    image instanceof HTMLImageElement ||
    image instanceof HTMLCanvasElement
  ))
    return;
  const { width, height } = image;
  if (Math.max(width, height) <= side) return;
  const scale = side / Math.max(width, height);
  const bitmap = await createImageBitmap(image, {
    resizeWidth: Math.max(1, Math.round(width * scale)),
    resizeHeight: Math.max(1, Math.round(height * scale)),
    resizeQuality: 'high',
  });
  if (image instanceof ImageBitmap) image.close();
  // Stessa fonte, immagine più piccola: una fonte nuova dopo il primo caricamento su scheda rompe il rilascio.
  texture.source.data = bitmap;
  texture.needsUpdate = true;
}

/** Riduce tutte le texture delle parti di un modello o di un'area. Una texture condivisa si riduce una volta sola. */
export async function capTextures(root: Object3D, side = PHONE_TEXTURE_SIDE): Promise<void> {
  const textures = new Set<Texture>();
  root.traverse((node) => {
    const { material } = node as { material?: object | object[] };
    for (const item of Array.isArray(material) ? material : [material])
      if (item)
        for (const value of Object.values(item))
          if ((value as Texture | undefined)?.isTexture) textures.add(value as Texture);
  });
  await Promise.all([...textures].map((texture) => capTexture(texture, side)));
}
