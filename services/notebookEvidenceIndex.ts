import {z} from 'zod'

const inspection=z.object({id:z.uuid(),date:z.iso.date(),finding:z.string(),notes:z.string(),parcel:z.string(),parcels:z.array(z.string()).optional()})
const document=z.object({id:z.uuid(),category:z.string(),sha256:z.string().regex(/^[0-9a-f]{64}$/),supersedes:z.uuid().nullable(),createdAt:z.string()})
const target=z.object({target_table:z.string(),target_id:z.string(),event_kind:z.string()})
const raw=z.object({inspections:z.array(inspection),links:z.array(target.extend({document}))})
export const indexSchema=z.object({
  inspections:z.array(inspection),documents:z.array(document),links:z.array(target.extend({documentId:z.uuid()}))
})
export type EvidenceIndex=z.infer<typeof indexSchema>

// Only include links for actual exported entries. Never serialize storage paths or unrelated files.
export function evidenceIndex(input:unknown,rows:{sourceTable:string;sourceId:string;kind:string}[],
  period:{from?:string|null;to?:string|null}):EvidenceIndex{
  const data=raw.parse(input)
  const inspections=data.inspections.filter(i=>(!period.from||i.date>=period.from)&&(!period.to||i.date<=period.to))
  const ids=new Set(rows.map(r=>[r.sourceTable,r.sourceId,r.sourceTable==='notebook_operation_records'?'Operazione':r.kind].join(':')))
  for(const item of inspections)ids.add('notebook_monitoring_register:'+item.id+':Ispezione')
  const docs=new Map<string,z.infer<typeof document>>()
  const links=data.links.flatMap(({document,...link})=>{
    if(!ids.has([link.target_table,link.target_id,link.event_kind].join(':')))return []
    docs.set(document.id,document)
    return [{...link,documentId:document.id}]
  })
  return {inspections,links,documents:[...docs.values()]}
}
