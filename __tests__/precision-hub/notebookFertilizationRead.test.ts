import test from 'node:test'
import assert from 'node:assert/strict'
import type { SupabaseClient } from '@supabase/supabase-js'
import { buildEntries, campaignView, loadNotebookData, recentOperations } from '../../services/campaignNotebookService'
import type { NotebookFertilizationDetails } from '../../services/notebookFertilizationService'
import { loadAuthorizedExportDataset, renderExportJson, renderExportCsv, renderExportPdf } from '../../services/regulatoryExportService.server'

const uuid = (n:number) => '10000000-0000-4000-8000-'+String(n).padStart(12,'0')
const operation = uuid(1)
const snapshot:NotebookFertilizationDetails = {
  productionUnits:[{id:uuid(10),name:'Vigna storica'},{id:uuid(11),name:'Serra storica'}],
  products:[{movementId:operation,inventoryId:uuid(20),name:'Concime A',quantity:1.75,unit:'kg'},
    {movementId:uuid(2),inventoryId:uuid(21),name:'Concime B',quantity:4,unit:'L'}],
  operators:[{id:uuid(30),name:'Addetta Uno'},{id:uuid(31),name:'Addetto Due'}],
  equipment:[{id:uuid(40),name:'Trattrice'},{id:uuid(41),name:'Spanditore'}],
  waterVolume:'10 L/ha',totalWater:'80 L',
}
const logRows=snapshot.products.map(product=>({id:product.movementId,notebook_operation_id:operation,notebook_details:snapshot,
  application_date:'2026-03-15',application_method:'band',notes:'prova concimazione',fertilizer_name:product.name,
  dosage:product.quantity,dosage_unit:product.unit}))
const garden={id:'g',user_id:'owner',name:'Orto'}

test('un intervento conserva nove gruppi di dati e l’identità per entrambi i filtri anche con movimenti fuori ordine',()=>{
  const legacy={id:'old',application_date:'2025-11-18',fertilizer_name:'Preesistente',dosage:12,dosage_unit:'kg',
    notes:'Storico',operator_name:'Ada',field_row_id:'row'}
  const entries=buildEntries({fertilizer_application_logs:[logRows[1],legacy,logRows[0]],
    farm_parcels:[{id:uuid(10),name:'Nome aggiornato',field_row_id:'row'}]})
  assert.equal(entries.length,2)
  const [old,entry]=entries
  assert.deepEqual([old.title,old.details.notes,old.details.operator_name,old.details.dosage,old.parcel,old.fertilization],
    ['Preesistente','Storico','Ada',12,'Nome aggiornato',undefined])
  assert.deepEqual([entry.sourceId,entry.title,entry.date,entry.details.application_method,entry.details.notes],
    [operation,'Concime A, Concime B','2026-03-15','band','prova concimazione'])
  assert.deepEqual(entry.fertilization,snapshot)
  assert.equal(entry.parcel,'Vigna storica, Serra storica')
  assert.equal(entry.details.dosage,null)
  for(const field of snapshot.productionUnits) assert.deepEqual(campaignView(entries,2026,field.id),[entry])
  assert.deepEqual(campaignView(entries,2025,uuid(11)),[])
  assert.deepEqual(campaignView(entries,2026,'other'),[])
})

test('anche gli export del Quaderno conservano una sola riga con prodotti, quantità, date, acqua e anagrafiche',async()=>{
  const stored={treatment_register:[],fertilizer_application_logs:logRows}
  const db={rpc:async()=>({data:stored,error:null})} as unknown as SupabaseClient
  for(const v2 of [false,true]){
    const envelope=await loadAuthorizedExportDataset(db,garden,'campaign_notebook',{v2})
    const [row]=JSON.parse(new TextDecoder().decode(renderExportJson(envelope))).rows
    assert.equal(envelope.rows.length,1)
    assert.deepEqual([row.dose,row.doseUnit,row.sourceId,row.declaredWaterVolume,row.declaredTotalWater],[null,null,operation,'10 L/ha','80 L'])
    for(const render of [renderExportJson,renderExportCsv,renderExportPdf]){
      const file=new TextDecoder().decode(render(envelope))
      for(const value of ['2026-03-15','Concime A','Concime B','1.75 kg','4 L','Vigna storica','Serra storica','Addetta Uno',
        'Addetto Due','Trattrice','Spanditore','10 L/ha','80 L','prova concimazione','band']){
        const words = render === renderExportPdf ? value.split(' ') : [value]
        assert.ok(words.every(word => file.includes(word)),render.name+' '+value)
      }
    }
  }
})

test('il fallback elimina solo le colonne della nuova migrazione e conserva quantità e nota dello storico',async()=>{
  const projections:string[][]=[]
  let deny=false
  const db={from(table:string){
    let columns:string[]=[]
    const result={
      select(s:string){columns=s.split(',');return this},eq(){return this},order(){return this},in(){return this},
      range(){
        if(table!=='fertilizer_application_logs')return {data:[],count:0}
        projections.push(columns)
        if(deny)return {error:{code:'42501',message:'permission denied'},data:null}
        const missing=columns.find(k=>k==='notebook_operation_id'||k==='notebook_details')
        if(missing)return {error:{code:'42703',message:'column fertilizer_application_logs.'+missing+' does not exist'},data:null}
        return {data:[{id:'a',application_date:'2025-10-10',notes:'Storico',dosage:3}],count:1}
      },
    }
    return result
  }} as unknown as SupabaseClient
  const entry=buildEntries(await loadNotebookData(db,'g'))[0]
  assert.deepEqual([entry.date,entry.details.notes,entry.details.dosage],['2025-10-10','Storico',3])
  assert.ok(['application_date','notes','operator_name','dosage','dosage_unit'].every(k=>projections.at(-1)?.includes(k)))
  deny=true
  await assert.rejects(loadNotebookData(db,'g'))
})

test('Oggi continua oltre i movimenti iniziali per recuperare tre operazioni distinte',async()=>{
  const listed=[logRows[0], logRows[1],{...logRows[0],id:uuid(3)},
    {id:'old1',application_date:'2026-03-10',fertilizer_name:'Precedente'},
    {id:'old2',application_date:'2026-03-08',fertilizer_name:'Prima'}]
  const db={from(table:string){return {
    select(){return this},eq(){return this},order(){return this},is(){return this},in(){return this},not(){return this},
    limit(n:number){return {data:table==='fertilizer_application_logs'?listed.slice(0,n):[],error:null}},
    range(start:number,end:number){return {data:listed.slice(start,end+1),error:null}},
  }}} as unknown as SupabaseClient
  assert.deepEqual((await recentOperations(db,'g')).map(e=>e.sourceId),[operation,'old1','old2'])
})
