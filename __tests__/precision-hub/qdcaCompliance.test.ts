import test from 'node:test'
import assert from 'node:assert/strict'
import { computeTreatmentAmounts, missingQdcaFields, registrationStatus } from '../../services/qdcaCompliance'

test('quantità per ettaro convertita da ogni unità supportata', () => {
  const base = { area_treated: 5000 } // 0,5 ha
  assert.deepEqual(computeTreatmentAmounts({ ...base, dosage: 2, dosage_unit: 'kg_per_ha' }), { hectares: 0.5, quantityPerHa: { value: 2, unit: 'kg' } })
  assert.deepEqual(computeTreatmentAmounts({ ...base, dosage: 3, dosage_unit: 'l_per_ha' }).quantityPerHa, { value: 3, unit: 'L' })
  assert.deepEqual(computeTreatmentAmounts({ ...base, dosage: 0.3, dosage_unit: 'g_per_sqm' }).quantityPerHa, { value: 3, unit: 'kg' })
  assert.deepEqual(computeTreatmentAmounts({ ...base, dosage: 1, dosage_unit: 'kg' }).quantityPerHa, { value: 2, unit: 'kg' })
  assert.deepEqual(computeTreatmentAmounts({ ...base, dosage: 500, dosage_unit: 'g' }).quantityPerHa, { value: 1, unit: 'kg' })
  assert.deepEqual(computeTreatmentAmounts({ ...base, dosage: 1, dosage_unit: 'L' }).quantityPerHa, { value: 2, unit: 'L' })
  assert.deepEqual(computeTreatmentAmounts({ ...base, dosage: 250, dosage_unit: 'ml' }).quantityPerHa, { value: 0.5, unit: 'L' })
  assert.deepEqual(computeTreatmentAmounts({ ...base, dosage: 2, dosage_unit: 'g_per_liter', mixture_liters: 100 }).quantityPerHa, { value: 0.4, unit: 'kg' })
  assert.deepEqual(computeTreatmentAmounts({ ...base, dosage: 5, dosage_unit: 'ml_per_liter', mixture_liters: 100 }).quantityPerHa, { value: 1, unit: 'L' })
})

test('nessun numero inventato quando il dato manca o non è valido', () => {
  assert.deepEqual(computeTreatmentAmounts({ dosage: 2, dosage_unit: 'kg' }), { hectares: null, quantityPerHa: null })
  assert.deepEqual(computeTreatmentAmounts({ area_treated: 0, dosage: 2, dosage_unit: 'kg' }), { hectares: null, quantityPerHa: null })
  assert.equal(computeTreatmentAmounts({ area_treated: 100, dosage: 0, dosage_unit: 'kg' }).quantityPerHa, null)
  assert.equal(computeTreatmentAmounts({ area_treated: 100, dosage: 1, dosage_unit: 'g_per_liter' }).quantityPerHa, null)
  assert.equal(computeTreatmentAmounts({ area_treated: 100, dosage: 1, dosage_unit: 'ignota' }).quantityPerHa, null)
  assert.equal(computeTreatmentAmounts({ area_treated: '', dosage: 1, dosage_unit: 'kg' }).hectares, null)
  assert.equal(computeTreatmentAmounts({ area_treated: NaN, dosage: 1, dosage_unit: 'kg' }).hectares, null)
})

test('campi dell\'allegato mancanti', () => {
  const ok = { area_identification_method: 'catastale', surface_type: 'agricola', area_treated: 1000, dosage: 1, dosage_unit: 'kg_per_ha' }
  assert.deepEqual(missingQdcaFields(ok), [])
  assert.deepEqual(missingQdcaFields({ ...ok, area_identification_method: null }), ['Metodo di identificazione area'])
  assert.deepEqual(missingQdcaFields({ ...ok, surface_type: 'bosco' }), ['Tipo di superficie'])
  assert.deepEqual(missingQdcaFields({ ...ok, area_treated: null }), ['Ettari trattati', 'Quantità per ettaro'])
})

