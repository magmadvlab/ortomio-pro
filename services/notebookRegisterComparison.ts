import {z} from 'zod'
import type {Profile} from './notebookProfileChecks'
import {matchesNotebookParcel,type NotebookEntry} from './campaignNotebookService'
import type {reviewDossier} from './notebookDossierReview'
import {totalApplied} from './notebookChecks'

const historical=[
 {year:2021,profile:'Misura 214',versione:'ER DPI 2021 · misura 214 azione 1',fonte:'https://agricoltura.regione.emilia-romagna.it/produzioni-agroalimentari/agricoltura-sostenibile/agricoltura-integrata/Collezione-dpi/dpi_2021/norme/schede-registrazione-manuale-compilazione-dpi-2021.pdf/@@download/file/Schede%20registrazione%20manuale%20compilazione%20DPI%202021.pdf'},
 {year:2022,profile:'Misura 10',versione:'ER DPI 2022 · operazione 10.1.01',fonte:'https://agricoltura.regione.emilia-romagna.it/produzioni-agroalimentari/agricoltura-sostenibile/agricoltura-integrata/Collezione-dpi/dpi_2022/norme/schede-registrazione-manuale-compilazione-dpi-2022.pdf/@@download/file/Schede%20registrazione%20manuale%20compilazione%20DPI%202022%20.pdf'}
]
const partner=['data','prodotto','unità','etichetta','documentoFiscale','ragioneSociale','qualifica','indirizzo','partitaIvaOCF']
const bio:Record<string,string[]>={
 Operatore:['operatore','indirizzo','partitaIvaOCF'],
 MateriePrime:[...partner,'quantitàBio','quantitàConvenzionale'],
 Vendite:[...partner,'quantitàVenduta'],
 Colturale:['data','specie','varietà','appezzamento','ettari','are','operazione','produzioneQ','materiaPrima','unità','quantità']
}
const stock=['prodotto','iniziale','acquisto','data','finale','unità']
const psr:Record<string,string[]>={
 Azienda:['azienda','telefono','responsabile','CUAA','indirizzo','comune','CAP','provincia','firma'],
 Appezzamenti:['appezzamento','domanda','varietà','ettari','tipoColtura','inizioFioritura','portainnesto','annoImpianto','successione','seminaTrapianto'],
 Fertilizzazioni:['data','prodotto','N','P2O5','K2O','kg','note'],
 Trattamenti:['data','avversità','prodotto','quantità','unità','acquaQ','giustificazione'],
 Irrigazione:['data','sistema','finePeriodo','quantità','unità','note'],
 Piogge:['data','mm'],Rilievi:['data','descrizione'],Raccolta:['data','varietà','indice','unità'],
 Operazioni:['data','descrizione'],MagazzinoFitosanitari:stock,MagazzinoFertilizzanti:stock
}
export function registerEdition(profile:Profile,region:string,year:number){
 const isBio=profile==='BIO'
 const def=isBio&&year===2026?{versione:'CCPB · confronto 2026 · schede 4/4/3',fonte:'https://www.ccpb.it/documentazione-certificazione-biologica/'}:
    region==='Emilia-Romagna'?historical.find(h=>h.profile===profile&&h.year===year):undefined
 if(!def)return
 const sections=isBio?bio:psr
 const proof=isBio?'Organismo e certificato':'Domanda e impegno'
 return {fonte:def.fonte,versione:def.versione,dal:year+'-01-01',al:year+'-12-31',sections,proof,
   requisiti:[proof,...Object.keys(sections)].map(voce=>({voce,categoria:'Altra prova',riferimento:''}))}
}
type Edition=NonNullable<ReturnType<typeof registerEdition>>
export const blankSheets=(spec:Edition)=>Object.fromEntries(Object.entries(spec.sections).map(([name,keys])=>[name,[Object.fromEntries(keys.map(k=>[k,'']))]]))
const schema=z.record(z.string(),z.array(z.record(z.string(),z.union([z.string().trim().max(250),z.number()]))).max(500))

