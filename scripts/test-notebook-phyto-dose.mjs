import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'
import {chromium} from 'playwright-core'

const api=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
const app=new URL(process.env.NOTEBOOK_TEST_ORIGIN??'http://127.0.0.1:54830')
for(const url of [api,app])assert.equal(url.hostname,'127.0.0.1')
const db=createClient(api.origin,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
const admin=createClient(api.origin,process.env.SUPABASE_SERVICE_ROLE_KEY)
const owner='00000000-0000-4000-8000-000000000001'
const garden=randomUUID(), plot=randomUUID()
const ok=async query=>{const {data,error}=await query;assert.equal(error,null);return data}
const auth=await ok(db.auth.signInWithPassword({email:'qdc1@example.invalid',password:'isolated-test-only-2027!'}))
assert.equal(auth.user.id,owner)
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Prova dose '+garden.slice(0,8)}))
await ok(admin.from('farm_parcels').insert({id:plot,garden_id:garden,farm_id:owner,name:'Campo dose',area_ha:1,source:'manual'}))



const products=[]
for (const [label,rate,unit] of [
  ['Polvere',1.25,'kg_per_ha'], ['Liquido',2.45,'l_per_ha'],
  ['Senza dose',null,'kg_per_ha'], ['Concentrato',6,'ml_per_liter'], ['Storico',0,'kg_per_ha']
]) {
  const id=randomUUID()
  await ok(admin.from('treatment_products').insert({id,garden_id:garden,name:label,treatment_type:'fungicide',
    active_ingredient:'Campione',concentration:18,concentration_unit:'percentage',recommended_dosage:rate,
    dosage_unit:unit,application_method:'spray',registration_number:'TEST001'}))
  products.push(id)
}
const plan=randomUUID()
await ok(admin.from('nutrition_treatments').insert({id:plan,garden_id:garden,operator_id:owner,
  operator_name:'Prova',product_type:'treatment',product_id:products[0],product_name:'Polvere',treatment_type:'pest_control',
  production_unit_ids:[plot],status:'planned',dosage:0.88,dosage_unit:'kg_per_ha',application_method:'spray',scheduled_date:'2025-03-01'}))
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  await ctx.addCookies([{name:'sb-access-token',value:auth.session.access_token,url:app.origin}])
  await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),auth.session)
  const page=await ctx.newPage()


  page.setDefaultTimeout(60000)
  const dose=page.getByLabel('Dose',{exact:true})
  const unit=page.getByLabel('Unità dose',{exact:true})
  const product=page.getByLabel('Prodotto',{exact:true})
  const openPlanner=params=>page.goto(app.origin+'/app/nutrition?'+new URLSearchParams({garden,tab:'treatments',...params}))
  async function startTreatment() {
    await openPlanner({action:'new-phyto'})
    await page.getByRole('checkbox',{name:/Campo dose/}).check()
    await page.getByRole('button',{name:'Procedi'}).click()
    await page.getByLabel('Tipo trattamento',{exact:true}).selectOption('pest_control')
  }
  async function waitForValue(field,value) {
    await page.waitForFunction(([element,expected])=>element.value===expected,[await field.elementHandle(),value])
  }
  async function check(value,units) {
    assert.equal(await dose.inputValue(),value)
    assert.equal(await unit.inputValue(),units)
  }
  await openPlanner({plan})
  await page.locator('[id="plan-'+plan+'"]').waitFor()
  await page.getByRole('button',{name:'Prodotti',exact:true}).click()
  await page.getByRole('button',{name:/^Trattamenti \(\d+\)$/}).click()
  const catalogue=page.locator('div.border.rounded-lg').filter({has:page.getByRole('heading',{name:'Polvere',exact:true})})
  await catalogue.getByTitle('Modifica').click()
  const catalogueRate=page.getByLabel('Dose di catalogo (facoltativa)')
  await waitForValue(catalogueRate,'1.25')
  assert.equal(await catalogueRate.inputValue(),'1.25')
  await catalogueRate.fill('1.26')
  await page.getByLabel('Dose minima per ettaro (facoltativa)').fill('0.45')
  await page.getByLabel('Unità della dose minima').selectOption('kg_per_ha')
  await page.getByRole('button',{name:'Salva',exact:true}).click()
  await catalogueRate.waitFor({state:'hidden'})
  await startTreatment()
  const search=page.locator('[name=phytoProductSearch]')
  for(const term of ['Spintor Fly','spinosad','12768']){
    await search.fill(term)
    await product.locator('option[value="catalog:012768"]:enabled').waitFor({state:'attached'})
    await product.selectOption('catalog:012768')
    await check('','')
    await product.selectOption('')
    await search.clear()
    await product.locator('option[value="catalog:012768"]').waitFor({state:'detached'})
  }
  await check('','')
  await product.selectOption(products[0])
  await check('1.26','kg_per_ha')
  await dose.fill('0.76')
  await check('0.76','kg_per_ha')
  await product.selectOption(products[1])
  await check('2.45','l_per_ha')
  for(const id of products.slice(2)) {
    await product.selectOption(id)
    await check('','')
    await dose.fill('0.90')
    await unit.selectOption('kg_per_ha')
  }
  await dose.fill('')
  await check('','kg_per_ha')
  await openPlanner({plan})
  const card=page.locator('[id="plan-'+plan+'"]')
  await card.getByTitle('Modifica').click()
  await waitForValue(product,products[0])
  await check('0.88','kg_per_ha')
  await product.selectOption(products[1])
  await check('2.45','l_per_ha')
  await dose.fill('1.37')
  await page.getByRole('button',{name:'Salva',exact:true}).click()
  await dose.waitFor({state:'hidden'})
  const saved=await ok(db.from('nutrition_treatments').select('dosage,dosage_unit,product_id').eq('id',plan).single())
  assert.deepEqual(saved,{dosage:1.37,dosage_unit:'l_per_ha',product_id:products[1]})
  await page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,tab:'Impostazioni'}))
  const settingsUrl=page.url()
  const criterion=page.getByLabel('Criterio della dose proposta')
  await waitForValue(criterion,'catalogue')
  await criterion.selectOption('minimum')
  await page.getByRole('button',{name:'Salva impostazioni'}).click()
  await page.getByText('Impostazioni salvate.').waitFor()
  await page.reload()
  await waitForValue(criterion,'minimum')
  const storedMinimum=await ok(db.from('treatment_products').select('minimum_dosage,minimum_dosage_unit').eq('id',products[0]).single())
  assert.deepEqual(storedMinimum,{minimum_dosage:0.45,minimum_dosage_unit:'kg_per_ha'})
  await ok(db.from('treatment_products').update({minimum_dosage:0.27,minimum_dosage_unit:'l_per_ha'}).eq('id',products[3]))
  await startTreatment()
  await product.selectOption(products[0])
  await check('0.45','kg_per_ha')
  await dose.fill('0.63')
  await check('0.63','kg_per_ha')
  await product.selectOption(products[3])
  await check('0.27','l_per_ha')
  await product.selectOption(products[1])
  await check('','')
  await openPlanner({plan})
  await card.getByTitle('Modifica').click()
  await waitForValue(product,products[1])
  await check('1.37','l_per_ha')
  await product.selectOption(products[0])
  await check('0.45','kg_per_ha')
  await dose.fill('0.62')
  await page.getByRole('button',{name:'Salva',exact:true}).click()
  await dose.waitFor({state:'hidden'})
  const overridden=await ok(db.from('nutrition_treatments').select('dosage,dosage_unit,product_id').eq('id',plan).single())
  assert.deepEqual(overridden,{dosage:0.62,dosage_unit:'kg_per_ha',product_id:products[0]})
  await page.goto(settingsUrl)
  await page.getByLabel('Proponi la dose per ettaro registrata nel prodotto fitosanitario').uncheck()
  await page.getByRole('button',{name:'Salva impostazioni'}).click()
  await page.getByText('Impostazioni salvate.').waitFor()
  await startTreatment()
  await product.selectOption(products[0])
  await check('','')
  console.log('PASS minima esplicita 0,45 kg/ha e 0,27 L/ha, modifica salvata 0,62 kg/ha, dose ordinaria senza minima lascia vuoti dose e unità.')
  console.log('PASS dose di catalogo kg/ha e L/ha, modifica persistita, cambio prodotto, dose assente, zero storico, dose per litro e preferenza disattivata.')
} finally { await browser.close() }
