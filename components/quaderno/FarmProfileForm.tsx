'use client'

import { useState } from 'react'
import type { FarmProfile, FarmProfileInput } from '@/types/farmRegistry'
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

export function FarmProfileForm({ storage, profile, onSaved, onCancel }: {
  storage: FarmRegistryStorage
  profile?: FarmProfile
  onSaved: (profile: FarmProfile) => void
  onCancel?: () => void
}) {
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
      try { onSaved(await saveFarmProfile(storage, { ...input, id: profile?.id })) }
      catch (err) { setError(registryError(err)) }
      finally { setBusy(false) }
    }}>
      <h3 className="font-semibold">{profile ? 'Modifica azienda' : 'Nuova azienda'}</h3>
      <p className="text-sm text-gray-600">Denominazione e CUAA sono obbligatori. Controlliamo il formato del codice fiscale. La verifica presso il SIAN resta separata.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map(([key, title, max]) => (
          <label key={key} className={'min-w-0 text-sm font-medium ' + (key === 'legal_name' ? 'sm:col-span-2' : '')}>
            {title}
            <input name={key} className={control} maxLength={max} defaultValue={profile?.[key]}
              required={key === 'legal_name' || key === 'cuaa'} readOnly={key === 'cuaa' && !!profile} />
          </label>
        ))}
      </div>
      {profile && <p className="text-sm text-gray-600">Per un CUAA diverso crea una nuova azienda. Le modifiche valgono per tutti gli orti di questa azienda.</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={primary} disabled={busy}>{busy ? 'Salvataggio…' : 'Salva azienda'}</button>
        {onCancel && <button className={secondary} disabled={busy} type="button" onClick={onCancel}>Annulla</button>}
      </div>
    </form>
  )
}
