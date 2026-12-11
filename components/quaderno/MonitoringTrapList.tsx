'use client'

import { useState } from 'react'
import { methods, type MonitorRecord } from '@/services/notebookMonitoring'
import { ConfirmReading, displayDay, type MonitoringField } from './MonitoringOperations'
import { control } from './FarmProfileForm'
import type { useNotebookMonitoring } from './useNotebookMonitoring'

export function MonitoringTrapList({
  records,
  fields,
  year,
  parcel,
  today,
  readOnly,
  save,
  lots,
}: {
  records: MonitorRecord[]
  fields: MonitoringField[]
  year: number
  parcel: string
  today: string
  readOnly: boolean
  lots: { id: string; code: string }[]
  save: ReturnType<typeof useNotebookMonitoring>['save']
}) {
  const [code, setCode] = useState(''),
    [crop, setCrop] = useState(''),
    [variety, setVariety] = useState(''),
    [status, setStatus] = useState('')
  const byId = new Map(records.map((r) => [r.id, r]))
  const confirmations = new Map(
    records.flatMap((r) => (r.kind === 'conferma' ? [[r.readingId, r.date] as const] : [])),
  )
  const rows = records
    .flatMap((r) => {
      if (r.kind !== 'posa' && r.kind !== 'manutenzione' && r.kind !== 'rilievo') return []
      const trap = r.kind === 'posa' ? r : byId.get(r.installationId ?? '')
      const installed = trap?.kind === 'posa' ? trap : undefined
      const name = installed?.code || (r.kind === 'rilievo' ? r.trap : '')
      const field = fields.find((f) => f.id === r.parcel)
      const fieldName = field?.name || (r.parcel ? 'Unità non disponibile' : 'Intero orto')
      const plant = r.kind === 'rilievo' ? r.crop : (installed?.crop ?? '')
      const v = installed?.variety || (r.kind === 'rilievo' ? r.variety : '') || ''
      const pending = r.kind === 'rilievo' && !!r.pending && !confirmations.has(r.id)
      if (
        !r.date.startsWith(year + '-') ||
        (parcel && parcel !== r.parcel) ||
        ![fieldName, name].some((s) => s.toLowerCase().includes(code.toLowerCase())) ||
        !plant.toLowerCase().includes(crop.toLowerCase()) ||
        !v.toLowerCase().includes(variety.toLowerCase()) ||
        (status === 'si' && !pending) ||
        (status === 'no' && pending)
      )
        return []
      return [{ r, name, fieldName, plant, v, pending, installed, field }]
    })
    .reverse()
    .sort((a, b) => b.r.date.localeCompare(a.r.date))
  return (
    <section className="space-y-3">
      <h4 className="font-semibold">Elenco trappole e rilievi visivi · {year}</h4>
      <div data-notebook-filters className="flex flex-wrap gap-2">
        <label>
          Unità produttiva o codice
          <input className={control} value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
        <label>
          Coltura
          <input className={control} value={crop} onChange={(e) => setCrop(e.target.value)} />
        </label>
        <label>
          Varietà
          <input className={control} value={variety} onChange={(e) => setVariety(e.target.value)} />
        </label>
        <label>
          Da confermare
          <select className={control} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Tutti</option>
            <option value="si">Sì</option>
            <option value="no">No</option>
          </select>
        </label>
      </div>
      {!rows.length ? (
        <p>Nessuna trappola o rilievo per i filtri selezionati.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                {[
                  'Data e operazione',
                  'Unità / codice',
                  'Coltura / varietà',
                  'Tipo di coltivazione',
                  'Superficie (ha)',
                  'Periodo di coltivazione',
                  'Esito',
                ].map((s) => (
                  <th className="p-2" key={s}>
                    {s}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ r, name, fieldName, plant, v, installed, field, pending }) => {
                const threshold = r.kind === 'rilievo' ? byId.get(r.thresholdId) : undefined
                const lotId = installed?.lotId || (r.kind === 'rilievo' ? r.lotId : '')
                const cultivation = installed ?? (r.kind === 'rilievo' ? r : undefined)
                return (
                  <tr key={r.id} className="border-t align-top">
                    <td className="p-2">
                      <time dateTime={r.date}>{displayDay(r.date)}</time> ·{' '}
                      {r.kind === 'posa'
                        ? 'Installazione'
                        : r.kind === 'manutenzione'
                          ? r.action
                          : methods[r.method]}
                    </td>
                    <td>
                      {[fieldName, name].filter(Boolean).join(' · ')}
                      {lotId && <p>Lotto {lots.find((l) => l.id === lotId)?.code ?? lotId}</p>}
                    </td>
                    <td>{[plant, v].filter(Boolean).join(' · ')}</td>
                    <td>{cultivation?.cultivation || '—'}</td>
                    <td>{field?.hectares ?? '—'}</td>
                    <td>
                      {[
                        cultivation?.start && 'Dal ' + displayDay(cultivation.start),
                        cultivation?.end && 'al ' + displayDay(cultivation.end),
                      ]
                        .filter(Boolean)
                        .join(' ') || '—'}
                    </td>
                    <td>
                      {r.kind === 'rilievo' && (
                        <>
                          <p>
                            {r.value} {r.method === 'visivo' ? '%' : 'catture/trappola'} · {r.pest}
                          </p>
                          {threshold?.kind === 'soglia' ? (
                            <p>
                              {r.value >= threshold.value ? 'Soglia raggiunta' : 'Sotto soglia'} ·{' '}
                              {threshold.value} · {threshold.source} · Valida dal {displayDay(threshold.date)}
                            </p>
                          ) : (
                            <p>Nessuna soglia associata al momento del rilievo</p>
                          )}
                          {pending && <p>Da confermare</p>}
                          {pending && !readOnly && (
                            <ConfirmReading record={r} year={year} today={today} save={save} />
                          )}
                          {confirmations.has(r.id) && (
                            <p>Confermato il {displayDay(confirmations.get(r.id)!)}</p>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
