'use client'

import {getSupabaseClient} from '@/config/supabase'
import {readNotebookSettings} from '@/services/notebookSettings'
import {campaignPeriod,campaignYear} from '@/services/notebookCampaign'
import {NotebookBundle} from '@/components/quaderno/NotebookBundle'
import { GardenOptions } from '@/components/quaderno/GardenOptions'

import { NotebookBack } from '@/components/quaderno/NotebookBack'
import { Suspense as ReturnBoundary } from 'react'
import { useEffect, useState } from 'react'
import { BarChart3, Calendar, Database, Download, FileText, Leaf, Package, ShieldCheck } from 'lucide-react'
import { useStorage } from '@/packages/core/hooks/useStorage'
import type { Garden } from '@/types'
import { authorityExportParams, authorityExportPeriod, calendarDate } from '@/services/qdcaCompliance'

type ExportFormat = 'csv' | 'pdf' | 'json'
type ExportDataset = 'garden' | 'tasks' | 'diary' | 'treatments' | 'certification_dossier' | 'campaign_notebook' | 'phyto_register_eu'

const datasets: Array<{ id: ExportDataset; label: string; description: string; icon: typeof Calendar }> = [
  { id: 'campaign_notebook', label: 'Quaderno di campagna', description: 'Tutte le operazioni registrate', icon: Calendar },
  { id: 'phyto_register_eu', label: 'Registro fitosanitario', description: 'Trattamenti, operatori e macchinari', icon: Leaf },
  { id: 'garden', label: 'Orto', description: 'Configurazione minimizzata', icon: Package },
  { id: 'tasks', label: 'Attività', description: 'Task e operazioni', icon: Calendar },
  { id: 'diary', label: 'Diario', description: 'Eventi attivi del Diario, una riga per evento', icon: FileText },
  { id: 'treatments', label: 'Trattamenti', description: 'Registro fitosanitario', icon: Leaf },
  { id: 'certification_dossier', label: 'Dossier', description: 'Evidenze certificazione reali', icon: ShieldCheck },
]

type Share = { id: string; label: string | null; expires_at: string | null; revoked_at: string | null; last_read_at: string | null; read_count: number }

