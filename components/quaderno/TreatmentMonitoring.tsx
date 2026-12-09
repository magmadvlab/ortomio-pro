'use client'

import { useState, type FormEvent } from 'react'
import type { NotebookEntry } from '@/services/campaignNotebookService'
import { canLinkReading, methods, type TreatmentLink } from '@/services/notebookMonitoring'
import { control, secondary } from './FarmProfileForm'
import { useNotebookMonitoring } from './useNotebookMonitoring'
import { useRegistrationDay } from './useRegistrationDay'

const dateIt = (iso: string) => iso.split('-').reverse().join('/')

export function TreatmentMonitoring({
  garden,
  entry,
  readOnly,
}: {
  garden: string
  entry: NotebookEntry
  readOnly: boolean
}) {
  const { records, error, loading, save, retry } = useNotebookMonitoring(garden, readOnly)
  const today = useRegistrationDay()
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const context = {
    treatmentId: entry.sourceId,
    revision: Number(entry.details.revision_no ?? 0),
    date: entry.date,
    crop: entry.crop,
    parcel: entry.parcelId,
  }
  const links = (records ?? []).filter(
    (r): r is TreatmentLink => r.kind === 'motivazione' && r.treatmentId === entry.sourceId,
  )
  const linked = new Set(links.filter((l) => l.revision === context.revision).map((l) => l.readingId))
  const unitContexts = entry.productionUnits?.map(unit => ({ ...context, parcel: unit.id })) ?? [context]
  const candidates = (records ?? [])
    .filter((r): r is Extract<typeof r, {kind: 'rilievo'}> => unitContexts.some(unit => canLinkReading(r, unit)))
    .filter((r) => !linked.has(r.id))
    .sort((a, b) => b.date.localeCompare(a.date))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || readOnly) return
    const readingId = String(new FormData(event.currentTarget).get('reading') ?? '')
    const selected = candidates.find(r => r.id === readingId)
    if (!selected) return
    setBusy(true)
    try {
      await save(
        { ...context, parcel: selected.parcel || context.parcel, kind: 'motivazione', id: crypto.randomUUID(), readingId },
        Number(entry.date.slice(0, 4)),
        today,
      )
      setFeedback('Rilievo collegato.')
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'Collegamento non riuscito.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="my-3 space-y-2 rounded-lg border p-3 text-sm">
      <h3 className="font-semibold">Rilievi che motivano il trattamento</h3>
      <p>
        Data del trattamento · <time dateTime={entry.date}>{dateIt(entry.date)}</time>
      </p>
      {error ? (
        <p role="alert">{error} <button type="button" className="underline" onClick={retry}>Riprova</button></p>
      ) : loading ? (
        <p>Caricamento…</p>
      ) : (
        <>
          {!links.length && <p>Nessun rilievo collegato.</p>}
          <ul className="space-y-2">
            {links.map((link) => {
              const r = records?.find((r) => r.id === link.readingId && r.kind === 'rilievo')
              if (r?.kind !== 'rilievo') return <li key={link.id}>Rilievo collegato non disponibile.</li>
              const threshold = records?.find((t) => t.id === r.thresholdId && t.kind === 'soglia')
              return (
                <li key={link.id}>
                  {link.revision !== context.revision && (
                    <p>
                      Versione {link.revision} del trattamento · {dateIt(link.date)}
                    </p>
                  )}
                  <p>
                    Rilievo del <time dateTime={r.date}>{dateIt(r.date)}</time> · {r.crop} · {r.pest} ·{' '}
                    {methods[r.method]} · {r.value}
                    {r.trap && ' · ' + r.trap}
                  </p>
                  {threshold?.kind === 'soglia' ? (
                    <p>
                      Soglia valida dal <time dateTime={threshold.date}>{dateIt(threshold.date)}</time> ·{' '}
                      {threshold.value} · {threshold.source}
                    </p>
                  ) : (
                    <p>Nessuna soglia associata al rilievo.</p>
                  )}
                </li>
              )
            })}
          </ul>
          {!readOnly &&
            entry.date <= today &&
            (candidates.length ? (
              <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
                <label>
                  Rilievo a motivazione
                  <select className={control} name="reading" defaultValue="" required>
                    <option value="">Seleziona un rilievo</option>
                    {candidates.map((r) => (
                      <option key={r.id} value={r.id}>
                        {dateIt(r.date)} · {r.crop} · {r.pest} · {methods[r.method]} · {r.value} {r.trap}
                      </option>
                    ))}
                  </select>
                </label>
                <button disabled={busy} className={secondary}>
                  Collega rilievo
                </button>
              </form>
            ) : (
              <p>Nessun altro rilievo compatibile entro la data del trattamento.</p>
            ))}
          {feedback && <p role="status">{feedback}</p>}
        </>
      )}
    </section>
  )
}
