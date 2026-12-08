'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import type { GardenPlant } from '@/types/individualPlant'
import { LivingField } from './index'
import { fieldCrops, seasonForDate, weatherSceneFromCode, skyForHour } from './math'

interface Props {
  gardenId: string
  latitude?: number
  forecast: { date: string; code: number } | null
  plants: GardenPlant[]
}

const pref = 'ortomio.field.collapsed'
export function DashboardField({ gardenId, latitude, plants, forecast }: Props) {
  const [now, setNow] = useState<Date | null>(null)
  const [closed, setClosed] = useState(false)
  useEffect(() => {
    try { setClosed(localStorage.getItem(pref) === '1') } catch { /* private browsing */ }
    const tick = () => setNow(new Date())
    tick()
    const timer = window.setInterval(tick, 600_000)
    return () => clearInterval(timer)
  }, [])
  const crops = useMemo(() => fieldCrops(plants, gardenId, now?.getTime() ?? 0), [plants, gardenId, now])
  const hour = now ? now.getHours() + now.getMinutes() / 60 : 12
  const season = now ? seasonForDate(now, latitude ?? 0) : 'estate'
  const today = now && new Intl.DateTimeFormat('sv-SE').format(now)
  const weather = forecast && forecast.date.slice(0, 10) === today && Number.isFinite(forecast.code)
    ? weatherSceneFromCode(forecast.code, !skyForHour(hour, season).isNight) : null

  return (
    <div className="relative">
      <button type="button" className={`z-10 inline-flex min-h-11 items-center gap-1 rounded-xl bg-white/95 px-3 text-sm font-medium text-teal-950 shadow-sm focus-visible:outline-2 ${closed ? '' : 'absolute right-2 top-2'}`}
        aria-expanded={!closed} aria-controls="garden-landscape" onClick={() => {
          try { localStorage.setItem(pref, closed ? '0' : '1') } catch { /* preference is optional */ }
          setClosed(!closed)
        }}>
        {closed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        {closed ? 'Mostra panorama' : 'Nascondi panorama'}
      </button>
      <div id="garden-landscape" hidden={closed}>
        {!closed && (now ? <LivingField hour={hour} season={season} weather={weather} {...crops} /> :
          <div className="h-36 rounded-xl bg-gradient-to-br from-blue-50 via-white to-green-50 lg:h-44" />)}
      </div>
    </div>
  )
}
