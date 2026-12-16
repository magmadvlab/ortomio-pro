'use client'

import Link from 'next/link'
import { RecordDocuments } from './DocumentLinks'
import { inspectionTarget } from '@/services/notebookDirectory'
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
import {
  AreaForm,
  TrapManagement,
  InspectionResources,
  displayDay,
  type MonitoringField,
} from './MonitoringOperations'
import { MonitoringTrapList } from './MonitoringTrapList'
import { activeInstallations, appliesToParcel } from '@/services/notebookMonitoring'
import { PlanList } from './PlanList'

type Field = MonitoringField
type Section = keyof typeof monitoringSections
type Props = { location: NotebookLocation; fields: Field[]; today: string; readOnly: boolean }
const units = { trappola: 'catture/trappola', visivo: '%' }
const day = (date: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(date)

export function NotebookMonitoring(props: Props) {
  const { location, fields, today, readOnly } = props
  const { garden, parcel, year, detail } = location
  const section: Section = Object.hasOwn(monitoringSections, detail) ? (detail as Section) : 'soglie'
  const { records, save, error, loading, retry } = useNotebookMonitoring(garden, readOnly)
  const stock = useNotebookMaterials(section === 'rilievi' ? garden : '')
  const [task, setTask] = useState<InterventionData | null>(null)
  const [view, setView] = useState<'elenco' | 'gestione' | 'area'>('elenco')
  const options = { records: records ?? [], fields, year, parcel, today, save }
  const fieldName = (id: string) =>
    id ? (fields.find((f) => f.id === id)?.name ?? 'Appezzamento non disponibile') : 'Intero orto'
  const campaign = (records ?? [])
    .filter((r) => r.kind !== 'motivazione')
    .filter((r) => r.date.startsWith(year + '-'))
  const list = campaign
    .filter((r) => r.kind === 'soglia' || r.kind === 'ispezione')
    .filter(
      (r) =>
        appliesToParcel(r, parcel, records ?? []) &&
        (section === 'soglie' ? r.kind === 'soglia' : r.kind === 'ispezione'),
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
      <p>Le registrazioni sono consultabili da ogni sessione del tuo account per l’orto selezionato.</p>
      {error ? (
        <p role="alert">{error} <button type="button" className="underline" onClick={retry}>Riprova</button></p>
      ) : loading ? (
        <p role="status">Caricamento…</p>
      ) : (
        <>
          <nav aria-label="Azioni della sezione" className="flex flex-wrap gap-2">
            <button className={view === 'elenco' ? primary : secondary} onClick={() => setView('elenco')}>
              Elenco
            </button>
            {!readOnly && section === 'soglie' && (
              <button className={view === 'area' ? primary : secondary} onClick={() => setView('area')}>
                Nuova area omogenea
              </button>
            )}
            {!readOnly && (
              <button
                className={view === 'gestione' ? primary : secondary}
                onClick={() => setView('gestione')}
              >
                {section === 'soglie'
                  ? 'Gestione soglie'
                  : section === 'rilievi'
                    ? 'Gestione trappole e rilievi visivi'
                    : 'Nuova operazione'}
              </button>
            )}
          </nav>
          <details>
            <summary className="cursor-pointer">Inserimento guidato</summary>
            <p>
              {section === 'soglie'
                ? 'Raggruppa le unità della stessa coltura e avversità in una nuova area. In Gestione soglie scegli l’area, la decorrenza e la misura comune.'
                : section === 'rilievi'
                  ? 'In Gestione trappole e rilievi visivi scegli la data di posa e il campo. Per le catture scegli la trappola installata alla data del controllo. Dallo stesso pannello puoi registrare la rimozione o la sostituzione dell’erogatore.'
                  : 'Apri Nuova operazione, scegli la data effettiva e le unità visitate. Seleziona operatori e attrezzature utilizzati, poi registra esito e osservazioni.'}
            </p>
          </details>
          {!readOnly && view === 'area' && section === 'soglie' && <AreaForm {...options} />}
          {!readOnly && view === 'gestione' && section === 'rilievi' && (
            <TrapManagement {...options} stock={stock} />
          )}
          {!readOnly && view === 'gestione' && (!parcel || fields.some((f) => f.id === parcel)) && (
            <MonitorForm
              key={section + (task?.id ?? '')}
              stock={stock}
              task={task}
              clearTask={() => setTask(null)}
              onInspectionSaved={() => {
                setTask(null)
                setView('elenco')
              }}
              section={section}
              location={location}
              fields={fields}
              today={today}
              campaign={campaign}
              records={records ?? []}
              save={save}
            />
          )}
          {view === 'elenco' &&
            (section === 'rilievi' ? (
              <MonitoringTrapList {...options} lots={stock.lots} readOnly={readOnly} />
            ) : (
              <>
                {section === 'soglie' && (
                  <section>
                    <h4 className="font-semibold">Aree omogenee · {year}</h4>
                    {!campaign.some(
                      (r) => r.kind === 'area' && appliesToParcel(r, parcel, records ?? []),
                    ) && <p>Nessuna area omogenea per la selezione.</p>}
                    {campaign.map(
                      (r) =>
                        r.kind === 'area' &&
                        appliesToParcel(r, parcel, records ?? []) && (
                          <p key={r.id}>
                            {r.name} · Dal {displayDay(r.date)} · {r.crop} · {r.pests.join(', ')} ·{' '}
                            {r.parcels.map(fieldName).join(', ')}
                          </p>
                        ),
                    )}
                  </section>
                )}
                <h4 className="font-semibold">
                  {section === 'soglie' ? 'Versioni delle soglie' : 'Verbali di ispezione'} · {year}
                </h4>
                {!list.length && <p>Nessuna registrazione per la selezione.</p>}
                <ul className="divide-y">
                  {list.map((r) => {
                    const area = r.kind === 'soglia' && r.areaId ? byId.get(r.areaId) : undefined
                    const reading = r.kind === 'ispezione' ? byId.get(r.readingId) : undefined
                    return (
                      <li key={r.id} className="py-2">
                        <time dateTime={r.date}>{displayDay(r.date)}</time> ·{' '}
                        {area?.kind === 'area'
                          ? area.name
                          : r.kind === 'ispezione' && r.parcels?.length
                            ? r.parcels.map(fieldName).join(', ')
                            : fieldName(r.parcel)}{' '}
                        ·{' '}
                        {r.kind === 'soglia' ? (
                          <>
                            {r.crop} · {r.pest} · {r.value} {units[r.method]} ·{' '}
                            {r.active ? 'Attiva' : 'Disattivata'} · {r.source}
                          </>
                        ) : (
                          <>
                            {r.finding} · {r.notes}
                            {r.operators?.length ? (
                              <p>Operatori · {r.operators.map((v) => v.name).join(', ')}</p>
                            ) : null}
                            {r.equipment?.length ? (
                              <p>Attrezzature · {r.equipment.map((v) => v.name).join(', ')}</p>
                            ) : null}
                            <div id={'inspection-'+r.id}><RecordDocuments garden={garden} year={year} target={inspectionTarget(r)} readOnly={readOnly}/></div>
                            {r.scouting && <p>Scouting: {r.scouting.title}</p>}
                            {reading?.kind === 'rilievo' && (
                              <p>
                                Rilievo del {displayDay(reading.date)} · {reading.crop} · {reading.pest} ·{' '}
                                {reading.value} {units[reading.method]}
                              </p>
                            )}
                          </>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </>
            ))}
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
                      <button
                        className={secondary}
                        onClick={() => {
                          setTask(r)
                          setView('gestione')
                        }}
                      >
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
  onInspectionSaved: () => void
  clearTask: () => void
  records: MonitorRecord[]
  campaign: MonitorRecord[]
  save: ReturnType<typeof useNotebookMonitoring>['save']
}
function MonitorForm({
  section,
  location,
  fields,
  today,
  campaign,
  records,
  save,
  stock,
  task,
  clearTask,
  onInspectionSaved,
}: FormProps) {
  const { year, parcel } = location
  const taskField = task?.zoneId ? fields.find((f) => f.zone === task.zoneId)?.id : undefined
  const [field, setField] = useState(parcel || taskField || '')
  const [date, setDate] = useState('')
  const [areaId, setAreaId] = useState('')
  const selectedArea = campaign.find((r) => r.kind === 'area' && r.id === areaId)
  const [installationId, setInstallationId] = useState('')
  const [extraFields, setExtraFields] = useState<string[]>([])
  const installed = activeInstallations(records, date).filter((i) => i.parcel === field)
  const selectedTrap = installed.find((i) => i.id === installationId)
  const [method, setMethod] = useState<keyof typeof methods>('trappola')
  const [crop, setCrop] = useState('')
  const [pest, setPest] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const thresholds = campaign.filter(
    (r): r is Threshold =>
      r.kind === 'soglia' &&
      r.date <= date &&
      (r.areaId ? !!field && appliesToParcel(r, field, records) : !r.parcel || r.parcel === field),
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
          parcels: [...new Set([field, ...extraFields].filter(Boolean))],
          operators: data.getAll('farm_operators').map((v) => JSON.parse(String(v))),
          equipment: data.getAll('farm_equipment').map((v) => JSON.parse(String(v))),
          finding: get('finding') as (typeof findings)[number],
          notes: get('notes'),
          readingId: get('reading'),
          scouting: task ? { id: task.id, title: task.title } : null,
        }
      } else {
        const measure = {
          ...base,
          method,
          crop: selectedTrap?.crop ?? crop,
          pest: selectedTrap?.pest ?? pest,
          value: get('value') === '' ? NaN : Number(get('value')),
        }
        row =
          section === 'soglie'
            ? {
                ...measure,
                kind: 'soglia',
                parcel: areaId ? '' : field,
                areaId: areaId || undefined,
                active: get('state') === 'active',
                source: get('source'),
              }
            : {
                ...measure,
                kind: 'rilievo',
                trap: selectedTrap?.code ?? get('trap'),
                lotId: selectedTrap?.lotId ?? get('lot'),
                installationId: selectedTrap?.id,
                variety: get('variety'),
                cultivation: get('cultivation'),
                start: get('start') || undefined,
                end: get('end') || undefined,
                pending: data.has('pending'),
                thresholdId: '',
              }
      }
      await save(row, year, today)
      form.reset()
      setDate('')
      setInstallationId('')
      setAreaId('')
      setExtraFields([])
      if (section === 'ispezioni') onInspectionSaved()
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
            Scouting collegato · {task.title} · Programmato per il{' '}
            {day(task.scheduledDate).split('-').reverse().join('/')}{' '}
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
            onChange={(e) => {
              setDate(e.target.value)
              setInstallationId('')
              setAreaId('')
            }}
            required
          />
        </label>
        <label>
          Unità produttiva
          <select
            className={control}
            disabled={!!taskField}
            value={field}
            onChange={(e) => {
              setField(e.target.value)
              setInstallationId('')
              setAreaId('')
              setExtraFields([])
            }}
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
        {section === 'soglie' && (
          <label>
            Area omogenea
            <select
              className={control}
              value={areaId}
              onChange={(e) => {
                setAreaId(e.target.value)
                const area = campaign.find((r) => r.kind === 'area' && r.id === e.target.value)
                if (area?.kind === 'area') {
                  setCrop(area.crop)
                  setPest(area.pests[0])
                }
              }}
            >
              <option value="">Usa l’unità selezionata o l’intero orto</option>
              {campaign.map(
                (a) =>
                  a.kind === 'area' &&
                  a.date <= date &&
                  (!field || a.parcels.includes(field)) && (
                    <option key={a.id} value={a.id}>
                      {a.name} · {a.crop} · {a.pests.join(', ')}
                    </option>
                  ),
              )}
            </select>
          </label>
        )}
        {section === 'rilievi' && method === 'trappola' && (
          <label>
            Trappola installata
            <select
              className={control}
              value={installationId}
              onChange={(e) => setInstallationId(e.target.value)}
            >
              <option value="">Codice indicato manualmente</option>
              {installed.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.code} · {i.crop} · {i.pest}
                </option>
              ))}
            </select>
          </label>
        )}
        {section === 'ispezioni' ? (
          <>
            {field && (
              <fieldset>
                <legend>Altre unità visitate</legend>
                {fields
                  .filter((f) => f.id !== field)
                  .map((f) => (
                    <label key={f.id} className="block">
                      <input
                        type="checkbox"
                        checked={extraFields.includes(f.id)}
                        onChange={(e) =>
                          setExtraFields(
                            e.target.checked
                              ? [...extraFields, f.id]
                              : extraFields.filter((id) => id !== f.id),
                          )
                        }
                      />{' '}
                      {f.name}
                    </label>
                  ))}
              </fieldset>
            )}
            <InspectionResources garden={location.garden} />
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
              <select key={field + date + extraFields.join(',')} name="reading" className={control}>
                <option value="">Nessun collegamento</option>
                {campaign
                  .filter(
                    (r) =>
                      r.kind === 'rilievo' &&
                      (r.parcel === field || extraFields.includes(r.parcel)) &&
                      r.date <= date,
                  )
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
            {!!thresholds.length && !areaId && !selectedTrap && (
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
                      if (section === 'soglie') setAreaId(t.areaId ?? '')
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
                readOnly={!!areaId || !!selectedTrap}
                value={selectedTrap?.crop ?? crop}
                onChange={(e) => setCrop(e.target.value)}
                required
                maxLength={200}
              />
            </label>
            <label>
              Avversità
              {selectedArea?.kind === 'area' ? (
                <select
                  name="pest"
                  className={control}
                  value={pest}
                  onChange={(e) => setPest(e.target.value)}
                >
                  {selectedArea.pests.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              ) : (
                <input
                  className={control}
                  name="pest"
                  readOnly={!!areaId || !!selectedTrap}
                  value={selectedTrap?.pest ?? pest}
                  onChange={(e) => setPest(e.target.value)}
                  required
                  maxLength={200}
                />
              )}
            </label>
            <label>
              Misura
              <select
                className={control}
                name="method"
                value={method}
                onChange={(e) => {
                  setMethod(e.target.value as typeof method)
                  setInstallationId('')
                }}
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
              method === 'trappola' && !selectedTrap && <TrapFields stock={stock} date={date} />
            )}
          </>
        )}
        {section === 'rilievi' && (
          <>
            {!selectedTrap && (
              <>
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
                  <input name="start" type="date" max={date || undefined} className={control} />
                </label>
                <label>
                  Fine coltivazione
                  <input name="end" type="date" min={date || undefined} className={control} />
                </label>
              </>
            )}
            <label>
              <input type="checkbox" name="pending" /> Da confermare
            </label>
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
