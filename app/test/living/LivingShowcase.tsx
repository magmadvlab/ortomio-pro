'use client'

import StatusPreview from './StatusPreview'
import FieldPreview from './FieldPreview'
import { useState } from 'react'
import { Cloud, CloudRain, Droplets, Moon, Snowflake, Sprout, Sun } from 'lucide-react'
import { ProgressCard } from '@/components/shared/ProgressCard'
import { IrrigationZoneList } from '@/components/irrigation/IrrigationZoneList'
import type { GardenTask } from '@/types'
import type { IrrigationZone } from '@/types/irrigation'
import { LivingDrop, LivingGrowth, LivingWeather, type WeatherScene } from '@/components/living'

const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString()
const TASKS = Array.from({ length: 7 }, (_, i) => ({ id: `t${i}`, gardenId: 'g', plantName: 'Pomodoro', taskType: 'Sowing', completed: true })) as unknown as GardenTask[]
const ZONES = [
  { id: 'z1', name: 'Serra Nord', areaSqm: 120, method: 'Dripline', flowRateLph: 900, lastWateredAt: daysAgo(0) },
  { id: 'z2', name: 'Filare Vigna', areaSqm: 300, method: 'Drippers', flowRateLph: 1200, lastWateredAt: daysAgo(6) },
] as unknown as IrrigationZone[]

const FLAT = { sun: Sun, moon: Moon, cloud: Cloud, rain: CloudRain, snow: Snowflake } as const
const SCENES: Array<[WeatherScene, string]> = [['sun', 'Sereno'], ['cloud', 'Nuvoloso'], ['rain', 'Pioggia'], ['snow', 'Neve'], ['moon', 'Notte']]

const views = ['Meteo', 'Coltura e acqua', 'Panorama', 'Salute e segnali', 'Nelle schede'] as const
const stages = [['Germoglio', 0.19], ['Foglie', 0.6], ['Fiori', 0.8]] as const

export default function LivingShowcase() {
  const [view, setView] = useState<typeof views[number]>('Meteo')
  const [phase, setPhase] = useState(0.35)
  const [progress, setProgress] = useState(1)
  const [flow, setFlow] = useState(0.55)
  const [large, setLarge] = useState(true)
  const [dark, setDark] = useState(false)
  const [angle, setAngle] = useState(0)
  const size = large ? 'h-40 w-40' : 'h-14 w-14'
  const controls = 'min-h-11 rounded-lg border border-current/30 px-4 font-medium aria-pressed:bg-teal-700 aria-pressed:text-white'

  return (
    <main className={`min-h-screen px-4 py-8 sm:px-8 ${dark ? 'bg-[#0d2f2a] text-white' : 'bg-slate-50 text-slate-900'}`}>
      <div className="mx-auto max-w-6xl">
        <h1 className="text-2xl font-semibold">Interfaccia viva</h1>
        <p className="mt-1 text-sm">Anteprima con dati di esempio. Se il 3D non è disponibile resta visibile l’icona statica.</p>
        <div className="my-6 flex flex-wrap gap-2" role="group" aria-label="Anteprima">
          {views.map(v => <button key={v} className={controls} aria-pressed={view === v} onClick={() => setView(v)}>{v}</button>)}
        </div>
        {view === 'Salute e segnali' ? <StatusPreview /> : view === 'Panorama' ? <FieldPreview /> : view === 'Nelle schede' ? (
          <section className="space-y-6 rounded-xl bg-gray-50 p-4 text-gray-900">
            <ProgressCard tasks={TASKS} gardenId="g" />
            <IrrigationZoneList zones={ZONES} onEditZone={() => {}} onDeleteZone={() => {}} onWaterZone={() => {}} />
          </section>
        ) : <>
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <button className={controls} aria-pressed={!large} onClick={() => setLarge(!large)}>56 px</button>
            <button className={controls} aria-pressed={dark} onClick={() => setDark(!dark)}>Sfondo scuro</button>
            <label>Rotazione {angle}°
              <input aria-label="Rotazione" className="ml-3 align-middle" type="range" min={-45} max={45}
                value={angle} onChange={e => setAngle(Number(e.target.value))} />
            </label>
          </div>
          <section aria-label={view} className="flex flex-wrap justify-evenly gap-2 border-y border-current/20 py-6 text-center">
            {view === 'Meteo' ? SCENES.map(([scene, label]) => {
              const Flat = FLAT[scene]
              return <figure key={scene}>
                <LivingWeather scene={scene} moonPhase={phase} label={label} angle={angle * Math.PI / 180}
                  className={size} fallback={<Flat size={38} />} />
                <figcaption className="mt-2 text-sm">{label}</figcaption>
              </figure>
            }) : <>
              {[...stages, ['Avanzamento', progress] as const].map(([label, p]) => (
                <figure key={label}>
                  <LivingGrowth progress={p} label={label} angle={angle * Math.PI / 180}
                    className={size} fallback={<Sprout size={38} />} />
                  <figcaption className="mt-2 text-sm">{label} · {Math.round(p * 100)}%</figcaption>
                </figure>
              ))}
              <figure>
                <LivingDrop flow={flow} label="Irrigazione" angle={angle * Math.PI / 180}
                  className={size} fallback={<Droplets size={38} />} />
                <figcaption className="mt-2 text-sm">Irrigazione</figcaption>
              </figure>
            </>}
          </section>
          <div className="mt-6 flex flex-wrap gap-6">
            {view === 'Meteo' ? (
              <label>Fase lunare {phase.toFixed(2)}
                <input aria-label="Fase lunare" type="range" min={0} max={1} step={0.01} value={phase}
                  onChange={e => setPhase(+e.target.value)} className="ml-3 align-middle" />
              </label>
            ) : <>
              <label>Avanzamento
                <input className="ml-3 align-middle" type="range" min={0} max={1} step={0.01} value={progress}
                  onChange={e => setProgress(+e.target.value)} />
              </label>
              <label>Velocità della goccia
                <input className="ml-3 align-middle" type="range" min={0} max={1} step={0.01} value={flow}
                  onChange={e => setFlow(+e.target.value)} />
              </label>
            </>}
          </div>
        </>}
      </div>
    </main>
  )
}
