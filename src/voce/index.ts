// Le persone parlano con la voce italiana del computer. Il motore trova questo file da solo.
// Niente rete: si usano solo voci locali. Se non ce ne sono, restano i fumetti.
import type { Id, TextKey } from '../contracts/common';
import type { GameContext, GameSystem, SystemFactory } from '../contracts/runtime';
import { audibleVolume, chooseVoice, italianVoices } from './profiles';

/** Ciò che serve del browser: nelle prove se ne passa uno finto. */
export interface VoiceEnvironment {
  synth: Pick<SpeechSynthesis, 'getVoices' | 'speak' | 'cancel' | 'addEventListener'>;
  createUtterance(text: string): SpeechSynthesisUtterance;
  document: Pick<Document, 'hidden' | 'addEventListener'>;
  /** C'è già stato un gesto del giocatore. */
  activated(): boolean;
}

export function createVoiceSystem(game: GameContext, env: VoiceEnvironment): GameSystem {
  let pool = italianVoices(env.synth.getVoices());
  // Le voci del browser arrivano dopo.
  env.synth.addEventListener('voiceschanged', () => {
    pool = italianVoices(env.synth.getVoices());
  });

  /** Durante un dialogo le chiacchiere degli altri non interrompono. */
  let talking = false;

  /** L'impostazione «voice» manca nei salvataggi vecchi: vale accesa. «Muto» zittisce anche la voce. */
  const enabled = () => {
    const settings = game.save.state.settings as { voice?: boolean; muted: boolean };
    return settings.voice !== false && !settings.muted;
  };

  const say = (npcId: Id, textKey: TextKey, volume: number) => {
    const chosen = chooseVoice(npcId, pool);
    if (!chosen || !enabled() || env.document.hidden || !env.activated()) return;
    const { voice, tone } = chosen;
    const utterance = env.createUtterance(game.text(textKey));
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.pitch = tone.pitch;
    utterance.rate = tone.rate;
    utterance.volume = volume;
    env.synth.cancel();
    env.synth.speak(utterance);
  };

  const hush = () => {
    talking = false;
    env.synth.cancel();
  };

  game.events.on('npc:bark', ({ npcId, textKey }) => {
    if (talking) return;
    const speaker = game.locate({ kind: 'npc', id: npcId });
    const player = game.locate({ kind: 'player' });
    if (!speaker || !player) return;
    const volume = audibleVolume(Math.hypot(speaker[0] - player[0], speaker[2] - player[2]));
    if (volume > 0) say(npcId, textKey, volume);
  });

  game.events.on('dialogue:line', ({ dialogueId, nodeId }) => {
    talking = true;
    // La risposta nuova chiude la frase di prima, anche quando non si legge.
    env.synth.cancel();
    const node = game.content.dialogues.get(dialogueId)?.nodes.find((item) => item.id === nodeId);
    if (node && node.speaker !== 'player') say(node.speaker, node.textKey, 1);
  });

  game.events.on('dialogue:ended', hush);
  game.events.on('area:left', hush);
  game.events.on('area:entered', hush);
  game.events.on('settings:changed', () => {
    if (!enabled()) env.synth.cancel();
  });
  env.document.addEventListener('visibilitychange', () => {
    if (env.document.hidden) env.synth.cancel();
  });

  return {};
}

const voiceSystem: SystemFactory = (game) => {
  // Un browser senza sintesi vocale: si va avanti con i soli fumetti.
  if (typeof window === 'undefined' || !window.speechSynthesis) return {};
  return createVoiceSystem(game, {
    synth: window.speechSynthesis,
    createUtterance: (text) => new SpeechSynthesisUtterance(text),
    document,
    activated: () => navigator.userActivation?.hasBeenActive ?? false,
  });
};

export default voiceSystem;
