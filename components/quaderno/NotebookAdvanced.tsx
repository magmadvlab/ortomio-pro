'use client'
import {useState} from 'react'
import {planClient} from './PlanList'
import {calendarDate} from '@/services/qdcaCompliance'

import regions from '@/data/notebookRegions.json'
import {profiles,reviewDossier,reusableTemplate,type SavedTemplate,type Evidence} from '@/services/notebookDossierReview'
import {regionalEditions,regionalScreen} from '@/services/notebookRegionalEditions'
import {certificationProofs,certificationReview,certificationPdf,edition} from '@/services/notebookCertificationReview'
import {blankSheets,compareRegisters,registerEdition} from '@/services/notebookRegisterComparison'
import {ageaModel,conditionalityPdf} from '@/services/notebookConditionality'
import {ecoReview,ecoMeasures,ecoEdition} from '@/services/notebookEcoReview'
import {guide,suggestedProofs,registerFields,type Profile} from '@/services/notebookProfileChecks'
import type {NotebookEntry} from '@/services/campaignNotebookService'
import {saveLedger} from '@/services/notebookLedger'

export function NotebookAdvanced({garden,year,parcel,entries,ecoEnabled}:{ecoEnabled:boolean;entries:NotebookEntry[];parcel:string;garden:string;year:number}){
  const [profile,setProfile]=useState<Profile>('Trattamenti')
  const [region,setRegion]=useState('')
  const [crop,setCrop]=useState('')
  const [models,setModels]=useState<SavedTemplate[]>([])
  const [choice,setChoice]=useState('')
  const preset=regionalEditions.find(r=>r.versione===choice)
  const selectedModel=preset?{...preset,requisiti:suggestedProofs('Produzione integrata')}:models.find(x=>x.id===choice)?.model
  const regional=regions[region as keyof typeof regions]
  const eco=year===2026&&profile.startsWith('ECO ')
  const [useCcpb,setUseCcpb]=useState(false)
  const sheets=profile==='BIO'&&!useCcpb?undefined:registerEdition(profile,region,year)
  const conditionality=profile==='Condizionalità'&&year===2026?ageaModel:undefined
  const standard=edition(profile,region,year)
  const regionalProfile=profile==='Produzione integrata'
  const reference=regionalProfile?{...guide(profile),title:region?region+' · fonti agronomiche 2026':'Seleziona la regione',url:year===2026?regional||'':''}:guide(profile)
  async function loadModels(candidate?:unknown){
    const {data,error}=await planClient().rpc('company_notebook_models',{p_garden:garden,p_campaign:year,p_model:candidate??null})
    if(error||!Array.isArray(data))throw Error(error?.message||'models')
    setModels(data)
  }
  const [rows,setRows]=useState<Evidence[]>()
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const [at,setAt]=useState(()=>calendarDate(new Date().toISOString()))
  return <details className="mb-4 rounded-xl border p-4 text-sm">
    <summary className="cursor-pointer font-semibold">PRO Avanzato · verifica del fascicolo aziendale</summary>
    <p className="my-2">Tutti i documenti correnti dell’orto nella campagna {year}, anche senza collegamento. Il controllo segnala lacune documentali, senza attestare certificazioni.</p>
    <button className="rounded border px-3 py-2" disabled={busy} onClick={async()=>{
      setBusy(true);setRows(undefined);setMessage('');setModels([]);setChoice('');setCrop('');setRegion('')
      try{
        const {data,error}=await planClient().rpc('notebook_advanced_dossier',{p_garden:garden,p_campaign:year})
        if(error)throw error
        if(!Array.isArray(data))setMessage('Modulo non attivo o permesso insufficiente. Il fascicolo ordinario rimane disponibile.')
        else {
          setRows(data)
          try{await loadModels()}catch{setMessage('Modelli aziendali non disponibili. Puoi usare un modello manuale.')}
        }
      }catch{setMessage('Verifica non disponibile. Riprova.')}
      finally{setBusy(false)}
    }}>{busy?'Verifica in corso…':'Rileggi e verifica il fascicolo'}</button>
    <p role="status">{message}</p>
    {rows&&<div className="mt-3 space-y-2">
      <label>Verifica alla data <input className="rounded border p-1" type="date" value={at} onChange={e=>setAt(e.target.value)}/></label>
      <form className="grid gap-2" onSubmit={async e=>{
        e.preventDefault()
        const values=new FormData(e.currentTarget)
        const field=(k:string)=>String(values.get(k)??'')
        setBusy(true);setMessage('')
        try{
          const draft=JSON.parse(field('model'))
          if(draft.coltura==='')draft.coltura=crop.trim()
          const raw=JSON.stringify(draft)
          const action=(e.nativeEvent as SubmitEvent).submitter?.getAttribute('value')
          if(action==='save'){
            const candidate=reusableTemplate(raw,region,crop,year,profile)
            try{
              await loadModels(candidate)
              setMessage('Modello aziendale salvato. Misure e riferimenti delle prove restano esclusi.')
            }catch(err){
              setMessage(String(err).includes('version_conflict')?'Questa versione è già utilizzata. Indica una nuova versione.':'Salvataggio non disponibile. Controlla i permessi e il modello.')
            }
            return
          }
          const {data,error}=await planClient().rpc('notebook_advanced_dossier',{p_garden:garden,p_campaign:year})
          if(error||!Array.isArray(data)){setRows(undefined);setMessage('Verifica permessi e attivazione.');return}
          setRows(data)
          if(action==='pdf'){
            if(field('plot')!==parcel)throw Error()
            const result=certificationReview(raw,data,year,at,region,crop,parcel,entries,profile)
            const pdf=await certificationPdf(result,garden)
            pdf.save('riscontro-'+profile+'-'+year+'.pdf')
            setMessage('Scaricato il confronto di '+result.records.length+' operazioni. Verifica le attribuzioni e le prove indicate nel fascicolo.')
            return
          }
          const {m,checks}=reviewDossier(raw,data,year,at,field('region'),field('crop'),field('plot').trim(),eco||!!conditionality||!!sheets)
          const selected=entries.filter(e=>e.crop.trim().toLowerCase()===m.coltura.trim().toLowerCase())
          if(profile!==m.profilo||(!ecoEnabled&&profile.startsWith('ECO '))){setMessage('Il profilo selezionato non coincide con il modello o è disattivato.');return}
          if(action==='agea'&&conditionality&&field('plot')===parcel){
            const pdf=await conditionalityPdf({m,checks},at,garden,parcel)
            pdf.save('condizionalita-AGEA-2026.pdf')
            setMessage('Scaricato il confronto dei 20 criteri e delle prove di supporto.')
            return
          }
          if(action==='register'&&sheets&&field('plot')===parcel){
            try{
              const output=compareRegisters({m,checks},field('sheets'),entries,garden,parcel,at)
              saveLedger('schede-'+profile+'-'+year,output)
              setMessage('Scaricato il confronto. Riscontra le righe con i documenti originali e verifica le voci non pertinenti.')
            }catch{setMessage('Verifica edizione e prova di adesione valida sulla particella. Controlla campi, date e righe duplicate nelle schede.')}
            return
          }
          const advice=reference
          const notes=[advice.scope,...regionalScreen(m,at),...ecoReview({m,checks},at)]
          if(regionalProfile&&year!==2026)notes.push('Nessuna fonte preimpostata per questa campagna. Verificare il disciplinare locale.')
          if(profile==='Misura 214'||profile==='Misura 10')notes.push('Riferimento storico. Verificare il bando e gli anni di impegno, nessuna applicazione automatica.')
          if(!selected.length)notes.push('Nessuna registrazione corrispondente alla coltura')
          const events=registerFields(selected,m.profilo)
          if(['Trattamenti','GLOBALG.A.P.','SQNPI','Produzione integrata'].includes(m.profilo)&&!events.length)notes.push('Nessun trattamento da confrontare')
          saveLedger('riscontro-documentale',[
            ['Orto','Particella','Data','Campagna','Regione','Coltura','Profilo','Fonte','Versione','Voce','Categoria','Riferimento','Esito documentale','Documenti'],
            ...checks.map(r=>[garden,field('plot'),at,year,m.regione,m.coltura,m.profilo,m.fonte,m.versione,r.voce,r.categoria,r.riferimento,r.esito,r.ids]),
            ...notes.map(note=>[garden,parcel,at,year,m.regione,m.coltura,m.profilo,advice.url,advice.title,'Promemoria','','',note,'']),
            ...events.map(e=>[garden,parcel,at,year,m.regione,m.coltura,m.profilo,advice.url,String(e.revision??''),'Trattamento',JSON.stringify(e.fields),e.id,
              e.missing.length?'Mancano '+e.missing.join(', '):'Campi di base presenti',e.conditional.length?'Se pertinenti verificare '+e.conditional.join(', '):''])
          ])
          setMessage(notes.join(' / ')+' · '+checks.map(r=>r.voce+' · '+r.esito).join(' / '))
        }catch{setMessage('Controlla il modello JSON, il periodo, la regione, la coltura e l’identificativo della particella.')}
        finally{setBusy(false)}
      }}>
        <p>Confronto documentale facoltativo. Usa un modello datato del tecnico per uno dei profili {profiles.join(', ')}. Le voci iniziali sono promemoria. Adattale alle prove applicabili e indica i riferimenti dei documenti collegati alla particella.</p>
        <label>Modelli della mia azienda · {year}
          <select className="block w-full border" disabled={busy} value={choice} onChange={e=>{
            const regionalModel=regionalEditions.find(r=>r.versione===e.target.value)
            const saved=regionalModel?{...regionalModel,profilo:'Produzione integrata' as const}:models.find(x=>x.id===e.target.value)?.model
            setChoice(e.target.value);setMessage('')
            if(saved){setUseCcpb(saved.versione===registerEdition('BIO',saved.regione,year)?.versione);setRegion(saved.regione);setCrop(saved.coltura);setProfile(saved.profilo)}
          }}>
            <option value="">Nuovo modello</option>
            {regionalEditions.filter(r=>r.campagna===year).map(r=><option key={r.versione} value={r.versione}>Scheda regionale · {r.versione}</option>)}
            {models.filter(x=>ecoEnabled||!x.model.profilo.startsWith('ECO ')).map(x=><option key={x.id} value={x.id}>
              {x.model.regione} · {x.model.coltura} · {x.model.profilo} · {x.model.versione} ({x.model.dal} – {x.model.al})
            </option>)}
          </select>
        </label>
        <label>Regione o provincia autonoma
          <select required disabled={busy} name="region" className="block w-full border" value={region} onChange={e=>{setRegion(e.target.value);setChoice('');setMessage('')}}>
            <option value="">Seleziona territorio</option>
            {Object.keys(regions).map(r=><option key={r}>{r}</option>)}
          </select>
        </label>
        <label>Profilo <select name="profile" className="border" value={profile} disabled={busy} onChange={e=>{setUseCcpb(false);setProfile(e.target.value as Profile);setChoice('');setMessage('')}}>
          {profiles.filter(p=>ecoEnabled||!p.startsWith('ECO ')).map(p=><option key={p}>{p}</option>)}
        </select></label>
        {profile==='BIO'&&year===2026&&<label><input type="checkbox" checked={useCcpb} disabled={busy} onChange={e=>{setUseCcpb(e.target.checked);setChoice('')}}/> Usa le tre schede CCPB per questo confronto</label>}
        {sheets?<a target="_blank" rel="noreferrer" className="underline" href={sheets.fonte}>{sheets.versione}</a>:reference.url?<a target="_blank" rel="noreferrer" className="underline" href={reference.url}>{reference.title}</a>:<p>Seleziona il territorio o inserisci la fonte dell’annata richiesta.</p>}
        {!regionalProfile&&region&&year===2026&&<a target="_blank" rel="noreferrer" className="underline" href={regional}>Produzione integrata · {region} 2026</a>}
        <p>{reference.scope}. Verifica che il riferimento sia applicabile alla campagna. Cambiare profilo rigenera il modello. Se il campo coltura del JSON è vuoto verrà usata la coltura indicata sopra il modello.</p>
        <label>Coltura <input required value={crop} onChange={e=>setCrop(e.target.value)} name="crop" className="border"/></label>
        <label>ID particella <input readOnly required value={parcel} placeholder="Seleziona appezzamento" name="plot" className="border"/></label>
        {eco&&<p>Indica 1 per sì, 0 per no, null per dato mancante o non pertinente. Compila le quantità nelle unità del manuale e i riferimenti delle prove applicabili. Il CSV distingue dichiarazioni e documenti.</p>}
        {regionalProfile&&<p>Le schede regionali confrontano l’azoto del piano per il melo. Indica resa in t/ha, azoto in kg/ha, inProduzione e deroga (1 sì, 0 no). Le date delimitano il confronto della versione. Controlla le variazioni successive con il tecnico.</p>}
        <label>Modello JSON<textarea key={profile+region+choice+useCcpb} required maxLength={250000} name="model" rows={8} className="w-full border" defaultValue={JSON.stringify({...(preset?{}:selectedModel),profilo:profile,fonte:selectedModel?.fonte??standard?.fonte??sheets?.fonte??reference.url,versione:selectedModel?.versione??standard?.versione??sheets?.versione??conditionality?.versione??(eco?ecoEdition:''),misure:conditionality?.misure??(regionalProfile?{resaTHa:null,azotoPianoKgHa:null,inProduzione:null,deroga:null}:ecoMeasures(profile)),regione:region,coltura:selectedModel?.coltura??crop,campagna:year,dal:selectedModel?.dal??sheets?.dal??conditionality?.dal??(standard?'2026-01-01':eco?'2026-06-30':''),al:selectedModel?.al??sheets?.al??conditionality?.al??(standard||eco?'2026-12-31':''),requisiti:selectedModel?.requisiti??sheets?.requisiti??conditionality?.requisiti??(eco?Object.keys(ecoMeasures(profile)??{}).map(voce=>({voce,categoria:'Altra prova',riferimento:''})):certificationProofs(profile,region,year))},null,2)}/></label>
        <p>Salva una versione per l’azienda senza i riferimenti dei documenti o le misure della particella. Cambiare territorio o modello rigenera il testo.</p>
        {sheets&&<details key={profile+region+choice}>
          <summary>Confronta registri · {sheets.versione}</summary>
          <a className="underline" target="_blank" rel="noreferrer" href={sheets.fonte}>Modelli di riferimento</a>
          <p>Usa questa edizione solo se pertinente. Indica nel modello il riferimento della prova «{sheets.proof}» collegata alla particella. Per il confronto inserisci le righe originali in JSON, con date AAAA-MM-GG. I dati qui inseriti non vengono salvati. Cambiando modello perderai le righe.</p>
          <label>Schede di confronto<textarea name="sheets" maxLength={250000} className="w-full border" rows={10} defaultValue={JSON.stringify(blankSheets(sheets),null,2)}/></label>
          <button type="submit" value="register" disabled={busy||!parcel} className="rounded border p-2">Confronta registri e scarica CSV</button>
        </details>}
        {conditionality&&<>
          <p>Indica entrambe le superfici della domanda aziendale in ettari. Per ogni codice usa 1 se applicabile, 0 se escluso con motivazione, null se da valutare. Indica i documenti collegati alla particella.</p>
          <button type="submit" value="agea" disabled={busy||!parcel} className="rounded border p-2">Confronta e stampa {conditionality.versione}</button>
        </>}
        {standard&&<>
          <p>Per il PDF mantieni fonte, versione e periodo del modello iniziale. Le prove senza riferimento e gli interventi privi di coltura restano da verificare.</p>
          <button type="submit" value="pdf" disabled={busy} className="rounded border p-2">Confronta e stampa {standard.versione}</button>
        </>}
        <button type="submit" value="save" disabled={busy} className="rounded border p-2">Salva modello aziendale</button>
        <button disabled={busy||!parcel} className="rounded border p-2">Confronta e scarica CSV</button>
      </form>
      <p>{rows.length} documenti · {rows.filter(r=>!r.links).length} senza collegamenti</p>
      <ul>{rows.map(r=><li key={r.id} className="border-t py-2">{r.category} · {r.title} · {r.reference||'Riferimento mancante'} · {r.links} collegamenti · {
        !at?'Scegli una data':r.until&&at>r.until?'Scaduto':r.from&&at<r.from?'Non ancora valido':
        !r.until||!r.from?'Periodo incompleto':'Data compresa nel periodo dichiarato'}</li>)}</ul>
    </div>}
  </details>
}
