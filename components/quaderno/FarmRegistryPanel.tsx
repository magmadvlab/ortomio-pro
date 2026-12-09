'use client'

import { useEffect, useState } from 'react'
import { Building2 } from 'lucide-react'
import { useStorage } from '@/packages/core/hooks/useStorage'
import type { Garden } from '@/types'
import type { FarmProfile } from '@/types/farmRegistry'
import { control, FarmProfileForm, registryError, secondary } from './FarmProfileForm'
import { RecordDocuments } from './DocumentLinks'
import { ParcelList } from './ParcelList'

export default function FarmRegistryPanel() {
  const { storageProvider: storage, isInitialized } = useStorage()
  const [gardens, setGardens] = useState<Garden[]>([])
  const [profiles, setProfiles] = useState<FarmProfile[]>([])
  const [gardenId, setGardenId] = useState('')
  const [farmId, setFarmId] = useState('')
  const [mode, setMode] = useState<'list' | 'new' | 'edit'>('list')
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const profile = profiles.find(p => p.id === farmId)

  useEffect(() => {
    if (!isInitialized || storage.persistenceKind !== 'cloud') return
    let current = true
    setLoading(true)
    setError('')
    Promise.all([storage.getGardens(), storage.getFarmProfiles()]).then(([gs, farms]) => {
      if (!current) return
      setGardens(gs)
      const params=new URLSearchParams(window.location.search)
      const garden=params.get('garden')
      const farm=params.get('farm')
      setGardenId(garden ? gs.find(g=>g.id===garden)?.id ?? '' : gs[0]?.id ?? '')
      setProfiles(farms)
      setFarmId(farm ? farms.find(f=>f.id===farm)?.id ?? '' : farms[0]?.id ?? '')
      setMode(farms.length ? 'list' : 'new')
    }).catch(err => { if (current) setError(registryError(err)) })
      .finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [storage, isInitialized, reload])

  if (!isInitialized) return <p role="status">Connessione al registro…</p>
  if (storage.persistenceKind !== 'cloud') return <p>Accedi al tuo account cloud per gestire aziende e appezzamenti.</p>
  if (loading) return <p role="status">Caricamento aziende…</p>
  if (error) return <div role="alert">{error} <button className={secondary} onClick={() => setReload(n => n + 1)}>Riprova</button></div>

  return (
    <section className="space-y-5 text-gray-900">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Building2 size={20} /> Aziende e appezzamenti</h2>
        <p className="mt-1 text-sm text-gray-600">Collega le superfici dell’azienda ai filari e alle zone dell’orto. Il registro userà questi riferimenti per i nuovi trattamenti.</p>
      </div>
      {notice && <p role="status" className="text-sm text-green-800">{notice}</p>}
      {mode !== 'list' ? (
        <FarmProfileForm storage={storage} profile={mode === 'edit' ? profile : undefined}
          onCancel={profiles.length ? () => setMode('list') : undefined}
          onSaved={p => {
            setProfiles(prev => [...prev.filter(f => f.id !== p.id), p])
            setFarmId(p.id)
            setMode('list')
            setNotice('Azienda salvata.')
          }} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="min-w-0 text-sm font-medium">Azienda
              <select className={control} value={farmId} onChange={e => { setNotice(''); setFarmId(e.target.value) }}>
                {!farmId && <option value="">Seleziona un’azienda</option>}
                {profiles.map(p => <option key={p.id} value={p.id}>{p.legal_name} · {p.cuaa}</option>)}
              </select>
            </label>
            <label className="min-w-0 text-sm font-medium">Orto
              <select className={control} value={gardenId} onChange={e => { setNotice(''); setGardenId(e.target.value) }}>
                {!gardenId && <option value="">Seleziona un orto</option>}
                {gardens.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={secondary} disabled={!profile} onClick={() => { setNotice(''); setMode('edit') }}>Modifica azienda</button>
            <button className={secondary} onClick={() => { setNotice(''); setMode('new') }}>Nuova azienda</button>
          </div>
          {gardenId&&profile&&<RecordDocuments key={gardenId+profile.id} garden={gardenId} year={new Date().getFullYear()} readOnly={false}
            target={{target_table:'farm_profiles',target_id:profile.id,event_kind:'',label:profile.legal_name}}/>}
          {!gardens.length && <p>Crea prima un orto nella sezione I Miei Orti.</p>}
          {gardenId && profile && <ParcelList key={gardenId + ':' + farmId} gardenId={gardenId} farm={profile} storage={storage} />}
        </>
      )}
    </section>
  )
}
