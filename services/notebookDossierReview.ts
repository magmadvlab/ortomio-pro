import {z} from 'zod'
export type Evidence={id:string;title:string;category:string;from:string|null;until:string|null;links:number;reference:string|null;targets?:string[]|null}
export const profiles=['BIO','SQNPI','GLOBALG.A.P.','Condizionalità','Misura 214','Misura 10','ECO 2','ECO 3','ECO 4','ECO 5','Produzione integrata','Trattamenti'] as const
const text=z.string().trim().min(1).max(200)
const model=z.strictObject({
 profilo:z.enum(profiles),fonte:text,versione:text,regione:text,coltura:text,campagna:z.number().int(),
 dal:z.iso.date(),al:z.iso.date(),
 requisiti:z.array(z.strictObject({voce:text,categoria:text,riferimento:text})).min(1).max(250)
})
export function reviewDossier(raw:string,rows:Evidence[],year:number,at:string,region:string,crop:string,plot:string){
 const m=model.parse(JSON.parse(raw))
 if(!z.iso.date().safeParse(at).success||at<m.dal||at>m.al||year!==m.campagna||
    m.regione!==region.trim()||m.coltura!==crop.trim()||!z.uuid().safeParse(plot).success)
   throw Error('Ambito o data non compatibile')
 const checks=m.requisiti.map(r=>{
   const matches=rows.filter(d=>d.category===r.categoria&&d.reference===r.riferimento&&d.targets?.includes('farm_parcels/'+plot))
   const valid=matches.filter(d=>d.from&&d.until&&d.from<=at&&d.until>=at)
   return {...r,esito:!matches.length?'Prova mancante':!valid.length?'Periodo non verificato':valid.length>1?'Più prove da verificare':'Documento presente',ids:matches.map(d=>d.id).join(', ')}
 })
 return {m,checks}
}
