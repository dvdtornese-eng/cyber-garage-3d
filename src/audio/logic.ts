// Le scelte del modulo audio, senza Web Audio: si provano in node.
import type {
  AreaDefinition,
  AudioChannel,
  Id,
  InteractionTarget,
  Settings,
  SoundCue,
  SoundDefinition,
} from '../contracts';

export const ACTIVITY_MUSIC: Id = 'music-activity';
/** Giochi che suonano un brano loro, a tempo: intanto la musica del posto tace. */
export const OWN_MUSIC: ReadonlySet<Id> = new Set(['a-tempo']);

/** Il brano da suonare: quello delle attività mentre se ne fa una o si smonta un oggetto, altrimenti quello dell'area. */
export function musicFor(
  area: Pick<AreaDefinition, 'id' | 'musicId'> | null,
  experience: InteractionTarget['kind'] | null,
  sounds: ReadonlyMap<Id, SoundDefinition>,
): Id | null {
  const busy = experience === 'activity' || experience === 'explore';
  const wanted = [busy ? ACTIVITY_MUSIC : undefined, area?.musicId, area ? `music-${area.id}` : undefined];
  return wanted.find((id) => id !== undefined && sounds.has(id)) ?? null;
}

/** Volume di un canale, da 0 a 1. */
export function channelVolume(settings: Pick<Settings, 'muted' | 'volumes'>, channel: AudioChannel): number {
  const volume = settings.volumes[channel];
  return settings.muted || !Number.isFinite(volume) ? 0 : Math.min(1, Math.max(0, volume));
}

/** I suoni di un effetto: quello con il suo nome, o le varianti «nome-1», «nome-2»... */
export function cueVariants(sounds: ReadonlyMap<Id, SoundDefinition>, cue: SoundCue): SoundDefinition[] {
  const variant = new RegExp(`^${cue}(-\\d+)?$`);
  return [...sounds.values()].filter((sound) => variant.test(sound.id));
}

/** Una variante a caso, mai la stessa due volte di fila. `random` restituisce un numero fra 0 e 1 (escluso). */
export function pickVariant(
  variants: readonly SoundDefinition[],
  previous: Id | undefined,
  random: () => number,
): SoundDefinition | undefined {
  const others = variants.length > 1 ? variants.filter((sound) => sound.id !== previous) : variants;
  return others[Math.floor(random() * others.length)];
}

/** I byte di un indirizzo `data:`, senza `fetch` (che la CSP vieta); null se l'indirizzo è di un altro tipo. */
export function decodeDataUrl(url: string): ArrayBuffer | null {
  if (!url.startsWith('data:')) return null;
  const comma = url.indexOf(',');
  if (comma < 0) throw new Error('Indirizzo data: senza contenuto');
  const body = url.slice(comma + 1);
  const binary = /;base64$/i.test(url.slice(0, comma))
    ? atob(body)
    : body.replace(/%([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}
