'use client'

import dynamic from 'next/dynamic'
import { LivingIcon } from './LivingIcon'
import type { LivingFieldProps } from './LivingFieldScene'
import type { LivingDropProps } from './LivingDrop'
import type { LivingGrowthProps } from './LivingGrowth'
import type { LivingWeatherProps } from './LivingWeather'

const Field = dynamic(() => import('./LivingFieldScene'), { ssr: false })
const Weather = dynamic(() => import('./LivingWeather'), { ssr: false })
const Growth = dynamic(() => import('./LivingGrowth'), { ssr: false })
const Drop = dynamic(() => import('./LivingDrop'), { ssr: false })

export function LivingField(props: LivingFieldProps) {
  return (
    <div aria-hidden className="h-36 overflow-hidden rounded-xl lg:h-44">
      <LivingIcon className="h-full w-full" label="" fallback={<div className="h-full w-full bg-gradient-to-br from-blue-50 via-white to-green-50" />}>
        <Field {...props} />
      </LivingIcon>
    </div>
  )
}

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