function ContractorAccess({ gardenId }: { gardenId: string }) {
  const [period, setPeriod] = useState(() => authorityExportPeriod(new Date().toISOString()))
  const [treatments, setTreatments] = useState<{id:string;treatment_date:string;product_name:string;crop_name:string;parcel_label:string}[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [shares, setShares] = useState<Share[]>([])
  const [label, setLabel] = useState('')
  const [days, setDays] = useState('90')
  const [link, setLink] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const params = new URLSearchParams({ garden_id: gardenId, ...period })
    fetch('/api/quaderno/share?' + params, { signal }).then(async response => {
      if (!response.ok) throw new Error()
      const data = await response.json()
      if (!signal.aborted) {
        setShares(data.shares ?? [])
        setTreatments(data.treatments ?? [])
      }
    }).catch(() => { if (!signal.aborted) setError('Elenco non disponibile. Controlla le date e riprova.') })
    return () => controller.abort()
  }, [gardenId, period, revision])
  const changeDate = (key: 'from' | 'to', value: string) => {
    setPeriod(old => ({ ...old, [key]: value }))
    setSelected([])
    setTreatments([])
    setLink('')
    setError('')
  }
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError(''); setLink('')
    try { await action(); setRevision(n => n + 1) } catch { setError('Operazione non riuscita. Riprova.') } finally { setBusy(false) }
  }
  const create = () => run(async () => {
    const response = await fetch('/api/quaderno/share', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ garden_id: gardenId, label, days: Number(days), ...period, treatmentIds: selected }) })
    if (!response.ok) throw new Error()
    setLink((await response.json()).url)
    setLabel('')
    setSelected([])
  })
  const revoke = (id: string) => run(async () => {
    const response = await fetch('/api/quaderno/share', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })
    if (!response.ok) throw new Error()
  })
  const dateIt = (v: string | null) => v ? new Date(v).toLocaleDateString('it-IT') : '—'
  return <section aria-labelledby="contractor-access" className="bg-white rounded-lg shadow border border-gray-200 p-6 space-y-3">
    <h2 id="contractor-access" className="text-lg font-semibold text-gray-900">Accesso per il committente</h2>
    <p className="text-sm text-gray-600">Chi ha il link può scaricare solo i trattamenti selezionati nel periodo indicato. Sono esclusi annullati, CUAA, dati dell’operatore, patentino e note. Ogni download è tracciato. Il nome serve a riconoscere il link.</p>
    <fieldset disabled={busy} className="space-y-3">
      <legend className="font-medium">Trattamenti da condividere</legend>
      <div className="flex flex-wrap gap-3">
        <label>Dal <input className="rounded border p-2" type="date" value={period.from} onChange={e=>changeDate('from',e.target.value)}/></label>
        <label>Al <input className="rounded border p-2" type="date" value={period.to} onChange={e=>changeDate('to',e.target.value)}/></label>
      </div>
      {treatments.length > 1000 ? <p>Restringi il periodo a un massimo di 1.000 trattamenti.</p> :
        !treatments.length ? <p className="text-sm">Nessun trattamento selezionabile in questo periodo.</p> :
        <div className="max-h-60 overflow-auto divide-y">{treatments.map(t=><label key={t.id} className="flex items-center gap-3 py-3 text-sm">
          <input type="checkbox" checked={selected.includes(t.id)} onChange={e=>setSelected(e.target.checked ? [...selected,t.id] : selected.filter(id=>id!==t.id))}/>
          {[t.treatment_date.split('-').reverse().join('/'), t.product_name, t.crop_name, t.parcel_label].filter(Boolean).join(' · ')}
        </label>)}</div>}
    </fieldset>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <label className="text-sm font-medium text-gray-700">Nome del committente<input value={label} maxLength={80} onChange={e => setLabel(e.target.value)} className="mt-1 w-full px-3 py-2 border rounded-lg" /></label>
      <label className="text-sm font-medium text-gray-700">Scadenza (da 1 a 365 giorni)<input type="number" min={1} max={365} value={days} onChange={e => setDays(e.target.value)} className="mt-1 w-full px-3 py-2 border rounded-lg" /></label>
      <div className="flex items-end"><button disabled={!gardenId || busy || !selected.length || !Number.isInteger(Number(days)) || Number(days)<1 || Number(days)>365} onClick={create} className="bg-green-600 disabled:opacity-50 text-white px-5 py-2 rounded-lg">Crea link</button></div>
    </div>
    {link && <p className="break-all rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Copia ora il link. Sarà visibile solo qui. <a className="underline" target="_blank" rel="noreferrer" href={link}>{link}</a></p>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {shares.length > 0 && <ul className="divide-y divide-gray-200 text-sm">
      {shares.map(share => <li key={share.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <span>{share.label || 'Senza nome'} · scade {dateIt(share.expires_at)} · letture {share.read_count}{share.last_read_at ? `, ultima ${dateIt(share.last_read_at)}` : ''}{share.revoked_at ? ' · revocato' : ''}</span>
        {!share.revoked_at && <button disabled={busy} onClick={() => revoke(share.id)} className="text-red-700 underline disabled:opacity-50">Revoca</button>}
      </li>)}
    </ul>}
  </section>
}

