'use client'

import { useState, useRef, type FormEvent } from 'react'
import { getSupabaseClient } from '@/config/supabase'

type Execution = { watered_at: string; liters_applied: number; duration_minutes: number }

type Plan = {
  id: string
  planned_at: string
  liters: number
  minutes: number
  watering_logs: Execution | Execution[] | null
}

function localTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

function when(value: string) {
  return new Date(value).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })
}

export function ManualZonePlans({ zoneId, gardenId }: { zoneId: string; gardenId: string }) {
  const [plans, setPlans] = useState<Plan[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const draft = useRef<string | null>(null)

  async function sync(event?: FormEvent<HTMLFormElement>, plan?: Plan) {
    event?.preventDefault()
    const form = event?.currentTarget
    if (busy) return
    setBusy(true)
    setError('')
    let saved = false
    try {
      const db = getSupabaseClient()
      if (!db) throw new Error()
      if (form) {
        const data = new FormData(form)
        const date = new Date(String(data.get('time')))
        const liters = Number(data.get('liters'))
        const minutes = Number(data.get('minutes'))
        if (plan && date > new Date()) {
          setError('La data di esecuzione non può essere futura.')
          return
        }
        draft.current ??= crypto.randomUUID()
        const result = plan
          ? await db.from('watering_logs').insert({
              manual_plan_id: plan.id, zone_id: zoneId, garden_id: gardenId,
              watered_at: date.toISOString(), date: localTime(date).slice(0, 10),
              duration_minutes: minutes, liters_applied: liters, method: 'Manual', completed: true,
            })
          : await db.from('manual_irrigation_plans').insert({
              id: draft.current, zone_id: zoneId, planned_at: date.toISOString(), liters, minutes,
            })
        if (result.error && result.error.code !== '23505') throw result.error
        if (result.error) setError('Registrazione già presente. Verifica i dati aggiornati.')
        saved = true
        draft.current = null
        form.reset()
      }
      const result = await db.from('manual_irrigation_plans')
        .select('id,planned_at,liters,minutes,watering_logs(watered_at,liters_applied,duration_minutes)')
        .eq('zone_id', zoneId).order('planned_at', { ascending: false })
      if (result.error) throw result.error
      setPlans((result.data ?? []) as unknown as Plan[])
      setReady(true)
    } catch {
      setReady(false)
      setError(saved ? 'Salvato. Ricarica per verificare.' : 'Operazione non confermata. Ricarica e verifica i dati.')
    } finally {
      setBusy(false)
    }
  }

  function fields(plan?: Plan) {
    return <form className="grid gap-2 my-3" onSubmit={event => void sync(event, plan)}>
      <label>{plan ? 'Eseguita il' : 'Data prevista'}
        <input className="block border rounded p-2 w-full" type="datetime-local" name="time" required defaultValue={localTime(new Date())} />
      </label>
      <label>{plan ? 'Litri distribuiti' : 'Litri previsti'}
        <input className="block border rounded p-2 w-full" name="liters" type="number" min="0.01" step="0.01" required />
      </label>
      <label>{plan ? 'Minuti effettivi' : 'Minuti previsti'}
        <input className="block border rounded p-2 w-full" name="minutes" type="number" min="1" required />
      </label>
      <button disabled={busy} className="rounded bg-emerald-700 text-white p-2">
        {plan ? 'Conferma esecuzione manuale' : 'Salva piano'}
      </button>
    </form>
  }

  return <details className="mt-4 border-t pt-3 text-sm" onClick={event => event.stopPropagation()}
    onToggle={event => { if (event.currentTarget.open) void sync() }}>
    <summary className="cursor-pointer font-semibold">Piani e irrigazioni manuali</summary>
    <p>La conferma registra il lavoro effettuato dall’operatore. Non avvia valvole.</p>
    {busy && <p role="status">Aggiornamento…</p>}
    {error && <p role="alert">{error} <button type="button" onClick={() => void sync()}>Ricarica</button></p>}
    {ready && <>
      {fields()}
      {plans.length === 0 && <p>Nessun piano per questa zona.</p>}
      {plans.map(plan => {
        const log = Array.isArray(plan.watering_logs) ? plan.watering_logs[0] : plan.watering_logs
        return <div key={plan.id} className="border-t py-3">
          <p>Prevista il {when(plan.planned_at)} · {plan.liters} L · {plan.minutes} min</p>
          {log ? <p className="font-semibold">Eseguita il {when(log.watered_at)} · {log.liters_applied} L · {log.duration_minutes} min</p>
            : <details><summary className="cursor-pointer">Registra esecuzione</summary>{fields(plan)}</details>}
        </div>
      })}
    </>}
  </details>
}
