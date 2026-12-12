import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {execFileSync} from 'node:child_process'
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
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Prova schede '+garden.slice(0,8)}))
await ok(admin.from('farm_parcels').insert({id:plot,garden_id:garden,farm_id:owner,name:'Campo schede',area_ha:1,source:'manual'}))


const field=randomUUID(),plant=randomUUID()
await ok(admin.from('field_rows').insert({id:field,garden_id:garden,name:'Filare prova',row_number:1,length_meters:10}))
await ok(admin.from('garden_plants').insert({id:plant,garden_id:garden,plant_code:'P1',plant_name:'Pomodoro',position_in_row:1,field_row_id:field}))
// The historical test represents a plant already documented in the 2025 campaign.
await ok(admin.from('season_presence').update({observed_at:'2025-01-01T10:00:00Z',planted:'2025-01-01'})
  .eq('garden_id',garden).eq('entity',plant))
const product=randomUUID(),plan=randomUUID(),stock=randomUUID()
const name='Prodotto prova A'
await ok(admin.from('treatment_products').insert({id:product,garden_id:garden,name,treatment_type:'fungicide',active_ingredient:'Campione',
  concentration:1,concentration_unit:'percentage',recommended_dosage:9,dosage_unit:'kg_per_ha',application_method:'spray',registration_number:'TEST001',requires_license:false}))
