import type { QualityProfile } from '../contracts';
import { isPhone } from './device';

export type QualityLevel = QualityProfile['level'];

/** Punti disegnati al massimo: su uno schermo grande il costo della scheda grafica non cresce più. */
const PIXELS: Record<QualityLevel, number> = { low: 1.2e6, medium: 2.6e6, high: 4.5e6 };

/** Punti per pixel dello schermo, per una finestra di `width` × `height`. */
export const pixelRatioFor = (
  { level, pixelRatio }: Pick<QualityProfile, 'level' | 'pixelRatio'>,
  width: number,
  height: number,
): number => Math.min(pixelRatio, Math.sqrt(PIXELS[level] / (width * height)));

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

/** Da dove parte la qualità automatica: alta, tranne dove la scheda grafica manca o sta dentro il processore. */
export function startingLevel(gpu: string, cores: number, phone = isPhone()): QualityLevel {
  // Sul telefono la memoria della scheda grafica è poca e il browser chiude la scheda: si parte dal livello basso.
  if (phone) return 'low';
  if (/swiftshader|llvmpipe|software|basic render|intel.*\b(u?hd|gma)\b/i.test(gpu)) return 'low';
  if (
    cores <= 4 ||
    /intel.*\b(iris|xe)\b|intel\(r\) graphics|radeon(\(tm\))?( r\d| vega \d+)? graphics/i.test(gpu)
  )
    return 'medium';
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
