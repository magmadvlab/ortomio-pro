'use client'

import { identityGroups, validateFarmIdentity } from '@/services/farmIdentity'
import { FarmSeatMap } from './FarmSeatMap'
import Image from 'next/image'
import { useId, useState } from 'react'
import { certificationBodySuggestions, farmWebFields, productionSectors, type FarmProfile, type FarmProfileInput } from '@/types/farmRegistry'
import { saveFarmProfile } from '@/services/farmRegistryService'
import type { FarmRegistryStorage } from '@/types/farmRegistry'

export const control = 'mt-1 block w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-base text-gray-900 focus:border-green-600 focus:ring-2 focus:ring-green-100'
export const primary = 'rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-50'
export const secondary = 'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50'

export function registryError(error: unknown) {
  const code = (error as { code?: string })?.code
  if (code === '23505') return 'Questo CUAA, riferimento catastale o collegamento è già presente. Verifica i dati prima di riprovare.'
  if (code === '42P01' || code === 'PGRST205') return 'Il registro aziendale non è ancora attivo su questo database.'
  if (code === '42501') return 'Non hai accesso a questi dati. Controlla l’orto e l’azienda selezionati.'
  return error instanceof Error && !code ? error.message : 'Operazione non riuscita. Controlla i dati e riprova.'
}

const fields = [
  ['legal_name', 'Denominazione o nome e cognome', 180],
  ['cuaa', 'CUAA (codice fiscale)', 16],
  ['vat_number', 'Partita IVA', 11],
  ['address', 'Indirizzo', 180],
  ['municipality', 'Comune', 100],
  ['province', 'Provincia (sigla)', 2],
  ['istat_code', 'Codice ISTAT del comune', 6],
] as const

