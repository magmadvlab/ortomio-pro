import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadBasilicataPrintSections } from '../../services/basilicataMeasure10.server'
import { notebookPdf } from '../../services/notebookExport.server'
import { loadNotebookPrintProfile } from '../../services/notebookPrintProfiles.server'
import type { NotebookPrintProfile } from '../../services/notebookPrintProfiles'
import type { ExportEnvelope } from '../../services/regulatoryExportService.server'
import { loadNotebookRegionalExport, selectedRegionalCycles } from '../../services/notebookRegionalExport.server'

const tables: Record<string,object[]> = {
  certified_suppliers:[{name:'Impresa Alba',type:'Servizi',status:'Attivo'}],
  notebook_cadastre_register:[{payload:{id:'cad1',municipality:'Matera',belfiore:'',section:'',sheet:'18',number:'43',subparcel:'',area:2,allocations:[{cycleId:'c1',area:1}]}}],
  farm_parcels:[{id:'p1',name:'Campo Alba',cadastral_municipality:'Matera',sheet:'11',parcel:'22',area_ha:2}],
  notebook_production_cycles:[{id:'c1',parcel_id:'p1',campaign:2026,cultivated_ha:1,fields:{name:'Campo Alba',crop:'Mais',start:'2026-01-01',end:'2026-12-01'}}],
  notebook_operation_records:[{operation:'Smaltimento rifiuti',occurred_on:'2026-07-14',parcel_ids:[],details:{waste:'Imballaggi'},notes:'Formulario prova'}],
  notebook_documents:[{title:'Dossier anonimo',reference:'certification/sqnpi',campaign:2026},
    {title:'SQNPI altro schema',reference:'certification/bio',campaign:2026},
    {title:'Dossier scaduto',reference:'certification/sqnpi',campaign:2026,valid_until:'2025-12-31'},
    {title:'Evidenza BCAA 6',category:'condizionalità',campaign:2026},
    {title:'Impegno PAC di prova',category:'CSR',campaign:2026},{title:'Prova SQNPI',category:'SQNPI',campaign:2026}],
  notebook_production_receipts:[{received_on:'2026-01-04',supplier:'Origine prova', product:'Grano',quantity:22,unit:'kg',lot_code:'LOT-7'}],
  notebook_production_dispatches:[{dispatched_on:'2026-01-05',ddt_number:3,ddt_year:2026,destination:'Conferimento prova'}],
  notebook_stock_movements:[{operation_date:'2026-02-02',product_name:'Prodotto prova',quantity:2,unit:'L',reason:'carico',lot_code:'LOT-8'}],
}
const db = {
  async rpc(name: string) {
    assert.equal(name,'notebook_register_report')
    return {data:[{title:'Rotazioni catastali',rows:[['2026-01-01','Matera','Mais','Storico confermato']]}],error:null}
  },
  from(table: string) {
    type Query = Record<string, (...args: unknown[]) => unknown>
    const query: Query = {}
    for (const method of ['select','eq','neq','order','gte','lte']) query[method] = () => query
    query.range = () => Object.assign(Promise.resolve({data:tables[table],error:null}), {
      overrideTypes: () => Promise.resolve({data:tables[table] ?? [],error:null}),
    })
    return query
  },
} as unknown as SupabaseClient
const envelope: ExportEnvelope = {
  gardenId:'g1',gardenName:'Orto prova',dataset:'campaign_notebook',generatedAt:'2026-12-09',schemaVersion:'v1',
  timezone:'Europe/Rome',period:{from:'2026-01-01',to:'2026-12-31'},sourceTables:[],
  rows:[{kind:'Raccolta',date:'2026-01-03',title:'Raccolta di prova'}],
}
const keywords: Record<NotebookPrintProfile,string[]> = {
  'misura-214-basilicata':['Archivio storico','Misura 214'],
  contoterzisti:['Impresa Alba','Ragione sociale'],
  'tracciatura-operazioni':['Formulario prova','Raccolta di prova'],
  'catasto-rotazioni':['Particella 22','Particella 43','Campo Alba','Mais','1 ha assegnati','Storico confermato'],
  'csr-basilicata':['Impegno PAC di prova'],
  sqnpi:['Prova SQNPI','Origine prova','Conferimento prova','Prodotto prova'],
  condizionalita:['Evidenza BCAA 6'],
}
for (const [profile, expected] of Object.entries(keywords)) {
  test(profile + ' produce le sezioni previste nel PDF', async () => {
    const report = await loadNotebookPrintProfile(db,envelope,profile as NotebookPrintProfile)
    const pdf = Buffer.from(notebookPdf(envelope,report)).toString('latin1')
    assert.ok(pdf.startsWith('%PDF-'))
    for (const term of expected) assert.ok(pdf.includes(term), term)
    if (report.sectionsOnly) assert.ok(!pdf.includes('Raccolta di prova'))
  })
}

test('la selezione regionale rifiuta valori malformati e duplicati', () => {
  const id = '00000000-0000-0000-0000-000000000001'
  assert.equal(selectedRegionalCycles([id]),true)
  for (const input of [[],[id,id],['appezzamento-1']]) assert.equal(selectedRegionalCycles(input),false)
})

