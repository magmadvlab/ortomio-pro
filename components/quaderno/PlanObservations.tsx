'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useState } from 'react'
import { latestRainForecasts, inUnit, planPages, selectedUnit, type PlanContext } from '@/services/cultivationPlan'
import { notebookHref } from '@/services/workspaceNavigation'
import { saveSensorReading } from '@/services/sensorDataService'
import { control, primary, secondary } from './FarmProfileForm'
import { planClient, PlanList } from './PlanList'
import {campaignPeriod,type CampaignPeriod} from '@/services/notebookCampaign'
import PhotoSelection, {type FieldPhoto} from './PhotoSelection'

type Props = { ctx: PlanContext; readOnly: boolean }
export function PlanRain({ ctx, readOnly, refresh }: Props & { refresh: () => void }) {
  const { garden, year, parcel } = ctx.location
  const unit = selectedUnit(ctx)
  const zone = String(
    unit?.zone_id || ctx.data.field_rows?.find((r) => r.id === unit?.field_row_id)?.zone_id || '',
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <>
      <PlanList
        title="Meteo giornaliero dell’orto"
        load={() =>
          planPages((offset) =>
            planClient()
              .from('daily_weather_log')
              .select('id,log_date,precipitation_mm,data_source,fallback:raw_data->>fallback')
              .eq('garden_id', garden)
              .not('precipitation_mm', 'is', null)
              .gte('log_date', year + '-01-01')
              .lte('log_date', year + '-12-31')
              .order('log_date', { ascending: false })
              .order('id')
              .range(offset, offset + 99),
          )
        }
      >
        {(rows) => (
          <ul>
            {rows.map((r) => (
              <li key={r.id}>
                {r.log_date} · {r.precipitation_mm} mm ·{' '}
                {r.fallback === 'true'
                  ? 'Stima simulata'
                  : r.data_source === 'station'
                    ? 'Stazione meteo'
                    : r.data_source === 'manual'
                      ? 'Inserimento manuale'
                      : r.data_source === 'api'
                        ? 'Servizio meteo (dato modellato)'
                        : 'Fonte non indicata'}
              </li>
            ))}
          </ul>
        )}
      </PlanList>
      <PlanList
        title="Previsioni di pioggia archiviate per l’orto"
        load={async () => {
          const rows = await planPages((offset) =>
            planClient()
              .from('daily_weather_log')
              .select('log_date,snapshots:raw_data->forecastSnapshots')
              .eq('garden_id', garden)
              .gte('log_date', year - 1 + '-12-25')
              .lte('log_date', year + '-12-31')
              .order('log_date')
              .order('id')
              .range(offset, offset + 99),
          )
          return latestRainForecasts(rows, year)
        }}
      >
        {(rows) => (
          <ul>
            {rows.map((r) => (
              <li key={r.forecastDate}>
                {r.forecastDate} · {r.precipitationMm} mm ·{' '}
                {r.source === 'synthetic_fallback' ? 'Previsione simulata' : 'Previsione meteo'} del{' '}
                {r.generatedFromDate}
              </li>
            ))}
          </ul>
        )}
      </PlanList>
      {!parcel || zone ? (
        <>
          <PlanList
            title={zone ? 'Pluviometro della zona' : 'Letture dei pluviometri dell’orto'}
            load={() =>
              planPages((offset) => {
                let q = planClient()
                  .from('sensor_readings')
                  .select('id,reading_date,value,unit,provider,is_simulated')
                  .eq('garden_id', garden)
                  .eq('sensor_type', 'rain_gauge_local')
                  .gte('reading_date', year + '-01-01T00:00:00+01:00')
                  .lt('reading_date', year + 1 + '-01-01T00:00:00+01:00')
                if (zone) q = q.eq('zone_id', zone)
                return q
                  .order('reading_date', { ascending: false })
                  .order('id')
                  .range(offset, offset + 99)
              })
            }
          >
            {(rows) => (
              <ul>
                {rows.map((r) => (
                  <li key={r.id}>
                    {r.provider === 'quaderno_manuale'
                      ? new Date(r.reading_date).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' })
                      : new Date(r.reading_date).toLocaleString('it-IT', { timeZone: 'Europe/Rome' })}{' '}
                    · {r.value} {r.unit} ·{' '}
                    {r.is_simulated
                      ? 'Simulazione'
                      : r.provider === 'quaderno_manuale'
                        ? 'Lettura manuale'
                        : 'Pluviometro locale'}
                  </li>
                ))}
              </ul>
            )}
          </PlanList>
          {!readOnly && (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                if (busy) return
                const data = new FormData(e.currentTarget)
                setError('')
                setBusy(true)
                try {
                  const day = String(data.get('date'))
                  // Una lettura giornaliera è riferita al giorno italiano, anche su dispositivi in altri fusi.
                  const readingDate = day + 'T12:00:00Z'
                  await saveSensorReading({
                    garden_id: garden,
                    zone_id: zone || undefined,
                    sensor_type: 'rain_gauge_local',
                    value: Number(data.get('mm')),
                    unit: 'mm',
                    reading_date: readingDate,
                    provider: 'quaderno_manuale',
                    is_simulated: false,
                  })
                  refresh()
                } catch {
                  setError('Salvataggio della lettura non confermato. Aggiorna il Piano per verificare.')
                } finally {
                  setBusy(false)
                }
              }}
            >
              <fieldset disabled={busy} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
                <legend className="font-semibold">
                  Registra pioggia misurata {zone ? 'nella zona' : 'nell’orto'}
                </legend>
                <label>
                  Giorno della misura
                  <input
                    className={control}
                    name="date"
                    type="date"
                    min={year + '-01-01'}
                    max={
                      [
                        year + '-12-31',
                        new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date()),
                      ].sort()[0]
                    }
                    required
                  />
                </label>
                <label>
                  Pioggia (mm)
                  <input name="mm" className={control} type="number" step="0.01" min="0" max="1000" required />
                </label>
                <button className={primary}>Salva misura</button>
              </fieldset>
            </form>
          )}
        </>
      ) : (
        <p>Questa unità non ha una zona collegata per le misure del pluviometro.</p>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  )
}

