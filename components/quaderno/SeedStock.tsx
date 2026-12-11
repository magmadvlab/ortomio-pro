'use client'

import { currentStockQuantity } from '@/services/notebookStock'

import Link from 'next/link'
import { useRef, useState, type FormEvent } from 'react'
import type { NotebookEntry } from '@/services/campaignNotebookService'
import { entryKey, notebookHref, type NotebookLocation } from '@/services/workspaceNavigation'
import { packetName, seedSowingKey, type SeedMovement } from '@/services/notebookSeeds'
import { useSeedStock } from './useSeedStock'
import { control, primary, secondary } from './FarmProfileForm'

const reasons = ['Carico', 'Semina', 'Reso', 'Scarto', 'Conteggio'] as const
const levels: Record<string, string> = { High: 'alta', Medium: 'media', Low: 'bassa' }
export function SeedStock({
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
  const store = useSeedStock(garden)
  const requested = detail.startsWith('sementi:') ? detail.slice(8) : ''
  const sowings = entries.filter((e) => e.kind === 'Semina' && !e.details.voided_at && e.date <= today)
  const [reason, setReason] = useState<SeedMovement['reason']>(requested ? 'Semina' : 'Carico')
  const [sowingKey, setSowingKey] = useState(requested)
  const [selection, setSelection] = useState('')
  const [includeEmpty, setIncludeEmpty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const lock = useRef(false)
  const retry = useRef<{ key: string; move: SeedMovement } | null>(null)
  if (store.error)
    return (
      <p role="alert">
        {store.error}{' '}
        <button className={secondary} onClick={store.refresh}>
          Riprova
        </button>
      </p>
    )
  if (!store.data) return <p role="status">Caricamento delle sementi…</p>
  const { packets, movements, conflicts, pending, localWarning } = store.data
  const sowing = reason === 'Semina' ? sowings.find((e) => entryKey(e) === sowingKey) : undefined
  const bound = sowing?.details.seed_packet_id
  const packetId = typeof bound === 'string' && bound ? bound : selection
  const packet = packets.find((p) => p.id === packetId)
  const isNew = reason === 'Carico' && selection === 'new'
  const history = movements
    .filter((m) => m.date.startsWith(year + '-'))
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date))
  const visible = packets.filter((p) => includeEmpty || currentStockQuantity(p.current_quantity,threshold) !== 0)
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
      if (!isNew && !packet) throw Error('Seleziona una bustina.')
      if (reason === 'Semina' && !sowing) throw Error('Seleziona la semina registrata.')
      const key = JSON.stringify([garden, reason, packetId, sowingKey, ...values.entries()])
      if (retry.current?.key !== key) {
        const species = get('species'),
          variety = get('variety')
        retry.current = {
          key,
          move: {
            id: crypto.randomUUID(),
            packetId: packet?.id ?? crypto.randomUUID(),
            product: packet ? packetName(packet) : [...new Set([species, variety])].join(' · '),
            reason,
            date: sowing?.date ?? get('date'),
            quantity: Number(get('quantity')),
            note: get('note'),
            ...(isNew ? { newPacket: { species, variety, expiryYear: Number(get('expiryYear')) } } : {}),
            ...(sowing
              ? {
                  sowing: {
                    table: sowing.sourceTable as 'garden_tasks' | 'planting_batches',
                    id: sowing.sourceId,
                    accounted: get('accounted') === 'on',
                  },
                }
              : {}),
          },
        }
      }
      await store.save(retry.current.move, today, sowings)
      retry.current = null
      form.reset()
      setSelection('')
      setSowingKey('')
    }, 'Movimento registrato.')
  }
  const alreadyLinked =
    reason === 'Semina' &&
    !!sowing &&
    movements.some((m) => m.packetId === packetId && seedSowingKey(m) === sowingKey)
  return (
    <section className="space-y-4">
      <h3 className="text-lg font-semibold">Magazzino sementi</h3>
      <p>
        {store.cloud
          ? 'Registro aziendale delle sementi.'
          : 'Le giacenze comprendono le bustine dell’orto e i movimenti salvati in questo browser per il tuo account.'}
      </p>
      <Link className="underline" href={'/app/plants?' + new URLSearchParams({ tab: 'seeds', garden })}>
        Apri archivio sementi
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
                setReason(e.target.value as SeedMovement['reason'])
                setSelection('')
                setError('')
                setMessage('')
              }}
            >
              {reasons.map((r) => (
                <option key={r} value={r}>
                  {r === 'Semina' ? 'Scarico per semina' : r === 'Conteggio' ? 'Conteggio iniziale' : r}
                </option>
              ))}
            </select>
          </label>
          {reason === 'Semina' && (
            <label>
              Semina del Quaderno
              <select
                className={control}
                name="sowing"
                value={sowingKey}
                onChange={(e) => {
                  setSowingKey(e.target.value)
                  setSelection('')
                }}
                required
              >
                <option value="">Seleziona la semina</option>
                {sowings.map((s) => (
                  <option key={entryKey(s)} value={entryKey(s)}>
                    {s.date} · {s.crop} · {s.title}
                    {s.parcel && ' · ' + s.parcel} · {s.sourceId.slice(-8)}
                  </option>
                ))}
              </select>
              {!sowings.length && 'Nessuna semina registrata nella campagna selezionata.'}
            </label>
          )}
          <label>
            Bustina
            <select
              className={control}
              name="packet"
              value={packetId}
              disabled={!!bound}
              onChange={(e) => setSelection(e.target.value)}
              required
            >
              <option value="">Seleziona una bustina</option>
              {packets.map((p) => (
                <option value={p.id} key={p.id}>
                  {packetName(p)} · {p.purchase_date || 'Data non indicata'} · {p.id.slice(-8)}
                </option>
              ))}
              {reason === 'Carico' ? <option value="new">Nuova bustina</option> : null}
            </select>
          </label>
          {bound && !packet && (
            <p role="alert">La bustina associata alla semina non è presente nell’archivio di questo orto.</p>
          )}
          {isNew && (
            <>
              <label>
                Specie
                <input className={control} name="species" maxLength={200} required />
              </label>
              <label>
                Varietà
                <input className={control} name="variety" maxLength={200} required />
              </label>
              <label>
                Anno di scadenza
                <input className={control} name="expiryYear" type="number" min="1900" max="9999" required />
              </label>
            </>
          )}
          <label>
            Data movimento
            <input
              key={sowing?.date || reason}
              className={control}
              name="date"
              type="date"
              defaultValue={sowing?.date || today}
              readOnly={!!sowing}
              max={today}
              required
            />
          </label>
          <label>
            Numero di semi
            <input
              key={sowingKey + reason}
              className={control}
              name="quantity"
              type="number"
              min={reason === 'Conteggio' ? 0 : 1}
              max="2147483647"
              step="1"
              defaultValue={
                typeof sowing?.details.seeds_used === 'number' ? sowing.details.seeds_used : undefined
              }
              required
            />
          </label>
          {reason === 'Semina' && (
            <label className="flex items-center gap-2">
              <input name="accounted" type="checkbox" key={sowingKey + packetId} />
              Consumo già scalato dall’archivio (collega soltanto)
            </label>
          )}
          {alreadyLinked && <p role="status">Scarico già collegato a questa semina e bustina.</p>}
          <label>
            Documento o nota
            <input name="note" maxLength={200} className={control} />
          </label>
          <button
            className={primary}
            disabled={
              alreadyLinked ||
              conflicts.has(packetId) ||
              (!isNew && !packet) ||
              (reason === 'Semina' && !sowing)
            }
          >
            Registra movimento
          </button>
        </fieldset>
      </form>}
      <h4 className="font-semibold">Giacenze sementi</h4>
      <label data-notebook-filters className="flex gap-2">
        <input type="checkbox" checked={includeEmpty} onChange={(e) => setIncludeEmpty(e.target.checked)} />
        Includi giacenze a zero
      </label>
      {visible.length ? (
        <ul>
          {visible.map((p) => (
            <li className="py-2" key={p.id}>
              <strong>{packetName(p)}</strong> ·{' '}
              {p.current_quantity === null
                ? 'Da contare' +
                  (levels[p.quantity_remaining || '']
                    ? ' · disponibilità ' + levels[p.quantity_remaining!]
                    : '')
                : currentStockQuantity(p.current_quantity,threshold) + ' semi'}{' '}
              · Bustina {p.id.slice(-8)} {p.expiry_year && ' · Scadenza ' + p.expiry_year}
            </li>
          ))}
        </ul>
      ) : (
        <p>Nessuna bustina per questa selezione.</p>
      )}
      <h4 className="font-semibold">Movimenti sementi · {year}</h4>
      {history.length ? (
        <ul>
          {history.map((m) => (
            <li key={m.id} className="py-2">
              {m.date} · {m.reason} · {m.product} · {m.quantity} semi · Bustina {m.packetId.slice(-8)}{' '}
              {m.note && ' · ' + m.note}
              {m.sowing && (
                <>
                  {' '}
                  · {m.sowing.accounted && 'Consumo già contabilizzato · '}
                  <Link
                    className="underline"
                    href={notebookHref({
                      ...location,
                      tab: 'Semine',
                      year: Number(m.date.slice(0, 4)),
                      parcel: '',
                      detail: seedSowingKey(m),
                    })}
                  >
                    Apri semina
                  </Link>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p>Nessun movimento sementi nel {year}.</p>
      )}
    </section>
  )
}
