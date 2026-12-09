'use client'

import { useCallback, useState, type FormEvent, type ReactNode } from 'react'
import { directoryRows } from '@/services/notebookDirectory'
import { activeInstallations, type MonitorRecord } from '@/services/notebookMonitoring'
import type { useNotebookMonitoring } from './useNotebookMonitoring'
import type { useNotebookMaterials } from './useNotebookMaterials'
import { control, primary } from './FarmProfileForm'
import { PlanList, planClient } from './PlanList'

export type MonitoringField = { id: string; name: string; zone?: string; hectares?: number }
type Props = {
  records: MonitorRecord[]
  save: ReturnType<typeof useNotebookMonitoring>['save']
  fields: MonitoringField[]
  year: number
  today: string
  parcel: string
}
export const displayDay = (s: string) => s.split('-').reverse().join('/')
const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim()

function DatedOperation({
  title,
  button,
  year,
  today,
  save,
  build,
  children,
  future = false,
  earliest,
}: Pick<Props, 'year' | 'today' | 'save'> & {
  title: string
  button: string
  future?: boolean
  earliest?: string
  build: (data: FormData, date: string) => MonitorRecord
  children?: (date: string) => ReactNode
}) {
  const [date, setDate] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    setBusy(true)
    try {
      await save(build(new FormData(form), date), earliest ? Number(date.slice(0, 4)) : year, today)
      form.reset()
      setDate('')
      setMessage('Registrazione salvata.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Salvataggio non riuscito.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
        <legend className="font-semibold">{title}</legend>
        <label>
          {future ? 'Valida dal' : 'Data operazione'}
          <input
            type="date"
            name="date"
            className={control}
            required
            min={earliest ?? year + '-01-01'}
            max={earliest ? today : future || today > year + '-12-31' ? year + '-12-31' : today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        {children?.(date)}
        <button className={primary}>{button}</button>
        {message && <p role="status">{message}</p>}
      </fieldset>
    </form>
  )
}

export function AreaForm(props: Props) {
  return (
    <DatedOperation
      {...props}
      title="Nuova area omogenea"
      button="Salva area omogenea"
      future
      build={(data, date) => ({
        kind: 'area',
        id: crypto.randomUUID(),
        date,
        parcel: '',
        name: text(data, 'name'),
        crop: text(data, 'crop'),
        pests: [
          ...new Set(
            text(data, 'pest')
              .split(/\r?\n/)
              .map((s) => s.trim())
              .filter(Boolean),
          ),
        ],
        parcels: data.getAll('fields').map(String),
      })}
    >
      {() => (
        <>
          <label>
            Nome area
            <input name="name" className={control} maxLength={200} required />
          </label>
          <label>
            Coltura comune
            <input name="crop" className={control} maxLength={200} required />
          </label>
          <label>
            Avversità monitorate (una per riga)
            <textarea name="pest" className={control} required />
          </label>
          <fieldset>
            <legend>Unità produttive dell’area</legend>
            {props.fields.map((f) => (
              <label key={f.id} className="block">
                <input name="fields" type="checkbox" value={f.id} defaultChecked={props.parcel === f.id} />{' '}
                {f.name}
              </label>
            ))}
            {!props.fields.length && <p>Registra un’unità produttiva nel Piano di coltivazione.</p>}
          </fieldset>
        </>
      )}
    </DatedOperation>
  )
}

export function TrapManagement(props: Props & { stock: ReturnType<typeof useNotebookMaterials> }) {
  const [action, setAction] = useState('Installazione')
  return (
    <section className="space-y-2">
      <label>
        Operazione sulla trappola
        <select className={control} value={action} onChange={(e) => setAction(e.target.value)}>
          {['Installazione', 'Sostituzione erogatore di feromone', 'Rimozione'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <DatedOperation
        key={action}
        {...props}
        title={action}
        button="Registra operazione trappola"
        build={(form, date) => {
          const id = crypto.randomUUID()
          if (action === 'Installazione')
            return {
              kind: 'posa',
              id,
              date,
              parcel: text(form, 'parcel'),
              code: text(form, 'code'),
              crop: text(form, 'crop'),
              pest: text(form, 'pest'),
              variety: text(form, 'variety'),
              cultivation: text(form, 'cultivation'),
              lotId: text(form, 'lot'),
              start: text(form, 'start') || undefined,
              end: text(form, 'end') || undefined,
            }
          const installationId = text(form, 'installation')
          const trap = props.records.find((r) => r.kind === 'posa' && r.id === installationId)
          if (!trap) throw Error('Seleziona la trappola installata.')
          return {
            kind: 'manutenzione',
            id,
            date,
            parcel: trap.parcel,
            installationId,
            action: action === 'Rimozione' ? 'Rimozione' : 'Sostituzione erogatore di feromone',
          }
        }}
      >
        {(date) =>
          action === 'Installazione' ? (
            <>
              <label>
                Unità produttiva
                <select required name="parcel" className={control} defaultValue={props.parcel}>
                  <option value="">Seleziona</option>
                  {props.fields
                    .filter((f) => !props.parcel || props.parcel === f.id)
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Codice trappola
                <input required name="code" maxLength={200} className={control} />
              </label>
              <label>
                Coltura
                <input required name="crop" maxLength={200} className={control} />
              </label>
              <label>
                Avversità
                <input required name="pest" maxLength={200} className={control} />
              </label>
              <label>
                Varietà
                <input name="variety" maxLength={200} className={control} />
              </label>
              <label>
                Tipo di coltivazione
                <input name="cultivation" maxLength={200} className={control} />
              </label>
              <label>
                Inizio coltivazione
                <input type="date" name="start" max={date || undefined} className={control} />
              </label>
              <label>
                Fine coltivazione
                <input type="date" name="end" min={date || undefined} className={control} />
              </label>
              <label>
                Lotto di magazzino
                <select name="lot" className={control}>
                  <option value="">Nessun collegamento</option>
                  {props.stock.lots
                    .filter((l) => l.category === 'trappole' && l.date <= date)
                    .map((l) => (
                      <option value={l.id} key={l.id}>
                        {l.code} · {l.product}
                      </option>
                    ))}
                </select>
              </label>
              {props.stock.error && <p role="alert">{props.stock.error}</p>}
            </>
          ) : (
            <label>
              Trappola installata
              <select key={date} name="installation" required className={control}>
                <option value="">Seleziona</option>
                {activeInstallations(props.records, date)
                  .filter((i) => !props.parcel || i.parcel === props.parcel)
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.code} · {props.fields.find((f) => f.id === i.parcel)?.name} · {i.crop}
                    </option>
                  ))}
              </select>
            </label>
          )
        }
      </DatedOperation>
    </section>
  )
}

export function ConfirmReading({
  record,
  ...props
}: Pick<Props, 'save' | 'year' | 'today'> & { record: MonitorRecord }) {
  return (
    <DatedOperation
      {...props}
      earliest={record.date}
      title="Conferma del rilievo"
      button="Conferma rilievo"
      build={(_, date) => ({
        kind: 'conferma',
        id: crypto.randomUUID(),
        date,
        parcel: record.parcel,
        readingId: record.id,
      })}
    />
  )
}

function ResourceChoices({ garden, kind }: { garden: string; kind: 'farm_operators' | 'farm_equipment' }) {
  const load = useCallback(() => directoryRows(planClient(), garden, kind), [garden, kind])
  return (
    <PlanList
      title={kind === 'farm_operators' ? 'Operatori' : 'Attrezzature'}
      load={load}
      empty="Nessuna voce in anagrafica."
    >
      {(rows) => (
        <>
          {rows.map((r) => (
            <label key={r.id} className="block">
              <input type="checkbox" name={kind} value={JSON.stringify({ id: r.id, name: r.name })} />{' '}
              {r.name}
            </label>
          ))}
        </>
      )}
    </PlanList>
  )
}
export function InspectionResources({ garden }: { garden: string }) {
  return (
    <>
      <ResourceChoices garden={garden} kind="farm_operators" />
      <ResourceChoices garden={garden} kind="farm_equipment" />
    </>
  )
}
