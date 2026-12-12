'use client'

import { currentStockQuantity } from '@/services/notebookStock'

import Link from 'next/link'
import { useRef, useState, type FormEvent } from 'react'
import type { NotebookEntry } from '@/services/campaignNotebookService'
import { entryKey, notebookHref, type NotebookLocation } from '@/services/workspaceNavigation'
import {
  batchName,
  nurseryLocations,
  transplantKey,
  type SeedlingMovement,
} from '@/services/notebookSeedlings'
import { useSeedlingStock } from './useSeedlingStock'
import { control, primary, secondary } from './FarmProfileForm'

const reasons = ['Carico', 'Trapianto', 'Reso', 'Scarto'] as const

export function SeedlingStock({
  enabled,
  threshold,
  location,
  entries,
  today,
}: {
  enabled: boolean
  threshold: number
  location: NotebookLocation
  entries: NotebookEntry[]
  today: string
}) {
  const { garden, year, detail } = location
  const store = useSeedlingStock(garden)
  const requested = detail.startsWith('piantine:') ? detail.slice(9) : ''
  const transplants = entries.filter((e) => e.kind === 'Trapianto' && !e.details.voided_at && e.date <= today)
  const [reason, setReason] = useState<SeedlingMovement['reason']>(requested ? 'Trapianto' : 'Carico')
  const [selectedTransplant, setTransplantKey] = useState(requested)
  const [selection, setSelection] = useState('')
  const [source, setSource] = useState<'home' | 'nursery'>('home')
  const [includeEmpty, setIncludeEmpty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const lock = useRef(false)
  const retry = useRef<{ key: string; move: SeedlingMovement } | null>(null)
  if (store.error)
    return (
      <p role="alert">
        {store.error}{' '}
        <button className={secondary} onClick={store.refresh}>
          Riprova
        </button>
      </p>
    )
  if (!store.data) return <p role="status">Caricamento delle piantine…</p>
  const { batches, movements, conflicts, pending, localWarning } = store.data
  const transplant =
    reason === 'Trapianto' ? transplants.find((e) => entryKey(e) === selectedTransplant) : undefined
  const bound = transplant?.details.seedling_batch_id
  const batchId = typeof bound === 'string' && bound ? bound : selection
  const batch = batches.find((p) => p.id === batchId)
  const isNew = reason === 'Carico' && selection === 'new'
  const history = movements
    .filter((m) => m.date.startsWith(year + '-'))
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date))
  const visible = batches.filter((p) => includeEmpty || currentStockQuantity(p.current_quantity,threshold) !== 0)
  async function run(work: () => Promise<void>, success: string) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await work()
      setMessage(success)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Movimento non confermato.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const values = new FormData(form)
    const get = (name: string) => String(values.get(name) ?? '').trim()
    void run(async () => {
      if (!isNew && !batch) throw Error('Seleziona un lotto.')
      if (reason === 'Trapianto' && !transplant) throw Error('Seleziona il trapianto registrato.')
      const key = JSON.stringify([garden, reason, batchId, selectedTransplant, ...values.entries()])
      if (retry.current?.key !== key) {
        const species = get('species'),
          variety = get('variety')
        retry.current = {
          key,
          move: {
            id: crypto.randomUUID(),
            batchId: batch?.id ?? crypto.randomUUID(),
            product: batch ? batchName(batch) : [...new Set([species, variety].filter(Boolean))].join(' · '),
            reason,
            date: transplant?.date ?? get('date'),
            quantity: Number(get('quantity')),
            note: get('note'),
            ...(isNew
              ? {
                  newBatch: {
                    species,
                    variety,
                    source,
                    location: get('location') as keyof typeof nurseryLocations,
                    nurseryName: source === 'nursery' ? get('nurseryName') : '',
                  },
                }
              : {}),
            ...(transplant
              ? {
                  transplant: {
                    table: transplant.sourceTable as 'garden_tasks' | 'planting_batches',
                    id: transplant.sourceId,
                    accounted: get('accounted') === 'on',
                  },
                }
              : {}),
          },
        }
      }
      await store.save(retry.current.move, today, transplants)
      retry.current = null
      form.reset()
      setSelection('')
      setTransplantKey('')
    }, 'Movimento registrato.')
  }
  const alreadyLinked =
    reason === 'Trapianto' &&
    !!transplant &&
    movements.some((m) => m.batchId === batchId && transplantKey(m) === selectedTransplant)
  return (
    <section className="space-y-4">
      <h3 className="text-lg font-semibold">Magazzino piantine</h3>
      <p>
        {store.cloud
          ? 'Registro aziendale delle piantine.'
          : 'Le giacenze comprendono i lotti del vivaio e i movimenti salvati in questo browser per il tuo account.'}
      </p>
      <Link className="underline" href={'/app/plants?' + new URLSearchParams({ tab: 'seedlings', garden })}>
        Apri vivaio dell’orto
      </Link>
      {localWarning && <p role="alert">{localWarning}</p>}
      {!!conflicts.size && (
        <p role="alert">Giacenze da verificare per {Array.from(conflicts.values()).join(', ')}.</p>
      )}
      {enabled && !!pending.length && (
        <button
          disabled={busy}
          className={secondary}
          onClick={() => void run(store.transfer, 'Trasferimento completato.')}
        >
          Trasferisci al database i movimenti locali ({pending.length})
        </button>
      )}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      {enabled && <form onSubmit={submit}>
        <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
          <legend className="font-semibold">Nuovo movimento</legend>
          <label>
            Operazione
            <select
              className={control}
              name="reason"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value as SeedlingMovement['reason'])
                setSelection('')
                setError('')
                setMessage('')
              }}
            >
              {reasons.map((r) => (
                <option key={r} value={r}>
                  {r === 'Trapianto' ? 'Scarico per trapianto' : r}
                </option>
              ))}
            </select>
          </label>
          {reason === 'Trapianto' && (
            <label>
              Trapianto del Quaderno
              <select
                className={control}
                name="transplant"
                value={selectedTransplant}
                onChange={(e) => {
                  setTransplantKey(e.target.value)
                  setSelection('')
                }}
                required
              >
                <option value="">Seleziona il trapianto</option>
                {transplants.map((s) => (
                  <option key={entryKey(s)} value={entryKey(s)}>
                    {s.date} · {s.crop} · {s.title}
                    {s.parcel && ' · ' + s.parcel} · {s.sourceId.slice(-8)}
                  </option>
                ))}
              </select>
              {!transplants.length && 'Nessun trapianto registrato nella campagna selezionata.'}
            </label>
          )}
          <label>
            Lotto
            <select
              className={control}
              name="batch"
              value={batchId}
              disabled={!!bound}
              onChange={(e) => setSelection(e.target.value)}
              required
            >
              <option value="">Seleziona un lotto</option>
              {batches.map((p) => (
                <option value={p.id} key={p.id}>
                  {batchName(p)} · {p.sowing_date || 'Data non indicata'} · {p.id.slice(-8)}
                </option>
              ))}
              {reason === 'Carico' ? <option value="new">Nuovo lotto</option> : null}
            </select>
          </label>
          {bound && !batch && (
            <p role="alert">Il lotto associato al trapianto non è presente nel vivaio di questo orto.</p>
          )}
          {isNew && (
            <>
              <label>
                Specie
                <input className={control} name="species" maxLength={200} required />
              </label>
              <label>
                Varietà
                <input className={control} name="variety" maxLength={200} />
              </label>
              <label>
                Origine
                <select
                  className={control}
                  value={source}
                  name="source"
                  onChange={(e) => setSource(e.target.value as typeof source)}
                >
                  <option value="home">Semina in azienda</option>
                  <option value="nursery">Acquisto da vivaio</option>
                </select>
              </label>
              {source === 'nursery' && (
                <label>
                  Nome vivaio
                  <input name="nurseryName" maxLength={200} className={control} />
                </label>
              )}
              <label>
                Ubicazione
                <select name="location" className={control}>
                  {Object.entries(nurseryLocations).map(([v, label]) => (
                    <option key={v} value={v}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <label>
            Data movimento
            <input
              key={transplant?.date || reason}
              className={control}
              name="date"
              type="date"
              defaultValue={transplant?.date || today}
              readOnly={!!transplant}
              max={today}
              required
            />
          </label>
          <label>
            Numero di piantine
            <input
              key={selectedTransplant + reason}
              className={control}
              name="quantity"
              type="number"
              min={1}
              max="2147483647"
              step="1"
              defaultValue={
                typeof transplant?.details.plants_count === 'number'
                  ? transplant.details.plants_count
                  : undefined
              }
              required
            />
          </label>
          {reason === 'Trapianto' && (
            <label className="flex items-center gap-2">
              <input
                name="accounted"
                type="checkbox"
                key={selectedTransplant + batchId}
                defaultChecked={!!bound}
              />
              Quantità già scalata dal vivaio (collega soltanto)
            </label>
          )}
          {alreadyLinked && <p role="status">Scarico già collegato a questo trapianto e lotto.</p>}
          <label>
            Documento o nota
            <input name="note" maxLength={200} className={control} />
          </label>
          <button
            className={primary}
            disabled={
              alreadyLinked ||
              conflicts.has(batchId) ||
              (!isNew && !batch) ||
              (reason === 'Trapianto' && !transplant)
            }
          >
            Registra movimento
          </button>
        </fieldset>
      </form>}
      <h4 className="font-semibold">Giacenze piantine</h4>
      <label data-notebook-filters className="flex gap-2">
        <input type="checkbox" checked={includeEmpty} onChange={(e) => setIncludeEmpty(e.target.checked)} />
        Includi giacenze a zero
      </label>
      {visible.length ? (
        <ul>
          {visible.map((p) => (
            <li className="py-2" key={p.id}>
              <strong>{batchName(p)}</strong> · {currentStockQuantity(p.current_quantity,threshold)} piantine · Lotto {p.id.slice(-8)} ·{' '}
              {nurseryLocations[p.location]}
            </li>
          ))}
        </ul>
      ) : (
        <p>Nessun lotto per questa selezione.</p>
      )}
      <h4 className="font-semibold">Movimenti piantine · {year}</h4>
      {history.length ? (
        <ul>
          {history.map((m) => (
            <li key={m.id} className="py-2">
              {m.date} · {m.reason} · {m.product} · {m.quantity} piantine · Lotto {m.batchId.slice(-8)}{' '}
              {m.note && ' · ' + m.note}
              {m.transplant && (
                <>
                  {' '}
                  · {m.transplant.accounted && 'Consumo già contabilizzato · '}
                  <Link
                    className="underline"
                    href={notebookHref({
                      ...location,
                      tab: 'Trapianti',
                      year: Number(m.date.slice(0, 4)),
                      parcel: '',
                      detail: transplantKey(m),
                    })}
                  >
                    Apri trapianto
                  </Link>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p>Nessun movimento piantine nel {year}.</p>
      )}
    </section>
  )
}
