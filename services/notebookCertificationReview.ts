import {matchesNotebookParcel,type NotebookEntry} from './campaignNotebookService'
import {reviewDossier,type Evidence} from './notebookDossierReview'
import {registerFields,suggestedProofs,type Profile} from './notebookProfileChecks'

export function edition(profile:Profile,region:string,year:number){
 if(year!==2026)return
 if(profile==='GLOBALG.A.P.')return {
   versione:'IFA Smart FV v6.0 Sep22 · 21/03/2024',fonte:'https://documents.globalgap.org/documents/240321_IFA_Smart_checklist_FV_v6_0_Sep22_protected_en.xlsx',
   sections:['32.02.01','29.01.01-06','30.06.02'],
   proofs:['32.02.01 · Responsabile tecnico e date finali','32.02.02 · Meteo o coltura coperta','30.06.01 · Fabbisogno idrico','29.01.07 / 30.06.03 / 32.02.03 · Metriche aziendali']}
 if(profile==='SQNPI'&&region==='Umbria')return {
   versione:'SQNPI 2026 · All. B Umbria Rev.1 · LGNPC rev.12',fonte:'https://www.regione.umbria.it/documents/18/26370829/Allegato%2BB_LGNPC_2026_Rev.1_UMBRIA.pdf/d3647402-401b-41eb-8954-1dd41fc1edfe',
   sections:['0.1','0.2','0.3','0.4'],
   proofs:['0.3 · Meteo se previsto','0.4 · Materiale di moltiplicazione','0.5 · Conservazione registri','0.6 · Registro di magazzino']}
}

export function certificationProofs(profile:Profile,region:string,year:number){
 return [...suggestedProofs(profile),...(edition(profile,region,year)?.proofs??[]).map(voce=>({voce,categoria:'Altra prova',riferimento:''}))]
}

