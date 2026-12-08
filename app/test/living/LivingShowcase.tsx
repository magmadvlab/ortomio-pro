'use client'

import { useState } from 'react'
import { Cloud, CloudRain, Droplets, Moon, Snowflake, Sprout, Sun } from 'lucide-react'
import { ProgressCard } from '@/components/shared/ProgressCard'
import { IrrigationZoneList } from '@/components/irrigation/IrrigationZoneList'
import type { GardenTask } from '@/types'
import type { IrrigationZone } from '@/types/irrigation'
import { LivingDrop, LivingGrowth, LivingWeather, growthStage, type WeatherScene } from '@/components/living'

const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString()
const TASKS = Array.from({ length: 7 }, (_, i) => ({ id: `t${i}`, gardenId: 'g', plantName: 'Pomodoro', taskType: 'Sowing', completed: true })) as unknown as GardenTask[]
const ZONES = [
  { id: 'z1', name: 'Serra Nord', areaSqm: 120, method: 'Dripline', flowRateLph: 900, lastWateredAt: daysAgo(0) },
  { id: 'z2', name: 'Filare Vigna', areaSqm: 300, method: 'Drippers', flowRateLph: 1200, lastWateredAt: daysAgo(6) },
] as unknown as IrrigationZone[]

const FLAT = { sun: Sun, moon: Moon, cloud: Cloud, rain: CloudRain, snow: Snowflake } as const
const SCENES: Array<[WeatherScene, string]> = [['sun', 'Sereno'], ['cloud', 'Nuvoloso'], ['rain', 'Pioggia'], ['snow', 'Neve'], ['moon', 'Notte']]

export default function LivingShowcase() {
  const [phase, setPhase] = useState(0.5)
  const [progress, setProgress] = useState(0.55)
  const [flow, setFlow] = useState(0.5)

  return (
    <main className="min-h-screen bg-[#0d2f2a] p-8 text-[#f4f1ea]">
      <h1 className="text-2xl font-semibold">Interfaccia viva · prototipo</h1>
      <p className="mt-1 text-sm text-[#9cc7bd]">Accanto a ogni scena 3D, l&apos;icona piatta usata come ripiego (reduced motion, nessun WebGL, risparmio dati).</p>

      <section className="mt-8">
        <h2 className="mb-3 text-sm uppercase tracking-wide text-[#d9962b]">Meteo</h2>
        <div className="flex flex-wrap gap-5">
          {SCENES.map(([scene, label]) => {
            const Flat = FLAT[scene]
            return (
              <figure key={scene} className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center">
                <LivingWeather scene={scene} moonPhase={phase} label={label} className="h-28 w-28" fallback={<Flat size={48} className="text-[#d9962b]" />} />
                <figcaption className="mt-2 text-sm">{label}</figcaption>
              </figure>
            )
          })}
        </div>
        <label className="mt-4 block text-sm">Fase lunare {phase.toFixed(2)}
          <input type="range" min={0} max={1} step={0.01} value={phase} onChange={(e) => setPhase(+e.target.value)} className="ml-3 align-middle" />
        </label>
      </section>

      <section className="mt-10">
        <h2 className="mb-3 text-sm uppercase tracking-wide text-[#d9962b]">Avanzamento coltura</h2>
        <div className="flex items-center gap-6">
          <LivingGrowth progress={progress} label={`Crescita ${Math.round(progress * 100)}%`} className="h-40 w-32" fallback={<Sprout size={56} className="text-[#34b36b]" />} />
          <div>
            <p className="text-lg">{Math.round(progress * 100)}% · {growthStage(progress)}</p>
            <input type="range" min={0} max={1} step={0.01} value={progress} onChange={(e) => setProgress(+e.target.value)} />
          </div>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="mb-3 text-sm uppercase tracking-wide text-[#d9962b]">Irrigazione</h2>
        <div className="flex items-center gap-6">
          <LivingDrop flow={flow} label="Irrigazione" className="h-32 w-28" fallback={<Droplets size={48} className="text-[#3b8fd0]" />} />
          <label className="text-sm">Portata {flow.toFixed(2)}
            <input type="range" min={0} max={1} step={0.01} value={flow} onChange={(e) => setFlow(+e.target.value)} className="ml-3 align-middle" />
          </label>
        </div>
      </section>

      <section className="-mx-8 mt-12 bg-gray-50 p-8 text-gray-900">
        <h2 className="mb-3 text-sm uppercase tracking-wide text-gray-500">Nei componenti reali dell&apos;app (sfondo chiaro)</h2>
        <div className="max-w-xl"><ProgressCard tasks={TASKS} gardenId="g" /></div>
        <div className="mt-6 max-w-3xl"><IrrigationZoneList zones={ZONES} onEditZone={() => {}} onDeleteZone={() => {}} onWaterZone={() => {}} /></div>
      </section>
    </main>
  )
}
