'use client'
import {identifyZone} from '@/services/notebookVulnerableZones'
import sources from '@/data/notebookSources.json'
import {useRef,useState} from 'react'
import {planPages} from '@/services/cultivationPlan'
import {planClient} from './PlanList'
import {parseTechnicalFile,type TechnicalDoc,technicalReview,type Review} from '@/services/notebookTechnicalReview'
import {saveLedger} from '@/services/notebookLedger'
import type {NotebookEntry,NotebookData} from '@/services/campaignNotebookService'
import type {CampaignPeriod} from '@/services/notebookCampaign'
import {catalogNumber,type OfficialProduct} from '@/services/ministryCatalog'

export function NotebookTechnicalReview({garden,entries,period,parcel,logs,nitrates}:{garden:string;entries:NotebookEntry[];period:CampaignPeriod;parcel:string;logs:NotebookData['fertilizer_application_logs'];nitrates:boolean}){
  const [results,setResults]=useState<Review[]>()
  const [error,setError]=useState('')
  const mapFile=useRef<HTMLInputElement>(null)
  const technicalFile=useRef<HTMLInputElement>(null)
  const attempt=useRef(0)
  function template(){
    const dates={fonte:'',dal:'',al:''}
    const unique=<T,>(values:T[])=>Array.from(new Map(values.map(v=>[JSON.stringify(v),v])).values())
    const fitosanitari=unique(entries.filter(e=>e.kind==='Trattamento').map(e=>({...dates,
      numero:catalogNumber(String(e.details.registration_number??'')),coltura:e.crop,avversita:e.details.target_pest??'',
      unita:'',ammesso:null,bio:null,minHa:null,maxHa:null,maxAnnoHa:null,passaggiAnno:null,giorni:null,rameGrammiPerUnita:null,etichetta:'',sds:null})))
    const concimi=unique(entries.flatMap(e=>e.fertilization?.products.map(p=>({...dates,idProdotto:p.inventoryId,bio:null,registroMasaf:'',fabbricanteMasaf:'',borlandaAmmoniacale:null}))??[]))
    const piani=unique(entries.filter(e=>e.kind==='Concimazione'&&e.parcelId).map(e=>({...dates,appezzamento:e.parcelId,regione:'',zona:'',npk:{N:null,P:null,K:null},pianoNRefluiHa:null,limiteNRefluiHa:null})))
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify({orto:garden,storicoDal:null,fitosanitari,concimi,piani},null,2)],{type:'application/json'}))
    a.download='fonti-quaderno.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  return <details className="mb-4 space-y-3 rounded-xl border p-4 text-sm">
    <summary className="cursor-pointer font-semibold">Confronto con etichette e piani aziendali</summary>
    <p>Il modello contiene i riferimenti di tutto lo storico dell’orto. Completa le fonti per data come indicato nel manuale e rimuovi le righe non documentate. Il file rimane sul dispositivo. I risultati riguardano il filtro corrente.</p>
    <details><summary>Fonti istituzionali e modelli di riferimento</summary>
      <p>Verifica la versione valida alla data dell’intervento. I collegamenti storici servono per le campagne precedenti.</p>
      {sources.map(s=><a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="block underline">{s.title}</a>)}
    </details>
    <p>Riscontro BIO limitato agli estratti disponibili alla data esatta. Catalogo sincronizzato per identità e stato, estratto locale dello zolfo monocomponente al 14/12/2026 (Ministero della Salute, IODL 2.0) e 1.778 voci MASAF alle date dei decreti del 19/02, 27/05 e 10/09/2026. Per altre date, miscele e prodotti serve una verifica sulle fonti aggiornate.</p>
    <a className="block underline" target="_blank" rel="noreferrer" href="https://www.masaf.gov.it/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/17462">Decreti e aggiornamenti MASAF</a>
    <button className="underline" onClick={template}>Scarica modello JSON</button>
    {nitrates&&parcel&&<label className="block">Cartografia nitrati facoltativa · prima del file tecnico
      <input ref={mapFile} className="block max-w-full" type="file" accept=".geojson,.json" onChange={()=>{
        attempt.current++;setResults(undefined);setError('');if(technicalFile.current)technicalFile.current.value=''
      }}/>
      Usa un estratto GeoJSON WGS84 con zona ZVN o NON_ZVN. Consulta il manuale per i metadati.
    </label>}
    <label className="block">Carica fonti verificate<input ref={technicalFile} className="block max-w-full" type="file" accept=".json" onChange={async e=>{
      const id=++attempt.current
      const file=e.target.files?.[0]
      setResults(undefined);setError('')
      if(!file)return
      try{
        if(file.size>2*1024*1024)throw Error('Massimo 2 MB.')
        const raw=await file.text()
        if(id!==attempt.current)return
        const input=parseTechnicalFile(JSON.parse(raw),garden)
        const map=mapFile.current?.files?.[0]
        let location
        if(map&&parcel&&nitrates){
          if(map.size>4000000)throw Error('Cartografia troppo grande. Ritaglia un estratto locale.')
          const db=planClient()
          const plans=await planPages<{graphic_rows:unknown}>(offset=>db.from('notebook_crop_plan_imports')
            .select('graphic_rows').eq('garden_id',garden).not('graphic_rows','is',null).order('id').range(offset,offset+99))
          location=identifyZone(JSON.parse(await map.text()),plans.map(p=>p.graphic_rows),parcel,period)
          if(id!==attempt.current)return
        }
        let docs:TechnicalDoc[]|undefined
        try{
          const db=planClient()
          docs=await planPages<TechnicalDoc>(offset=>db.from('notebook_documents')
            .select('id,category,valid_from,valid_until,reference,notebook_document_links(target_table,target_id)')
            .eq('garden_id',garden).in('category',['Etichetta','Scheda di sicurezza (SDS)']).order('id').range(offset,offset+99))
        }catch{if(id===attempt.current)setError('Fascicolo non disponibile. Confronto limitato al file caricato.')}
        const catalog=new Map<string,OfficialProduct>()
        const numbers=[...new Set(input.fitosanitari.map(r=>catalogNumber(r.numero)).filter(n=>/^\d{6}$/.test(n)))]
        try{
          for(let offset=0;offset<numbers.length;offset+=100){
            if(id!==attempt.current)return
            const {data,error}=await planClient().from('phyto_catalog')
              .select('registration_number,name,active_ingredient,status,authorization_expires,revoked_from,source_date')
              .in('registration_number',numbers.slice(offset,offset+100))
            if(error)throw error
            for(const item of data??[])catalog.set(item.registration_number,item)
          }
        }catch{if(id===attempt.current)setError(prev=>[prev,'Catalogo ministeriale non disponibile per tutte le voci.'].filter(Boolean).join(' '))}
        if(id===attempt.current)setResults(technicalReview(entries,input,period,parcel,logs,nitrates,docs,location,catalog))
      }catch(err){if(id===attempt.current)setError(err instanceof Error?err.message:'File non leggibile')}
    }}/></label>
    {error&&<p role="alert">{error}</p>}
    {results&&<>
      <p>Confronto sui dati forniti. Nessuna autorizzazione automatica. I cumulati sono per anno solare, fino al giorno indicato incluso. Verifica le fonti e la completezza dello storico.</p>
      {results.length?<button className="underline" onClick={()=>saveLedger('confronto-'+period.to,[['Evento','Data','Unità','Voce','Osservazioni'],...results.map(r=>[r.event,r.date,r.plot,r.title,r.notes.join(' · ')])])}>Esporta confronto CSV</button>:<p>Nessun intervento pertinente.</p>}
      <ul>{results.map(r=><li className="border-t py-2" key={r.event}><strong>{r.date} · {r.plot} · {r.title}</strong>
        {r.documents?.map(doc=>doc.id&&<a key={doc.id} className="block underline" target="_blank" rel="noreferrer" href={'/api/quaderno/documents?garden='+encodeURIComponent(garden)+'&id='+encodeURIComponent(doc.id)}>Apri {doc.category}</a>)}
        {r.notes.map((note,i)=><p key={i}>{note}</p>)}</li>)}</ul>
    </>}
  </details>
}
