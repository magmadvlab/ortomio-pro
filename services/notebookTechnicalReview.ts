import {organicFertilizer,organicTreatment} from './notebookOrganicReview'
import type {ZoneEvidence} from './notebookVulnerableZones'
import {measuredAreas} from './notebookAreaReport'
import {nutrientMasses} from './notebookNutrients'
import {z} from 'zod'
import type {NotebookEntry} from './campaignNotebookService'
import {matchesNotebookParcel} from './campaignNotebookService'
import {catalogNumber,type OfficialProduct} from './ministryCatalog'
import {treatmentWorkKey} from './notebookReview'
import {detailOf,totalApplied} from './notebookChecks'
import {inCampaign,type CampaignPeriod} from './notebookCampaign'
import {fertilizerMovements,notebookNitrateControl} from './notebookNitrateControl'
import type {NotebookData} from './campaignNotebookService'

const text=z.string().trim().min(1).max(300)
const positive=z.number().positive()
const dates={fonte:text,dal:z.iso.date(),al:z.iso.date()}
const dated=(r:{dal:string;al:string})=>r.dal<=r.al
const rule=z.strictObject({...dates,numero:text,coltura:text,avversita:text,unita:z.enum(['kg','L']),
  ammesso:z.boolean(),bio:z.boolean().nullable(),minHa:z.number().nonnegative(),maxHa:positive,
  maxAnnoHa:positive.nullable(),passaggiAnno:z.number().int().positive().nullable(),
  giorni:z.number().int().nonnegative().nullable(),rameGrammiPerUnita:z.number().nonnegative().nullable(),
  etichetta:text,sds:text.nullable(),
}).refine(r=>dated(r)&&r.minHa<=r.maxHa)
const plan=z.strictObject({...dates,regione:z.string().trim().max(200).optional(),npk:z.strictObject({N:z.number().nonnegative(),P:z.number().nonnegative(),K:z.number().nonnegative()}).optional(),appezzamento:text,zona:text,pianoNRefluiHa:z.number().nonnegative().nullable(),limiteNRefluiHa:z.number().nonnegative().nullable()}).refine(dated)
const input=z.strictObject({
  orto:text,storicoDal:z.iso.date().nullable(),
  fitosanitari:z.array(rule).max(2000),
  concimi:z.array(z.strictObject({...dates,idProdotto:text,bio:z.boolean().nullable(),registroMasaf:z.string().trim().max(40).optional(),fabbricanteMasaf:z.string().trim().max(40).optional(),borlandaAmmoniacale:z.boolean().nullable().optional()}).refine(dated)).max(2000),
  piani:z.array(plan).max(500),
})
export type TechnicalFile=z.infer<typeof input>
export function parseTechnicalFile(data:unknown,garden:string){
  const result=input.safeParse(data)
  if(!result.success)throw Error('Dati tecnici non validi · '+result.error.issues[0].path.join('.'))
  if(result.data.orto!==garden)throw Error('Il file è riferito a un altro orto.')
  return result.data
}
const normalized=(value:unknown)=>String(value??'').trim().toLowerCase()
const numberOf=(e:NotebookEntry)=>catalogNumber(String(e.details.registration_number??''))
const valid=(date:string,r:{dal:string;al:string})=>r.dal<=date&&date<=r.al
const display=(value:number)=>value.toLocaleString('it-IT',{maximumFractionDigits:5})
const day=(date:string)=>Date.parse(date+'T00:00:00Z')/86400000
const unique=<T>(values:T[])=>values.length===1?values[0]:undefined
const full=(e:NotebookEntry)=>e.parcelId&&Number(e.details.area_treated)>0&&e.details.area_treated===e.details.registered_parcel_sqm
function applied(e:NotebookEntry,unit:string){
  const amount=totalApplied(e.details)
  const sqm=e.details.area_treated
  if(e.details.use_type==='sementi'||e.details.use_type==='ambiente_chiuso'||!amount||unit!==amount.unit||
     typeof sqm!=='number'||!(sqm>0))return null
  return Number((amount.value*10000/sqm).toPrecision(13))
}

