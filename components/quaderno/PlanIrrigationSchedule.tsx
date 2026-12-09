'use client'

import { useCallback, useState } from 'react'
import { advancedIrrigationService } from '@/services/advancedIrrigationService'
import { planPages } from '@/services/cultivationPlan'
import { control, primary } from './FarmProfileForm'
import { PlanList, planClient } from './PlanList'

export function PlanIrrigationSchedule({
  garden,
  year,
  refresh,
}: {
  garden: string
  year: number
  refresh: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [start, setStart] = useState('')
  const loadZones = useCallback(
    () =>
      planPages((offset) =>
        planClient()
          .from('irrigation_zones')
          .select('id,name')
          .eq('garden_id', garden)
          .order('name')
          .order('id')
          .range(offset, offset + 99),
      ),
    [garden],
  )
  return (
    <details className="rounded-lg border p-3">
      <summary className="cursor-pointer font-semibold">Nuovo programma irriguo</summary>
      <PlanList
        title="Zona da irrigare"
        empty="Crea una zona irrigua per impostare il programma."
        load={loadZones}
      >
        {(zones) => (
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (busy) return
              const values = new FormData(e.currentTarget)
              const interval = Number(values.get('days'))
              setBusy(true)
              setError('')
              try {
                await advancedIrrigationService.createIrrigationSchedule({
                  name: String(values.get('name')).trim(),
                  zoneId: String(values.get('zone')),
                  isActive: values.has('active'),
                  scheduleType: interval === 1 ? 'daily' : 'interval',
                  frequencyDays: interval,
                  startDate: start,
                  nextExecutionDate: start,
                  endDate: String(values.get('end')) || undefined,
                  timeSlots: [String(values.get('time'))],
                  durationMinutes: Number(values.get('minutes')),
                })
                refresh()
              } catch {
                setError('Salvataggio del programma non confermato. Aggiorna il Piano per verificare.')
              } finally {
                setBusy(false)
              }
            }}
          >
            <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
              <label>
                Zona irrigua
                <select name="zone" className={control}>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Nome del programma
                <input name="name" className={control} maxLength={150} required />
              </label>
              <label>
                Inizio
                <input
                  type="date"
                  name="start"
                  className={control}
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                  min={year + '-01-01'}
                  max={year + '-12-31'}
                  required
                />
              </label>
              <label>
                Fine facoltativa
                <input type="date" name="end" className={control} min={start || year + '-01-01'} />
              </label>
              <label>
                Ogni quanti giorni
                <input type="number" min="1" step="1" name="days" defaultValue="1" className={control} required />
              </label>
              <label>
                Ora di inizio
                <input type="time" name="time" className={control} required />
              </label>
              <label>
                Durata (minuti)
                <input type="number" name="minutes" min="1" step="1" className={control} required />
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="active" />
                Attiva il programma alla data di inizio
              </label>
              <button className={primary}>Salva programma irriguo</button>
            </fieldset>
          </form>
        )}
      </PlanList>
      {error && <p role="alert">{error}</p>}
    </details>
  )
}
