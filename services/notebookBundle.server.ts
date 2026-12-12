import 'server-only'
import { strToU8, zipSync } from 'fflate'
import type { ExportEnvelope } from './regulatoryExportService.server'
import { renderExportCsv, renderExportJson, sha256Hex } from './regulatoryExportService.server'
import { notebookPdf, notebookV2 } from './notebookExport.server'

export const attachments=['history','revisions','imports','cases','documents'] as const
export function notebookBundle(envelope:ExportEnvelope,records:Record<string,unknown>){
  if(envelope.schemaVersion!==notebookV2 || envelope.dataset!=='campaign_notebook' || envelope.period.from || envelope.period.to)
    throw new Error('incomplete_copy')
  const shared=records.shared as {notebook_settings?:{print_water?:boolean;print_areas?:boolean;print_partial_areas?:boolean;print_npk?:boolean}[]}|undefined
  const settings=shared?.notebook_settings?.[0]
  const files:Record<string,Uint8Array>={
    'quaderno.json':renderExportJson(envelope),'quaderno.csv':renderExportCsv(envelope),'quaderno.pdf':notebookPdf(envelope,undefined,settings?.print_water,settings?.print_areas,settings?.print_npk,envelope.rows,settings?.print_partial_areas??false),
  }
  for(const name of attachments){
    const rows=records[name]
    if(!Array.isArray(rows))throw new Error('incomplete_copy')
    files[name+'.json']=strToU8(JSON.stringify(rows,null,2))
  }
  if (records.shared) files['registri-condivisi.json']=strToU8(JSON.stringify(records.shared,null,2))
  files['indice.json']=strToU8(JSON.stringify({
    gardenId:envelope.gardenId,generatedAt:envelope.generatedAt,schema:envelope.schemaVersion,rows:envelope.rows.length,
    period:'Tutte le campagne',
    note:'Copia privata. I documenti originali vanno scaricati separatamente. Le relative impronte sono in documents.json.',
    files:Object.entries(files).map(([name,bytes])=>({name,bytes:bytes.length,sha256:sha256Hex(bytes)}))
  },null,2))
  return zipSync(files,{level:4})
}
