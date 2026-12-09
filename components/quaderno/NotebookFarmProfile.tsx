'use client'

import Image from 'next/image'
import { identityGroups } from '@/services/farmIdentity'
import { FarmSeatMap } from './FarmSeatMap'
import { useEffect, useState } from 'react'
import { getSupabaseClient } from '@/config/supabase'
import { useStorage } from '@/packages/core/hooks/useStorage'
import { farmWebFields, type FarmProfile } from '@/types/farmRegistry'
import { FarmLogo, FarmProfileForm, registryError, secondary } from './FarmProfileForm'

export function NotebookFarmProfile({id,readOnly,onSaved}:{id:string;readOnly:boolean;onSaved:()=>void}) {
  const { storageProvider } = useStorage()
  const [profile,setProfile] = useState<FarmProfile>()
  const [editing,setEditing] = useState(false)
  const [error,setError] = useState('')
  const [revision,setRevision] = useState(0)
  useEffect(()=>{
    let current=true
    const db=getSupabaseClient()
    setError('')
    if (!db) {setError('Connessione non disponibile.');return}
    db.from('farm_profiles').select('*').eq('id',id).single().then(({data,error})=>{
      if (!current) return
      if (error) setError(registryError(error))
      else setProfile(data)
    })
    return ()=>{current=false}
  },[id,revision])
  if (error) return <p role="alert">{error} <button type="button" className={secondary} onClick={()=>setRevision(n=>n+1)}>Riprova</button></p>
  if (!profile) return <p role="status">Caricamento scheda azienda…</p>
  if (editing && !readOnly) return <FarmProfileForm notebook profile={profile} storage={storageProvider} onCancel={()=>setEditing(false)} onSaved={p=>{
    setProfile(p);setEditing(false);onSaved()
  }}/>
  const identity = profile.notebook_identity
  const fields = [
    ['CUAA',profile.cuaa],['Partita IVA',profile.vat_number],['Indirizzo',profile.address],
    ['Comune',profile.municipality],['Provincia',profile.province],['Codice ISTAT',profile.istat_code],
    ['Codice operatore biologico',profile.organic_operator_code],['Organismo di certificazione',profile.certification_body],
    ['Indirizzi produttivi',profile.production_sectors?.join(', ')],['Storia dell’azienda',profile.company_history],
    ['Note aziendali',profile.notes],
  ]
  return <div className="space-y-3">
    {profile.logo_png&&<FarmLogo src={profile.logo_png}/>}
    <dl className="grid gap-3 text-sm sm:grid-cols-2">
      {fields.filter(([,value])=>value).map(([label,value])=><div key={label} className="min-w-0">
        <dt className="font-semibold">{label}</dt><dd className="whitespace-pre-wrap break-words">{value}</dd>
      </div>)}
      {(Object.keys(farmWebFields) as (keyof typeof farmWebFields)[]).map(key=>{
        const url=profile[key]
        return url&&/^https?:\/\//i.test(url)&&<div key={key} className="min-w-0"><dt className="font-semibold">{farmWebFields[key]}</dt>
          <dd><a href={url} target="_blank" rel="noreferrer" className="break-all underline">{url}</a></dd></div>
      })}
    </dl>
    {identity && <>
      {identityGroups.map(group => <section key={group.title}>
        <h5 className="font-semibold">{group.title}</h5>
        <dl className="grid gap-2 sm:grid-cols-2">{group.fields.map(([key,label]) => identity[key] &&
          <div key={key}><dt className="text-sm font-medium">{label}</dt><dd>{identity[key]}</dd></div>)}</dl>
      </section>)}
      {identity.latitude != null && identity.longitude != null && <section>
        <h5 className="font-semibold">Posizione della sede legale</h5>
        <p>{identity.latitude}, {identity.longitude}</p>
        <FarmSeatMap point={[identity.latitude, identity.longitude]}/>
      </section>}
      {identity.photo && /^data:image\/png;base64,/.test(identity.photo) &&
        <Image src={identity.photo} width={360} height={360} alt="Foto del titolare" unoptimized className="h-auto max-w-full object-contain"/>}
      {identity.ownerNotes && <p className="whitespace-pre-wrap">{identity.ownerNotes}</p>}
    </>}
    {!readOnly&&<button type="button" className={secondary} onClick={()=>setEditing(true)}>Modifica anagrafica aziendale</button>}
  </div>
}
