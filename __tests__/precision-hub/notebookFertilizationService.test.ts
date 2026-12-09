import test from 'node:test'
import assert from 'node:assert/strict'
import { calendarDate } from '../../services/qdcaCompliance'
import { fertilizerApplicationMethods, isNotebookFertilizationDetails, registerNotebookFertilization, validateNotebookFertilization, type NotebookFertilizationInput } from '../../services/notebookFertilizationService'

const id = () => crypto.randomUUID()
const operationId = id()
const input: NotebookFertilizationInput = {
  operationId, gardenId: id(), date: '2020-03-03', productionUnitIds: [id(), id()],
  products: [{ movementId: operationId, inventoryId: id(), quantity: 0.07, unit: 'kg' }, { movementId: id(), inventoryId: id(), quantity: 1.01, unit: 'L' }],
  operatorIds: [id(), id()], equipmentIds: [id(), id()], applicationMethod: 'fertigation',
  waterVolume: ' 0,7 hL/ha ', totalWater: ' 35 L ', notes: '  Nota effettiva  ',
}
const today = '2020-03-03'
test('normalizza le selezioni e conserva separatamente i nove dati e le unità dichiarate', () => {
  const clean = validateNotebookFertilization(input, today)
  assert.deepEqual(clean.productionUnitIds, [...input.productionUnitIds].sort())
  assert.equal(clean.waterVolume, '0,7 hL/ha')
  assert.equal(clean.totalWater, '35 L')
  assert.equal(clean.notes, 'Nota effettiva')
  assert.deepEqual(clean.products, input.products)
  assert.deepEqual(validateNotebookFertilization(clean, today), clean)
})
test('blocca date impossibili o future, righe duplicate, quantità e unità non valide', () => {
  for (const change of [{ date: '' }, { date: '2020-02-31' }, { date: '2020-03-04' }, { productionUnitIds: [] },
    { operatorIds: [input.operatorIds[0],input.operatorIds[0]] }, { products: [input.products[0],input.products[0]] },
    { products: [{ ...input.products[0], movementId: id() }] }, { products: [{ ...input.products[0], quantity: 0.001 }] },
    { products: [{ ...input.products[0], quantity: 0 }] }, { applicationMethod: 'inventato' }, { waterVolume: '12' }, { totalWater: '-2 L' }, { totalWater: 'Infinity L' }]) {
    assert.throws(() => validateNotebookFertilization({ ...input, ...change }, today))
  }
})
test('una RPC contiene tutta l’operazione e richiede la ricevuta per ogni prodotto', async () => {
  const calls: unknown[] = []
  const logIds = input.products.map(p => p.movementId)
  const db = (data: unknown, error: unknown = null) => ({
    rpc: async (name: string, args: unknown) => { calls.push([name,args]); return {data,error} },
  }) as unknown as Parameters<typeof registerNotebookFertilization>[0]
  assert.deepEqual(await registerNotebookFertilization(db({operationId,logIds}),input), {operationId,logIds})
  assert.deepEqual(calls, [['register_notebook_fertilization',{p_input:validateNotebookFertilization(input,today)}]])
  await assert.rejects(registerNotebookFertilization(db({operationId,logIds:[id()]}),input), /Ricevuta/)
  await assert.rejects(registerNotebookFertilization(db(null,{code:'PGRST202'}),input), /schema/)
  await assert.rejects(registerNotebookFertilization(db(null,{message:'insufficient_stock'}),input), /Giacenza/)
})
test('uno snapshot letto dal registro mantiene identità e nomi di ogni selezione', () => {
  const named = (ids: string[]) => ids.map(id => ({ id, name: 'Nome ' + id }))
  const snap = { productionUnits:named(input.productionUnitIds), operators:named(input.operatorIds), equipment:named(input.equipmentIds),
    products:input.products.map(p => ({...p,name:'Prodotto'})), waterVolume:null,totalWater:'15 L' }
  assert.ok(isNotebookFertilizationDetails(snap))
  assert.equal(isNotebookFertilizationDetails({...snap,products:[{name:'Solo il nome'}]}),false)
})

test('la data effettiva segue la mezzanotte italiana in inverno e in estate', () => {
  for (const [before, after, date] of [
    ['2026-01-15T22:59:59Z','2026-01-15T23:00:00Z','2026-01-16'],
    ['2026-07-15T21:59:59Z','2026-07-15T22:00:00Z','2026-07-16'],
  ]) {
    assert.throws(() => validateNotebookFertilization({ ...input, date }, calendarDate(before)), /data effettiva/)
    assert.equal(validateNotebookFertilization({ ...input, date }, calendarDate(after)).date, date)
  }
})

test('il trasferimento conserva i nomi storici solo per risorse selezionate e quantità confermate', async () => {
  const clean = validateNotebookFertilization(input,today)
  const named = (ids:string[]) => ids.map(id=>({id,name:'Nome originale'}))
  const snap = { productionUnits:named(input.productionUnitIds), operators:named(input.operatorIds), equipment:named(input.equipmentIds),
    products:input.products.map(p => ({...p,name:'Nome in etichetta'})),waterVolume:clean.waterVolume!,totalWater:clean.totalWater! }
  let calls = 0
  const db = { rpc: async (_name:string, args:{p_labels:{products:Record<string,string>}}) => {
    calls++
    assert.equal(args.p_labels.products[input.products[0].inventoryId],'Nome in etichetta')
    return {data:{operationId,logIds:input.products.map(p=>p.movementId)},error:null}
  }} as unknown as Parameters<typeof registerNotebookFertilization>[0]
  await registerNotebookFertilization(db,input,snap)
  await assert.rejects(registerNotebookFertilization(db,input,{ ...snap, equipment:named([id()]) }), /incomplete/)
  await assert.rejects(registerNotebookFertilization(db,input,{ ...snap, totalWater:'99999 L' }), /non corrisponde/)
  assert.equal(calls,1)
})

test('le modalità registrabili corrispondono al vincolo SQL vigente del registro fertilizzazioni', async () => {
  const { readFileSync } = await import('node:fs')
  const dir = new URL('../../supabase/migrations/', import.meta.url)
  const schema = readFileSync(new URL('20261119113000_row_operation_registers.sql',dir),'utf8')
  const check = schema.match(/add check \(application_method in \(([^)]+)\)\)/)?.[1]
  assert.deepEqual(check?.split(',').map(s=>s.trim().slice(1,-1)), [...fertilizerApplicationMethods])
  const sql = readFileSync(new URL('20261209220000_notebook_fertilization.sql',dir),'utf8')
  assert.ok(sql.includes("not in (''," + check + ")"))
})
