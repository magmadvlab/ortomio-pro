import test from 'node:test'
import assert from 'node:assert/strict'
import { executeNutritionTreatmentThroughUnifiedService } from '../../services/operationExecutionBridgeService.js'
import { buildNotebookPhytoLaunch } from '../../services/taskExecutionOrchestratorService.js'
import type { NutritionTreatment } from '../../types/nutrition'
import type { IStorageProvider } from '../../packages/core/storage/interface'
import { createUnifiedOperationsService } from '../../services/unifiedOperationsService.js'

function setup(extra: Record<string, unknown> = {}) {
  const saved: any[] = []
  const provider = {
    createTreatment: async (t: any) => { saved.push(t); return { id: 't-1', ...t } },
    getFieldRow: async () => ({ id: 'fr-1', cultivar: 'Pomodoro Datterino' }),
    ...extra,
  } as any
  return { saved, svc: createUnifiedOperationsService(provider) as any }
}
const base = { level: 'row', gardenId: 'g-1', fieldRowId: 'fr-1', operationType: 'treatment', operationDate: '2027-01-10' }

for (const unit of ['ml_per_liter', 'g_per_liter', 'g_per_sqm', 'kg_per_ha', 'l_per_ha', 'ml/L', 'g/L', 'g/m²', 'kg/ha', 'L/ha', 'ml', 'g', 'kg', 'L']) {
  test(`treatment accepts dose unit ${unit}`, async () => {
    const { saved, svc } = setup()
    await svc.createTreatmentOperation({ ...base, quantity: 2, unit })
    assert.equal(saved.length, 1)
  })
}

test('treatment rejects unknown unit', async () => {
  const { svc } = setup()
  await assert.rejects(() => svc.createTreatmentOperation({ ...base, quantity: 2, unit: 'pizza' }))
})

test('treatment keeps rate unit canonical', async () => {
  const { saved, svc } = setup()
  await svc.createTreatmentOperation({ ...base, quantity: 2, unit: 'ml/L' })
  assert.equal(saved[0].dosage_unit, 'ml_per_liter')
})

test('crop from field row cultivar', async () => {
  const { saved, svc } = setup()
  await svc.createTreatmentOperation({ ...base, quantity: 1, unit: 'g' })
  assert.equal(saved[0].crop_name, 'Pomodoro Datterino')
})

test('explicit crop wins; unknown falls back to generic', async () => {
  const a = setup(); await a.svc.createTreatmentOperation({ ...base, quantity: 1, unit: 'g', cropName: 'Vite' })
  assert.equal(a.saved[0].crop_name, 'Vite')
  const b = setup({ getFieldRow: undefined }); await b.svc.createTreatmentOperation({ ...base, fieldRowId: undefined, quantity: 1, unit: 'g' })
  assert.equal(b.saved[0].crop_name, 'Coltura generica')
})

test('reason derived, overridable', async () => {
  for (const [type, reason] of [['pest_control', 'pest_control'], ['disease_control', 'disease_control'], ['fertilization', 'nutrient'], ['weed_control', 'weed_control'], ['growth_regulation', 'growth_regulation']]) {
    const { saved, svc } = setup(); await svc.createTreatmentOperation({ ...base, quantity: 1, unit: 'g', treatmentKind: type })
    assert.equal(saved[0].reason, reason)
  }
  const { saved, svc } = setup(); await svc.createTreatmentOperation({ ...base, quantity: 1, unit: 'g', treatmentKind: 'pest_control', treatmentReason: 'curative' })
  assert.equal(saved[0].reason, 'curative')
})

test('time, operator, authorization number, pest are persisted as fields', async () => {
  const { saved, svc } = setup()
  await svc.createTreatmentOperation({ ...base, quantity: 1, unit: 'g', operationTime: '07:30', operatorName: 'Mario', operatorId: 'op-1', registrationNumber: '12345', targetPest: 'Peronospora', notes: 'x' })
  const t = saved[0]
  assert.equal(t.application_time, '07:30'); assert.equal(t.operator_name, 'Mario'); assert.equal(t.operator_id, 'op-1')
  assert.equal(t.registration_number, '12345'); assert.equal(t.target_pest, 'Peronospora')
  assert.ok(!String(t.notes).includes('Mario'))
})


const treatmentContext = {registrationNumber:'12345'}
const plannerTreatment = {
  id: 'planner-1', gardenId: 'garden-1', scheduledDate: '2020-03-15', treatmentType: 'pest_control',
  productName: 'Prodotto di prova', dosage: 2, dosageUnit: 'g', applicationMethod: 'spray',
  eppoCode: 'SOLLC', operatorName: 'Ada', applicationTime: '08:00', actualCoverage: 100, targetPest: 'Peronospora',
} as NutritionTreatment

