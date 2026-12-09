'use client'

import { RecordDocuments } from './DocumentLinks'
import { useEffect, useState } from 'react'
import { MapPin } from 'lucide-react'
import type { IStorageProvider } from '@/packages/core/storage/interface'
import type { FarmProfile, FarmParcel } from '@/types/farmRegistry'
import { parseParcelCsv, saveFarmParcel } from '@/services/farmRegistryService'
import { control, primary, registryError, secondary } from './FarmProfileForm'

type Target = { value: string; label: string }
const targetOf = (p: FarmParcel) => p.field_row_id ? 'row:' + p.field_row_id : p.zone_id ? 'zone:' + p.zone_id : ''
const hectares = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 6 }) + ' ha'
const fields = [
  ['name', 'Nome appezzamento'], ['area_ha', 'Superficie (ha)'], ['pcg_reference', 'Riferimento PCG'],
  ['cadastral_municipality', 'Comune catastale'], ['belfiore_code', 'Codice Belfiore'], ['census_section', 'Sezione censuaria'],
  ['sheet', 'Foglio'], ['parcel', 'Particella'], ['subparcel', 'Subalterno'],
] as const

export function ParcelList({ storage, gardenId, farm }: {
  storage: IStorageProvider; gardenId: string; farm: FarmProfile
}) {
  const [all, setAll] = useState<FarmParcel[]>([])
  const [targets, setTargets] = useState<Target[]>([])
  const [editing, setEditing] = useState<FarmParcel | 'new' | null>(null)
  const [preview, setPreview] = useState<ReturnType<typeof parseParcelCsv> | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [reload, setReload] = useState(0)
  const parcels = all.filter(p => p.farm_id === farm.id)
  const item = editing && editing !== 'new' ? editing : undefined
  const taken = new Set(all.filter(p => p.id !== item?.id).map(targetOf))

  useEffect(() => {
    let current = true
    setError('')
    setLoaded(false)
    Promise.all([storage.getFarmParcels(gardenId), storage.getFieldRows(gardenId), storage.getGardenZones(gardenId)])
      .then(([ps, rows, zones]) => {
        if (!current) return
        setAll(ps)
        setTargets([
          ...rows.map(r => ({ value: 'row:' + r.id, label: 'Filare · ' + (r.name || r.rowNumber) })),
          ...zones.map(z => ({ value: 'zone:' + z.id, label: 'Zona · ' + z.name })),
        ])
        setLoaded(true)
      }).catch(e => { if (current) setError(registryError(e)) })
    return () => { current = false }
  }, [storage, gardenId, reload])

  function reset() {
    setEditing(null)
    setPreview(null)
    setError('')
    setNotice('')
  }

  if (!loaded) return error
    ? <div role="alert">{error} <button className={secondary} onClick={() => setReload(n => n + 1)}>Riprova</button></div>
    : <p role="status">Caricamento appezzamenti…</p>

  return (
    <div className="space-y-4 border-t border-gray-200 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Appezzamenti ({parcels.length})</h3>
        <span className="text-sm text-gray-600">{hectares(parcels.reduce((sum, p) => sum + Number(p.area_ha), 0))} totali</span>
      </div>
      {notice && <p role="status" className="text-sm text-green-800">{notice}</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {editing ? (
        <form className="space-y-4 rounded-xl border border-gray-200 bg-gray-50 p-4" onSubmit={async e => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          const get = (key: string) => String(data.get(key) ?? '').trim()
          const [kind, id] = get('target').split(':')
          setBusy(true)
          setError('')
          try {
            const saved = await saveFarmParcel(storage, {
              id: item?.id, farm_id: farm.id, garden_id: gardenId, source: item?.source ?? 'manual',
              name: get('name'), area_ha: Number(get('area_ha').replace(',', '.')), pcg_reference: get('pcg_reference'),
              cadastral_municipality: get('cadastral_municipality'), sheet: get('sheet'), parcel: get('parcel'),
              belfiore_code: get('belfiore_code'), census_section: get('census_section'),
              subparcel: get('subparcel'), field_row_id: kind === 'row' ? id : null, zone_id: kind === 'zone' ? id : null,
            })
            setAll(prev => [...prev.filter(p => p.id !== saved.id), saved])
            reset()
            setNotice('Appezzamento salvato.')
          } catch (e) { setError(registryError(e)) }
          finally { setBusy(false) }
        }}>
          <h4 className="font-semibold">{item ? 'Modifica appezzamento' : 'Nuovo appezzamento'}</h4>
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map(([key, title]) => (
              <label key={key} className="min-w-0 text-sm font-medium">{title}
                <input className={control} name={key} defaultValue={item?.[key] ?? ''}
                  required={key === 'name' || key === 'area_ha'} inputMode={key === 'area_ha' ? 'decimal' : 'text'}
                  pattern={key === 'area_ha' ? '[0-9]+([.,][0-9]+)?' : undefined} />
              </label>
            ))}
            <label className="min-w-0 text-sm font-medium">Collegamento
              <select className={control} name="target" defaultValue={item ? targetOf(item) : ''}>
                <option value="">Nessun collegamento</option>
                {targets.map(t => <option key={t.value} value={t.value} disabled={taken.has(t.value)}>{t.label}{taken.has(t.value) ? ' (già assegnato)' : ''}</option>)}
              </select>
            </label>
          </div>
          <p className="text-sm text-gray-600">Nome e superficie sono obbligatori. Per un riferimento catastale indica comune, foglio e particella. Codice Belfiore e sezione censuaria sono facoltativi. Il filare ha priorità sulla zona. I trattamenti precedenti mantengono il riferimento originario.</p>
          <div className="flex flex-wrap gap-2">
            <button disabled={busy} className={primary}>Salva appezzamento</button>
            <button disabled={busy} type="button" className={secondary} onClick={reset}>Annulla</button>
          </div>
        </form>
      ) : preview ? (
        <section className="space-y-3 rounded-lg border p-4">
          <h4 className="font-medium">Anteprima · {preview.rows.length} righe valide</h4>
          {preview.errors.length > 0 && <div role="alert" className="max-h-40 overflow-auto text-sm text-red-700">
            <p>Correggi il file e selezionalo di nuovo. Nessuna riga è stata importata.</p>
            {preview.errors.map(e => <p key={e.line}>Riga {e.line} — {e.message}</p>)}
          </div>}
          <ul className="max-h-52 overflow-auto text-sm">
            {preview.rows.map((p, i) => <li key={i} className="break-words border-b py-2">{p.name} · {p.cadastral_municipality} {p.belfiore_code} {p.census_section && '· Sez. '+p.census_section} · Fg. {p.sheet} part. {p.parcel} {p.subparcel} · {hectares(p.area_ha)}</li>)}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button className={primary} disabled={busy || !!preview.errors.length || !preview.rows.length} onClick={async () => {
              setBusy(true)
              setError('')
              try {
                await storage.importFarmParcels(preview.rows.map(row => ({ ...row, farm_id: farm.id, garden_id: gardenId })))
                reset()
                setNotice('Importazione completata. Collega ogni appezzamento da Modifica.')
                setReload(n => n + 1)
              } catch (e) { setError(registryError(e)) }
              finally { setBusy(false) }
            }}>Conferma importazione</button>
            <button className={secondary} disabled={busy} onClick={reset}>Annulla</button>
          </div>
        </section>
      ) : (
        <>
          <button type="button" className={primary} disabled={busy} onClick={() => { reset(); setEditing('new') }}>Aggiungi appezzamento</button>
          <p className="text-sm"><a className="underline text-teal-800" target="_blank" rel="noreferrer" href="https://www.sian.it/consBenePart/ricerca.do">Consulta una particella sul SIAN ↗</a> · Inserisci i riferimenti direttamente sul portale.</p>
          <details className="rounded-lg border border-gray-200 p-3 text-sm">
            <summary className="cursor-pointer font-medium">Importa da CSV</summary>
            <p className="my-2 text-gray-600">Usa un file UTF-8 con una riga per particella e superficie in ettari. Se ometti il comune, useremo quello dell’azienda. Controlla l’anteprima prima di confermare.</p>
            <a className="text-green-800 underline" download="appezzamenti.csv" href={'data:text/csv;charset=utf-8,' + encodeURIComponent('foglio;particella;superficie;comune;nome;subalterno;pcg;codice_belfiore;sezione_censuaria\r\n')}>Scarica il modello CSV</a>
            <input aria-label="File CSV appezzamenti" type="file" accept=".csv,text/csv" className="mt-3 block w-full" disabled={busy} onChange={async e => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              reset()
              setBusy(true)
              try {
                if (file.size > 2_000_000) throw new Error('Dividi il CSV in file fino a 2 MB.')
                setPreview(parseParcelCsv(await file.text(), farm.municipality, parcels))
              } catch (err) { setError(registryError(err)) }
              finally { setBusy(false) }
            }} />
          </details>
          {!parcels.length && <p className="text-sm text-gray-600">Nessun appezzamento per questa azienda nell’orto selezionato.</p>}
          <ul className="divide-y divide-gray-200">
            {parcels.map(p => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="min-w-0 break-words">
                  <h4 className="font-semibold">{p.name} · {hectares(Number(p.area_ha))}</h4>
                  <p className="text-sm text-gray-600">{[p.pcg_reference, p.cadastral_municipality, p.belfiore_code, p.census_section && 'Sez. '+p.census_section, p.sheet && 'Fg. ' + p.sheet, p.parcel && 'Part. ' + p.parcel, p.subparcel && 'Sub. ' + p.subparcel].filter(Boolean).join(' · ')}</p>
                  <p className="mt-1 flex items-center gap-1 text-sm text-gray-700"><MapPin size={14} />{targets.find(t => t.value === targetOf(p))?.label ?? 'Da collegare'}</p>
                </div>
                <RecordDocuments garden={gardenId} year={new Date().getFullYear()} readOnly={false}
                  target={{target_table:'farm_parcels',target_id:p.id,event_kind:'',label:p.name}}/>
                <button className={secondary} disabled={busy} aria-label={'Modifica ' + p.name} onClick={() => { reset(); setEditing(p) }}>Modifica</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
