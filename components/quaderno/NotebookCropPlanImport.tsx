'use client'

import { useCallback, useRef, useState } from 'react'
import { planPages } from '@/services/cultivationPlan'
import { cropPlanColumns, readCropPlan } from '@/services/notebookCropPlanImport'
import { control, primary, secondary } from './FarmProfileForm'
import { planClient, PlanList } from './PlanList'

type Preview = { id: string; file: string; rows: (ReturnType<typeof readCropPlan>[number] & {id:string})[] }

export function NotebookCropPlanImport({garden, plots, readOnly}: {
  garden: string; plots: {id:string; name:string}[]; readOnly: boolean
}) {
  const [creating,setCreating] = useState(false)
  const [preview,setPreview] = useState<Preview>()
  const [message,setMessage] = useState('')
  const [error,setError] = useState('')
  const [saving,setSaving] = useState(false)
  const lock = useRef(false)
  const readAttempt = useRef(0)
  const load = useCallback(() => planPages(offset => planClient().from('notebook_crop_plan_imports')
    .select('id,file_name,cycle_ids,created_at').eq('garden_id',garden)
    .order('created_at',{ascending:false}).order('id').range(offset,offset+99)), [garden])

  async function read(file: File | undefined) {
    const attempt = ++readAttempt.current
    setError('')
    setPreview(undefined)
    if (!file) return
    try {
      if (file.size > 2 * 1024 * 1024) throw Error('Il file supera 2 MB.')
      const rows = readCropPlan(await file.text(),new Set(plots.map(plot => plot.id)))
      if (attempt === readAttempt.current) setPreview({
        id:crypto.randomUUID(), file:file.name, rows:rows.map(row => ({...row,id:crypto.randomUUID()})),
      })
    } catch (cause) {
      if (attempt === readAttempt.current) setError(cause instanceof Error ? cause.message : 'Lettura non riuscita.')
    }
  }

  async function save() {
    if (!preview || lock.current || readOnly) return
    lock.current = true
    setSaving(true)
    setError('')
    try {
      const result = await planClient().rpc('import_notebook_crop_plan',{
        p_garden:garden,p_id:preview.id,p_file:preview.file,p_rows:preview.rows,
      })
      if (result.error) throw Error(result.error.message)
      setMessage(`${preview.rows.length} cicli importati come da confermare.`)
      setPreview(undefined)
      setCreating(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Importazione non riuscita.')
    } finally { lock.current=false;setSaving(false) }
  }

  return <section className="space-y-4">
    <h2 className="text-xl font-semibold">Importa piano colturale</h2>
    <div className="flex flex-wrap gap-2">
      <button className={creating ? secondary : primary} disabled={saving} onClick={()=>{
        readAttempt.current++
        setCreating(false)
        setError('')
        setPreview(undefined)
      }}>Elenco importazioni</button>
      {!readOnly && <button className={creating ? primary : secondary} disabled={saving} onClick={()=>{
        setMessage('')
        setCreating(true)
      }}>Nuova importazione</button>}
    </div>
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
    {creating ? <>
      <a className="underline" download="piano-colturale-ortomio.csv"
        href={'data:text/csv;charset=utf-8,'+encodeURIComponent(cropPlanColumns.join(';')+'\r\n')}>Scarica il modello CSV OrtoMio</a>
      <p className="text-sm">In modalità automatica puoi lasciare vuota la colonna codice. In modalità personalizzata indica un codice per ogni unità. Usa le date nel formato AAAA-MM-GG. I cicli verranno aggiunti alle unità produttive come da confermare.</p>
      <details>
        <summary>Identificativi degli appezzamenti da usare nel file</summary>
        <ul>{plots.map(plot => <li key={plot.id}>{plot.name} · <code>{plot.id}</code></li>)}</ul>
      </details>
      <label className="block">File CSV<input className={control} disabled={saving} type="file" accept=".csv,text/csv"
        onChange={event=>void read(event.target.files?.[0])}/></label>
      {preview && <section className="space-y-2" aria-label="Anteprima importazione">
        <p>{preview.rows.length} cicli da importare</p>
        <ul className="divide-y">{preview.rows.map(row => <li className="py-2" key={row.id}>
          {row.name} · {row.crop} · {row.area} ha · {row.start} – {row.end}
        </li>)}</ul>
        <button className={primary} disabled={saving} onClick={save}>Conferma importazione</button>
      </section>}
    </> : <PlanList title="Importazioni generate" load={load}>{rows=><ul className="divide-y">
      {rows.map(row => <li key={row.id} className="py-2">
        {row.file_name} · {new Date(row.created_at).toLocaleString('it-IT',{timeZone:'Europe/Rome'})} · {row.cycle_ids.length} cicli
      </li>)}
    </ul>}</PlanList>}
  </section>
}