export function compareRegisters(result:ReturnType<typeof reviewDossier>,raw:string,entries:NotebookEntry[],garden:string,plot:string,at:string){
 const {m,checks}=result
 const spec=registerEdition(m.profilo,m.regione,m.campagna)
 if(!spec||m.fonte!==spec.fonte||m.versione!==spec.versione||m.dal!==spec.dal||m.al!==spec.al||at<m.dal||at>m.al)
   throw Error('Edizione non applicabile')
 const proof=checks.filter(c=>c.voce===spec.proof)
 if(proof.length!==1||proof[0].esito!=='Documento presente')throw Error('Manca prova di adesione')
 const coverage=proof[0].coverage
 if(!coverage)throw Error('Periodo di adesione da verificare')
 const from=coverage.from>m.dal?coverage.from:m.dal
 const until=coverage.until<at?coverage.until:at
 const sheets=schema.parse(JSON.parse(raw))
 const rows:string[][]=[['Orto','Particella','Regione','Campagna','Coltura','Data controllo','Versione','Fonte','Sezione','Riga','Campo','Valore','Esito']]
 const add=(name:string,id:string,k:string,v:unknown,status:string)=>rows.push([garden,plot,m.regione,String(m.campagna),m.coltura,at,m.versione,m.fonte,name,id,k,String(v??''),status])
 for(const name of Object.keys(sheets))if(!Object.hasOwn(spec.sections,name))throw Error('Sezione sconosciuta')
 for(const {voce} of spec.requisiti){
   const docs=checks.filter(d=>d.voce===voce)
   add(voce,'Prova','Riferimenti',docs.map(c=>c.riferimento+' '+c.ids).join(', '),docs.length===1?docs[0].esito:docs.length?'Ambiguità':'Voce omessa')
 }
 for(const [name,keys] of Object.entries(spec.sections)){
   const seen=new Set<string>()
   const source=sheets[name]??[]
   if(!source.length)add(name,'-','Scheda','','Righe mancanti')
   for(const [index,row] of source.entries()){
     if(Object.keys(row).some(k=>!keys.includes(k)))throw Error('Campo sconosciuto')
     const id=String(index+1)
     const fingerprint=JSON.stringify(keys.map(k=>row[k]))
     if(seen.has(fingerprint))throw Error('Riga ripetuta')
     seen.add(fingerprint)
     if(row.data&&(!z.iso.date().safeParse(row.data).success||row.data<from||row.data>until))throw Error('Data fuori ambito')
     if(row.appezzamento&&row.appezzamento!==plot)throw Error('Particella diversa')
     if(row.specie&&String(row.specie).toLowerCase()!==m.coltura.toLowerCase())throw Error('Coltura diversa')
     for(const k of keys)add(name,id,k,row[k],String(row[k]??'')?'Dichiarato, da riscontrare':'Mancante o non pertinente')
   }
 }
 const latest=new Map<string,NotebookEntry>()
 for(const e of entries){
   const id=e.sourceTable+'/'+e.sourceId+'/'+e.kind
   const old=latest.get(id)
   if(!old||Number(e.details.revision_no??0)>Number(old.details.revision_no??0)||
     (e.details.voided_at&&Number(e.details.revision_no??0)===Number(old.details.revision_no??0)))latest.set(id,e)
 }
 const sectionFor=(e:NotebookEntry)=>m.profilo==='BIO'?'Colturale':({Trattamento:'Trattamenti',Concimazione:'Fertilizzazioni',Irrigazione:'Irrigazione',Raccolta:'Raccolta'} as Record<string,string>)[e.kind]??'Operazioni'
 const scoped=[...latest].filter(([,e])=>!e.details.voided_at&&matchesNotebookParcel(e,plot)&&e.date>=m.dal&&e.date<=at&&
   (!e.crop.trim()||e.crop.trim().toLowerCase()===m.coltura.toLowerCase()))
 const covered=scoped.filter(([,e])=>e.date>=from&&e.date<=until)
 add(spec.proof,'Periodo',from,until,'Operazioni fuori copertura: '+(scoped.length-covered.length))
 const count=new Map<string,number>()
 for(const [,e] of covered){
   const key=sectionFor(e)+e.date
   count.set(key,(count.get(key)??0)+1)
 }
 for(const [id,e] of covered){
   const d=e.details
   const amount=e.kind==='Trattamento'?totalApplied(d):null
   const section=sectionFor(e)
   const ambiguous=count.get(section+e.date)!>1||(e.productionUnits?.length??0)>1
   const sameDate=sheets[section]?.filter(r=>r.data===e.date)??[]
   const status=!e.crop.trim()?'Coltura da attribuire':ambiguous?'Operazioni o unità multiple, verificare ripartizione':sameDate.length===1?'Stessa data, verificare valori':sameDate.length?'Più righe alla stessa data':'Data non trovata nella scheda'
   add(section,id,e.kind,e.date,status)
   const values={prodotto:d.product_name??d.fertilizer_name,quantità:amount?.value??d.liters_applied??d.quantity,unità:amount?.unit??(d.liters_applied!=null?'L':d.unit),avversità:d.target_pest,varietà:d.variety}
   for(const [k,v] of Object.entries(values)){
     if(v==null)continue
     const key=m.profilo==='BIO'&&k==='prodotto'?'materiaPrima':k
     const candidate=!ambiguous&&sameDate.length===1&&e.crop.trim()?sameDate[0][key]:undefined
     add(section,id,key,v,candidate==null||candidate===''?'Da riscontrare':String(v)===String(candidate)?'Valore coincidente':'Valore o unità diversi')
   }
 }
 if(!covered.length)add('Quaderno','-','Operazioni','','Nessuna registrazione nel periodo')
 return rows
}
