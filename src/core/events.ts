import type { EventBus, GameEvents } from '../contracts';

export function createEvents(): EventBus {
  const listeners = new Map<string, Set<(event: never) => void>>();
  return {
    on(type, listener) {
      const set = listeners.get(type) ?? new Set();
      listeners.set(type, set);
      set.add(listener);
      return () => set.delete(listener);
    },
    emit<K extends keyof GameEvents>(type: K, event: GameEvents[K]) {
      for (const listener of [...(listeners.get(type) ?? [])]) {
        // Un ascoltatore difettoso non deve fermare gli altri.
        try {
          (listener as (event: GameEvents[K]) => void)(event);
        } catch (error) {
          console.error(`Evento ${type}`, error);
        }
      }
    },
  };
}
