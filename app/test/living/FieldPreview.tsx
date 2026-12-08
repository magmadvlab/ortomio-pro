'use client'

import { useState } from 'react'
import { LivingField, type WeatherScene } from '@/components/living'
import type { Season } from '@/components/living/math'

export default function FieldPreview() {
  const [hour, setHour] = useState(12)
  const [season, setSeason] = useState<Season>('estate')
  const [weather, setWeather] = useState<WeatherScene | ''>('sun')
  const [count, setCount] = useState(7)
  const field = 'ml-2 min-h-11 rounded-lg border border-slate-400 bg-white px-2 text-slate-900'
  return <section aria-label="Panorama di esempio" className="space-y-5">
    <LivingField hour={hour} season={season} weather={weather || null} plantCount={count} avgProgress={0.75} />
    <div className="flex flex-wrap items-center gap-5">
      <label>Ora {hour}:00<input aria-label="Ora" type="range" min={0} max={23} value={hour}
        onChange={event => setHour(+event.target.value)} className="ml-3 align-middle" /></label>
      <label>Stagione<select className={field} value={season} onChange={event => setSeason(event.target.value as Season)}>
        {['primavera', 'estate', 'autunno', 'inverno'].map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label>Meteo<select className={field} value={weather} onChange={event => setWeather(event.target.value as WeatherScene | '')}>
        <option value="sun">Sereno</option><option value="cloud">Nuvole</option><option value="rain">Pioggia</option>
        <option value="snow">Neve</option><option value="">Assente</option>
      </select></label>
      <label>Piante {count}<input aria-label="Piante" type="range" min={0} max={7} value={count}
        onChange={event => setCount(+event.target.value)} className="ml-3 align-middle" /></label>
    </div>
  </section>
}
