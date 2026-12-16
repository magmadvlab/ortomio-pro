import test from 'node:test'
import assert from 'node:assert/strict'

test('il piano distingue gli errori di lettura e recupera un inserimento già confermato dal server', async t => {
  const original = {...process.env}
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://planner.invalid'
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-key'
  t.after(() => {
    for (const key of ['NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_ANON_KEY']) {
      if (original[key] === undefined) delete process.env[key]
      else process.env[key] = original[key]
    }
  })
  let denied = true
  const rows = new Map<string,Record<string,unknown>>()
  t.mock.method(globalThis,'fetch',async(input: string | URL | Request,init?:RequestInit)=>{
    const url = new URL(input instanceof Request ? input.url : input)
    assert.equal(url.host,'planner.invalid')
    if (denied) return Response.json({message:'denied'},{status:403})
    if (url.pathname==='/auth/v1/user') return Response.json({id:'owner'})
    assert.equal(url.pathname,'/rest/v1/nutrition_treatments')
    if (init?.method==='POST') {
      const [row]=JSON.parse(String(init.body))
      if (rows.has(row.id)) return Response.json({code:'23505',message:'duplicate'},{status:409})
      rows.set(row.id,row)
      throw new TypeError('Network response lost after commit')
    }
    assert.equal(url.searchParams.get('garden_id'),'eq.g')
    assert.equal(url.searchParams.get('id'),'eq.p1')
    return Response.json([...rows.values()])
  })
  const {advancedNutritionService:planner,validateNutritionDose,validateProductConcentration}=await import('../../services/advancedNutritionService')
  for (const read of [planner.getTreatmentProducts('g'),planner.getFertilizerProducts('g'),planner.getNutritionTreatments('g'),planner.getNutritionSchedules('g')]) {
    await assert.rejects(read,/Impossibile caricare/)
  }
  assert.throws(()=>validateNutritionDose(0.0000001,'l_per_ha'),/sei decimali/)
  assert.throws(()=>validateProductConcentration(0.0000001,'percentage'),/sei decimali/)
  denied=false
  const draft={gardenId:'g',productId:'',productName:'SPINTOR FLY',treatmentType:'pest_control',
    catalogRegistrationNumber:'012768',status:'planned',dosage:0.004,dosageUnit:'l_per_ha',
    actualCoverage:10000,scheduledDate:'2026-05-01'} as Parameters<typeof planner.createNutritionTreatment>[0]
  await assert.rejects(planner.createNutritionTreatment(draft,'p1'))
  assert.equal(rows.size,1)
  const saved=await planner.createNutritionTreatment(draft,'p1')
  assert.deepEqual([saved.id,saved.catalogRegistrationNumber,saved.dosage],['p1','012768',0.004])
  await assert.rejects(planner.createNutritionTreatment({...draft,dosage:2},'p1'),/Il piano salvato è diverso dalla bozza/)
  assert.equal(rows.size,1)
})
