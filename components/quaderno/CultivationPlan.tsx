'use client'

import { HomogeneousPlanAreas } from './HomogeneousPlanAreas'
import { NotebookCadastre } from './NotebookCadastre'
import { CycleReferences } from './CycleReferences'
import { useAuth } from '@/packages/core/hooks/useAuth'
import { verifyCycleCoverage } from '@/services/productionCycleStorage'
import { ProductionUnitCycles } from './ProductionUnitCycles'
import Link from 'next/link'
import { useState } from 'react'
import { PlanList, planClient } from './PlanList'
import { type NotebookEntry } from '@/services/campaignNotebookService'
import { entryKey, notebookHref } from '@/services/workspaceNavigation'
import {
  inUnit,
  planPages,
  planSection,
  planSections,
  productionUnit,
  selectedUnit,
  type PlanContext,
} from '@/services/cultivationPlan'
import { cropRotationService } from '@/services/cropRotationService'
import { control, primary, secondary } from './FarmProfileForm'
import { PlanIrrigationSchedule } from './PlanIrrigationSchedule'
import { PlanRain, PlanPhotos } from './PlanObservations'

type Props = PlanContext & { period?:import('@/services/notebookCampaign').CampaignPeriod; entries: NotebookEntry[]; cycleEntries?: NotebookEntry[]; readOnly: boolean; farmHref: string }
export function CultivationPlan(props: Props) {
  const { location, data, entries, readOnly, farmHref } = props
  const { garden, year, parcel, detail } = location
  const section = planSection(detail.split(':')[0])
  const actual = entries.filter((e) =>
    section === 'fertilizzazione' ? e.kind === 'Concimazione' : e.kind === 'Irrigazione',
  )
  const returnQuery = new URLSearchParams({ garden, returnTo: notebookHref(location) })
  const [revision, setRevision] = useState(0)
  const refresh = () => setRevision((n) => n + 1)
  return (
    <section className="space-y-5">
      <h2 className="text-xl font-semibold">Piano di coltivazione</h2>
      <nav aria-label="Voci del piano di coltivazione" className="flex flex-wrap gap-2">
        {Object.entries(planSections).map(([key, title]) => (
          <Link
            key={key}
            href={notebookHref({ ...location, detail: key })}
            aria-current={section === key ? 'page' : undefined}
            className={section === key ? primary : secondary}
          >
            {title}
          </Link>
        ))}
      </nav>
      {!section && (
        <section aria-labelledby="plan-register-heading" className="space-y-3 rounded-xl border p-4">
          <h3 id="plan-register-heading" className="font-semibold">Dati per il registro dei trattamenti</h3>
          <ul className="flex flex-wrap gap-2">
            <li><Link className={secondary} href={notebookHref({...location,tab:'Anagrafiche e documenti',detail:'farm_profiles'})}>Dati anagrafici</Link></li>
            <li><Link className={secondary} href={notebookHref({...location,detail:'unita'})}>Unità produttive</Link></li>
            <li><Link className={secondary} href={notebookHref({...location,tab:'Trattamenti',detail:''})}>Trattamenti fitosanitari effettuati</Link></li>
          </ul>
        </section>
      )}
      {section && (
        <div className="space-y-5 text-sm" key={revision}>
          <h3 className="text-lg font-semibold">{planSections[section]}</h3>
          {section === 'unita' && <ProductionUnitCycles {...props} entries={props.cycleEntries??entries}/> }
          {section === 'catasto' && <NotebookCadastre {...props}/>}
          {section === 'successioni' && (
            <>
              <CycleReferences location={location} cadastralParcels={data.farm_parcels??[]} readOnly={readOnly}/>
              <PlanList
                title="Cicli colturali"
                load={async () => {
                  const cycles = await cropRotationService.getHistory(garden)
                  return cycles
                    .filter(
                      (c) =>
                        c.plantedDate.slice(0, 10) <= year + '-12-31' &&
                        (!c.harvestDate || c.harvestDate.slice(0, 10) >= year + '-01-01') &&
                        inUnit(props, c.fieldRowId, c.zoneId),
                    )
                    .sort((a, b) => a.plantedDate.localeCompare(b.plantedDate))
                }}
              >
                {(rows) => (
                  <ul>
                    {rows.map((c) => (
                      <li key={c.id}>
                        {c.plantName} · {c.plantedDate.slice(0, 10)} –{' '}
                        {c.harvestDate?.slice(0, 10) || 'fine non registrata'} ·{' '}
                        {productionUnit(data, c.fieldRowId, c.zoneId)?.name || 'Campo non associato'}
                      </li>
                    ))}
                  </ul>
                )}
              </PlanList>
              <PlannedTasks ctx={props} irrigation={false} readOnly={readOnly} refresh={refresh} />
            </>
          )}
          {section === 'fertilizzazione' && (
            <>
              <PlanList
                title="Programmazioni di fertilizzazione"
                renderEmpty
                load={async () => {
                  const programs = await planPages((offset) =>
                    planClient()
                      .from('nutrition_schedules')
                      .select('id,name,is_active,start_date,end_date,field_row_id,zone_id,treatments')
                      .eq('garden_id', garden)
                      .or('start_date.is.null,start_date.lte.' + year + '-12-31')
                      .or('end_date.is.null,end_date.gte.' + year + '-01-01')
                      .order('name')
                      .order('id')
                      .range(offset, offset + 99),
                  )
                  return programs
                    .flatMap((r) => {
                      const applications = Array.isArray(r.treatments)
                        ? r.treatments.filter((t) => t?.treatmentType === 'fertilization')
                        : []
                      return applications.length ? [{ ...r, applications }] : []
                    })
                }}
              >
                {(rows) => <>
                  <HomogeneousPlanAreas location={location} plans={rows} readOnly={readOnly}/>
                  <ul>
                    {rows.filter(r=>inUnit(props,r.field_row_id,r.zone_id)).map((r) => (
                      <li key={r.id}>
                        {r.name} · {r.is_active ? 'Attiva' : 'Sospesa'} ·{' '}
                        {r.applications.map((t) => [t.productName, t.dosage, t.dosageUnit].join(' ')).join(', ')}
                      </li>
                    ))}
                  </ul>
                </>}
              </PlanList>
              <PlanList
                title="Apporti programmati"
                load={async () => {
                  const rows = await planPages((offset) =>
                    planClient()
                      .from('nutrition_treatments')
                      .select('id,field_row_id,zone_id,scheduled_date,product_name,dosage,dosage_unit,status')
                      .eq('garden_id', garden)
                      .eq('product_type', 'fertilizer')
                      .gte('scheduled_date', year + '-01-01')
                      .lte('scheduled_date', year + '-12-31')
                      .order('scheduled_date')
                      .order('id')
                      .range(offset, offset + 99),
                  )
                  return rows.filter((r) => inUnit(props, r.field_row_id, r.zone_id))
                }}
              >
                {(rows) => (
                  <ul>
                    {rows.map((r) => (
                      <li key={r.id}>
                        {r.scheduled_date} · {r.product_name} · {r.dosage} {r.dosage_unit} ·{' '}
                        {planStatus[r.status] ?? r.status} ·{' '}
                        {productionUnit(data, r.field_row_id, r.zone_id)?.name || 'Campo non associato'}
                      </li>
                    ))}
                  </ul>
                )}
              </PlanList>
              {!readOnly && (
                <Link className={secondary} href={'/app/nutrition?tab=treatments&' + returnQuery}>
                  Apri il planner di fertilizzazione
                </Link>
              )}
            </>
          )}
          {section === 'irrigazione' && (
            <>
                <PlanList
                  title="Programmi delle zone irrigue"
                  renderEmpty
                  load={() =>
                    planPages((offset) =>
                      planClient()
                        .from('irrigation_schedules')
                        .select(
                          'id,name,start_date,end_date,duration_minutes,is_active,zone:irrigation_zones!inner(name,garden_id)',
                        )
                        .eq('zone.garden_id', garden)
                        .lte('start_date', year + '-12-31')
                        .or('end_date.is.null,end_date.gte.' + year + '-01-01')
                        .order('start_date')
                        .order('id')
                        .range(offset, offset + 99)
                        .returns<
                          {
                            id: string
                            name: string
                            start_date: string
                            end_date: string | null
                            duration_minutes: number
                            is_active: boolean
                            zone: { name: string }
                          }[]
                        >(),
                    )
                  }
                >
                  {(rows) => <>
                    <HomogeneousPlanAreas kind="irrigation" location={location} readOnly={readOnly}
                      plans={rows.map(row=>({id:row.id,name:[row.name,row.zone?.name].filter(Boolean).join(' · ')}))}/>
                    {!parcel ? <ul>
                      {rows.map((r) => (
                        <li key={r.id}>
                          {r.name} · {r.zone?.name} · {r.start_date} – {r.end_date || 'senza scadenza'} ·{' '}
                          {r.duration_minutes} min · {r.is_active ? 'Attivo' : 'Sospeso'}
                        </li>
                      ))}
                    </ul> : <Link className="underline" href={notebookHref({...location,parcel:''})}>
                      Vedi i programmi di tutte le zone irrigue dell’orto
                    </Link>}
                  </>}
                </PlanList>
              {!readOnly && !parcel && <PlanIrrigationSchedule garden={garden} year={year} refresh={refresh} />}
              <PlannedTasks ctx={props} irrigation readOnly={readOnly} refresh={refresh} />
              {!readOnly && (
                <Link className={secondary} href={'/app/irrigation?' + returnQuery}>
                  Gestisci le zone irrigue
                </Link>
              )}
            </>
          )}
          {(section === 'fertilizzazione' || section === 'irrigazione') && (
            <section>
              <h4 className="font-semibold">
                {section === 'fertilizzazione' ? 'Concimazioni registrate' : 'Irrigazioni registrate'}
              </h4>
              {!actual.length && <p>Nessun intervento registrato nella selezione.</p>}
              <ul>
                {actual.map((e) => (
                  <li key={entryKey(e)}>
                    <Link
                      className="underline"
                      href={notebookHref({ ...location, tab: 'Operazioni', detail: entryKey(e) })}
                    >
                      {e.date} · {e.title} {e.parcel}{' '}
                      {e.kind === 'Concimazione' && [e.details.dosage, e.details.dosage_unit].join(' ')}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {section === 'piogge' && <PlanRain ctx={props} readOnly={readOnly} refresh={refresh} />}
          {section === 'fotografie' && <PlanPhotos period={props.period} ctx={props} readOnly={readOnly} />}
        </div>
      )}
    </section>
  )
}

const planStatus: Record<string, string> = {
  planned: 'Programmato',
  in_progress: 'In corso',
  completed: 'Completato',
  cancelled: 'Annullato',
  postponed: 'Rinviato',
}

function PlannedTasks({
  ctx,
  irrigation,
  readOnly,
  refresh,
}: {
  ctx: PlanContext
  irrigation: boolean
  readOnly: boolean
  refresh: () => void
}) {
  const { garden, year, parcel } = ctx.location
  const {user}=useAuth()
  const unit = selectedUnit(ctx)
  const mapped = !parcel || !!(unit?.field_row_id || unit?.zone_id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <>
      <PlanList
        title={irrigation ? 'Interventi irrigui pianificati' : 'Semine e trapianti pianificati'}
        load={async () => {
          const rows = await planPages((offset) =>
            planClient()
              .from('garden_tasks')
              .select('id,date,plant_name,field_row_id,zone_id,task_type,notes')
              .eq('garden_id', garden)
              .eq('completed', false)
              .in('task_type', irrigation ? ['Irrigation'] : ['Sowing', 'Transplant'])
              .or('operational_status.is.null,operational_status.neq.cancelled')
              .gte('date', year + '-01-01')
              .lte('date', year + '-12-31')
              .order('date')
              .order('id')
              .range(offset, offset + 99),
          )
          return rows.filter((r) => inUnit(ctx, r.field_row_id, r.zone_id))
        }}
      >
        {(rows) => (
          <ul>
            {rows.map((r) => (
              <li key={r.id}>
                {r.date} ·{' '}
                {r.task_type === 'Sowing' ? 'Semina' : r.task_type === 'Transplant' ? 'Trapianto' : 'Irrigazione'}{' '}
                · {r.plant_name} ·{' '}
                {productionUnit(ctx.data, r.field_row_id, r.zone_id)?.name || 'Campo non associato'} {r.notes}
              </li>
            ))}
          </ul>
        )}
      </PlanList>
      {!readOnly &&
        (mapped ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (busy) return
              const form = new FormData(e.currentTarget)
              const target = ctx.data.farm_parcels?.find((p) => p.id === form.get('unit'))
              setError('')
              setBusy(true)
              try {
                if(typeof target?.id==='string')await verifyCycleCoverage(user?.id,garden,[target.id],String(form.get('date')??''))
                const { error } = await planClient()
                  .from('garden_tasks')
                  .insert({
                    garden_id: garden,
                    task_type: irrigation ? 'Irrigation' : form.get('kind'),
                    plant_name: String(form.get('crop')).trim(),
                    date: form.get('date'),
                    notes: String(form.get('notes') ?? '').trim(),
                    completed: false,
                    field_row_id: target?.field_row_id || null,
                    zone_id: target?.zone_id || null,
                  })
                if (error) throw error
                refresh()
              } catch (cause) {
                setError(cause instanceof Error?cause.message:'Salvataggio non confermato. Aggiorna il Piano per verificare.')
              } finally {
                setBusy(false)
              }
            }}
          >
            <fieldset disabled={busy} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
              <legend className="font-semibold">
                {irrigation ? 'Pianifica irrigazione' : 'Pianifica coltura'}
              </legend>
              <label>
                Unità produttiva
                <select name="unit" className={control} defaultValue={parcel}>
                  {!parcel && <option value="">Intero orto</option>}
                  {ctx.data.farm_parcels
                    ?.filter((p) => (!parcel || p.id === parcel) && (p.field_row_id || p.zone_id))
                    .map((p) => (
                      <option key={String(p.id)} value={String(p.id)}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </label>
              {!irrigation && (
                <label>
                  Operazione
                  <select name="kind" className={control}>
                    <option value="Sowing">Semina</option>
                    <option value="Transplant">Trapianto</option>
                  </select>
                </label>
              )}
              <label>
                Coltura
                <input name="crop" className={control} required pattern=".*\S.*" maxLength={150} />
              </label>
              <label>
                Data prevista
                <input
                  type="date"
                  name="date"
                  className={control}
                  required
                  min={year + '-01-01'}
                  max={year + '-12-31'}
                />
              </label>
              <label>
                Note
                <input name="notes" className={control} maxLength={500} />
              </label>
              <button className={primary}>Salva nel piano</button>
            </fieldset>
          </form>
        ) : (
          <p>
            Collega l’unità produttiva a un filare o a una zona nella gestione appezzamenti per pianificare i
            lavori del campo.
          </p>
        ))}
      {error && <p role="alert">{error}</p>}
    </>
  )
}
