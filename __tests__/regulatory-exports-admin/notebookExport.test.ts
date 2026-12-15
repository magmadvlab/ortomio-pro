import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { NextRequest } from 'next/server'
import { GET } from '@/app/api/export/json/route'
import { notebookSchema } from '@/services/notebookExport.server'
import { loadAuthorizedExportDataset, renderExportJson, renderExportCsv, renderExportPdf, sha256Hex } from '@/services/regulatoryExportService.server'
import { treatmentRevisions } from '@/services/treatmentRegistryService'

const garden={id:'g',user_id:'owner',name:'Test'}
const active={id:'a',parcel_id:'p',parcel_label:'Campo Nord',treatment_date:'2027-01-03',product_name:'Prova',
  field_row_id:'filare-1',bed_row_id:'aiuola-2',application_time:'07:30',target_pest:'Peronospora',
  crop_name:'Pomodoro',eppo_code:'LYPES',bbch_stage:0,registration_number:'123',license_number:'TEST',operator_name:'Operatore',
  equipment_name:'Macchina',dosage:0.004,area_treated:10000,product_lot_code:'LOTTO-1',dosage_unit:'kg_per_ha',revision_no:2,notes:'=SUM(A1)'}
const sources:Record<string,object[]>={
  farm_parcels:[{id:'p',farm_id:'f'}],farm_profiles:[{id:'f',cuaa:'00743110157',legal_name:'Azienda'}],
  treatment_register:[active,{...active,id:'b',voided_at:'2027-01-04T15:00:00Z',void_reason:'Doppio'},{...active,id:'c',treatment_date:'2026-01-01'}],
  watering_logs:[{id:'i',completed:true,date:'2027-04-04',liters_applied:40}],
}
const client={from(table:string){
  const filters=new Map()
  return {
    select(){return this},eq(k:string,v:string){filters.set(k,v);return this},
    in(){if(table==='farm_profiles'){assert.equal(filters.get('user_id'),'owner');return {data:sources[table]}} return this},
    order(){return this},range(start:number){
      assert.equal(filters.get('garden_id'),'g')
      if(table==='treatment_register')assert.equal(filters.get('user_id'),'owner')
      const data=sources[table]??[]
      return {data:data.slice(start,start+1),count:data.length}
    },
  }
}} as unknown as Parameters<typeof loadAuthorizedExportDataset>[0]
const period={from:'2027-01-01',to:'2027-12-31'}

