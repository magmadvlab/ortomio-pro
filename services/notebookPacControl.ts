import type {ProductionCycle} from './productionCycleRegister'
import type {CampaignPeriod} from './notebookCampaign'
import {matchesNotebookParcel} from './campaignNotebookService'
import type {ElaborationEntry} from './notebookOperationEntries'

export const sraChoices=['SRA01 / ACA01','SRA19 / ACA19 – Azione 1','SRA19 / ACA19 – Azione 2','SRA24 / ACA24']
export const ecoChoices=['ECO 1','ECO 2','ECO 3','ECO 4','ECO 5']
export const noSra='Nessun impegno SRA dichiarato'
export const noEco='Nessun ecoschema dichiarato'

export type PacDocument={id:string;campaign:number;title:string;reference:string|null;valid_from:string|null;valid_until:string|null;supersedes:string|null;
  notebook_document_links:{target_table:string;target_id:string}[]}

function codes(text:string) {
  return Array.from(text.matchAll(/\b(SRA|ACA|ECO(?:SCHEMA)?)\s*[- ]?\s*(\d{1,2})\b/gi),m=>
    (m[1].toUpperCase().startsWith('ECO')?'ECO':'SRA')+Number(m[2]))
}
type Event=Pick<ElaborationEntry,'date'|'kind'|'sourceId'|'sourceTable'|'parcelId'|'productionUnits'|'title'>

export type PacControls={sra:boolean;eco:boolean}

export function pacChecks(cycles:ProductionCycle[],docs:PacDocument[],events:Event[],plot:string,year:number,period:CampaignPeriod,enabled:PacControls={sra:true,eco:true}){
  if(!enabled.sra && !enabled.eco)return []
  const selected=cycles.filter(c=>c.parcel===plot && c.year===year)
  const superseded=new Set(docs.map(d=>d.supersedes).filter(Boolean))
  const candidates=docs.filter(d=>d.campaign===year && !superseded.has(d.id) &&
    d.notebook_document_links.some(link=>link.target_table==='farm_parcels' && link.target_id===plot))
  return selected.map(cycle=>{
    const f=cycle.fields
    const from=f.start>period.from?f.start:period.from
    const to=f.end<period.to?f.end:period.to
    const dated=!!f.start && !!f.end && from<=to
    const evidence=new Map(events.filter(e=>dated && e.date>=from && e.date<=to && matchesNotebookParcel(e,plot))
      .map(e=>[JSON.stringify([e.sourceTable,e.sourceId,e.kind]),e]))
    const additional=(enabled.sra ? f.additionalSra??'' : '').split(/[,;\s]+/).filter(Boolean)
    const flags=[...new Set([...cycle.flags.filter(flag=>{
      const code=codes(flag)[0]
      return code && (code.startsWith('SRA') ? enabled.sra : enabled.eco)
    }),...additional.filter(code=>/^SRA\d{2}$/i.test(code))])]
    const missing:string[]=[]
    if(additional.some(code=>!/^SRA\d{2}$/i.test(code)))missing.push('Codice SRA aggiuntivo da verificare')
    for(const [family,none,label] of [['SRA',noSra,'SRA'],['ECO',noEco,'ecoschemi']]){
      if(!(family==='SRA' ? enabled.sra : enabled.eco))continue
      const declared=flags.some(flag=>codes(flag).some(code=>code.startsWith(family)))
      if(!declared && !cycle.flags.includes(none)) missing.push('Dichiarazione '+label+' mancante')
      if(declared && cycle.flags.includes(none)) missing.push('Dichiarazione '+label+' contraddittoria')
    }
    const measures=flags.map(flag=>{
      const code=codes(flag)[0]
      const action=flag.match(/azione\s+(\d+)/i)?.[1]
      const files=candidates.filter(doc=>{
        const text=doc.title+' '+(doc.reference??'')
        return dated && (!doc.valid_from||doc.valid_from<=to) && (!doc.valid_until||doc.valid_until>=from) &&
          codes(text).includes(code) && (!action||[...text.matchAll(/\bazione\s+(\d+)\b/gi)].some(m=>m[1]===action))
      })
      const gaps:string[]=[]
      if(!dated)gaps.push('Periodo del ciclo mancante o fuori campagna')
      if(!f.region?.trim())gaps.push('Regione mancante')
      if(!f.crop?.trim())gaps.push('Coltura mancante')
      if(!(cycle.area>0))gaps.push('Superficie coltivata mancante')
      if(code==='SRA1'&&!f.protocol?.trim())gaps.push('Metodo di difesa mancante')
      if(code==='ECO4' && !cycles.some(c=>c.parcel===plot && c.id!==cycle.id && c.fields.end && c.fields.end<f.start && c.fields.crop?.trim()))
        gaps.push('Coltura precedente da documentare per verificare la successione')
      if(code==='ECO5' && !(f.flowerStart && f.flowerEnd && f.flowerStart>=f.start && f.flowerEnd<=f.end && f.flowerStart<=f.flowerEnd))
        gaps.push('Periodo di fioritura da documentare')
      if(!files.length)gaps.push('Documento riferito all’impegno e collegato all’appezzamento mancante')
      if(!evidence.size)gaps.push('Nessuna operazione registrata sul campo nel periodo del ciclo')
      return {flag,files,gaps}
    })
    return {cycle,missing,measures,events:[...evidence.values()],none:cycle.flags.filter(f=>(enabled.sra&&f===noSra)||(enabled.eco&&f===noEco))}
  })
}
