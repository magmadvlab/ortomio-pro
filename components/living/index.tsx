'use client'

import dynamic from 'next/dynamic'

/** three.js loads on demand and only in the browser: pages that never show a living icon pay nothing. */
const placeholder = () => <span className="inline-block h-full w-full" aria-hidden />

export const LivingWeather = dynamic(() => import('./LivingWeather'), { ssr: false, loading: placeholder })
export const LivingGrowth = dynamic(() => import('./LivingGrowth'), { ssr: false, loading: placeholder })
export const LivingDrop = dynamic(() => import('./LivingDrop'), { ssr: false, loading: placeholder })
export { decideLiving, growthStage, irrigationFlowFromDays, moonFractionFromDays, moonLightPosition, weatherSceneFor, weatherSceneFromCode } from './math'
export type { WeatherScene, GrowthStage } from './math'