test('Quaderno e registro applicano i filtri prima di generare CSV, PDF e JSON',async()=>{
  const all=await loadAuthorizedExportDataset(client,garden,'campaign_notebook',period)
  assert.deepEqual(all.rows.map(r=>r.sourceId),['a','i'])
  const phyto=await loadAuthorizedExportDataset(client,garden,'phyto_register_eu',period)
  assert.deepEqual(phyto.rows.map(r=>r.sourceId),['a'])
  const row=notebookSchema.parse(JSON.parse(new TextDecoder().decode(renderExportJson(phyto)))).rows[0]
  assert.deepEqual([row.parcel,row.cuaa,row.bbch,row.eppo,row.license,row.operator,row.equipment,row.registrationNumber],
    ['Campo Nord','00743110157',0,'LYPES','TEST','Operatore','Macchina','123'])
  assert.deepEqual([row.dose,row.areaSqm,row.lot],[0.004,10000,'LOTTO-1'])
  for (const data of [all,phyto]) {
    for (const document of [renderExportCsv(data),renderExportPdf(data)]) {
      const printed = new TextDecoder().decode(document)
      assert.match(printed,/0[.,]004/)
      assert.match(printed,/LOTTO-1/)
      assert.match(printed,/10000/)
    }
  }
  const withVoids=await loadAuthorizedExportDataset(client,garden,'phyto_register_eu',{...period,includeVoided:true})
  assert.equal(withVoids.rows[1].voidReason,'Doppio')
  assert.match(new TextDecoder().decode(renderExportCsv(all)),/'=SUM/)
  const pdf=renderExportPdf({...all,rows:[...all.rows,{...all.rows[0],notes:'Prova '.repeat(4000)}]})
  const text=new TextDecoder().decode(pdf)
  assert.match(text,/Campo Nord/)
  assert.match(text,/Irrigazione/)
  assert.ok((text.match(/\/Type \/Page\b/g)??[]).length>2)
  assert.equal(sha256Hex(pdf).length,64)
  assert.throws(()=>renderExportJson({...all,rows:[{...row,bbch:'errato'}]}))
  assert.deepEqual(JSON.parse(readFileSync('public/schemas/ortomio-notebook-v1.json','utf8')),z.toJSONSchema(notebookSchema))
})

test('Quaderno e registro conservano filare, aiuola, ora e avversità in tutti i formati',async()=>{
  for (const dataset of ['campaign_notebook','phyto_register_eu'] as const) {
    const envelope=await loadAuthorizedExportDataset(client,garden,dataset,period)
    for (const render of [renderExportCsv,renderExportJson,renderExportPdf]) {
      const file=new TextDecoder().decode(render(envelope))
      for (const value of ['filare-1','aiuola-2','07:30','Peronospora']) {
        assert.ok(file.includes(value),[dataset,render.name,value].join(' '))
      }
    }
  }
})

test('un trattamento multiunità conserva entrambe le unità in una riga e soltanto l’azienda storica comune', async () => {
  const withUnits = {
    ...active, production_unit_ids: ['P-A', 'P-B'], production_unit_labels: ['Vigna', 'Frutteto'],
    book_context: { origin: 'recorded', farm: 'Azienda di una sola parcella', cuaa: 'DA-SCARTARE' },
  }
  const data = {
    farm_parcels: [],
    treatment_register: [
      { ...withUnits, id: 'a', production_unit_farm_id: 'f', production_unit_farm_name: 'Azienda storica', production_unit_cuaa: 'CUAA-STORICO' },
      { ...withUnits, id: 'b', production_unit_farm_id: null, production_unit_farm_name: null, production_unit_cuaa: null },
    ],
  }
  const db = { rpc: async () => ({ data, error: null }) } as unknown as typeof client
  for (const v2 of [false, true]) {
    const envelope = await loadAuthorizedExportDataset(db, garden, 'phyto_register_eu', { ...period, v2 })
    assert.deepEqual(envelope.rows.map(r => [r.sourceId,r.parcelId,r.parcel,r.farm,r.cuaa]), [
      ['a', '', 'Vigna [P-A], Frutteto [P-B]', 'Azienda storica', 'CUAA-STORICO'],
      ['b', '', 'Vigna [P-A], Frutteto [P-B]', null, null],
    ])
    for (const render of [renderExportJson, renderExportCsv, renderExportPdf]) {
      const file = new TextDecoder().decode(render(envelope))
      assert.match(file, /P-A/)
      assert.match(file, /P-B/)
      assert.doesNotMatch(file, /DA-SCARTARE/)
    }
  }
})

test('i due valori d’acqua restano distinti dalla miscela e facoltativi nei documenti storici', async () => {
  const snapshot = {treatment_register: [
    {...active,id:'a',parcel_id:null,water_application_mode:'low_ultralow',water_volume_hl_per_ha:3.25,total_water_hl:8.125,mixture_liters:120},
    {...active,id:'b',parcel_id:null,water_volume_hl_per_ha:null,total_water_hl:null,mixture_liters:120},
    {...active,id:'c',parcel_id:null,water_volume_hl_per_ha:null,total_water_hl:0},
  ]}
  const db = {rpc:async () => ({data:snapshot,error:null})} as unknown as typeof client
  for (const dataset of ['campaign_notebook','phyto_register_eu'] as const) {
    for (const v2 of [false,true]) {
      const envelope = await loadAuthorizedExportDataset(db,garden,dataset,{...period,v2})
      const [row,historical,partial] = JSON.parse(new TextDecoder().decode(renderExportJson(envelope))).rows
      assert.equal(row.waterApplicationMode,'low_ultralow')
      assert.deepEqual([row.waterVolumeHlPerHa,row.totalWaterHl,row.mixtureLiters],[3.25,8.125,120])
      assert.ok(!Object.hasOwn(historical,'waterVolumeHlPerHa') && !Object.hasOwn(historical,'totalWaterHl'))
      assert.ok(!Object.hasOwn(partial,'waterVolumeHlPerHa'))
      assert.equal(partial.totalWaterHl,0)
      for (const render of [renderExportCsv,renderExportPdf]) {
        const file = new TextDecoder().decode(render(envelope))
        assert.ok(file.includes(render === renderExportPdf ? 'Basso/Ultrabasso volume' : 'low_ultralow'))
        assert.ok(file.includes('3.25') && file.includes('8.125'))
      }
    }
  }
})

test('JSON richiede accesso e periodo valido',async()=>{
  const route=(query:string)=>GET(new NextRequest('https://localhost/api/export/json?garden_id=g&'+query))
  assert.equal((await route('dataset=campaign_notebook')).status,401)
  assert.equal((await route('dataset=campaign_notebook&from=2027-02-29')).status,400)
  assert.equal((await route('dataset=tasks')).status,400)
})

test('Rettifica e annullamento inviano motivo e versione una sola volta',async()=>{
  const calls:unknown[]=[]
  const service=treatmentRevisions({rpc:async (name:string,params:unknown)=>{calls.push([name,params]);return {data:4}}} as unknown as Parameters<typeof treatmentRevisions>[0],3)
  await assert.rejects(service.voidTreatment('a','  '))
  await assert.rejects(service.amendTreatment('a',{},'Test'))
  await assert.rejects(service.amendTreatment('a',{treatment_date:null},'Correzione'), /data effettiva/)
  await assert.rejects(service.amendTreatment('a',{treatment_date:'2020-02-31'},'Correzione'), /data effettiva/)
  await service.amendTreatment('a',{dosage:2},' Correzione ')
  await service.voidTreatment('b','Doppio')
  assert.deepEqual(calls,[
    ['revise_notebook_treatment',{p_id:'a',p_patch:{dosage:2},p_reason:'Correzione',p_void:false,p_expected_revision:3}],
    ['revise_notebook_treatment',{p_id:'b',p_patch:{},p_reason:'Doppio',p_void:true,p_expected_revision:3}],
  ])
})

test('rettifica acqua conserva i valori espliciti e può cancellare i campi', async () => {
  const calls: unknown[] = []
  const rpc = async (_name: string, args: {p_patch: unknown}) => {
    calls.push(args.p_patch)
    return {data: 2}
  }
  const service = treatmentRevisions({rpc} as unknown as Parameters<typeof treatmentRevisions>[0], 1)
  await assert.rejects(service.amendTreatment('a', {total_water_hl: -1}, 'Misura'), /non negativi/)
  await assert.rejects(service.amendTreatment('a', {water_volume_hl_per_ha: Infinity}, 'Misura'), /finiti/)
  const invalidMode = {water_application_mode: 'sconosciuto'} as unknown as Parameters<typeof service.amendTreatment>[1]
  await assert.rejects(service.amendTreatment('a', invalidMode, 'Misura'), /Modalità/)
  const water = {water_application_mode: 'normal', water_volume_hl_per_ha: 3.25, total_water_hl: 0} as const
  await service.amendTreatment('a', water, 'Misura')
  await service.amendTreatment('a', {total_water_hl: null}, 'Dato da rimuovere')
  assert.deepEqual(calls, [water, {total_water_hl: null}])
})

test('la vecchia RPC permette le rettifiche storiche e rifiuta l’intera rettifica con acqua', async () => {
  const calls: unknown[] = []
  const rpc = async (_name: string, args: {p_patch: Record<string, unknown>}) => {
    calls.push(args.p_patch)
    return 'water_application_mode' in args.p_patch ? {error: {message: 'Campi non modificabili'}} : {data: 1}
  }
  const service = treatmentRevisions({rpc} as unknown as Parameters<typeof treatmentRevisions>[0], 0)
  const patch = {notes: 'Verificato', water_application_mode: 'fertigation'} as const
  await assert.rejects(service.amendTreatment('a', patch, 'Correzione'), /Rettifica non salvata/)
  await service.amendTreatment('a', {notes: 'Verificato'}, 'Correzione')
  assert.deepEqual(calls, [patch, {notes: 'Verificato'}])
})