await ok(admin.from('phyto_inventory').insert({id:stock,garden_id:garden,user_id:owner,product_name:name,quantity:10,quantity_unit:'kg',registration_number:'TEST001',lot_code:'LOTTO-A'}))
await ok(admin.from('nutrition_treatments').insert({id:plan,garden_id:garden,field_row_id:field,operator_id:owner,operator_name:'Operatore di prova',product_type:'treatment',
  product_id:product,product_name:name,treatment_type:'pest_control',production_unit_ids:[plot],inventory_id:stock,status:'planned',
  dosage:1.25,dosage_unit:'kg_per_ha',application_method:'spray',scheduled_date:'2025-03-01',application_time:'10:00',
  eppo_code:'LYPES',target_pest:'Avversità di prova',actual_coverage:4000,mixture_liters:420,
  mixing_instructions:'Preparazione annotata A',water_application_mode:'normal',water_volume_hl_per_ha:10.25,total_water_hl:4.1}))
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  await ctx.addCookies([{name:'sb-access-token',value:auth.session.access_token,url:app.origin}])
  await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),auth.session)
  const page=await ctx.newPage()

  const values=[['Prodotto',name],['Dose','1,25 kg/ha'],['Quantità di prodotto calcolata','0,5 kg'],
    ['Acqua per ettaro','10,25 hL/ha'],['Acqua totale','4,1 hL'],['Miscela totale','420 L'],['Istruzioni registrate','Preparazione annotata A']]
  async function checkSheets(scope,expected,origin){
    await scope.getByText('Schede di prescrizione e preparazione',{exact:true}).click()
    await scope.getByText(origin,{exact:false}).first().waitFor()
    const sections=['Scheda di prescrizione','Scheda di preparazione'].map(name=>scope.getByRole('region',{name,exact:true}))
    for(const [label,value] of expected){
      const section=sections[1]
      assert.equal(await section.locator('dt').filter({hasText:new RegExp('^'+label+'$')}).locator('..').locator('dd').innerText(),value)
      if(['Dose','Prodotto'].includes(label))assert.equal(await sections[0].locator('dt').filter({hasText:new RegExp('^'+label+'$')}).locator('..').locator('dd').innerText(),value)
    }
    const downloading=page.waitForEvent('download')
    await scope.getByRole('button',{name:'Scarica le due schede in PDF'}).click()
    const bytes=await readFile(await (await downloading).path())
    const parsed=execFileSync('pdftotext',['-layout','-','-'],{input:bytes,encoding:'utf8'}).split('\f')
    for(const [label,value] of expected){
      assert.ok(parsed[1].includes(label+' · '+value),parsed[1])
      if(['Dose','Prodotto'].includes(label))assert.ok(parsed[0].includes(label+' · '+value),parsed[0])
    }
  }
  await page.goto(app.origin+'/app/nutrition?'+new URLSearchParams({garden,tab:'treatments',plan}))
  const card=page.locator('[id="plan-'+plan+'"]')
  await checkSheets(card,values,'Piano del trattamento')
  await card.getByLabel('Data effettiva del trattamento').fill('2025-03-02')
  await card.getByTitle('Registra trattamento eseguito').click()
  await page.getByText(/Trattamento registrato nel quaderno/).first().waitFor()
  const records=async()=>await ok(db.from('treatment_register').select('*').eq('garden_id',garden).eq('planner_execution_id',plan))
  const [record]=await records()
  assert.deepEqual([record.product_name,record.dosage,record.dosage_unit,record.water_volume_hl_per_ha,record.total_water_hl,record.mixture_liters,
    record.product_lot_code,record.inventory_used,record.mixing_instructions],[name,1.25,'kg_per_ha',10.25,4.1,420,'LOTTO-A',0.5,'Preparazione annotata A'])
  await ok(admin.from('treatment_products').update({name:'Nome di catalogo aggiornato',recommended_dosage:8}).eq('id',product))
  await ok(db.from('treatment_register').insert({garden_id:garden,user_id:owner,treatment_date:record.treatment_date,product_name:'Secondo prodotto prova',
    crop_name:'Orzo',dosage:3,dosage_unit:'kg_per_ha',area_treated:2000}))
  const open=(tab='Trattamenti')=>page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab,detail:'treatment_register:'+record.id+':Trattamento'}))
  await open()
  await checkSheets(page,[...values,['Lotto prodotto','LOTTO-A']],'Registro trattamenti')
  assert.equal((await records()).length,1)
  const shares=()=>ok(db.from('individual_plant_operations').select('id,quantity,unit').eq('parent_operation_id',record.id))
  async function checkExport(dose,revision) {
    const url=app.origin+'/api/export/json?'+new URLSearchParams({dataset:'campaign_notebook',garden_id:garden,from:'2025-01-01',to:'2025-12-31'})
    const response=await ctx.request.get(url)
    assert.equal(response.status(),200)
    const {rows}=await response.json()
    const matches=rows.filter(r=>r.sourceId===record.id)
    assert.equal(matches.length,1)
    assert.equal(matches[0].dose,dose)
    assert.equal(Number(matches[0].revision),revision)
    assert.equal(rows.filter(r=>r.sourceTable==='individual_plant_operations').length,0)
    assert.equal((await ok(db.from('phyto_inventory').select('quantity').eq('id',stock)))[0].quantity,9.5)
  }
  async function treatmentCost(){
    const costs=await ctx.newPage()
    try {
      await costs.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab:'Elaborazioni',detail:'costi'}))
      const item=costs.locator('li').filter({hasText:'Trattamento · '+name})
      await item.first().waitFor({timeout:15000})
      assert.equal(await item.count(),1)
      const value=(await item.innerText()).match(/([0-9]+,[0-9]{2})\s*€/)
      assert.ok(value,await item.innerText())
      return Number(value[1].replace(',','.'))
    } finally {await costs.close()}
  }
  await checkExport(1.25,0)
  const originalCost=await treatmentCost()
  const initial=await shares()
  assert.equal(initial.length,1)
  assert.equal(initial[0].quantity,0.5)
  await page.getByRole('button',{name:'Rettifica',exact:true}).first().click()
  await page.locator('input[name=dosage]').fill('1.5')
  await page.locator('input[name=total_water_hl]').fill('0')
  await page.locator('input[name=reason][maxlength="1000"]').fill('Rettifica di prova')
  await page.getByRole('button',{name:'Salva rettifica'}).click()
  await page.locator('input[name=reason][maxlength="1000"]').waitFor({state:'hidden',timeout:10000})
  assert.deepEqual(await shares(),[{...initial[0],quantity:0.6}])
  await checkExport(1.5,1)
  const revisedCost=await treatmentCost()
  assert.ok(revisedCost>originalCost,JSON.stringify({originalCost,revisedCost}))
  console.log('PASS stessi ID in export, quota aggiornata, giacenza invariata, costo singolo',originalCost,revisedCost)
  await page.getByRole('button',{name:'Ricalcola quote esistenti'}).first().click()
  await page.getByText('Quote aggiornate per una pianta.').first().waitFor({timeout:8000})
  assert.deepEqual(await shares(),[{...initial[0],quantity:0.6}])
  await open()
  await checkSheets(page,values.map(([k,v])=>[k,k==='Dose'?'1,5 kg/ha':k==='Acqua totale'?'0 hL':k==='Quantità di prodotto calcolata'?'0,6 kg':v]),'Revisione 1')
  const register=await ctx.request.get(app.origin+'/api/export/pdf?'+new URLSearchParams({dataset:'phyto_register_eu',garden_id:garden}))
  assert.equal(register.status(),200)
  const printed=execFileSync('pdftotext',['-layout','-','-'],{input:await register.body(),encoding:'utf8'}).replace(/\s+/g,' ')
  for(const value of [name,'Dose 1.5','Volume acqua (hL/ha) 10.25','Totale acqua (hL) 0','Miscela (L) 420'])assert.ok(printed.includes(value),printed)
  await open('Impostazioni')
  await page.getByLabel('Mostra le schede di prescrizione e preparazione nel registro trattamenti').uncheck()
  await page.getByRole('button',{name:'Salva impostazioni'}).click()
  await page.getByText('Impostazioni salvate.').waitFor()
  await open()
  await page.locator('summary').filter({hasText:name}).first().waitFor()
  assert.equal(await page.getByText('Schede di prescrizione e preparazione',{exact:true}).count(),0)
  assert.equal((await records()).length,1)
  assert.equal((await ok(db.from('phyto_inventory').select('quantity').eq('id',stock)))[0].quantity,9.5)
  console.log('PASS piano, esecuzione, registro, PDF di due pagine prima e dopo rettifica, preferenza e assenza di scarichi duplicati.')
}finally{await browser.close()}
