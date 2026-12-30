import type { AssetCredit } from './audio';
import type { Id } from './common';

/**
 * Modello GLB in src/assets/models/, importato con '?url'.
 * Regole: metri, Y in alto, fronte verso +Z, origine a terra al centro, scala applicata,
 * nodi e animazioni con nome stabile, texture WebP dentro il file.
 * Ammesse solo le estensioni in GLB_EXTENSIONS: Draco, Meshopt e KTX2 richiedono WebAssembly.
 */
export interface ModelDefinition {
  id: Id;
  url: string;
  kind: 'character' | 'mascot' | 'prop' | 'building' | 'object' | 'room';
  credit: AssetCredit;
  /** Limiti controllati dai test sul file vero. */
  budget: { triangles: number; kilobytes: number; textureSize: number };
  /** Nodi che il codice cerca per nome. */
  nodes?: readonly string[];
  animations?: readonly string[];
}

export const GLB_EXTENSIONS = [
  'KHR_mesh_quantization',
  'KHR_texture_transform',
  'KHR_materials_unlit',
  'KHR_materials_emissive_strength',
  'EXT_texture_webp',
] as const;

/** Tetti per tipo: un modello può dichiararne di più bassi, mai di più alti. */
export const MODEL_LIMITS: Record<ModelDefinition['kind'], ModelDefinition['budget']> = {
  character: { triangles: 14_000, kilobytes: 900, textureSize: 1024 },
  mascot: { triangles: 14_000, kilobytes: 900, textureSize: 1024 },
  prop: { triangles: 3000, kilobytes: 300, textureSize: 512 },
  building: { triangles: 20000, kilobytes: 1500, textureSize: 1024 },
  object: { triangles: 20000, kilobytes: 1500, textureSize: 1024 },
  /** Stanza intera con gli arredi, luce cotta a parte: vedi scripts/stanze/. */
  room: { triangles: 137_000, kilobytes: 3000, textureSize: 512 },
};
