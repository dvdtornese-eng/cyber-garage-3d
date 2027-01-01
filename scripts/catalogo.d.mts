export interface Voce {
  id: string;
  tipo: string;
  nome: string;
  dove: string;
}
export const TIPI: readonly string[];
export function leggi(file?: string | URL): Voce[];
