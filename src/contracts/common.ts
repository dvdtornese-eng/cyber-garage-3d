/** Identificatore stabile: minuscole, numeri e trattini. Non cambia mai dopo la pubblicazione (sta nei salvataggi). */
export type Id = string;
export const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Chiave di un testo in src/content/texts/<lingua>/. I contenuti non contengono mai frasi scritte direttamente. */
export type TextKey = string;

/** Metri. Y in alto, il fronte dei modelli guarda +Z (convenzione glTF). */
export type Vec3 = readonly [x: number, y: number, z: number];

export interface Pose {
  position: Vec3;
  /** Rotazione attorno a Y in radianti: 0 guarda +Z, valori positivi verso +X. */
  heading: number;
}

/** Valore salvabile: niente funzioni, classi, Map o undefined. */
export type Json = string | number | boolean | null | readonly Json[] | { readonly [key: string]: Json };