function PlantPicture({ id, garden, label }: { id: string; garden: string; label: string }) {
  const [url, setUrl] = useState('')
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <div>
      <button
        className="underline"
        disabled={busy}
        aria-expanded={!!url}
        onClick={async () => {
          if (url) {
            setUrl('')
            return
          }
          setBusy(true)
          setError(false)
          try {
            const { data, error } = await planClient()
              .from('plant_photos')
              .select('url')
              .eq('garden_id', garden)
              .eq('id', id)
              .single()
            if (error || !data?.url) throw new Error()
            setUrl(data.url)
          } catch {
            setError(true)
          } finally {
            setBusy(false)
          }
        }}
      >
        {label}
      </button>
      {url && (
        <Image
          src={url}
          alt={label}
          unoptimized
          width={640}
          height={480}
          className="my-2 h-auto max-h-80 w-auto max-w-full rounded-lg object-contain"
        />
      )}
      {error && <p role="alert">Fotografia non disponibile.</p>}
    </div>
  )
}

function FieldPicture({ url, title }: { url: string; title: string }) {
  const [open, setOpen] = useState(false)
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer font-medium">{title}</summary>
      {open && (
        <>
          <Image
            src={url}
            alt={title}
            unoptimized
            width={640}
            height={480}
            className="my-2 h-auto max-h-80 w-auto max-w-full rounded-lg object-contain"
          />
          <a className="underline" href={url}>
            Scarica originale
          </a>
        </>
      )}
    </details>
  )
}

