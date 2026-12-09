'use client'

import Link from 'next/link'
import { useRef, useState, type FormEvent } from 'react'
import { notebookHref, type NotebookLocation } from '@/services/workspaceNavigation'
import { getFlyMonitoringReadings } from '@/services/oliveAdvancedFeaturesService'
import { interventionService, type InterventionData } from '@/services/interventionService'
import {
  findings,
  methods,
  monitoringSections,
  type MonitorRecord,
  type Threshold,
} from '@/services/notebookMonitoring'
import { useNotebookMonitoring } from './useNotebookMonitoring'
import { useNotebookMaterials } from './useNotebookMaterials'
import { control, primary, secondary } from './FarmProfileForm'
import { PlanList } from './PlanList'

type Field = { id: string; name: string; zone?: string }
type Section = keyof typeof monitoringSections
type Props = { location: NotebookLocation; fields: Field[]; today: string; readOnly: boolean }
const units = { trappola: 'catture/trappola', visivo: '%' }
const day = (date: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(date)

export function NotebookMonitoring(props: Props) {
  const { location, fields, today, readOnly } = props
  const { garden, parcel, year, detail } = location
  const section: Section = Object.hasOwn(monitoringSections, detail) ? (detail as Section) : 'soglie'
  const { records, save, error, loading } = useNotebookMonitoring(garden)
  const stock = useNotebookMaterials(section === 'rilievi' ? garden : '')
  const [task, setTask] = useState<InterventionData | null>(null)
  const fieldName = (id: string) =>
    id ? (fields.find((f) => f.id === id)?.name ?? 'Appezzamento non disponibile') : 'Intero orto'
  const campaign = (records ?? [])
    .filter((r) => r.kind !== 'motivazione')
    .filter((r) => r.date.startsWith(year + '-'))
  const list = campaign
    .filter(
      (r) =>
        (!parcel || r.parcel === parcel || (r.kind === 'soglia' && !r.parcel)) &&
        r.kind === ({ soglie: 'soglia', rilievi: 'rilievo', ispezioni: 'ispezione' } as const)[section],
    )
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date))
  const byId = new Map(records?.map((r) => [r.id, r]))
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Monitoraggi</h2>
      <nav aria-label="Voci dei monitoraggi" className="flex flex-wrap gap-2">
        {Object.entries(monitoringSections).map(([id, title]) => (
          <Link
            key={id}
            href={notebookHref({ ...location, detail: id })}
            aria-current={section === id ? 'page' : undefined}
            className={section === id ? primary : secondary}
          >
            {title}
          </Link>
        ))}
      </nav>
      <h3 className="text-lg font-semibold">{monitoringSections[section]}</h3>
      <p>Le nuove registrazioni sono salvate in questo browser per il tuo account e l’orto selezionato.</p>
      {error ? (
        <p role="alert">{error}</p>
      ) : loading ? (
        <p role="status">Caricamento…</p>
      ) : (
        <>
          {!readOnly && (!parcel || fields.some((f) => f.id === parcel)) && (
            <MonitorForm
              key={section + (task?.id ?? '')}
              stock={stock}
              task={task}
              clearTask={() => setTask(null)}
              section={section}
              location={location}
              fields={fields}
              today={today}
              campaign={campaign}
              save={save}
            />
          )}
          <h4 className="font-semibold">
            {section === 'soglie'
              ? 'Versioni delle soglie'
              : section === 'rilievi'
                ? 'Rilievi registrati'
                : 'Verbali di ispezione'}{' '}
            · {year}
          </h4>
          {!list.length && <p>Nessuna registrazione per la selezione.</p>}
          <ul className="divide-y">
            {list.map((r) => {
              const threshold = r.kind === 'rilievo' ? byId.get(r.thresholdId) : undefined
              const reading = r.kind === 'ispezione' ? byId.get(r.readingId) : undefined
              return (
                <li key={r.id} className="py-2">
                  {r.date} · {fieldName(r.parcel)} ·{' '}
                  {r.kind === 'ispezione' ? (
                    <>
                      {r.finding} · {r.notes}
                      {r.scouting && ' · Scouting: ' + r.scouting.title}
                      {reading?.kind === 'rilievo' && (
                        <p>
                          Rilievo del {reading.date} · {reading.crop} · {reading.pest} · {reading.value}{' '}
                          {units[reading.method]}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      {r.crop} · {r.pest} · {r.value} {units[r.method]}
                      {r.kind === 'soglia' ? (
                        <>
                          {' '}
                          · {r.active ? 'Attiva dalla data indicata' : 'Disattivazione'} · {r.source}
                        </>
                      ) : (
                        <>
                          {r.trap && ' · Trappola ' + r.trap}
                          {r.lotId && (
                            <> · Lotto {stock.lots.find((l) => l.id === r.lotId)?.code ?? r.lotId}</>
                          )}
                          <p>
                            {threshold?.kind === 'soglia'
                              ? (r.value >= threshold.value ? 'Soglia raggiunta' : 'Sotto soglia') +
                                ' · ' +
                                threshold.value +
                                ' ' +
                                units[r.method] +
                                ' · ' +
                                threshold.source +
                                ' · Valida dal ' +
                                threshold.date.split('-').reverse().join('/')
                              : 'Nessuna soglia associata al momento del rilievo'}
                          </p>
                        </>
                      )}
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
      {section === 'rilievi' && (
        <>
          {!readOnly && (
            <Link
              className="underline"
              href={notebookHref({ ...location, tab: 'Magazzino', detail: 'trappole' })}
            >
              Apri Magazzino trappole
            </Link>
          )}
          {!parcel ? (
            <PlanList
              title="Catture registrate nell’Oliveto"
              load={async () => (await getFlyMonitoringReadings(garden, year)).reverse()}
            >
              {(rows) => (
                <ul>
                  {rows.map((r) => (
                    <li key={r.id}>
                      {r.inspection_date.toISOString().slice(0, 10)} · {r.adults_captured} adulti catturati
                      {r.threshold_exceeded && ' · Soglia segnalata dall’Oliveto'}
                      {r.notes && ' · ' + r.notes}
                    </li>
                  ))}
                </ul>
              )}
            </PlanList>
          ) : (
            <Link className="underline" href={notebookHref({ ...location, parcel: '' })}>
              Vedi le catture dell’intero oliveto
            </Link>
          )}
        </>
      )}
      {section === 'ispezioni' && (
        <PlanList
          title="Scouting già in agenda"
          load={async () => {
            const zone = fields.find((f) => f.id === parcel)?.zone
            if (parcel && !zone) return []
            return interventionService.getInterventions({
              gardenId: garden,
              type: ['scouting'],
              zoneId: zone,
              dateFrom: new Date(year + '-01-01T00:00:00+01:00'),
              dateBefore: new Date(year + 1 + '-01-01T00:00:00+01:00'),
            })
          }}
        >
          {(rows) => (
            <ul>
              {rows.map((r) => (
                <li key={r.id}>
                  {day(r.scheduledDate)} · {r.title} ·{' '}
                  {
                    {
                      draft: 'Bozza',
                      scheduled: 'Pianificato',
                      in_progress: 'In corso',
                      completed: 'Completato',
                      cancelled: 'Annullato',
                    }[r.status]
                  }{' '}
                  {r.zoneName && ' · ' + r.zoneName}
                  {!readOnly &&
                    r.status !== 'cancelled' &&
                    !campaign.some((e) => e.kind === 'ispezione' && e.scouting?.id === r.id) && (
                      <button className={secondary} onClick={() => setTask(r)}>
                        Registra esito
                      </button>
                    )}
                </li>
              ))}
            </ul>
          )}
        </PlanList>
      )}
    </section>
  )
}

type Stock = ReturnType<typeof useNotebookMaterials>
function TrapFields({ stock, date }: { stock: Stock; date: string }) {
  const { lots, error, loading } = stock
  return (
    <>
      <label>
        Codice trappola
        <input className={control} name="trap" required maxLength={200} />
      </label>
      <label>
        Lotto di magazzino
        <select className={control} name="lot" disabled={loading || !!error}>
          <option value="">Nessun collegamento</option>
          {lots
            .filter((l) => l.category === 'trappole' && l.date <= date)
            .map((l) => (
              <option key={l.id} value={l.id}>
                {l.product} · {l.code}
              </option>
            ))}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
    </>
  )
}

type FormProps = Omit<Props, 'readOnly'> & {
  section: Section
  stock: Stock
  task: InterventionData | null
  clearTask: () => void
  campaign: MonitorRecord[]
  save: ReturnType<typeof useNotebookMonitoring>['save']
}
function MonitorForm({
  section,
  location,
  fields,
  today,
  campaign,
  save,
  stock,
  task,
  clearTask,
}: FormProps) {
  const { year, parcel } = location
  const taskField = task?.zoneId ? fields.find((f) => f.zone === task.zoneId)?.id : undefined
  const [field, setField] = useState(parcel || taskField || '')
  const [date, setDate] = useState(today.startsWith(year + '-') ? today : year + '-01-01')
  const [method, setMethod] = useState<keyof typeof methods>('trappola')
  const [crop, setCrop] = useState('')
  const [pest, setPest] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const thresholds = campaign.filter(
    (r): r is Threshold => r.kind === 'soglia' && (!r.parcel || r.parcel === field),
  )
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (lock.current) return
    const form = e.currentTarget
    const data = new FormData(form)
    const get = (k: string) => String(data.get(k) ?? '').trim()
    lock.current = true
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const base = { id: crypto.randomUUID(), date, parcel: field }
      let row: MonitorRecord
      if (section === 'ispezioni') {
        row = {
          ...base,
          kind: 'ispezione',
          finding: get('finding') as (typeof findings)[number],
          notes: get('notes'),
          readingId: get('reading'),
          scouting: task ? { id: task.id, title: task.title } : null,
        }
      } else {
        const measure = {
          ...base,
          method,
          crop,
          pest,
          value: get('value') === '' ? NaN : Number(get('value')),
        }
        row =
          section === 'soglie'
            ? { ...measure, kind: 'soglia', active: get('state') === 'active', source: get('source') }
            : { ...measure, kind: 'rilievo', trap: get('trap'), lotId: get('lot'), thresholdId: '' }
      }
      await save(row, year, today)
      form.reset()
      if (task) clearTask()
      setField(parcel)
      setCrop('')
      setPest('')
      setMethod('trappola')
      setMessage(
        section === 'soglie'
          ? 'Versione della soglia salvata.'
          : section === 'rilievi'
            ? 'Rilievo registrato.'
            : 'Ispezione registrata.',
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Salvataggio locale non riuscito.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
        <legend className="font-semibold">
          {section === 'soglie'
            ? 'Nuova versione della soglia'
            : section === 'rilievi'
              ? 'Nuovo rilievo'
              : 'Registra ispezione'}
        </legend>
        {task && (
          <p>
            Scouting collegato · {task.title}{' '}
            <button type="button" className="underline" onClick={clearTask}>
              Scollega
            </button>
          </p>
        )}
        <label>
          {section === 'soglie'
            ? 'Valida dal'
            : section === 'rilievi'
              ? 'Data del rilievo'
              : 'Data dell’ispezione'}
          <input
            type="date"
            name="date"
            className={control}
            value={date}
            min={year + '-01-01'}
            max={section === 'soglie' || today > year + '-12-31' ? year + '-12-31' : today}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </label>
        <label>
          Unità produttiva
          <select
            className={control}
            disabled={!!taskField}
            value={field}
            onChange={(e) => setField(e.target.value)}
          >
            {!parcel && <option value="">Intero orto</option>}
            {fields
              .filter((f) => !parcel || f.id === parcel)
              .map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
          </select>
        </label>
        {section === 'ispezioni' ? (
          <>
            <label>
              Esito
              <select name="finding" className={control} required defaultValue="">
                <option value="">Seleziona esito</option>
                {findings.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Rilievo collegato
              <select key={field + date} name="reading" className={control}>
                <option value="">Nessun collegamento</option>
                {campaign
                  .filter((r) => r.kind === 'rilievo' && r.parcel === field && r.date <= date)
                  .map(
                    (r) =>
                      r.kind === 'rilievo' && (
                        <option key={r.id} value={r.id}>
                          {r.date} · {r.crop} · {r.pest} · {r.value} {units[r.method]} {r.trap}
                        </option>
                      ),
                  )}
              </select>
            </label>
            <label>
              Osservazioni
              <textarea className={control} name="notes" maxLength={1500} required />
            </label>
          </>
        ) : (
          <>
            {!!thresholds.length && (
              <label>
                Riprendi una soglia
                <select
                  className={control}
                  defaultValue=""
                  key={field}
                  onChange={(e) => {
                    const t = thresholds.find((r) => r.id === e.target.value)
                    if (t) {
                      setCrop(t.crop)
                      setPest(t.pest)
                      setMethod(t.method)
                      if (section === 'soglie') {
                        const form = e.currentTarget.form!
                        ;(form.elements.namedItem('value') as HTMLInputElement).value = String(t.value)
                        ;(form.elements.namedItem('source') as HTMLInputElement).value = t.source
                      }
                    }
                  }}
                >
                  <option value="">Seleziona</option>
                  {thresholds.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.crop} · {t.pest} · {t.value} {units[t.method]} · {t.date}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Coltura
              <input
                className={control}
                name="crop"
                value={crop}
                onChange={(e) => setCrop(e.target.value)}
                required
                maxLength={200}
              />
            </label>
            <label>
              Avversità
              <input
                className={control}
                name="pest"
                value={pest}
                onChange={(e) => setPest(e.target.value)}
                required
                maxLength={200}
              />
            </label>
            <label>
              Misura
              <select
                className={control}
                name="method"
                value={method}
                onChange={(e) => setMethod(e.target.value as typeof method)}
              >
                {Object.entries(methods).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {section === 'soglie' ? 'Valore soglia' : 'Valore rilevato'}
              <input
                className={control}
                name="value"
                type="number"
                min="0"
                max={method === 'visivo' ? 100 : undefined}
                step={method === 'visivo' ? 'any' : 1}
                required
              />
            </label>
            {section === 'soglie' ? (
              <>
                <label>
                  Fonte o riferimento
                  <input className={control} name="source" maxLength={200} required />
                </label>
                <label>
                  Stato
                  <select className={control} name="state">
                    <option value="active">Attiva</option>
                    <option value="inactive">Disattiva dalla data indicata</option>
                  </select>
                </label>
              </>
            ) : (
              method === 'trappola' && <TrapFields stock={stock} date={date} />
            )}
          </>
        )}
        <button className={primary}>
          {section === 'soglie'
            ? 'Salva soglia'
            : section === 'rilievi'
              ? 'Salva rilievo'
              : 'Salva ispezione'}
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </form>
  )
}