test('il planner registra il giorno effettivo scelto anche se la data prevista è diversa', async () => {
  const saved: string[] = []
  const storage = {
    createTreatment: async (record: { treatment_date: string }) => {
      saved.push(record.treatment_date)
      return { id: 't1', ...record }
    },
  } as unknown as IStorageProvider
  await executeNutritionTreatmentThroughUnifiedService(storage, { ...plannerTreatment, actualApplicationDate: '2020-03-11' }, treatmentContext)
  assert.deepEqual(saved, ['2020-03-11'])
  for (const date of [undefined, '', '2020-02-31', '2020-03-11T00:00:00Z', '9999-12-31']) {
    await assert.rejects(executeNutritionTreatmentThroughUnifiedService(storage, { ...plannerTreatment, actualApplicationDate: date }, treatmentContext), /data effettiva/)
  }
  assert.equal(saved.length, 1)
})

test('una registrazione già esistente con data diversa impedisce di confermare la nuova data', async () => {
  const storage = {
    createTreatment: async () => ({ id: 'registro-esistente', treatment_date: '2020-03-12' }),
  } as unknown as IStorageProvider
  await assert.rejects(executeNutritionTreatmentThroughUnifiedService(storage, {
    ...plannerTreatment, actualApplicationDate: '2020-03-11',
  }, treatmentContext), /già registrato con data effettiva 2020-03-12/)
})

test('il link Nuova operazione apre solo il modulo fitosanitario dell’orto selezionato, senza precompilare giorno o categoria', () => {
  const url = new URL('/app/nutrition?tab=treatments&action=new-phyto&garden=g-1&returnTo=%2Fapp%2Fquaderno%3Fgarden%3Dg-1', 'http://localhost')
  const launch = buildNotebookPhytoLaunch(url.searchParams, { id: 'g-1' })
  assert.deepEqual(launch, { viewMode: 'treatments', newPhyto: true, initialData: { gardenId: 'g-1', status: 'in_progress' } })
  assert.equal(buildNotebookPhytoLaunch(url.searchParams, { id: 'g-2' }), null)
  assert.equal(buildNotebookPhytoLaunch(url.searchParams, { id: 'g-1', archivedAt: '2020-03-10' }), null)
  for (const key of ['action', 'tab', 'garden']) {
    const params = new URLSearchParams(url.search)
    params.delete(key)
    assert.equal(buildNotebookPhytoLaunch(params, { id: 'g-1' }), null)
  }
})

test('il registro conserva il metodo del planner per suolo, concia e applicazioni specialistiche', async () => {
  for (const [method, expected] of [['soil_drench', 'soil'], ['seed_treatment', 'seed'], ['spray', 'spray'], ['fumigation', undefined], ['trunk_injection', undefined]]) {
    const { svc, saved } = setup()
    await svc.createTreatmentOperation({ ...base, quantity: 1, unit: 'g', plannerExecutionId: 'p', method, notes: 'Osservazione' })
    assert.equal(saved[0].method, expected)
    assert.equal(saved[0].notes, expected ? 'Osservazione' : `Osservazione | Metodo di applicazione: ${method}`)
  }
})

test('le unità del Piano vengono trasmesse a un solo registro ed è rilevato un retry su unità diverse', async () => {
  let registered: { production_unit_ids?: string[]; treatment_date: string } | undefined
  let writes = 0
  const provider = {
    async createTreatment(record: { production_unit_ids?: string[]; treatment_date: string }) {
      if (!registered) { registered = record; writes++ }
      return { id: 'registro', ...registered }
    },
  } as unknown as IStorageProvider
  const plan = { ...plannerTreatment, actualApplicationDate: '2020-03-11' }
  await executeNutritionTreatmentThroughUnifiedService(provider, { ...plan, productionUnitIds: ['b','a','b'] }, treatmentContext)
  await executeNutritionTreatmentThroughUnifiedService(provider, { ...plan, productionUnitIds: ['a','b'] }, treatmentContext)
  await assert.rejects(executeNutritionTreatmentThroughUnifiedService(provider, { ...plan, productionUnitIds: ['a'] }, treatmentContext), /unità produttive/)
  assert.deepEqual(registered?.production_unit_ids, ['a','b'])
  assert.equal(writes, 1)
})

