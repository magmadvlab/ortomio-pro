'use client'

import dynamic from 'next/dynamic'
import { LivingIcon } from './LivingIcon'
import type { LivingDropProps } from './LivingDrop'
import type { LivingGrowthProps } from './LivingGrowth'
import type { LivingWeatherProps } from './LivingWeather'

const Weather = dynamic(() => import('./LivingWeather'), { ssr: false })
const Growth = dynamic(() => import('./LivingGrowth'), { ssr: false })
const Drop = dynamic(() => import('./LivingDrop'), { ssr: false })

export function LivingWeather(props: LivingWeatherProps) {
  return <LivingIcon {...props} key={props.scene}><Weather {...props} /></LivingIcon>
}

export function LivingGrowth(props: LivingGrowthProps) {
  return <LivingIcon {...props}><Growth {...props} /></LivingIcon>
}

export function LivingDrop(props: LivingDropProps) {
  return <LivingIcon {...props}><Drop {...props} /></LivingIcon>
}

export { decideLiving, growthStage, irrigationFlowFromDays, moonFractionFromDays, moonLightPosition, weatherSceneFor, weatherSceneFromCode } from './math'
export type { WeatherScene, GrowthStage } from './math'
