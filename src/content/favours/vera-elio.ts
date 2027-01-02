import type { FavourDefinition } from '../../contracts';

// Favori di Vera ed Elio: chi li chiede e l'attività che li svolge. Battute in esperienza/corsi/vera-ed-elio.md.
export default [
  {
    id: 'il-lucchetto-di-nessuno',
    npcId: 'vera',
    titleKey: 'favour.lucchetto.title',
    summaryKey: 'favour.lucchetto.summary',
    target: { kind: 'activity', activityId: 'il-lucchetto-di-nessuno' },
  },
  {
    id: 'il-cassetto-sbagliato',
    npcId: 'elio',
    titleKey: 'favour.cassetto.title',
    summaryKey: 'favour.cassetto.summary',
    target: { kind: 'activity', activityId: 'il-cassetto-sbagliato' },
  },
] satisfies FavourDefinition[];
