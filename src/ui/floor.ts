// Il cartellino dell'ascensore: dice se si scende o si sale. I testi stanno con quelli dei segni.
import type { InteractableDefinition, TextKey } from '../contracts';

export function liftPrompt({ actions }: Pick<InteractableDefinition, 'actions'>): TextKey | null {
  const ride = actions.find((action) => action.kind === 'travel');
  if (ride?.labelKey === 'action.down') return 'ui.prompt.down';
  return ride?.labelKey === 'action.up' ? 'ui.prompt.up' : null;
}