export function PlanPhotos({ ctx, readOnly,period=campaignPeriod(ctx.location.year) }: Props & {period?:CampaignPeriod}) {
  const { garden, year, parcel } = ctx.location
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [recover, setRecover] = useState('')
  const endpoint = '/api/quaderno/documents?' + new URLSearchParams({ garden })
  const dossier = (id: string) =>
    notebookHref({ ...ctx.location, tab: 'Anagrafiche e documenti', detail: 'documents:' + id })
  return (
    <>
      <div key={revision} className="space-y-4">
        <PlanList
          title="Fotografie di campo e prove Agrifoto"
          load={() =>
            planPages((offset) => {
              let q = planClient()
                .from('notebook_documents')
                .select(
                  parcel
                    ? 'id,title,category,reference,created_at,photo_bytes,photo_report,sha256,notebook_document_links!inner(target_id,target_table)'
                    : 'id,title,category,reference,created_at,photo_bytes,photo_report,sha256',
                )
                .eq('garden_id', garden)
                .eq('campaign', year)
                .in('category', ['Fotografia di campo', 'Prova Agrifoto'])
              if (parcel)
                q = q
                  .eq('notebook_document_links.target_table', 'farm_parcels')
                  .eq('notebook_document_links.target_id', parcel)
              return q
                .order('created_at', { ascending: false })
                .order('id')
                .range(offset, offset + 99)
                .returns<
                  FieldPhoto[]
                >()
            })
          }
        >
          {(rows) => (
            <ul>
              {rows.map((r) => (
                <li key={r.id} className="py-2">
                  {r===rows[0] && <PhotoSelection key={endpoint} rows={rows} endpoint={endpoint}/>}
                  {r.category === 'Fotografia di campo' ? (
                    <FieldPicture url={endpoint + '&id=' + r.id} title={r.title} />
                  ) : (
                    <a className="underline" href={endpoint + '&id=' + r.id}>
                      {r.title}
                    </a>
                  )}
                  {' · '}
                  {r.reference || new Date(r.created_at).toLocaleDateString('it-IT')}
                  {' · '}
                  <Link className="underline" href={dossier(r.id)}>
                    Schede collegate
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </PlanList>
        <PlanList
          title="Fotografie delle piante"
          load={async () => {
            const rows = await planPages((offset) =>
              planClient()
                .from('plant_photos')
                .select('id,captured_at,field_row_id,plant_code')
                .eq('garden_id', garden)
                .gte('captured_at', period.from+'T00:00:00'+(period.from.slice(5,7)==='05'?'+02:00':'+01:00'))
                .lt('captured_at', new Date(Date.parse(period.to+'T00:00:00'+(period.to.slice(5,7)==='05'?'+02:00':'+01:00'))+86400000).toISOString())
                .order('captured_at', { ascending: false })
                .order('id')
                .range(offset, offset + 99),
            )
            return rows.filter((r) => inUnit(ctx, r.field_row_id))
          }}
        >
          {(rows) => (
            <ul>
              {rows.map((r) => (
                <li key={r.id}>
                  <PlantPicture
                    garden={garden}
                    id={r.id}
                    label={
                      new Date(r.captured_at).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' }) +
                      ' · ' +
                      (r.plant_code || 'Apri fotografia')
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </PlanList>
      </div>
      {!readOnly && (!parcel || selectedUnit(ctx)) && (
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            const form = e.currentTarget
            const body = new FormData(form)
            const target = String(body.get('unit') || '')
            body.delete('unit')
            body.set('campaign', String(year))
            body.set('category', 'Fotografia di campo')
            for (const field of ['reason', 'supersedes', 'valid_until']) body.set(field, '')
            setMessage('')
            setRecover('')
            setBusy(true)
            let saved = ''
            try {
              const response = await fetch('/api/quaderno/photos?garden='+encodeURIComponent(garden), { method: 'POST', body })
              if (!response.ok) throw new Error()
              saved = (await response.json()).id
              if (!saved) throw new Error()
              if (target) {
                const { error } = await planClient()
                  .from('notebook_document_links')
                  .upsert({
                    document_id: saved,
                    garden_id: garden,
                    target_table: 'farm_parcels',
                    target_id: target,
                    event_kind: '',
                    label: String(ctx.data.farm_parcels?.find((p) => p.id === target)?.name || 'Unità produttiva'),
                  },{onConflict:'document_id,target_table,target_id,event_kind',ignoreDuplicates:true})
                if (error) throw error
              }
              setMessage('Fotografia archiviata.')
              form.reset()
            } catch {
              setMessage(
                saved
                  ? 'Foto archiviata. Verifica il collegamento al campo nel fascicolo.'
                  : 'Caricamento non confermato. Verifica il fascicolo prima di riprovare.',
              )
              if (saved) {
                setRecover(saved)
                form.reset()
              }
            } finally {
              setBusy(false)
              setRevision((n) => n + 1)
            }
          }}
        >
          <fieldset disabled={busy} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
            <legend className="font-semibold">Archivia fotografia di campo</legend>
            <label>
              Titolo
              <input name="title" className={control} required maxLength={200} />
            </label>
            <label>
              Data dello scatto
              <input
                name="reference"
                type="date"
                className={control}
                min={period.from}
                max={period.to}
                required
              />
            </label>
            <label>
              Unità produttiva
              <select name="unit" className={control} defaultValue={parcel}>
                {!parcel && <option value="">Intero orto</option>}
                {ctx.data.farm_parcels
                  ?.filter((p) => !parcel || p.id === parcel)
                  .map((p) => (
                    <option key={String(p.id)} value={String(p.id)}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              JPEG o PNG fino a 4 MB
              <input
                name="file"
                type="file"
                accept="image/jpeg,image/png"
                className={control}
                required
                onChange={(e) =>
                  e.target.setCustomValidity(
                    (e.target.files?.[0]?.size ?? 0) > 4194304 ? 'Il file supera 4 MB.' : '',
                  )
                }
              />
            </label>
            <button className={primary}>Archivia foto</button>
          </fieldset>
        </form>
      )}
      <p role="status">
        {message}{' '}
        {recover && (
          <Link className={secondary} href={dossier(recover)}>
            Apri foto archiviata
          </Link>
        )}
      </p>
    </>
  )
}