test('il PDF applica la preferenza acqua senza cambiare le righe esportate', () => {
  const withWater: ExportEnvelope = {...envelope,rows:[
    {kind:'Trattamento',date:'2026-03-01',title:'Trattamento prova',totalWaterHl:12},
    {kind:'Irrigazione',date:'2026-03-01',title:'Irrigazione prova',quantity:1234,unit:'L'},
  ]}
  const visible = Buffer.from(notebookPdf(withWater)).toString('latin1')
  const hidden = Buffer.from(notebookPdf(withWater,undefined,false)).toString('latin1')
  assert.ok(visible.includes('Totale acqua'))
  assert.ok(visible.includes('1234'))
  assert.ok(!hidden.includes('Totale acqua'))
  assert.ok(!hidden.includes('1234'))
  assert.ok(hidden.includes('Irrigazione prova'))
  assert.equal(withWater.rows[0].totalWaterHl,12)
})

test('SRA01 stampa titoli e superficie per prodotto e irrigazioni del registro Operazioni', async () => {
  const product = {application_date:'2026-07-14',fertilizer_name:'Prodotto SRA',dosage:7000,dosage_unit:'g',
    nitrogen_n:12,phosphorus_p:8,potassium_k:0,area_applied:20000}
  const partial = {...product,area_applied:null,notebook_operation_id:'head'}
  const products = [product,
    {...product,id:'void',voided_at:'2026-07-15',fertilizer_name:'Stornato'},
    {...partial,id:'child',fertilizer_name:'Secondo'},
    {...partial,id:'head',requested_area:10000,fertilizer_name:'Primo'},
  ]
  const irrigation = {operation:'Irrigazioni',occurred_on:'2026-07-14',parcel_ids:['p1'],
    details:{method:'Goccia di prova',waterRate:12,waterTotal:24,localized:true}}
  const sample = {
    async rpc(name: string) {
    assert.equal(name,'notebook_register_report')
    return {data:[{title:'Rotazioni catastali',rows:[['2026-01-01','Matera','Mais','Storico confermato']]}],error:null}
  },
  from(table: string) {
      if (table !== 'fertilizer_application_logs' && table !== 'notebook_operation_records') return db.from(table)
      const query = db.from(table)
      query.range = () => Object.assign(Promise.resolve(), {
        overrideTypes: () => Promise.resolve({data:table === 'fertilizer_application_logs' ? products : [irrigation],error:null}),
      })
      return query
    },
  } as unknown as SupabaseClient
  const report = await loadBasilicataPrintSections(sample,{id:'g1',user_id:'u1'},envelope.period,'basilicata-sra01')
  const pdf = Buffer.from(notebookPdf(envelope,{...report,title:'SRA01',irrigationSection:'Acqua e irrigazione'})).toString('latin1')
  for (const value of ['Prodotto SRA','N 12%','P 8%','K 0%','7 kg','2 ha','Goccia di prova','24 m³']) {
    assert.ok(pdf.includes(value),value)
  }
  assert.ok(pdf.includes('Dossier anonimo'))
  assert.ok(!pdf.includes('SQNPI altro schema') && !pdf.includes('Dossier scaduto'))
  const details = report.sections.find(section=>section.title.startsWith('Registro delle fertilizzazioni'))
  assert.deepEqual(details?.rows.map(row=>[row[2],row[3].split(' / ').at(-1)]),
    [['Prodotto SRA','2 ha'],['Secondo','1 ha'],['Primo','1 ha']])
  assert.ok(!pdf.includes('Acqua e irrigazione ' + String.fromCharCode(92) + '(0'))
})

test('i prospetti regionali mantengono le irrigazioni quando la stampa dei volumi è disattivata', async () => {
  const sources: Record<string,object[]> = {
    notebook_production_cycles: tables.notebook_production_cycles,
    farm_parcels: [{id:'p1',name:'Campo Alba',field_row_id:'f1'}],
    watering_logs: [{id:'log1',completed:true,date:'2026-03-01',field_row_id:'f1',liters_applied:1250}],
    notebook_operation_records: [{id:'op1',operation:'Irrigazioni',occurred_on:'2026-04-04',parcel_ids:['p1'],
      details:{waterTotal:2.5,method:'Goccia'},notes:'Prova volumi'}],
  }
  const client = {from(table:string){
    const query = {
      select(){return query}, eq(){return query}, in(){return query}, order(){return query},
      range(){const data=sources[table]??[];return Promise.resolve({data,count:data.length,error:null})},
    }
    return query
  }} as unknown as SupabaseClient
  for(const profile of ['piemonte-sra24','lombardia'] as const){
    for(const show of [true,false]){
      const report=await loadNotebookRegionalExport(client,envelope,'owner',profile,['c1'],show)
      const rows=report?.sections.find(s=>s.title==='Operazioni registrate')?.rows
      assert.equal(rows?.length,2)
      const detail=JSON.stringify(rows)
      assert.match(detail,/Goccia/)
      assert.match(detail,/Prova volumi/)
      assert.equal(detail.includes('1250 L'),show)
      assert.equal(detail.includes('Quantità acqua totale (m³) 2.5'),show)
    }
  }
})
