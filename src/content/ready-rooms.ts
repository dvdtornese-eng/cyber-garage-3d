// L'elenco delle stanze pronte, uno solo. Di un'area elencata qui esistono nel gioco soltanto queste stanze, anche con lo
// sblocco di tutto acceso: le altre hanno già il file dei dati, ma il loro varco resta una parete di pannelli. Quando il
// modello di una stanza è finito si aggiunge il suo id. Le aree non elencate hanno tutte le loro stanze.

export const READY_ROOMS: Readonly<Record<string, readonly string[]>> = {
  'garage-sotto': ['nodo', 'sicurezza', 'indagini', 'energia'],
};

export const isReady = ({ areaId, id }: { areaId: string; id: string }): boolean =>
  READY_ROOMS[areaId]?.includes(id) ?? true;
