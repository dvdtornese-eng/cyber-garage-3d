// Le persone parlano con la voce inventata del motore Babble (src/voce/babble): stessa voce per persona, parole mai
// riconoscibili. Ogni battuta si crea una volta nel browser e si riusa con un altro seme. Il motore dei suoni nel mondo
// la mette nello spazio; la bocca segue i tempi che Babble dà con la battuta. Niente file, niente voce del computer.
import type { Playback } from '../contracts/audio';
import type { Id } from '../contracts/common';
import type { GameContext, GameSystem, SystemFactory } from '../contracts/runtime';
import './babble/engine.js';
import type { MouthCue, RenderOptions, RenderResult } from './babble/engine';
import { SpeechQueue, nextVariant, type Line } from './logic/lines';
import { mouthAt, silentMouth, smoothMouth, type Mouth } from './logic/mouth';
import { HEARING_RANGE, voiceFor } from './profiles';

/** Se il motore non fa partire la battuta entro questi secondi, passa: il testo basta. */
const WAIT = 1.5;
/** Quante varianti per battuta: ogni variante ha un seme suo. */
const VARIANTS = 3;
/** Frequenza dei campioni: le voci inventate non ne hanno bisogno di più, e la memoria resta bassa. */
const CLIP_RATE = 24000;
/** Battute tenute in memoria: le più vecchie si ricreano se servono di nuovo. */
const CLIP_MAX = 48;
/** Volume di picco di ogni battuta, prima del mixaggio del motore. */
const PEAK = 0.7;

/** Ciò che serve del browser: nelle prove se ne passa uno finto. */
export interface VoiceEnvironment {
  babble: { render(text: string, options?: RenderOptions): RenderResult };
  document: Pick<Document, 'hidden' | 'addEventListener'>;
  /** C'è già stato un gesto del giocatore. */
  activated(): boolean;
}

interface Clip {
  readonly pcm: Float32Array<ArrayBuffer>;
  readonly rate: number;
  readonly cues: readonly MouthCue[];
}

/** La battuta che si dice adesso. */
interface Now {
  readonly line: Line;
  readonly clip: Clip;
  readonly mouth: Mouth;
  readonly target: Mouth;
  playback: Playback | null;
  /** Quando è partita, sull'orologio del sistema. */
  since: number;
}

