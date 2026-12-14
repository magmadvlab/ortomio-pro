import {regionalEdition} from './notebookRegionalEditions'
import {z} from 'zod'
export type Evidence={id:string;title:string;category:string;from:string|null;until:string|null;links:number;reference:string|null;targets?:string[]|null}
export const profiles=['BIO','SQNPI','GLOBALG.A.P.','Condizionalità','Misura 214','Misura 10','ECO 2','ECO 3','ECO 4','ECO 5','Produzione integrata','Trattamenti'] as const
const text=z.string().trim().min(1).max(200)
export const model=z.strictObject({
 misure:z.record(z.string(),z.number().nullable()).optional(),profilo:z.enum(profiles),fonte:z.string().trim().min(1).max(2048),versione:text,regione:text,coltura:text,campagna:z.number().int(),
 dal:z.iso.date(),al:z.iso.date(),
 requisiti:z.array(z.strictObject({voce:text,categoria:text,riferimento:text})).min(1).max(250)
})
export function reviewDossier(raw:string,rows:Evidence[],year:number,at:string,region:string,crop:string,plot:string,allowIncomplete=false){
 const draft=JSON.parse(raw)
 const omitted=new Set<number>()
 if(allowIncomplete&&Array.isArray(draft.requisiti))draft.requisiti.forEach((r:{riferimento:string},i:number)=>{
   if(r.riferimento?.trim()===''){omitted.add(i);r.riferimento='-'}
 })
 const m=model.parse(draft)
 if(!z.iso.date().safeParse(at).success||at<m.dal||at>m.al||year!==m.campagna||
    m.regione!==region.trim()||m.coltura!==crop.trim()||!z.uuid().safeParse(plot).success)
   throw Error('Ambito o data non compatibile')
 regionalEdition(m)
 const checks=m.requisiti.map((r,i)=>{
   if(omitted.has(i))return {...r,coverage:undefined,riferimento:'',esito:'Prova mancante',ids:''}
   const matches=rows.filter(d=>d.category===r.categoria&&d.reference===r.riferimento&&d.targets?.includes('farm_parcels/'+plot))
   const valid=matches.filter(d=>d.from&&d.until&&d.from<=at&&d.until>=at)
   const coverage=valid.length===1?{from:valid[0].from!,until:valid[0].until!}:undefined
   return {...r,coverage,esito:!matches.length?'Prova mancante':!valid.length?'Periodo non verificato':valid.length>1?'Più prove da verificare':'Documento presente',ids:matches.map(d=>d.id).join(', ')}
 })
 return {m,checks}
}


export type SavedTemplate={id:string;model:z.infer<typeof model>}
export function reusableTemplate(raw:string,region:string,crop:string,year:number,profile:string){
 const src=JSON.parse(raw)
 if(!Array.isArray(src?.requisiti))throw Error('Requisiti mancanti')
 const m=model.parse({...src,misure:undefined,requisiti:src.requisiti.map((r:object)=>({...r,riferimento:'da compilare'}))})
 if(m.regione!==region||m.coltura!==crop.trim()||m.campagna!==year||m.profilo!==profile||m.dal>m.al)throw Error('Ambito errato')
 regionalEdition(m)
 return {...m,requisiti:m.requisiti.map(r=>({...r,riferimento:''}))}
}
