'use client'

import { skyForHour } from './math'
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

function StaticField({hour=12,season='estate'}:LivingFieldProps) {
  const sky=skyForHour(hour,season)
  return <svg viewBox="0 0 430 170" preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden
    style={{background:'linear-gradient('+sky.top+', '+sky.horizon+')'}}>
    <circle cx="75" cy="51" r="15" fill={sky.isNight?'#eef4fc':'#fff2bb'}/>
    <path d="M0 94Q72 59 210 95T430 76V170H0Z" fill={sky.isNight?'#284854':'#91b299'}/>
    <path d="M0 80Q125 113 255 87T430 88V170H0Z" fill={sky.isNight?'#1e4041':'#62885c'}/>
    <path d="M0 109Q210 88 430 111V170H0Z" fill={sky.isNight?'#193733':'#426947'}/>
    {[22,40,47,357,382].map((x,i)=><ellipse key={x} cx={x} cy={95-i%2*4} rx="4" ry={14+i%2*7} fill={sky.isNight?'#0c2729':'#264e39'}/>)}
    {[-3,-2,-1,0,1,2,3].map(i=><path key={i} d={'M'+(210+12*i)+' 107 L'+(210+93*i-15)+' 170 h30Z'} fill={sky.isNight?'#345344':'#77965a'}/>)}
  </svg>
}

export function LivingField(props: LivingFieldProps) {
  return (
    <div aria-hidden className="h-36 overflow-hidden rounded-xl lg:h-44">
      <LivingIcon className="h-full w-full" label="" fallback={<StaticField {...props}/>}>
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
