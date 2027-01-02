// Un brano suonato dal gioco stesso, con il suo orologio: chi gioca a tempo deve sapere a che punto è la musica.

import { decodeDataUrl } from '../../audio/logic';
import { LOOPS } from '../../audio/loops';
import sounds from '../../content/sounds/music';

/** Basta a un brano di sottofondo e dimezza la memoria rispetto a 48 kHz. */
const RATE = 32000;
/** Se il gioco non chiama per tanto (pagina nascosta, spiegazione aperta), la musica si ferma con lui. */
const ASLEEP = 600;

export function createSong(id: string, volume: () => number) {
  const loop = LOOPS[id]!;
  let context: AudioContext | null = null;
  let buffer: AudioBuffer | null = null;
  let gain: GainNode | null = null;
  let source: AudioBufferSourceNode | null = null;
  let failed = typeof AudioContext === 'undefined';
  let startAt = 0;
  let seen = performance.now();
  let disposed = false;

  async function load(target: AudioContext): Promise<void> {
    const { url } = sounds.find((sound) => sound.id === id)!;
    const bytes = decodeDataUrl(url) ?? (await (await fetch(url)).arrayBuffer());
    const decoded = await target.decodeAudioData(bytes);
    if (!disposed) buffer = decoded;
  }

  const watch = window.setInterval(() => {
    if (context?.state === 'running' && performance.now() - seen > ASLEEP) context.suspend().catch(() => {});
  }, 200);

  return {
    /** Si chiama da un gesto: prepara l'audio e, se il browser l'ha fermato, lo risveglia. */
    wake(): void {
      if (failed || disposed) return;
      if (!context) {
        try {
          context = new AudioContext({ sampleRate: RATE });
        } catch {
          failed = true;
          return;
        }
        load(context).catch(() => (failed = true));
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
    },
    /** Pronto a partire, o senza audio: in quel caso si gioca con gli occhi. */
    get ready(): boolean {
      return failed || buffer !== null;
    },
    /** A ogni fotogramma, con il punto a cui è il gioco: la musica parte o riparte da lì. */
    keep(time: number): void {
      seen = performance.now();
      if (!context || !buffer) return;
      if (context.state !== 'running') return void context.resume().catch(() => {});
      if (source) return;
      gain = context.createGain();
      gain.gain.value = volume();
      gain.connect(context.destination);
      source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = loop.start;
      source.loopEnd = loop.start + loop.length;
      source.connect(gain);
      source.start(0, loop.start + (Math.max(0, time) % loop.length));
      startAt = context.currentTime - time;
    },
    /** A che secondo è ciò che si sente, o null se non suona niente. */
    get time(): number | null {
      if (!context || !source || context.state !== 'running') return null;
      const delay = context.outputLatency || context.baseLatency || 0;
      return context.currentTime - startAt - Math.min(0.3, delay);
    },
    fade(seconds: number): void {
      if (!context || !gain) return;
      const now = context.currentTime;
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + seconds);
    },
    dispose(): void {
      disposed = true;
      window.clearInterval(watch);
      context?.close().catch(() => {});
      context = null;
    },
  };
}
