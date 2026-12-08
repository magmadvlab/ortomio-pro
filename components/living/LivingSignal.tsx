'use client'

import { useEffect, useState } from 'react'
import { Minus } from 'lucide-react'
import type { SensorReading } from '@/services/sensorDataService'
import { LIVE_READING_MS, readingTrust, signalStyle, type DataTrust } from './math'

const labels = { measured: 'Misurato', estimated: 'Stimato', simulated: 'Simulato', absent: 'Nessun segnale recente' }

// Device lists can be long. SVG keeps every status readable without a WebGL context per row.
export function LivingSignal({ trust }: { trust: DataTrust }) {
  const style = signalStyle(trust)
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
      {style.ring ? (
        <svg aria-hidden width="16" height="16" viewBox="0 0 16 16"
          className={style.pulse ? 'text-teal-700 motion-safe:animate-pulse' :
            style.moving ? 'text-amber-700 motion-safe:animate-[spin_12s_linear_infinite]' : 'text-slate-500'}>
          <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray={style.dashed ? '4 2.28' : undefined} />
          <circle cx="8" cy="8" r="2" fill="currentColor" />
        </svg>
      ) : <Minus aria-hidden size={16} />}
      {labels[trust]}
    </span>
  )
}

export function SensorSignal({ reading, online }: { reading?: SensorReading; online: boolean }) {
  const [now, setNow] = useState<number>(NaN)
  useEffect(() => {
    const refresh = () => setNow(Date.now())
    refresh()
    const remaining = Date.parse(reading?.reading_date ?? '') + LIVE_READING_MS - Date.now()
    if (!(remaining > 0 && remaining <= LIVE_READING_MS)) return
    const timeout = window.setTimeout(refresh, remaining + 1)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearTimeout(timeout)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [reading])
  return <LivingSignal trust={readingTrust(reading, online, now)} />
}