test('il registro verifica modalità, volume per ha e totale acqua su ogni conferma', async () => {
  let saved: Record<string, unknown> | undefined
  const provider = {
    async createTreatment(record: Record<string, unknown>) {
      saved ??= { ...record, id: 'registro' }
      return saved
    },
  } as unknown as IStorageProvider
  const plan: NutritionTreatment = { ...plannerTreatment, actualApplicationDate: '2020-03-11',
    waterApplicationMode: 'low_ultralow', waterVolumeHlPerHa: 0, totalWaterHl: 3.75 }
  await executeNutritionTreatmentThroughUnifiedService(provider, plan, treatmentContext)
  assert.equal(saved?.water_application_mode, 'low_ultralow')
  assert.equal(saved?.water_volume_hl_per_ha, 0)
  assert.equal(saved?.total_water_hl, 3.75)
  await executeNutritionTreatmentThroughUnifiedService(provider, plan, treatmentContext)
  for (const change of [{ waterVolumeHlPerHa: undefined }, { totalWaterHl: 4 }, { waterApplicationMode: 'normal' as const }]) {
    await assert.rejects(executeNutritionTreatmentThroughUnifiedService(provider, { ...plan, ...change }, treatmentContext), /acqua registrati/)
  }
})

test('valida i dati acqua prima di scrivere e consente misure parziali', async () => {
  const { svc, saved } = setup()
  const plan = { ...base, quantity: 1, unit: 'g' }
  for (const change of [{ totalWaterHl: NaN }, { waterVolumeHlPerHa: Infinity }, { totalWaterHl: -1 }, { waterApplicationMode: 'inesistente' }]) {
    await assert.rejects(svc.createTreatmentOperation({ ...plan, ...change }, treatmentContext), /acqua/)
  }
  assert.equal(saved.length, 0)
  await svc.createTreatmentOperation({ ...plan, totalWaterHl: 0 })
  assert.equal(saved[0].water_volume_hl_per_ha, undefined)
  assert.equal(saved[0].water_application_mode, undefined)
  assert.equal(saved[0].total_water_hl, 0)
})

test('un trattamento incompleto viene rifiutato prima della scrittura', async () => {
  let writes = 0
  const provider = {createTreatment:async()=>{writes++;throw Error('scrittura inattesa')}} as unknown as IStorageProvider
  const treatment = {...plannerTreatment,actualApplicationDate:'2020-03-11'}
  for(const [patch,label] of [[{targetPest:undefined},'Avversità'],[{actualCoverage:0},'Superficie'],[{applicationTime:''},'Ora']] as const){
    await assert.rejects(executeNutritionTreatmentThroughUnifiedService(provider,{...treatment,...patch},treatmentContext),new RegExp(label))
  }
  await assert.rejects(executeNutritionTreatmentThroughUnifiedService(provider,treatment),/autorizzazione/)
  assert.equal(writes,0)
})

test('piano su due piante, prodotti distinti, miscela separata dall’acqua e replay',async()=>{
  const originals=new Map<string,any>()
  const entries=new Map<string,any>()
  const provider={
    async createTreatment(record:any){
      const id=record.planner_execution_id
      const saved={...record,id,revision_no:0,mixture_liters:420}
      originals.set(id,saved)
      return saved
    },
    async getTreatment(id:string){return originals.get(id)},
    async getTreatmentRecipients(){return []},
    async savePlantShares(_garden:string,_table:string,parent:string,rows:any[]){
      return rows.map(row=>{
        const id=parent+row.plantId
        entries.set(id,row)
        return id
      })
    }
  } as unknown as IStorageProvider
  for(const id of ['A','B','B']){
    const result=await executeNutritionTreatmentThroughUnifiedService(provider,{
      ...plannerTreatment,id,actualApplicationDate:'2020-03-11',productName:id,plantIds:['p1','p2','p2'],
      dosage:2,dosageUnit:id==='A'?'kg_per_ha':'ml_per_liter',actualCoverage:5000,
      mixtureLiters:420,totalWaterHl:4.1,waterApplicationMode:'normal'
    },treatmentContext)
    assert.ok(result.success,JSON.stringify(result))
  }
  assert.equal(originals.size,2)
  assert.equal(entries.size,4)
  assert.deepEqual([...entries.values()].map(e=>[e.productName,e.quantity,e.unit]),[
    ['A',0.5,'kg'],['A',0.5,'kg'],['B',0.42,'L'],['B',0.42,'L']
  ])
})

test('il prodotto ministeriale arriva al registro senza una scheda aziendale', async () => {
  const saved: {registration_number:string; product_name:string}[] = []
  const storage = {
    createTreatment: async (record: typeof saved[number]) => {
      saved.push(record)
      return {id:'test', ...record}
    },
  } as unknown as IStorageProvider
  await executeNutritionTreatmentThroughUnifiedService(storage, {
    ...plannerTreatment, actualApplicationDate:'2020-03-11',
    productId:'', productName:'SPINTOR FLY', catalogRegistrationNumber:'012768',
  })
  assert.equal(saved.length,1)
  assert.equal(saved[0].registration_number,'012768')
  assert.equal(saved[0].product_name,'SPINTOR FLY')
})
