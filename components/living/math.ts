/** Pure helpers for the "living" 3D UI. No DOM, no three.js: testable under node:test. */

export interface LivingEnv {
  reducedMotion: boolean
  hasWebGL: boolean
  saveData: boolean
  lowEnd: boolean
}

/** 3D is decoration: any doubt about the device falls back to the flat icon. */
export function decideLiving(env: LivingEnv): boolean {
  return env.hasWebGL && !env.reducedMotion && !env.saveData && !env.lowEnd
}

const finite = (n: number, fallback = 0) => (Number.isFinite(n) ? n : fallback)

/**
 * Directional-light position that shows the real moon phase.
 * phase: 0 = new, 0.25 = first quarter (lit right), 0.5 = full, 0.75 = last quarter (lit left).
 */
export function moonLightPosition(phase: number): [number, number, number] {
  const p = finite(phase)
  const angle = (((p % 1) + 1) % 1) * Math.PI * 2
  return [Math.sin(angle) * 5, 0, -Math.cos(angle) * 5]
}

export type GrowthStage = 'seed' | 'sprout' | 'leafy' | 'flowering' | 'fruiting'

export const clamp01 = (n: number) => Math.min(1, Math.max(0, finite(n)))

export function growthStage(progress: number): GrowthStage {
  const p = clamp01(progress)
  if (p < 0.1) return 'seed'
  if (p < 0.4) return 'sprout'
  if (p < 0.7) return 'leafy'
  if (p < 0.92) return 'flowering'
  return 'fruiting'
}

export type WeatherScene = 'sun' | 'moon' | 'cloud' | 'rain' | 'snow'

/** Maps a provider condition string (OpenWeather-style) to the scene to draw. */
export function weatherSceneFor(condition: string | undefined, isDay: boolean): WeatherScene {
  const c = (condition ?? '').toLowerCase()
  if (/rain|drizzle|thunder|shower/.test(c)) return 'rain'
  if (/snow|sleet|hail/.test(c)) return 'snow'
  if (/cloud|mist|fog|haze|overcast/.test(c)) return 'cloud'
  return isDay ? 'sun' : 'moon'
}

const SYNODIC_MONTH = 29.53058867

/** days into the synodic cycle (0-29.5) → phase fraction 0..1 for {@link moonLightPosition}. */
export function moonFractionFromDays(daysInCycle: number): number {
  return finite(daysInCycle) / SYNODIC_MONTH
}

/** Open-Meteo WMO weather code → scene. */
export function weatherSceneFromCode(code: number | undefined, isDay: boolean): WeatherScene {
  if (code === undefined || !Number.isFinite(code)) return isDay ? 'sun' : 'moon'
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || (code >= 95 && code <= 99)) return 'rain'
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) return 'snow'
  if (code >= 1 && code <= 48) return 'cloud'
  return isDay ? 'sun' : 'moon'
}

/** Ripple speed for an irrigation zone: recently watered = lively, never/long ago = slow. */
export function irrigationFlowFromDays(daysSinceWatering: number | null): number {
  if (daysSinceWatering === null || !Number.isFinite(daysSinceWatering)) return 0.1
  if (daysSinceWatering <= 0) return 0.85
  if (daysSinceWatering <= 2) return 0.5
  return 0.15
}

/** Smooth transitions tied to actual progress, never to the time spent on the page. */
export function growthPose(progress: number) {
  const p = clamp01(progress)
  const ease = (start: number, end: number) => {
    const t = clamp01((p - start) / (end - start))
    return t * t * (3 - 2 * t)
  }
  return {
    stem: 0.19 + 0.81 * ease(0.06, 0.63),
    leaves: Array.from({ length: 6 }, (_, i) => ease(0.26 + i * 0.052, 0.44 + i * 0.052)),
    flowers: ease(0.67, 0.77) * (1 - 0.42 * ease(0.88, 1)),
    fruit: ease(0.865, 0.95),
    ripeness: ease(0.92, 1),
  }
}