export default function ExportPage() {
  const { storageProvider } = useStorage()
  const [gardens, setGardens] = useState<Garden[]>([])
  const [gardenId, setGardenId] = useState('')
  const [dataset, setDataset] = useState<ExportDataset>('tasks')
  const [format, setFormat] = useState<ExportFormat>('csv')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [includeVoided,setIncludeVoided] = useState(false)
  const [v2,setV2]=useState(true)
  const notebook = dataset === 'campaign_notebook' || dataset === 'phyto_register_eu'
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const params=new URLSearchParams(window.location.search)
    const desired=datasets.find(d=>d.id===params.get('dataset'))
    const year=params.get('year')
    if(desired) setDataset(desired.id)
    if(year && /^\d{4}$/.test(year)) {
      setFrom(year+'-01-01')
      setTo(year+'-12-31')
    }
    storageProvider.getGardens({includeArchived:true}).then(items => {
      setGardens(items)
      const requested=params.get('garden_id')
      setGardenId(requested ? items.find(g=>g.id===requested)?.id ?? '' : items.find(g=>!g.archivedAt)?.id ?? items[0]?.id ?? '')
    }).catch(error => console.error('Error loading gardens for export:', error)).finally(() => setLoading(false))
  }, [storageProvider])

  const [calendarGarden,setCalendarGarden]=useState('')
  const [calendarError,setCalendarError]=useState(false)
  const [retryCalendar,setRetryCalendar]=useState(0)
  useEffect(()=>{
    let current=true
    setCalendarGarden('');setCalendarError(false)
    if(!gardenId||!notebook)return
    async function load(){
      const db=getSupabaseClient()
      if(!db)throw Error('Connessione non disponibile')
      const settings=await readNotebookSettings(db,gardenId,true)
      const requested=new URLSearchParams(window.location.search).get('year')
      const today=calendarDate(new Date().toISOString())
      const year=requested && /^[12]\d{3}$/.test(requested)?Number(requested):campaignYear(today,settings.campaign_start)
      const range=campaignPeriod(year,settings.campaign_start)
      if(current){setFrom(range.from);setTo(range.to);setCalendarGarden(gardenId)}
    }
    void load().catch(()=>{if(current)setCalendarError(true)})
    return ()=>{current=false}
  },[gardenId,notebook,retryCalendar])

  const authorityExport = (kind: 'pdf' | 'json') => {
    if (!gardenId) return
    window.location.assign(`/api/export/${kind}?${authorityExportParams(gardenId, new Date().toISOString()).toString()}`)
  }

  const startExport = () => {
    if (!gardenId) return
    const params = new URLSearchParams({ garden_id: gardenId, dataset })
    if(dataset==='campaign_notebook') params.set('registers','1')
    if (notebook && v2) params.set('schema','v2')
    if (notebook && includeVoided) params.set('includeVoided','true')
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    window.location.assign(`/api/export/${format}?${params.toString()}`)
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center text-gray-600">Caricamento export...</div>

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-4 py-6">
        <div className="max-w-5xl mx-auto">
          <ReturnBoundary fallback={null}><NotebookBack/></ReturnBoundary>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 flex items-center gap-3"><Download className="text-green-600" />Export autorizzato</h1>
          {dataset==='campaign_notebook' && <p className="mt-2 text-sm text-emerald-900">Il file comprende tutti gli appezzamenti dell’orto selezionato nel periodo indicato.</p>}
          <p className="text-gray-600 mt-1">File server-side per un singolo orto, con schema, periodo, fonti, timezone, checksum e audit.</p>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-4 space-y-6">
        <section className="bg-white rounded-lg shadow border border-gray-200 p-6 space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Orto autorizzato</label>
            <select aria-label="Orto autorizzato" value={gardenId} onChange={event => setGardenId(event.target.value)} className="w-full px-3 py-2 border rounded-lg">
              {!!gardens.length && !gardenId && <option value="">Seleziona un orto autorizzato</option>}
              {gardens.length === 0 && <option value="">Nessun orto disponibile</option>}
              <GardenOptions gardens={gardens}/>
            </select>
            <p className="mt-1 text-xs text-gray-500">Ogni file ha una verifica di accesso e una registrazione di scaricamento separate.</p>
          </div>

          <div>
            <p className="text-sm font-medium text-gray-700 mb-3">Dataset</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {datasets.map(item => <button key={item.id} aria-pressed={dataset === item.id} onClick={() => {setDataset(item.id);setIncludeVoided(false);if(format==='json' && !['campaign_notebook','phyto_register_eu'].includes(item.id)) setFormat('csv')}} className={`p-4 border-2 rounded-lg text-left ${dataset === item.id ? 'border-green-500 bg-green-50' : 'border-gray-200'}`}>
                <item.icon className="mb-2 text-green-700" size={22} /><div className="font-medium">{item.label}</div><div className="text-xs text-gray-600">{item.description}</div>
              </button>)}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="text-sm font-medium text-gray-700">Dal<input type="date" value={from} onChange={event => setFrom(event.target.value)} className="mt-2 min-w-0 w-full px-3 py-2 border rounded-lg" /></label>
            <label className="text-sm font-medium text-gray-700">Al<input type="date" value={to} min={from || undefined} onChange={event => setTo(event.target.value)} className="mt-2 min-w-0 w-full px-3 py-2 border rounded-lg" /></label>
          </div>

          {notebook && <div className="space-y-2 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={includeVoided} onChange={e=>setIncludeVoided(e.target.checked)}/>Includi trattamenti annullati e motivi</label>
            <p>Il file comprende tutti gli appezzamenti dell’orto nel periodo indicato. Può contenere CUAA e dati del patentino. Il download non invia dati al SIAN.</p>
            <label className="flex items-center gap-2"><input type="checkbox" checked={v2} onChange={e=>setV2(e.target.checked)}/>Versione 2 · Totali, integrazioni e dati storici. Richiede il database aggiornato.</label>
            {!v2 && <p className="text-sm text-amber-900">Versione 1 ridotta. Non include il totale calcolato e le integrazioni storiche della versione 2.</p>}
            <a className="inline-block text-green-800 underline" href={v2?'/schemas/ortomio-notebook-v2.json':'/schemas/ortomio-notebook-v1.json'} download>Scarica lo schema JSON</a>
          </div>}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {notebook && <button aria-pressed={format==='json'} onClick={()=>setFormat('json')} className={'rounded-lg border-2 p-4 '+(format==='json'?'border-green-500 bg-green-50':'border-gray-200')}><FileText className="mx-auto mb-2"/>JSON strutturato</button>}
            <button onClick={() => setFormat('csv')} className={`p-4 border-2 rounded-lg ${format === 'csv' ? 'border-green-500 bg-green-50' : 'border-gray-200'}`}><Database className="mx-auto mb-2" />CSV stabile</button>
            <button onClick={() => setFormat('pdf')} className={`p-4 border-2 rounded-lg ${format === 'pdf' ? 'border-green-500 bg-green-50' : 'border-gray-200'}`}><BarChart3 className="mx-auto mb-2" />PDF paginato</button>
          </div>

          {calendarError&&<p role="alert">Lettura della campagna non riuscita. <button onClick={()=>setRetryCalendar(n=>n+1)}>Riprova</button></p>}
          <div className="flex justify-end"><button disabled={!gardenId || (notebook && calendarGarden!==gardenId) || Boolean(from && to && from > to)} onClick={startExport} className="bg-green-600 disabled:opacity-50 text-white px-6 py-3 rounded-lg flex items-center gap-2"><Download size={20} />Esporta {format.toUpperCase()}</button></div>
        </section>

        {notebook && gardens.length>1 && calendarGarden===gardenId &&
          <NotebookBundle key={gardenId+dataset} gardens={gardens} selection={{dataset,from,to,includeVoided}}/>}

        <section aria-labelledby="authority-export"  className="bg-white rounded-lg shadow border border-gray-200 p-6 space-y-3">
          <h2 id="authority-export" className="text-lg font-semibold text-gray-900">Esporta per controllo</h2>
          <p className="text-sm text-gray-600">Registro fitosanitario degli ultimi 12 mesi, con i trattamenti annullati e i motivi. Controlla il periodo richiesto e prepara la consegna tempestivamente. Il termine di 10 giorni lavorativi riguarda solo le richieste elettroniche anticipate previste dall’art. 4, se anteriore alla scadenza della conversione. Ogni download è tracciato.</p>
          <div className="flex flex-wrap gap-3">
            <button disabled={!gardenId} onClick={() => authorityExport('pdf')} className="bg-green-600 disabled:opacity-50 text-white px-5 py-2 rounded-lg">PDF per controllo</button>
            <button disabled={!gardenId} onClick={() => authorityExport('json')} className="border border-green-600 disabled:opacity-50 text-green-800 px-5 py-2 rounded-lg">JSON leggibile da macchina</button>
          </div>
        </section>

        {gardenId&&<section className="space-y-3 rounded-lg border bg-white p-6">
          <h2 className="font-semibold">Copia privata di tutte le campagne</h2>
          <p className="text-sm">Include dati personali, revisioni, annullamenti, pratiche e impronte degli allegati per l’intero orto, indipendentemente dai filtri. Scarica gli originali separatamente da Controlli. Proteggi questa copia.</p>
          <a className="inline-block font-semibold text-emerald-800 underline" href={'/api/export/zip?garden_id='+encodeURIComponent(gardenId)}>Scarica ZIP privato</a>
        </section>}

        {gardenId && gardens.some(g=>g.id===gardenId && !g.archivedAt) && <ContractorAccess key={gardenId} gardenId={gardenId} />}

        <section className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-900">
          Il dossier certificazioni esclude eventi e documenti demo/simulati. Ogni export è registrato con garden, utente, dataset, periodo, schema, fonti, numero record e SHA-256. Nessun file viene prodotto se l'audit non può essere persistito.
        </section>
      </main>
    </div>
  )
}
