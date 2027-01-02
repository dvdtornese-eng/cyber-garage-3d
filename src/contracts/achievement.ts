import type { Id, TextKey } from './common';
import type { Condition } from './conditions';

/** Un traguardo: src/content/achievements/. Si vince quando valgono tutte le condizioni, e da lì resta. */
export interface AchievementDefinition {
  id: Id;
  titleKey: TextKey;
  /** Che cosa bisogna fare, detto prima di averlo fatto. */
  howKey: TextKey;
  when: readonly Condition[];
  /** Finché non si vince, il Libretto dice solo che ce n'è uno. */
  secret?: true;
}