test('ritardo di registrazione: 30 giorni, avviso a 7 giorni dalla scadenza', () => {
  const d = '2027-01-01'
  assert.deepEqual(registrationStatus({ treatmentDate: d, now: '2027-01-10' }), { days: 9, status: 'ok' })
  assert.equal(registrationStatus({ treatmentDate: d, now: '2027-01-24' }).status, 'due_soon')
  assert.equal(registrationStatus({ treatmentDate: d, now: '2027-01-31' }).status, 'due_soon')
  assert.equal(registrationStatus({ treatmentDate: d, now: '2027-02-02' }).status, 'late')
  assert.equal(registrationStatus({ treatmentDate: d, registeredAt: '2027-01-30T10:00:00Z', now: '2027-06-01' }).status, 'ok')
  assert.equal(registrationStatus({ treatmentDate: d, registeredAt: '2027-02-15T10:00:00Z', now: '2027-06-01' }).status, 'late')
  assert.equal(registrationStatus({ treatmentDate: d, now: '2027-01-20', limitDays: 10 }).status, 'late')
  assert.equal(registrationStatus({ treatmentDate: 'x', now: '2027-01-20' }).status, 'unknown')
})

test('migrazioni: enum SQL allineati ai valori del codice e trigger copia i campi dal piano', async () => {
  const { readFileSync } = await import('node:fs')
  const { IDENTIFICATION_METHODS, SURFACE_TYPES } = await import('../../services/qdcaCompliance')
  const dir = new URL('../../supabase/migrations/', import.meta.url)
  const quote = (o: object) => Object.keys(o).map(k => `'${k}'`).join(',')
  for (const f of ['20261208200000_qdca_annex_fields.sql', '20261208220000_qdca_planner_fields.sql']) {
    const sql = readFileSync(new URL(f, dir), 'utf8')
    assert.ok(sql.includes(`in (${quote(IDENTIFICATION_METHODS)})`), f)
    assert.ok(sql.includes(`in (${quote(SURFACE_TYPES)})`), f)
  }
  const planner = readFileSync(new URL('20261208220000_qdca_planner_fields.sql', dir), 'utf8')
  assert.match(planner, /new\.area_identification_method:=coalesce\(plan\.area_identification_method/)
  assert.match(planner, /new\.surface_type:=coalesce\(plan\.surface_type/)
})

test('ambienti chiusi: quantità per m³ o m², mai inventata', async () => {
  const { computeStructureAmounts, missingQdcaFields } = await import('../../services/qdcaCompliance')
  assert.deepEqual(computeStructureAmounts({ dosage: 500, dosage_unit: 'ml', structure_volume_m3: 250 }), { basis: 'm3', quantity: { value: 0.002, unit: 'L' } })
  assert.deepEqual(computeStructureAmounts({ dosage: 2, dosage_unit: 'kg', structure_surface_m2: 100 }), { basis: 'm2', quantity: { value: 0.02, unit: 'kg' } })
  assert.deepEqual(computeStructureAmounts({ dosage: 10, dosage_unit: 'kg_per_ha', structure_surface_m2: 100 }).quantity, { value: 0.001, unit: 'kg' })
  assert.equal(computeStructureAmounts({ dosage: 10, dosage_unit: 'kg_per_ha', structure_volume_m3: 100 }).quantity, null)
  assert.deepEqual(computeStructureAmounts({ dosage: 1, dosage_unit: 'kg' }), { basis: null, quantity: null })
  assert.deepEqual(computeStructureAmounts({ dosage: 2, dosage_unit: 'g_per_liter', mixture_liters: 50, structure_volume_m3: 100 }).quantity, { value: 0.001, unit: 'kg' })
  const ok = { use_type: 'ambiente_chiuso', area_identification_method: 'altro', structure_ref: 'Serra 3', dosage: 500, dosage_unit: 'ml', structure_volume_m3: 250 }
  assert.deepEqual(missingQdcaFields(ok), [])
  assert.deepEqual(missingQdcaFields({ ...ok, structure_ref: ' ', structure_volume_m3: null }), ['Numero deposito/serra', 'Volume o superficie della struttura', 'Quantità per m³'])
})

test('sementi: quantità per kg, tonnellata o numero di sementi', async () => {
  const { computeSeedAmounts, missingQdcaFields } = await import('../../services/qdcaCompliance')
  assert.deepEqual(computeSeedAmounts({ dosage: 200, dosage_unit: 'ml', seed_quantity: 100, seed_quantity_unit: 'kg' }), { per: 'kg', quantity: { value: 0.002, unit: 'L' } })
  assert.deepEqual(computeSeedAmounts({ dosage: 1, dosage_unit: 'kg', seed_quantity: 2, seed_quantity_unit: 't' }).quantity, { value: 0.5, unit: 'kg' })
  assert.equal(computeSeedAmounts({ dosage: 1, dosage_unit: 'kg_per_ha', seed_quantity: 2, seed_quantity_unit: 't' }).quantity, null)
  assert.equal(computeSeedAmounts({ dosage: 1, dosage_unit: 'kg', seed_quantity: 2, seed_quantity_unit: 'litri' }).quantity, null)
  const ok = { use_type: 'sementi', area_identification_method: 'altro', dosage: 200, dosage_unit: 'ml', seed_quantity: 100, seed_quantity_unit: 'kg' }
  assert.deepEqual(missingQdcaFields(ok), [])
  assert.deepEqual(missingQdcaFields({ ...ok, seed_quantity: null }), ['Quantità di sementi trattata'])
  assert.deepEqual(missingQdcaFields({ ...ok, dosage_unit: 'kg_per_ha' }), ['Quantità per unità di sementi'])
  assert.deepEqual(missingQdcaFields({ ...ok, use_type: 'altro' }), ['Tipo di utilizzo'])
})

test('migrazione tipi di utilizzo: enum, colonne su entrambe le tabelle, trigger e rettifica', async () => {
  const { readFileSync } = await import('node:fs')
  const { USE_TYPES, SEED_UNITS } = await import('../../services/qdcaCompliance')
  const sql = readFileSync(new URL('../../supabase/migrations/20261208240000_qdca_use_types.sql', import.meta.url), 'utf8')
  const q = (o: object) => Object.keys(o).map(k => `'${k}'`).join(',')
  assert.equal(sql.split(`in (${q(USE_TYPES)})`).length - 1, 2)
  assert.equal(sql.split(`in (${q(SEED_UNITS)})`).length - 1, 2)
  for (const t of ['treatment_register', 'nutrition_treatments']) assert.ok(sql.includes(`alter table public.${t}\n  add column if not exists use_type`))
  for (const c of ['use_type', 'structure_ref', 'structure_volume_m3', 'structure_surface_m2', 'seed_quantity', 'seed_quantity_unit', 'seed_lot_code']) {
    assert.ok(sql.includes(`new.${c}:=coalesce(plan.${c},new.${c})`), c)
    assert.ok(sql.includes(`${c}=v.${c}`), c)
    assert.ok(sql.includes(`'${c}'`), c)
  }
})

test('quantità minuscole non diventano 0', async () => {
  const { computeSeedAmounts, computeStructureAmounts } = await import('../../services/qdcaCompliance')
  assert.deepEqual(computeSeedAmounts({ dosage: 100, dosage_unit: 'g', seed_quantity: 1000000, seed_quantity_unit: 'n' }).quantity, { value: 1e-7, unit: 'kg' })
  assert.deepEqual(computeStructureAmounts({ dosage: 1, dosage_unit: 'g', structure_volume_m3: 10000 }).quantity, { value: 1e-7, unit: 'kg' })
})

test('superficie piccola, dosi minime e date italiane non vengono troncate', () => {
  assert.equal(computeTreatmentAmounts({area_treated:4}).hectares, 0.0004)
  assert.equal(computeTreatmentAmounts({area_treated:100000,dosage:1,dosage_unit:'g'}).quantityPerHa?.value, 0.0001)
  assert.equal(registrationStatus({treatmentDate:'2027-01-01',registeredAt:'2027-01-31T23:15:00Z',now:'2027-02-05'}).status, 'late')
  assert.deepEqual(missingQdcaFields({use_type:'constructor'}), ['Tipo di utilizzo'])
})

test('avvio e completamento conservano i campi del planner, null li cancella esplicitamente', async () => {
  const { advancedNutritionService } = await import('../../services/advancedNutritionService')
  const mapper = advancedNutritionService as unknown as { mapTreatmentToDatabase(t:Record<string,unknown>):Record<string,unknown> }
  const patch = (t:Record<string,unknown>) => JSON.parse(JSON.stringify(mapper.mapTreatmentToDatabase(t)))
  const input = {areaIdentificationMethod:'catastale', surfaceType:'agricola', useType:'sementi',
    structureRef:'S',structureVolumeM3:100,structureSurfaceM2:30,seedQuantity:2,seedQuantityUnit:'kg',seedLotCode:'A'}
  const stored = patch(input)
  for(const status of ['in_progress','completed']) {
    Object.assign(stored,patch({status,actualApplicationDate:'2026-12-08'}))
    for (const [k,v] of Object.entries(patch(input))) assert.equal(stored[k],v,k)
  }
  assert.equal(patch({seedLotCode:null}).seed_lot_code,null)
})

test('i controlli del Quaderno riportano le verifiche di dose e data sulle stesse righe', async () => {
  const { buildEntries } = await import('../../services/campaignNotebookService')
  const base = {id:'1',treatment_date:'2027-01-01',product_name:'Prova'}
  const [entry] = buildEntries({treatment_register:[{...base, created_at:'2027-02-01'}]})
  assert.ok(entry.warnings.includes('Ettari trattati'))
  assert.ok(entry.warnings.some(w=>w.includes('31 giorni')))
  const [legacy] = buildEntries({treatment_register:[base]})
  assert.ok(legacy.warnings.includes('Data di registrazione da verificare'))
})

test('il provider cloud rilegge i dati QDCA dopo il salvataggio', async () => {
  const { SupabaseStorageProvider } = await import('../../packages/storage-cloud/SupabaseStorageProvider')
  const provider: InstanceType<typeof SupabaseStorageProvider> = Object.create(SupabaseStorageProvider.prototype)
  let stored: Record<string,unknown> = {}
  const query = {
    insert(values:Record<string,unknown>) { stored = values; return query },
    select:()=>query, is:()=>query, eq:()=>query, single:async()=>({data:{...stored,id:'r'}}),
  }
  Object.assign(provider,{client:{auth:{getUser:async()=>({data:{user:{id:'u'}}})},from:()=>query}})
  await provider.createTreatment({garden_id:'g',crop_name:'Prova',treatment_date:'2026-12-08',product_name:'Test',
    water_application_mode:'none', water_volume_hl_per_ha:0, total_water_hl:2.5,
    area_identification_method:'gps',use_type:'sementi',seed_quantity:200,seed_quantity_unit:'kg',seed_lot_code:'L1'})
  const saved = await provider.getTreatment('r')
  assert.equal(saved?.water_application_mode,'none')
  assert.equal(saved?.water_volume_hl_per_ha,0)
  assert.equal(saved?.total_water_hl,2.5)
  assert.equal(saved?.seed_quantity,200)
  assert.equal(saved?.seed_lot_code,'L1')
  assert.equal(saved?.use_type,'sementi')
  assert.equal(saved?.area_identification_method,'gps')
})

test('in cloud la rimozione non esegue mai DELETE se l’archiviazione fallisce', async () => {
  const { SupabaseStorageProvider } = await import('../../packages/storage-cloud/SupabaseStorageProvider')
  const provider: InstanceType<typeof SupabaseStorageProvider> = Object.create(SupabaseStorageProvider.prototype)
  const calls:string[] = []
  Object.assign(provider,{client:{
    rpc:async(name:string,args:{p_garden_id:string})=>{calls.push(name+' '+args.p_garden_id);return {error:new Error('Rifiutato')}},
    from:()=>{calls.push('delete');throw new Error('Forbidden')},
  }})
  await assert.rejects(provider.deleteGarden('g'),/Rifiutato/)
  assert.deepEqual(calls,['archive_garden g'])
})
