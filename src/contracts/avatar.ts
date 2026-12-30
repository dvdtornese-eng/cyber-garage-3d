/** Nomi dei materiali che i modelli dei personaggi devono avere, per poterli ricolorare. */
export const AVATAR_MATERIALS = ['skin', 'hair', 'shirt', 'trousers', 'shoes'] as const;
export type AvatarMaterial = (typeof AVATAR_MATERIALS)[number];

export interface AvatarAppearance {
  body: 'female' | 'male';
  /** Nodo dei capelli da mostrare ('hair-<id>'), oppure 'none' per la testa rasata. */
  hair: string;
  /** Colori #rrggbb. */
  colors: Record<AvatarMaterial, string>;
  /** Motivo della maglietta, 'plain' se tinta unita. */
  shirtPattern: string;
}

export const DEFAULT_AVATAR: AvatarAppearance = {
  body: 'female',
  hair: 'short',
  colors: { skin: '#c98f6b', hair: '#3b2a20', shirt: '#2f7fd6', trousers: '#33405a', shoes: '#e8e8ea' },
  shirtPattern: 'plain',
};