function fieldShares(entry:NotebookEntry){
  const units=entry.productionUnits
  if(!units || units.length<2)return entry.parcelId ? [{id:entry.parcelId,name:entry.parcel,share:null}] : []
  const detail=detailOf(entry.details)
  const ids=new Set(units.map(u=>u.id))
  const area=Number(entry.details.area_treated)
  const shares=units.map(u=>({...u,share:Number(detail['sqm_'+u.id])}))
  if(entry.details.book_recheck || ids.size!==units.length || !Number.isFinite(area) ||
    Object.keys(detail).some(k=>k.startsWith('sqm_')&&!ids.has(k.slice(4))) ||
    shares.some(u=>!u.id || !Number.isFinite(u.share) || u.share<=0) ||
    Math.abs(shares.reduce((sum,u)=>sum+u.share,0)-area)>1e-8)return []
  return shares
}

export type TechnicalDoc={id:string;category:string;valid_from:string|null;valid_until:string|null;reference:string|null;notebook_document_links:{target_table:string;target_id:string}[]}
export function applicationDocs(docs:TechnicalDoc[],entry:NotebookEntry,label:string,sds:string|null){
 const eligible=docs.filter(d=>d.valid_from&&d.valid_until&&d.valid_from<=entry.date&&entry.date<=d.valid_until&&
    d.notebook_document_links.some(link=>link.target_table===entry.sourceTable&&link.target_id===entry.sourceId))
 return (['Etichetta','Scheda di sicurezza (SDS)'] as const).map(category=>{
   const ref=category==='Etichetta'?label:sds
   const matches=eligible.filter(d=>d.category===category&&ref&&d.reference===ref)
   return {category,id:matches.length===1?matches[0].id:null,status:matches.length===1?'versione datata collegata':matches.length?'versioni sovrapposte':'versione non verificabile'}
 })
}
export type Review={documents?:ReturnType<typeof applicationDocs>;event:string;date:string;plot:string;title:string;notes:string[]}
export function technicalReview(entries:NotebookEntry[],file:TechnicalFile,period:CampaignPeriod,parcel='',logs:NotebookData['fertilizer_application_logs']=[],nitrates=true,docs?:TechnicalDoc[],location?:ZoneEvidence,catalog?:Map<string,OfficialProduct>){
  const active=new Map<string,NotebookEntry>()
  for(const entry of entries)if(!entry.details.voided_at)active.set(JSON.stringify([entry.sourceTable,entry.sourceId,entry.kind]),entry)
  const treatments=[...active.values()].filter(e=>e.kind==='Trattamento')
  const shares=new Map(treatments.map(e=>[e,fieldShares(e)]))
  const keys=new Map(treatments.map(e=>[e,treatmentWorkKey(e)]))
  const rules=new Map<NotebookEntry,z.infer<typeof rule>|undefined>()
  for(const e of treatments){
    rules.set(e,unique(file.fitosanitari.filter(r=>valid(e.date,r)&&catalogNumber(r.numero)===numberOf(e)&&
      normalized(r.coltura)===normalized(e.crop)&&normalized(r.avversita)===normalized(e.details.target_pest))))
  }
  const output:Review[]=[]
  for(const [event,e] of active){
    if(!inCampaign(e.date,period)||(parcel&&!matchesNotebookParcel(e,parcel))||!['Trattamento','Concimazione'].includes(e.kind))continue
    const notes:string[]=[]
    const plot=parcel ? e.productionUnits?.find(u=>u.id===parcel)?.name??e.parcel : e.parcel
    output.push({event,date:e.date,plot,title:e.title,notes})
    if(e.kind==='Concimazione'){
      if(!e.fertilization?.products.length)notes.push('Identificativo del concime mancante')
      for(const product of e.fertilization?.products??[]){
        const r=unique(file.concimi.filter(c=>c.idProdotto===product.inventoryId&&valid(e.date,c)))
        notes.push(product.name+' · '+(r?r.fonte+' · ':'')+organicFertilizer(product.name,e.date,r))
      }
      continue
    }
    const r=rules.get(e)
    notes.push(organicTreatment(e,r,!!(docs&&r&&applicationDocs(docs,e,r.etichetta,r.sds)[0].id),catalog?.get(numberOf(e))))
    if(!r){notes.push('Uso non verificabile. Controlla autorizzazione, coltura, avversità, data e sovrapposizioni delle fonti.');continue}
    notes.push(r.fonte+' · Etichetta '+r.etichetta+' · SDS '+(r.sds??'mancante'))
    if(docs){
      const matches=applicationDocs(docs,e,r.etichetta,r.sds)
      output[output.length-1].documents=matches
      for(const doc of matches)notes.push(doc.category+' · '+doc.status)
    }
    if(!r.ammesso)notes.push('Uso non ammesso nella fonte')
    if(r.bio===false||!r.ammesso)notes.push('BIO non ammesso nella fonte tecnica')
    const rate=applied(e,r.unita)
    if((e.productionUnits?.length??0)>1){
      notes.push(rate===null?'Dose non verificabile':'Dose media dell’intero intervento · '+display(rate)+' '+r.unita+'/ha · verifica i singoli campi')
    }else notes.push(rate===null?'Dose non verificabile':display(rate)+' '+r.unita+'/ha'+(rate<r.minHa||rate>r.maxHa?' · fuori intervallo':' · entro intervallo della fonte'))
    const fields=shares.get(e)??[]
    if(!fields.length){notes.push('Storico non ripartibile tra le unità · verifica le quote della revisione corrente');continue}
    for(const unit of fields){
      if(parcel && parcel!==unit.id)continue
      if(unit.share!==null){
        notes.push(unit.name+' ['+unit.id+'] · '+display(unit.share)+' m² · quantità per campo non documentata')
      }
      const y=Number(e.date.slice(0,4))
      const yearStart=y+'-01-01',start=(y-6)+'-01-01'
      const candidates=treatments.filter(v=>v.date<=e.date && v.details.garden_id===e.details.garden_id &&
        (matchesNotebookParcel(v,unit.id) || (!v.parcelId && !v.productionUnits?.length)))
      const history=candidates.filter(v=>shares.get(v)?.some(u=>u.id===unit.id))
      const product=history.filter(v=>numberOf(v)===numberOf(e))
      const sameYear=product.filter(v=>v.date>=yearStart)
      const passes=new Map<string,NotebookEntry[]>()
      for(const row of sameYear){
        const key=keys.get(row)!
        const group=passes.get(key)??[]
        group.push(row)
        passes.set(key,group)
      }
      const previous=product.filter(v=>keys.get(v)!==keys.get(e)).map(v=>day(e.date)-day(v.date)).sort((a,b)=>a-b)[0]
      const known=(from:string)=>!!file.storicoDal&&file.storicoDal<=from&&
        !candidates.some(v=>v.date>=from&&(!shares.get(v)?.length||!numberOf(v)))
      notes.push('Passaggi registrati nell’anno '+passes.size+(r.passaggiAnno===null?' · limite mancante':passes.size>r.passaggiAnno?' · limite superato':!known(yearStart)?' · storico incompleto':''))
      for(const group of passes.values()){
        if(group.length<2)continue
        const portions=group.map(v=>normalized(detailOf(v.details).fraction))
        if(portions.some(p=>!p) || new Set(portions).size!==group.length)
          notes.push('Conferma le porzioni del passaggio del '+group[0].date+' · riferimenti mancanti o ripetuti')
        else notes.push('Porzioni dello stesso passaggio · verifica eventuali sovrapposizioni')
      }
      if(r.giorni===null)notes.push('Intervallo minimo non disponibile')
      else if(previous!==undefined&&previous<r.giorni)notes.push('Intervallo insufficiente · '+previous+' giorni')
      else if(!known(new Date((day(e.date)-r.giorni)*86400000).toISOString().slice(0,10)))notes.push('Intervallo non verificabile')
      else notes.push(previous===undefined?'Nessun precedente nel periodo':'Intervallo · '+previous+' giorni')
      const sameArea=(v:NotebookEntry)=>full(e)&&full(v)&&v.details.area_treated===e.details.area_treated
      const annual=sameYear.map(v=>sameArea(v)?applied(v,r.unita):null)
      if(!known(yearStart)||annual.some(n=>n===null))notes.push('Dose annua non determinabile')
      else{
        const sum=annual.reduce<number>((s,n)=>s+(n??0),0)
        notes.push('Dose annua '+display(sum)+' '+r.unita+'/ha'+(r.maxAnnoHa===null?' · limite mancante':Number(sum.toPrecision(13))>r.maxAnnoHa?' · limite superato':''))
      }
      const metal=history.filter(v=>v.date>=start).map(v=>{
        const source=rules.get(v)
        if(!source||source.rameGrammiPerUnita===null)return null
        if(source.rameGrammiPerUnita===0)return /copper|rame/i.test(String(v.details.active_ingredient??''))?null:0
        const amount=applied(v,source.unita)
        return amount===null||!sameArea(v)?null:amount*source.rameGrammiPerUnita/1000
      })
      const copper=metal.reduce<number>((s,n)=>s+(n??0),0)
      notes.push(!known(start)||metal.some(n=>n===null)?'Rame non determinabile · storico, titolo o superfici incompleti':
        'Rame dal '+start+' · '+display(copper)+' kg/ha'+(e.date.startsWith('2026-')&&Number(copper.toPrecision(13))>28?' · oltre 28 kg/ha in sette anni, controllare allegato I BIO':''))
    }
  }
  const movements=fertilizerMovements(logs)
  const applications=[...active.values()].filter(e=>e.kind==='Concimazione'&&inCampaign(e.date,period))
  for(const id of new Set(file.piani.filter(p=>p.npk).map(p=>p.appezzamento))){
    if(parcel&&id!==parcel)continue
    const plan=unique(file.piani.filter(p=>p.appezzamento===id&&valid(period.from,p)&&valid(period.to,p)))
    const rows=applications.filter(e=>matchesNotebookParcel(e,id))
    const areas=measuredAreas(rows.map(e=>({sourceId:e.sourceId,sourceTable:e.sourceTable,kind:e.kind,parcelId:id,
      areaSqm:e.details.area_applied,wholeParcel:e.fertilization?.wholeParcel===true||e.details.wholeParcel===true})))
    const unassigned=applications.some(e=>!e.parcelId&&!e.productionUnits?.length)
    const area=!unassigned&&rows.every(e=>(e.productionUnits?.length??0)<2)&&areas?.measured===rows.length?areas.unique:null
    const masses=rows.map(e=>{
      const products=e.fertilization?.products
      return nutrientMasses(products?products.map(p=>{
        const row=movements.get(p.movementId)
        return row?.notebook_operation_id===e.sourceId?row:undefined
      }):[e.details],e.details.area_applied,products?.map(p=>p.slurryDryAnalysis))
    })
    const notes=[plan?.fonte??'Piano assente o ambiguo']
    for(const [element,column] of [['N','appliedNitrogenKg'],['P','appliedPhosphorusKg'],['K','appliedPotassiumKg']] as const){
      const target=plan?.npk?.[element]
      if(!area||target===undefined||masses.some(m=>m[column]===null)){notes.push(element+' non determinabile');continue}
      const rate=masses.reduce((s,m)=>s+(m[column]??0),0)*10000/area
      notes.push(element+' · previsto '+display(target)+' · distribuito '+display(rate)+' · residuo '+display(target-rate)+' kg/ha')
    }
    output.push({event:'NPK/'+id,date:period.to,plot:rows[0]?.parcel||id,title:'Bilancio NPK elementare',notes})
  }
  if(nitrates)for(const plot of notebookNitrateControl([...active.values()].filter(e=>inCampaign(e.date,period)),parcel,logs)){
    const p=unique(file.piani.filter(r=>r.appezzamento===plot.id&&valid(period.from,r)&&valid(period.to,r)))
    const kg=plot.kgPerHa
    const notes=[kg===null?'Azoto non determinabile':display(kg)+' kg N/ha da reflui']
    if(plot.incomplete)notes.push('Confronto sospeso',...plot.passes.flatMap(pass=>pass.issues))
    if(location)notes.push(location.note)
    else notes.push('Zona dichiarata, senza verifica geografica')
    if(location&&(!parcel||plot.id!==parcel||!location.zone||location.zone!==p?.zona||location.region!==p?.regione))
      notes.push('Vincolo territoriale non verificato · confronto sospeso')
    else if(!p||p.pianoNRefluiHa===null||p.limiteNRefluiHa===null)notes.push('Piano o zona non verificabili')
    else if(kg!==null)notes.push(p.zona+' · '+p.fonte,'Residuo piano '+display(p.pianoNRefluiHa-kg)+' kg N/ha',
      kg>p.limiteNRefluiHa?'Limite della fonte superato':'Entro il limite indicato nella fonte')
    output.push({event:'N/'+plot.id,date:period.to,plot:plot.name,title:'Bilancio reflui',notes})
  }
  return output
}
