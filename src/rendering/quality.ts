import type { QualityProfile } from '../contracts';

export type QualityLevel = QualityProfile['level'];

const PROFILES: Record<QualityLevel, QualityProfile> = {
  low: { level: 'low', pixelRatio: 1, shadows: false, shadowMapSize: 0, maxNpcs: 5, drawDistance: 70 },
  medium: {
    level: 'medium',
    pixelRatio: 1.25,
    shadows: true,
    shadowMapSize: 1024,
    maxNpcs: 9,
    drawDistance: 110,
  },
  high: {
    level: 'high',
    pixelRatio: 1.5,
    shadows: true,
    shadowMapSize: 2048,
    maxNpcs: 14,
    drawDistance: 160,
  },
};

export const profileFor = (level: QualityLevel, devicePixelRatio: number): QualityProfile => ({
  ...PROFILES[level],
  pixelRatio: Math.min(PROFILES[level].pixelRatio, devicePixelRatio),
});

/** Da dove parte la qualità automatica: alta, tranne dove la scheda grafica è lenta o manca. */
export function startingLevel(gpu: string, cores: number): QualityLevel {
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return 'low';
  if (cores <= 4 || /intel.*\b(u?hd|gma)\b/i.test(gpu)) return 'medium';
  return 'high';
}

const LOWER: Record<QualityLevel, QualityLevel | null> = { high: 'medium', medium: 'low', low: null };
const WINDOW = 90;
const SLOWEST = 1 / 40;

/**
 * Qualità automatica: scende di un livello dopo due finestre lente di fila.
 * Non risale mai da sola, così la grafica non oscilla.
 */
export function createAutoQuality() {
  let frames = 0;
  let seconds = 0;
  let slowWindows = 0;
  return (level: QualityLevel, delta: number): QualityLevel => {
    // Pause lunghe (scheda nascosta, caricamenti) non dicono nulla sulla velocità.
    if (delta > 0.25) return level;
    seconds += delta;
    if (++frames < WINDOW) return level;
    slowWindows = seconds / frames > SLOWEST ? slowWindows + 1 : 0;
    frames = seconds = 0;
    if (slowWindows < 2) return level;
    slowWindows = 0;
    return LOWER[level] ?? level;
  };
}
