/** Le aree che sono piani dello stesso edificio, dall'alto in basso: fra loro si va in ascensore. */
export const FLOORS = ['garage', 'garage-sotto'] as const;

/** L'altro piano; null se l'area non è un piano. */
export const otherFloor = (areaId: string): string | null => {
  const at = (FLOORS as readonly string[]).indexOf(areaId);
  return at < 0 ? null : FLOORS[1 - at]!;
};