export function createVoiceSystem(game: GameContext, env: VoiceEnvironment): GameSystem {
  /** Durante un dialogo le chiacchiere degli altri non interrompono. */
  let talking = false;
  /** Orologio del sistema: somma dei fotogrammi. */
  let clock = 0;
  let now: Now | null = null;
  /** Un solo oggetto per la bocca: si riusa a ogni fotogramma. */
  const pose: { npcId: Id; mouth: Mouth } = { npcId: '', mouth: silentMouth() };
  const clips = new Map<string, Clip>();
  const lastVariant = new Map<string, number>();

  /** L'impostazione «voice» manca nei salvataggi vecchi: vale accesa. «Muto» zittisce anche la voce. */
  const enabled = () => {
    const settings = game.save.state.settings as { voice?: boolean; muted: boolean };
    return settings.voice !== false && !settings.muted;
  };

  /** La bocca torna chiusa e il gioco lo sa. */
  const silence = (speaker: Id) => {
    pose.npcId = speaker;
    pose.mouth = silentMouth();
    game.events.emit('npc:mouth', pose);
  };

  /** Ferma ciò che sta suonando, senza avvisare la coda. Si può chiamare più volte. */
  const halt = () => {
    const live = now;
    if (!live) return;
    now = null;
    live.playback?.stop();
    silence(live.line.speaker);
  };

  /** Fine di una battuta: la bocca si chiude e la coda passa alla successiva. */
  const complete = (live: Now) => {
    if (now !== live) return;
    now = null;
    silence(live.line.speaker);
    queue.done();
  };

  /** La battuta pronta per chi parla: si crea la prima volta, poi si riusa con un'altra variante. */
  const clipFor = (line: Line): Clip => {
    const slot = `${line.speaker}|${line.key}`;
    const variant = nextVariant(VARIANTS, lastVariant.get(slot) ?? -1, (n) => Math.floor(Math.random() * n));
    lastVariant.set(slot, variant);
    const id = `${slot}|${variant}`;
    const known = clips.get(id);
    if (known) return known;
    const { style, voice } = voiceFor(line.speaker);
    const result = env.babble.render(game.text(line.key), {
      style,
      voice,
      mood: 'neutral',
      seed: variant + 1,
      sampleRate: CLIP_RATE,
    });
    const pcm = new Float32Array(result.pcm);
    let peak = 0;
    for (const sample of pcm) peak = Math.max(peak, Math.abs(sample));
    if (peak > 0) for (let i = 0; i < pcm.length; i++) pcm[i] = pcm[i]! * (PEAK / peak);
    const clip: Clip = { pcm, rate: result.sampleRate, cues: result.mouth };
    if (clips.size >= CLIP_MAX) clips.delete(clips.keys().next().value!);
    clips.set(id, clip);
    return clip;
  };

  const begin = (line: Line) => {
    const live: Now = {
      line,
      clip: clipFor(line),
      mouth: silentMouth(),
      target: silentMouth(),
      playback: null,
      since: clock,
    };
    now = live;
    // Il motore suona i campioni e li mette nello spazio: la posizione segue chi parla.
    game.events.emit('sound:world', {
      samples: live.clip.pcm,
      rate: live.clip.rate,
      at: () => game.locate({ kind: 'npc', id: line.speaker }),
      reach: HEARING_RANGE,
      started: (playback: Playback) => {
        if (now === live) live.playback = playback;
      },
      ended: () => complete(live),
    });
  };

  const queue = new SpeechQueue<Line>(begin, halt, 2);

  const hush = () => {
    talking = false;
    queue.clear();
    halt();
  };

  game.events.on('npc:bark', ({ npcId, textKey }) => {
    if (talking || !enabled() || env.document.hidden || !env.activated()) return;
    const speaker = game.locate({ kind: 'npc', id: npcId });
    const player = game.locate({ kind: 'player' });
    if (!speaker || !player) return;
    if (Math.hypot(speaker[0] - player[0], speaker[2] - player[2]) > HEARING_RANGE) return;
    queue.push({ key: textKey, speaker: npcId });
  });

  game.events.on('dialogue:line', ({ dialogueId, nodeId }) => {
    talking = true;
    const node = game.content.dialogues.get(dialogueId)?.nodes.find((item) => item.id === nodeId);
    if (!node || node.speaker === 'player' || !enabled() || !env.activated()) return;
    // La risposta nuova chiude la frase di prima.
    queue.interrupt({ key: node.textKey, speaker: node.speaker });
  });

  game.events.on('dialogue:ended', hush);
  game.events.on('area:left', hush);
  game.events.on('area:entered', hush);
  game.events.on('settings:changed', () => {
    if (!enabled()) hush();
  });
  env.document.addEventListener('visibilitychange', () => {
    if (env.document.hidden) hush();
  });

  return {
    areaLeaving() {
      hush();
    },
    update(delta) {
      clock += delta;
      const live = now;
      if (!live) return;
      if (!live.playback) {
        // Il motore non ha fatto partire la battuta: passa, resta il testo.
        if (clock - live.since > WAIT) complete(live);
        return;
      }
      mouthAt(live.clip.cues, live.playback.time, live.target);
      smoothMouth(live.mouth, live.target, delta);
      pose.npcId = live.line.speaker;
      pose.mouth = live.mouth;
      game.events.emit('npc:mouth', pose);
    },
  };
}

const voiceSystem: SystemFactory = (game) => {
  if (typeof window === 'undefined') return {};
  return createVoiceSystem(game, {
    babble: globalThis.Babble,
    document,
    activated: () => navigator.userActivation?.hasBeenActive ?? false,
  });
};

export default voiceSystem;
