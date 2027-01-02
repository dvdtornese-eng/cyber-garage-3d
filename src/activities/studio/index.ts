// Le attività fatte di cose da toccare sopra la stanza, con lo stesso pannello guidato: Studio, robotica e reti.

import type { ExperienceFactory } from '../../contracts';
import { createDecide } from '../decide/decide';
import { createDrone } from '../drone/drone';
import { createSafety } from '../network/safety';
import { createPrinting } from '../printing/printing';
import { createArm } from '../robotics/arm';
import { createSort } from '../sort/sort';
import { createBrain } from './brain';
import { createMap } from './map';
import { createVibe } from './vibe';
import { createCopy } from '../copy/copy';
import { createLock } from '../lock/lock';
import { createMeter } from '../meter/meter';
import { createServer } from '../server/server';
import { createStereo } from '../stereo/stereo';
import { createWave } from '../wave/wave';

// I banchi con una scena propria: ricevono lo stesso contesto dello studio e si occupano del titolo.
const BENCH = {
  lock: createLock,
  copy: createCopy,
  meter: createMeter,
  wave: createWave,
  'server-desk': createServer,
  stereo: createStereo,
} as const;

const STUDIO = {
  'second-brain': createBrain,
  'concept-map': createMap,
  'vibe-coding': createVibe,
  'robot-arm': createArm,
  'network-safety': createSafety,
  'drone-build': createDrone,
  'print-3d': createPrinting,
  sort: createSort,
  decide: createDecide,
} as const;

const studio: ExperienceFactory = async (setup) => {
  const { game, targetId, panel, models } = setup;
  const activity = game.content.activities.get(targetId);
  const bench = activity && BENCH[activity.simulationId as keyof typeof BENCH];
  if (bench) return bench(setup);
  const create = activity && STUDIO[activity.simulationId as keyof typeof STUDIO];
  if (!create) throw new Error(`Manca lo studio per «${targetId}»`);
  panel.setTitle(game.text(activity.titleKey));
  return create(panel.body, game, targetId, models);
};

export default studio;