export function certificationReview(raw:string,rows:Evidence[],year:number,at:string,region:string,crop:string,plot:string,entries:NotebookEntry[],profile:Profile){
 const spec=edition(profile,region,year)
 const draft=JSON.parse(raw)
 if(!spec||profile!==draft.profilo||draft.versione!==spec.versione||draft.fonte!==spec.fonte||
   draft.dal!=='2026-01-01'||draft.al!=='2026-12-31')throw Error('Edizione non compatibile')
 const required=certificationProofs(profile,region,year)
 // Keep missing references visible without matching a placeholder in the archive.
 const empty=new Set<number>()
 const requisiti=draft.requisiti.map((r:{riferimento:string},i:number)=>{
   if(r.riferimento.trim())return r
   empty.add(i)
   return {...r,riferimento:'-'}
 })
 const {m,checks}=reviewDossier(JSON.stringify({...draft,requisiti}),rows,year,at,region,crop,plot)
 const documents=checks.map((r,i)=>empty.has(i)?{...r,riferimento:'',ids:'',esito:'Prova mancante'}:r)
 for(const r of required){
   if(!documents.some(d=>d.voce===r.voce&&d.categoria===r.categoria))documents.push({...r,ids:'',esito:'Voce omessa'})
 }
 const gap=profile==='GLOBALG.A.P.'
 const latest=new Map<string,NotebookEntry>()
 for(const e of entries){
   const id=e.sourceTable+'/'+e.sourceId+'/'+e.kind
   const prev=latest.get(id)
   if(!prev||Number(e.details.revision_no??0)>Number(prev.details.revision_no??0)||
      (e.details.voided_at&&Number(e.details.revision_no??0)===Number(prev.details.revision_no??0)))latest.set(id,e)
 }
 const scoped=[...latest.values()].filter(e=>!e.details.voided_at&&matchesNotebookParcel(e,plot)&&
   (!e.crop.trim()||e.crop.trim().toLowerCase()===m.coltura.toLowerCase())).sort((a,b)=>a.date.localeCompare(b.date))
 const events=scoped.filter(e=>e.date>=m.dal&&e.date<=at)
 const excluded=scoped.length-events.length
 const records=events.map(e=>{
   const d=e.details
   const fields:Record<string,unknown>={data:e.date,coltura:e.crop,unità:e.productionUnits?.map(u=>u.id).join(', ')||e.parcelId}
   const notes:string[]=[]
   if((e.productionUnits?.length??0)>1)notes.push('Quantità condivise fra unità, non ripartite')
   let section=spec.sections[3]??'Contesto'
   if(e.kind==='Trattamento'){
     section=spec.sections[0]
     const row=registerFields([e],profile)[0]
     Object.assign(fields,row.fields,{sostanza:d.active_ingredient,carenzaGiorni:d.pre_harvest_interval_days})
     if(typeof fields.ettari==='number'&&typeof fields.doseHa==='number')fields.quantità=Number((fields.ettari*fields.doseHa).toPrecision(12))
     else Object.assign(fields,{doseOriginale:d.dosage,unitàDose:d.dosage_unit})
     if(row.missing.length)notes.push('Registro incompleto · '+row.missing.join(', '))
     if(row.conditional.length)notes.push('Se pertinenti · '+row.conditional.join(', '))
     if(gap)notes.push('Verificare fine intervento, nominativi completi, autorizzazione tecnica, tipo attrezzatura e meteo (32.02.02).')
   }else if(e.kind==='Concimazione'){
     section=spec.sections[1]
     const f=e.fertilization
     Object.assign(fields,{prodotti:f?f.products.map(p=>p.name+' '+p.quantity+' '+p.unit).join(', '):d.fertilizer_name,
       tipo:d.fertilizer_type,operatore:f?f.operators.map(o=>o.name).join(', '):d.operator_name,metodo:d.application_method})
     if(!f)Object.assign(fields,{dose:d.dosage,unitàDose:d.dosage_unit})
     else notes.push('Riscontrare tipo e dose per singolo prodotto')
   }else if(e.kind==='Irrigazione'){
     section=spec.sections[2]
     Object.assign(fields,{acqua:d.liters_applied??d.quantity,misura:d.liters_applied!=null?'L':d.unit,metodo:d.method})
     notes.push(gap?'Confrontare con il fabbisogno':'Controllare dati meteo se previsti')
   }else Object.assign(fields,{operazione:e.title,dettaglio:d.operationDetails||d.work_type||d.variety||d.plants_count||d.quantity})
   const missing=Object.keys(fields).filter(k=>!String(fields[k]??'').trim())
   if(missing.length)notes.unshift('Da integrare · '+missing.join(', '))
   return {section,id:e.sourceTable+'/'+e.sourceId,revision:d.revision_no,kind:e.kind,fields,notes}
 })
 const absent=spec.sections.filter(s=>!records.some(r=>r.section===s&&r.fields.coltura))
 return {m,documents,records,absent,plot,at,excluded}
}

export async function certificationPdf(result:ReturnType<typeof certificationReview>,garden:string){
 const [{jsPDF},{autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')])
 const pdf=new jsPDF({orientation:'landscape'})
 const {m,at,plot,documents,records,absent}=result
 pdf.setFontSize(12)
 pdf.text(m.profilo+' - '+m.versione,14,13)
 pdf.setFontSize(9)
 pdf.text([garden+' / '+plot+' / '+m.regione+' / '+m.campagna+' / '+at+' / Fuori periodo o successive alla verifica: '+result.excluded,
   'Riscontro del registro, senza attestazione. Coltura assente = attribuzione da verificare. Sezioni senza dati attribuiti: '+(absent.join(', ')||'-')],14,19)
 autoTable(pdf,{startY:30,styles:{fontSize:8,overflow:'linebreak'},columnStyles:{0:{cellWidth:45},1:{cellWidth:60},2:{cellWidth:100}},
 head:[['Sezione','Riferimento','Dati','Verifica']],body:[
   ['Coltura',m.coltura,m.fonte,m.dal+' / '+m.al],
   ...documents.map(d=>[d.voce,d.categoria+' '+d.riferimento,d.ids,d.esito]),
   ...records.map(r=>[r.section+' '+r.kind,r.id+' rev. '+(r.revision??'-'),Object.entries(r.fields).map(([k,v])=>k+' = '+(v??'-')).join(' | '),r.notes.join(' / ')||'Verificare contenuto'])
 ]})
 return pdf
}