async function readProfileImage(file: File, maxWidth: number, maxHeight: number) {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type))
    throw new Error('Scegli un logo PNG, JPEG o WebP.')
  const source = URL.createObjectURL(file)
  try {
    const image = new window.Image()
    image.src = source
    try { await image.decode() } catch { throw new Error('Impossibile leggere il logo selezionato.') }
    const scale = Math.min(1, maxWidth / image.naturalWidth, maxHeight / image.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Impossibile preparare il logo.')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  } finally { URL.revokeObjectURL(source) }
}

export function FarmLogo({src}:{src:string}) {
  return <Image alt="Logo aziendale" src={src} width={170} height={50} unoptimized className="h-[50px] w-[170px] object-contain object-left"/>
}

export function FarmProfileForm({ storage, profile, onSaved, onCancel, notebook = false }: {
  notebook?: boolean
  storage: FarmRegistryStorage
  profile?: FarmProfile
  onSaved: (profile: FarmProfile) => void
  onCancel?: () => void
}) {
  const identity = profile?.notebook_identity
  const [latitude, setLatitude] = useState(String(identity?.latitude ?? ''))
  const [longitude, setLongitude] = useState(String(identity?.longitude ?? ''))
  const [point, setPoint] = useState<[number, number] | null>(
    identity?.latitude != null && identity.longitude != null ? [identity.latitude, identity.longitude] : null,
  )
  const [mapError, setMapError] = useState('')
  const certifierList = useId()
  const [removeLogo, setRemoveLogo] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <form className="space-y-4 rounded-xl border border-gray-200 bg-gray-50 p-4" onSubmit={async e => {
      e.preventDefault()
      const data = new FormData(e.currentTarget)
      const get = (key: keyof FarmProfileInput) => String(data.get(key) ?? '')
      const input: FarmProfileInput = {
        cuaa: get('cuaa'), legal_name: get('legal_name'), vat_number: get('vat_number'),
        address: get('address'), municipality: get('municipality'), province: get('province'), istat_code: get('istat_code'),
      }
      setBusy(true)
      setError('')
      try {
        for (const key of ['organic_operator_code','certification_body','company_history','notes', ...Object.keys(farmWebFields) as (keyof typeof farmWebFields)[]] as const) {
          const value = get(key).trim()
          if (value !== (profile?.[key] ?? '')) input[key] = value
        }
        const sectors = data.getAll('production_sectors').map(String)
        if (JSON.stringify(sectors) !== JSON.stringify(profile?.production_sectors ?? [])) input.production_sectors = sectors
        const file = data.get('logo')
        if (removeLogo) input.logo_png = ''
        else if (file instanceof File && file.size) input.logo_png = await readProfileImage(file, 170, 50)
        if (notebook) {
          const photo = data.get('ownerPhoto')
          input.notebook_identity = validateFarmIdentity({
            ...Object.fromEntries(identityGroups.flatMap(group => group.fields.map(([key]) => [key, String(data.get(key) ?? '').trim()]))),
            latitude: latitude.trim() ? Number(latitude) : null,
            longitude: longitude.trim() ? Number(longitude) : null,
            photo: data.has('removeOwnerPhoto') ? '' : photo instanceof File && photo.size
              ? await readProfileImage(photo, 360, 360) : identity?.photo ?? '',
            ownerNotes: String(data.get('ownerNotes') ?? ''),
          })
        }
        onSaved(await saveFarmProfile(storage, { ...input, id: profile?.id }))
      }
      catch (err) {
        const missingIdentity = notebook && /notebook_identity/.test(String((err as { message?: string } | null)?.message))
        setError(missingIdentity ? 'Il salvataggio dei nuovi dati anagrafici richiede l’aggiornamento del database.' : registryError(err))
      }
      finally { setBusy(false) }
    }}>
      <h3 className="font-semibold">{profile ? 'Modifica azienda' : 'Nuova azienda'}</h3>
      <p className="text-sm text-gray-600">Denominazione e CUAA sono obbligatori. Controlliamo il formato del codice fiscale. La verifica presso il SIAN resta separata.</p>
      <fieldset disabled={busy} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map(([key, title, max]) => (
          <label key={key} className={'min-w-0 text-sm font-medium ' + (key === 'legal_name' ? 'sm:col-span-2' : '')}>
            {title}
            <input name={key} className={control} maxLength={max} defaultValue={profile?.[key]}
              required={key === 'legal_name' || key === 'cuaa' || (notebook && ['address','municipality','province'].includes(key))} readOnly={key === 'cuaa' && !!profile} />
          </label>
        ))}
      </div>
      {notebook && <>
        {identityGroups.map((group, index) => <fieldset key={group.title} className="space-y-3">
          <legend className="font-semibold">{group.title}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {group.fields.map(([key, title, type, required]) => <label key={key}>{title}
              <input name={key} type={type} required={required} className={control}
                pattern={type === 'tel' ? '[0-9]{1,32}' : undefined} maxLength={200}
                defaultValue={identity?.[key] ?? (key === 'country' ? 'Italia' : '')}/>
            </label>)}
          </div>
          {index === 0 && <>
            <p className="text-sm">Seleziona la sede legale sulla mappa oppure inserisci le coordinate.</p>
            <FarmSeatMap point={point} onPick={([lat, lng]) => {
              setLatitude(String(lat)); setLongitude(String(lng)); setPoint([lat, lng]); setMapError('')
            }}/>
            <div className="grid gap-3 sm:grid-cols-2">
              <label>Latitudine<input className={control} type="number" step="any" min={-90} max={90} value={latitude} onChange={event => setLatitude(event.target.value)}/></label>
              <label>Longitudine<input className={control} type="number" step="any" min={-180} max={180} value={longitude} onChange={event => setLongitude(event.target.value)}/></label>
            </div>
            <button type="button" className={secondary} onClick={() => {
              const lat = Number(latitude), lng = Number(longitude)
              if (!latitude && !longitude) { setPoint(null); setMapError(''); return }
              if (!latitude || !longitude || !Number.isFinite(lat) || Math.abs(lat)>90 || !Number.isFinite(lng) || Math.abs(lng)>180) {
                setMapError('Inserisci latitudine e longitudine valide.'); return
              }
              setPoint([lat, lng]); setMapError('')
            }}>Aggiorna la mappa</button>
            {mapError && <p role="alert">{mapError}</p>}
          </>}
        </fieldset>)}
        {identity?.photo && <label><input type="checkbox" name="removeOwnerPhoto"/> Rimuovi foto del titolare</label>}
        <label className="block">Foto del titolare (360 × 360 px)<input className={control} type="file" name="ownerPhoto" accept="image/png,image/jpeg,image/webp"/></label>
        <label className="block">Note del titolare<textarea className={control} name="ownerNotes" maxLength={8000} defaultValue={identity?.ownerNotes}/></label>
      </>}
      <details open={!notebook} className="space-y-3">
        <summary className="cursor-pointer font-semibold">Altri dati aziendali</summary>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Operatore biologico</legend>
        <label>Codice operatore<input className={control} name="organic_operator_code" maxLength={80} defaultValue={profile?.organic_operator_code}/></label>
        <label>Organismo di certificazione<input className={control} name="certification_body" list={certifierList} maxLength={200} defaultValue={profile?.certification_body}/></label>
        <datalist id={certifierList}>{certificationBodySuggestions.map(body=><option key={body} value={body}/>)}</datalist>
      </fieldset>
      <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
        <legend className="mb-2 font-semibold">Indirizzi produttivi</legend>
        {productionSectors.map(sector=><label key={sector} className="flex items-center gap-2">
          <input type="checkbox" name="production_sectors" value={sector} defaultChecked={profile?.production_sectors?.includes(sector)}/>{sector}
        </label>)}
      </fieldset>
      <div className="space-y-2">
        {profile?.logo_png && <><FarmLogo src={profile.logo_png}/><label className="flex items-center gap-2">
          <input type="checkbox" checked={removeLogo} onChange={e=>setRemoveLogo(e.target.checked)}/>Rimuovi logo
        </label></>}
        <label className="block">Logo aziendale<input type="file" className={control} name="logo" disabled={removeLogo} accept="image/png,image/jpeg,image/webp"/></label>
        <p className="text-sm text-gray-600">PNG, JPEG o WebP. Il logo viene adattato a 170 × 50 pixel mantenendo le proporzioni.</p>
      </div>
      <label className="block">Storia dell’azienda<textarea className={control} name="company_history" rows={3} maxLength={8000} defaultValue={profile?.company_history}/></label>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Sito web e profili social</legend>
        {(Object.keys(farmWebFields) as (keyof typeof farmWebFields)[]).map(key=><label key={key}>{farmWebFields[key]}
          <input type="url" name={key} placeholder="https://" className={control} maxLength={2048} defaultValue={profile?.[key]}/>
        </label>)}
      </fieldset>
      <label className="block">Note aziendali<textarea className={control} name="notes" rows={3} maxLength={8000} defaultValue={profile?.notes}/></label>
      </details>
      </fieldset>
      {profile && <p className="text-sm text-gray-600">Per un CUAA diverso crea una nuova azienda. Le modifiche valgono per tutti gli orti di questa azienda.</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={primary} disabled={busy}>{busy ? 'Salvataggio…' : 'Salva azienda'}</button>
        {onCancel && <button className={secondary} disabled={busy} type="button" onClick={onCancel}>Annulla</button>}
      </div>
    </form>
  )
}
