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

export type Season = 'primavera' | 'estate' | 'autunno' | 'inverno'

export function seasonForDate(date: Date, latitude: number): Season {
  const day = (date.getMonth() + 1) * 100 + date.getDate()
  const north = day < 321 || day >= 1221 ? 3 : day < 621 ? 0 : day < 921 ? 1 : 2
  return (['primavera', 'estate', 'autunno', 'inverno'] as const)[(north + (latitude < 0 ? 2 : 0)) % 4]
}

export function seasonTint(season: Season) {
  return {
    primavera: { soil: '#ae714a', leaves: '#a6d963', hills: '#63afa0' },
    estate: { soil: '#be7745', leaves: '#7fc442', hills: '#508f76' },
    autunno: { soil: '#955035', leaves: '#e8a03a', hills: '#9e8058' },
    inverno: { soil: '#885f50', leaves: '#487e6b', hills: '#6f949d' },
  }[season]
}

export function skyForHour(hour: number, season: Season) {
  const h = ((finite(hour, 12) % 24) + 24) % 24
  const offset = season === 'inverno' ? 1 : season === 'estate' ? 0 : 0.5
  const sunrise = 6 + offset
  const sunset = 20 - offset
  const isNight = h < sunrise || h >= sunset
  const twilight = Math.min(h - sunrise, sunset - h) < 2
  const arc = isNight ? ((h - sunset + 24) % 24) / (24 - sunset + sunrise) : (h - sunrise) / (sunset - sunrise)
  const elevation = Math.sin(Math.PI * arc)
  return {
    top: isNight ? '#101d43' : twilight ? '#8b90bd' : '#63b9e8',
    horizon: isNight ? '#406782' : twilight ? '#ffb369' : '#ffedc5',
    light: isNight ? 0.26 : 0.58 + 0.52 * elevation,
    sunX: -0.75 + arc * 1.5, sunY: 0.23 + elevation * 0.47, isNight,
  }
}

interface FieldCrop {
  gardenId: string
  status: string
  plantingDate?: string
  plantedDate?: string
  transplantDate?: string
  expectedHarvestDate?: string
}

export function fieldCrops(plants: FieldCrop[], gardenId: string, time: number) {
  let total = 0, dated = 0, count = 0
  for (const plant of plants) {
    if (plant.gardenId !== gardenId || ['dead', 'harvested'].includes(plant.status)) continue
    const start = Date.parse(plant.plantingDate || plant.plantedDate || plant.transplantDate || '')
    if (start > time) continue
    count++
    const end = Date.parse(plant.expectedHarvestDate || '')
    if (end > start) {
      // A calendar estimate may illustrate size, never assert flowering or fruit set.
      total += clamp01((time - start) / (end - start))
      dated++
    }
  }
  return { plantCount: count ? Math.max(3, Math.min(7, count)) : 0, avgProgress: dated ? total / dated : null }
}

export function healthScore(active: number, critical: number, high: number, medium: number) {
  if (active === 0 || ![active, critical, high, medium].every(n => Number.isSafeInteger(n) && n >= 0)) return null
  return Math.max(0, Math.round(100 * (active - 3 * critical - 2 * high - medium) / active))
}

export function healthTone(score: number) {
  return score >= 80 ? 'ok' : score >= 50 ? 'attenzione' : 'critico'
}

export type DataTrust = 'measured' | 'estimated' | 'simulated' | 'absent'

export function signalStyle(trust: DataTrust) {
  return {
    pulse: trust === 'measured',
    dashed: trust === 'estimated',
    moving: trust === 'measured' || trust === 'estimated',
    ring: trust !== 'absent',
  }
}

export const LIVE_READING_MS = 15 * 60 * 1000

type Reading = { value: number; reading_date: string; provider?: string; is_simulated?: boolean }

export function readingTrust(reading: Reading | undefined, online: boolean, now: number): DataTrust {
  if (!reading || !Number.isFinite(reading.value)) return 'absent'
  const source = reading.provider?.toLowerCase()
  if (reading.is_simulated || /simulat|mock|demo/.test(source ?? '')) return 'simulated'
  const age = now - Date.parse(reading.reading_date)
  if (!online || !Number.isFinite(age) || age < 0 || age >= LIVE_READING_MS) return 'absent'
  if (source === 'estimated' || source === 'forecast') return 'estimated'
  return reading.is_simulated === false && (source === 'tuya' || source === 'thingsboard') ? 'measured' : 'absent'
}

export function isMonitoredCrop(task: Pick<import('../../types').GardenTask, 'gardenId' | 'taskType' | 'completed' | 'operationalStatus'>, gardenId: string) {
  return task.gardenId === gardenId && !task.completed && task.operationalStatus !== 'cancelled' &&
    task.operationalStatus !== 'completed' && (task.taskType === 'Sowing' || task.taskType === 'Transplant')
}

export function scoreFromAlerts(active: number, alerts: { severity: string }[]) {
  const count = (severity: string) => alerts.filter(alert => alert.severity === severity).length
  return healthScore(active, count('critical'), count('high'), count('medium') + count('warning'))
}
