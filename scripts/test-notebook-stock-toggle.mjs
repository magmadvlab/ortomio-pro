import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {randomUUID} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'

const api=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
const app=new URL(process.env.NOTEBOOK_TEST_ORIGIN??'http://127.0.0.1:54830')
for(const url of [api,app])assert.equal(url.hostname,'127.0.0.1')
const db=createClient(api.origin,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
const admin=createClient(api.origin,process.env.SUPABASE_SERVICE_ROLE_KEY)
const owner='00000000-0000-4000-8000-000000000001'
const garden=randomUUID()
const ok=async query=>{const {data,error}=await query;assert.equal(error,null);return data}
const auth=await ok(db.auth.signInWithPassword({email:'qdc1@example.invalid',password:'isolated-test-only-2027!'}))
assert.equal(auth.user.id,owner)
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Prova gestione magazzino '+garden.slice(0,8)}))

const plot=randomUUID()
await ok(admin.from('farm_parcels').insert({id:plot,garden_id:garden,farm_id:owner,name:'Campo schede',area_ha:1,source:'manual'}))


const product=randomUUID(),plan=randomUUID(),stock=randomUUID()
const name='Prodotto prova A'
await ok(admin.from('treatment_products').insert({id:product,garden_id:garden,name,treatment_type:'fungicide',active_ingredient:'Campione',
  concentration:1,concentration_unit:'percentage',recommended_dosage:9,dosage_unit:'kg_per_ha',application_method:'spray',registration_number:'TEST001',requires_license:false}))
await ok(admin.from('phyto_inventory').insert({id:stock,garden_id:garden,user_id:owner,product_name:name,quantity:10,purchase_date:'2025-02-01',quantity_unit:'kg',registration_number:'TEST001',lot_code:'LOTTO-A'}))
await ok(admin.from('nutrition_treatments').insert({id:plan,garden_id:garden,operator_id:owner,operator_name:'Operatore di prova',product_type:'treatment',
  product_id:product,product_name:name,treatment_type:'pest_control',production_unit_ids:[plot],inventory_id:stock,status:'planned',
  dosage:1.25,dosage_unit:'kg_per_ha',application_method:'spray',scheduled_date:'2025-03-01',application_time:'10:00',
  eppo_code:'LYPES',target_pest:'Avversità di prova',actual_coverage:4000,mixture_liters:420,
  mixing_instructions:'Preparazione annotata A',water_application_mode:'normal',water_volume_hl_per_ha:10.25,total_water_hl:4.1}))

const fertilizer = randomUUID()
await ok(admin.from('fertilizer_inventory').insert({
  id:fertilizer, garden_id:garden, user_id:owner, product_id:fertilizer,
  fertilizer_name:'Granulare', fertilizer_type:'mineral', quantity:50, quantity_unit:'kg', purchase_date:'2025-01-01',
}))
for(const kind of ['materiali','sementi','piantine','fertilizzanti'])
  await ok(db.rpc('activate_notebook_stock',{p_garden:garden,p_kind:kind}))
const withdrawal = {p_id:randomUUID(),p_garden:garden,p_lot:stock,p_quantity:1,
  p_date:'2025-03-02',p_reason:'reso',p_notes:'Collaudo locale'}
const withdraw = payload => db.rpc('withdraw_notebook_stock',payload)
await ok(withdraw(withdrawal))
const application = () => {
  const operationId=randomUUID()
  return {gardenId:garden,operationId,date:'2025-03-02',productionUnitIds:[plot],operatorIds:[],equipmentIds:[],
    effectiveAreaSqm:4000,applicationMethod:'manual',products:[{inventoryId:fertilizer,movementId:operationId,quantity:2,unit:'kg'}]}
}
const fertilize = input => ok(db.rpc('register_notebook_fertilization',{p_input:input}))
await fertilize(application())
const rows = (table,key='id') => ok(db.from(table).select('*').eq('garden_id',garden).order(key))
const snapshot = async () => ({
  phyto:await rows('phyto_inventory'), fertilizer:await rows('fertilizer_inventory'),
  phytoMovements:await rows('notebook_stock_movements'), fertilizerMovements:await rows('notebook_fertilizer_movements'),
  seedMovements:await rows('notebook_seed_movements'), seedlingMovements:await rows('notebook_seedling_movements'),
  materials:await rows('notebook_material_lots'),activation:await rows('notebook_stock_activation','kind'),
  asOf:await ok(db.rpc('notebook_stock_as_of',{p_garden:garden,p_date:'2025-03-02'}).order('id')),
})
const original=await snapshot()
assert.deepEqual([original.phyto[0].quantity,original.fertilizer[0].quantity],[9,48])
assert.deepEqual([original.phytoMovements.length,original.fertilizerMovements.length],[2,1])
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  await ctx.addCookies([{name:'sb-access-token',value:auth.session.access_token,url:app.origin}])
  await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),auth.session)
  const page=await ctx.newPage()


  const open=(tab,detail='')=>page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab,detail}))

  const toggle=page.getByLabel('Gestione magazzino attiva')
  async function change(enabled) {
    await open('Impostazioni')
    await toggle.waitFor()
    assert.equal(await toggle.isChecked(),!enabled)
    await toggle.setChecked(enabled)
    await page.getByRole('button',{name:'Salva impostazioni'}).click()
    await page.getByText('Impostazioni salvate.').waitFor()
    await page.reload()
    await toggle.waitFor()
    assert.equal(await toggle.isChecked(),enabled)
  }
  await change(false)
  await open('Magazzino','agrofarmaci')
  await page.getByText(/Giacenze e movimenti sono consultabili/).waitFor()
  await page.getByText(name,{exact:true}).first().waitFor()
  assert.deepEqual(await snapshot(),original)
  const next={...withdrawal,p_id:randomUUID()}
  const denied=await withdraw(next)
  assert.match(denied.error?.message??'',/Gestione magazzino disattivata/)
  const suspended=application()
  const receipt=await fertilize(suspended)
  await page.goto(app.origin+'/app/nutrition?'+new URLSearchParams({garden,tab:'treatments',plan}))
  const card=page.locator('[id="plan-'+plan+'"]')
  await card.getByLabel('Data effettiva del trattamento').fill('2025-03-02')
  await card.getByTitle('Registra trattamento eseguito').click()
  await page.getByText(/Trattamento registrato nel quaderno/).first().waitFor()
  const records=async()=>await ok(db.from('treatment_register').select('*').eq('garden_id',garden).eq('planner_execution_id',plan))
  const [record]=await records()

  assert.equal(record.inventory_used,null)
  assert.ok(record.register_warnings.some(text=>text.includes('magazzino disattivata')))
  assert.deepEqual(await snapshot(),original)
  await change(true)
  assert.deepEqual(await snapshot(),original)
  assert.deepEqual(await fertilize(suspended),receipt)
  assert.deepEqual(await snapshot(),original)
  await ok(withdraw(next))
  await ok(withdraw(next))
  const resumed=await snapshot()
  assert.equal(resumed.phyto[0].quantity,8)
  assert.equal(resumed.phytoMovements.length,3)
  assert.deepEqual(resumed.fertilizerMovements,original.fertilizerMovements)
  console.log('PASS sospensione e riattivazione da browser, saldi 9/48 kg e storico identici, scarico bloccato, concimazione e trattamento registrati senza scarichi, ripresa con un solo movimento.')
} finally { await browser.close() }
