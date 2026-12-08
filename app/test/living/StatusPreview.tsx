'use client'

import { useState } from 'react'
import { LivingMark } from '@/components/living/LivingMark'
import { HealthIndicator } from '@/components/living/HealthIndicator'
import { LivingSignal } from '@/components/living/LivingSignal'

export default function StatusPreview() {
  const [score, setScore] = useState(85)
  return (
    <section className="grid gap-6 rounded-xl bg-white p-6 text-slate-900 sm:grid-cols-2">
      <div className="space-y-4">
        <div className="flex items-center gap-2"><LivingMark /><h2 className="font-semibold">Salute delle colture</h2></div>
        <HealthIndicator score={score} />
        <label className="flex items-center gap-3 text-sm">Punteggio
          <input type="range" min="0" max="100" value={score} onChange={event => setScore(Number(event.target.value))} />
        </label>
        <HealthIndicator score={null} />
      </div>
      <div className="flex flex-col gap-4">
        <h2 className="font-semibold">Dati dei sensori</h2>
        {(['measured', 'estimated', 'simulated', 'absent'] as const).map(trust => <LivingSignal key={trust} trust={trust} />)}
      </div>
    </section>
  )
}
