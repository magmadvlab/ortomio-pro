'use client'

import { useCallback, useEffect, useState } from 'react'
import {functionalStatus} from '@/services/notebookResource'
import Link from 'next/link'
import { notebookHref } from '@/services/workspaceNavigation'
import { directoryRows, directoryTab } from '@/services/notebookDirectory'
import { RecordDocuments } from './DocumentLinks'
import { getSupabaseClient } from '@/config/supabase'
import { control, primary, secondary, registryError } from './FarmProfileForm'

type Resource = { hourly_eur?:number|null; functional_check_due?:string|null; id: string; name: string; license_number?: string; license_expiry?: string; type?: string; plate_or_serial?: string; last_calibration_date?: string; calibration_months?: number }
type Kind = 'farm_operators' | 'farm_equipment'
export function FarmResources({ kind, value, applied, onChange, disabled, recordId, createOnly, garden, year, onSaved }: {
  applied?:string; onSaved?:(id:string)=>void; recordId?:string; createOnly?:boolean; garden?:string; year?:number
  kind: Kind; value?: string | null; onChange?: (id: string | null, name?: string) => void; disabled?: boolean
}) {
  const [records, setRecords] = useState<Resource[]>([])
  const [edit, setEdit] = useState<Partial<Resource> | null>(null)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const operator = kind === 'farm_operators'
  const title = operator ? 'Operatore' : 'Macchinario'
  const load = useCallback(async () => {
    const db = getSupabaseClient()
    if (!db) return
    try {
      setRecords(await directoryRows(db,'',kind))
      setError('')
    } catch(error) { setError(registryError(error)) }
  }, [kind])
  useEffect(() => { void load() }, [load])
  const selected=records.find(r=>r.id===(onChange?value:recordId))
  return <div className="min-w-0 space-y-2 text-sm">
    {onChange ? <label className="block font-medium">{title}
      <select className={control} disabled={disabled} value={value ?? ''} onChange={e => onChange(e.target.value || null,records.find(row=>row.id===e.target.value)?.name)}>
        <option value="">{operator ? 'Nome dichiarato o profilo personale' : 'Nessun macchinario'}</option>
        {records.map(r => <option key={r.id} value={r.id}>{r.name} {operator ? '· '+r.id.slice(0,8) : r.plate_or_serial}</option>)}
      </select>
    </label> : !createOnly && <ul>{records.filter(r=>!recordId||recordId===r.id).map(r => <li className="flex flex-wrap items-center justify-between gap-2 border-b py-3" key={r.id}>
      <span>{garden&&!recordId?<Link className="underline" href={notebookHref({garden,year,tab:directoryTab,detail:kind+':'+r.id})}>{r.name}</Link>:r.name} · {operator ? 'Scadenza patentino ' + (r.license_expiry || 'da inserire') : (r.plate_or_serial || r.type) + ' · Taratura ' + (r.last_calibration_date || 'da inserire')}</span>
      {!disabled&&<button type="button" className={secondary} onClick={() => setEdit(r)}>Modifica</button>}
    </li>)}</ul>}
    {selected&&<div className="space-y-2">
      {operator && applied && (!selected.license_number || !selected.license_expiry || selected.license_expiry<applied) &&
        <p className="text-amber-900">Verifica il patentino alla data del trattamento. Dati mancanti o titolo scaduto.</p>}
      {operator?<p>Patentino · {selected.license_number||'Da inserire'} · Scadenza {selected.license_expiry||'da inserire'}</p>:
        <p>Matricola · {selected.plate_or_serial||'Da inserire'} · Ultima taratura {selected.last_calibration_date||'da inserire'}</p>}
      <p>{selected.hourly_eur!=null?selected.hourly_eur+' €/h':'Tariffa non indicata'}{!operator&&' · Verifica funzionale · '+functionalStatus(selected.functional_check_due)}</p>
      {garden&&year&&<RecordDocuments key={selected.id} garden={garden} year={year} readOnly={!!disabled}
        target={{target_table:kind,target_id:selected.id,event_kind:'',label:selected.name}}/>}
      {onChange&&!disabled&&!edit&&<button type="button" className={secondary} onClick={()=>setEdit(selected)}>Modifica scheda</button>}
    </div>}
    {!disabled && !recordId && !edit && <button type="button" className="font-medium text-green-800 underline" onClick={() => setEdit({})}>Aggiungi {title.toLowerCase()}</button>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {edit && <div className="space-y-2 rounded-lg border bg-white p-3">
      <label className="block">Nome<input className={control} value={edit.name ?? ''} onChange={e => setEdit({...edit,name:e.target.value})}/></label>
      <label className="block">Tariffa oraria (€)<input className={control} type="number" step="0.01" min="0" value={edit.hourly_eur??''} onChange={e=>setEdit({...edit,hourly_eur:e.target.value===''?null:Number(e.target.value)})}/></label>
      {!operator&&<label className="block">Scadenza controllo funzionale<input className={control} type="date" value={edit.functional_check_due??''} onChange={e=>setEdit({...edit,functional_check_due:e.target.value||null})}/></label>}
      {operator ? <>
        <label className="block">N. patentino<input className={control} value={edit.license_number ?? ''} onChange={e=>setEdit({...edit,license_number:e.target.value})}/></label>
        <label className="block">Scadenza<input className={control} type="date" value={edit.license_expiry ?? ''} onChange={e=>setEdit({...edit,license_expiry:e.target.value})}/></label>
      </> : <>
        <label className="block">Tipo<input className={control} value={edit.type ?? ''} onChange={e=>setEdit({...edit,type:e.target.value})}/></label>
        <label className="block">Targa o matricola<input className={control} value={edit.plate_or_serial ?? ''} onChange={e=>setEdit({...edit,plate_or_serial:e.target.value})}/></label>
        <label className="block">Ultima taratura<input className={control} type="date" value={edit.last_calibration_date ?? ''} onChange={e=>setEdit({...edit,last_calibration_date:e.target.value})}/></label>
        <label className="block">Promemoria interno dopo quanti mesi<input className={control} type="number" min={1} max={120} value={edit.calibration_months ?? 12} onChange={e=>setEdit({...edit,calibration_months:Number(e.target.value)})}/></label>
      </>}
      <div className="flex flex-wrap gap-2"><button type="button" className={primary} disabled={busy || !edit.name?.trim() || (!operator && !edit.type?.trim())} onClick={async()=>{
        setBusy(true)
        setError('')
        try {
          const db = getSupabaseClient()
          if (!db) throw new Error('Connessione non disponibile.')
          const row: Record<string, string | number | null | undefined> = {hourly_eur:edit.hourly_eur,name:edit.name?.trim(),...(operator ? {license_number:edit.license_number || null,license_expiry:edit.license_expiry || null}
            : {type:edit.type,functional_check_due:edit.functional_check_due,plate_or_serial:edit.plate_or_serial || null,last_calibration_date:edit.last_calibration_date || null,calibration_months:edit.calibration_months ?? 12})}
          const query = edit.id ? db.from(kind).update(row).eq('id',edit.id) : db.from(kind).insert(row)
          const {data,error} = await query.select().single()
          if(error) throw error
          await load()
          onChange?.(data.id,data.name??row.name??undefined)
          onSaved?.(data.id)
          setEdit(null)
        } catch(e) {setError(registryError(e))} finally {setBusy(false)}
      }}>Salva</button><button type="button" className={secondary} onClick={()=>setEdit(null)}>Annulla</button></div>
    </div>}
  </div>
}
