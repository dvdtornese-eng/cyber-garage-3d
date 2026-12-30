// Musica per area, effetti e volumi. Il motore trova questo file da solo.
import type { SystemFactory } from '../contracts/runtime';
import { decodeDataUrl } from './logic';
import { createAudioSystem, type AudioEnvironment } from './system';

const browser = (): AudioEnvironment => ({
  window,
  document,
  createContext() {
    const Context =
      window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    return Context ? new Context() : null;
  },
  async load(url) {
    // La build in un solo file incorpora i suoni come data:, che si leggono senza richieste.
    const inline = decodeDataUrl(url);
    if (inline) return inline;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    return response.arrayBuffer();
  },
  activated: () => navigator.userActivation?.hasBeenActive ?? false,
  now: () => performance.now(),
  random: Math.random,
});

const audioSystem: SystemFactory = (game) => createAudioSystem(game, browser());

export default audioSystem;
