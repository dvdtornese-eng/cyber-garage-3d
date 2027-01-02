import { AUDIO_CHANNELS, type GameContext, type Settings } from '../contracts';
import { button, confirmDialog, el, openDialog } from './dom';

export function openSettings(game: GameContext, onReset: () => void): void {
  const { settings } = game.save.state;
  const change = (apply: (draft: Settings) => void) => {
    game.save.update((draft) => apply(draft.settings));
    game.events.emit('settings:changed', {});
  };
  const field = (key: string, control: HTMLElement) =>
    el('label', { class: 'field' }, el('span', {}, game.text(key)), control);

  const select = <T extends string>(
    key: string,
    options: readonly T[],
    value: T,
    set: (draft: Settings, value: T) => void,
  ) => {
    const node = el('select');
    for (const option of options)
      node.append(new Option(game.text(`${key}.${option}`), option, false, option === value));
    node.addEventListener('change', () => change((draft) => set(draft, node.value as T)));
    return field(key, node);
  };
  const range = (
    key: string,
    [min, max]: [number, number],
    value: number,
    set: (draft: Settings, value: number) => void,
  ) => {
    const node = el('input', { type: 'range' });
    Object.assign(node, { min: String(min), max: String(max), step: '0.05' });
    node.value = String(value);
    node.addEventListener('input', () => change((draft) => set(draft, node.valueAsNumber)));
    return field(key, node);
  };
  const check = (key: string, value: boolean, set: (draft: Settings, value: boolean) => void) => {
    const node = el('input', { type: 'checkbox' });
    node.checked = value;
    node.addEventListener('change', () => change((draft) => set(draft, node.checked)));
    return field(key, node);
  };

  const dialog = openDialog('sheet', game.text('menu.settings'));
  dialog.append(
    el('h2', {}, game.text('menu.settings')),
    el(
      'div',
      { class: 'stack' },
      select(
        'settings.quality',
        ['auto', 'low', 'medium', 'high'],
        settings.quality,
        (s, v) => (s.quality = v),
      ),
      select(
        'settings.motion',
        ['system', 'on', 'off'],
        settings.reducedMotion,
        (s, v) => (s.reducedMotion = v),
      ),
      range('settings.scale', [0.85, 1.5], settings.uiScale, (s, v) => (s.uiScale = v)),
      check('settings.contrast', settings.highContrast, (s, v) => (s.highContrast = v)),
      check('settings.muted', settings.muted, (s, v) => (s.muted = v)),
      // La casella arriva con il suo modulo, che ne porta il testo.
      ...(['signs', 'voice'] as const)
        .filter((option) => game.content.texts.has(`settings.${option}`))
        .map((option) => check(`settings.${option}`, settings[option], (s, v) => (s[option] = v))),
      // Come sopra: il volume delle voci compare quando ci sono le voci.
      ...AUDIO_CHANNELS.filter((channel) => game.content.texts.has(`settings.volume.${channel}`)).map(
        (channel) =>
          range(
            `settings.volume.${channel}`,
            [0, 1],
            settings.volumes[channel],
            (s, v) => (s.volumes[channel] = v),
          ),
      ),
    ),
    el(
      'div',
      { class: 'row' },
      button(game.text('settings.reset'), async () => {
        if (
          await confirmDialog(
            game.text('settings.confirm-reset'),
            game.text('common.yes'),
            game.text('common.no'),
          )
        )
          onReset();
      }),
      button(game.text('common.close'), () => dialog.close(), 'button primary'),
    ),
  );
  dialog.showModal();
}
