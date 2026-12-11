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
const garden=randomUUID(), plot=randomUUID()
const ok=async query=>{const {data,error}=await query;assert.equal(error,null);return data}
const auth=await ok(db.auth.signInWithPassword({email:'qdc1@example.invalid',password:'isolated-test-only-2027!'}))
assert.equal(auth.user.id,owner)
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Prova NPK '+garden.slice(0,8)}))
await ok(admin.from('farm_parcels').insert({id:plot,garden_id:garden,farm_id:owner,name:'Campo nitrati',area_ha:0.5,source:'manual'}))
const other=randomUUID()
await ok(admin.from('farm_parcels').insert({id:other,garden_id:garden,farm_id:owner,name:'Altro campo',area_ha:1,source:'manual'}))
await ok(db.from('notebook_settings').upsert({garden_id:garden,campaign_start:'11-01'}))
const slurry=randomUUID(),mineral=randomUUID()
await ok(admin.from('fertilizer_inventory').insert([slurry,mineral].map(id=>({
  id,garden_id:garden,user_id:owner,product_id:id,fertilizer_name:id===slurry?'Refluo':'Minerale',fertilizer_type:id===slurry?'organic':'mineral',
  quantity:20000,quantity_unit:'kg',purchase_date:'2024-01-01',nitrogen_n:50,
}))))
await ok(db.rpc('activate_notebook_stock',{p_garden:garden,p_kind:'fertilizzanti'}))
async function spread(date,plotId,area,dry,withMineral=false){
  const operationId=randomUUID()
  const products=[{inventoryId:slurry,movementId:operationId,unit:'kg',quantity:1000,slurryDryAnalysis:dry}]
  if(withMineral)products.push({inventoryId:mineral,movementId:randomUUID(),unit:'kg',quantity:100})
  const request={p_input:{gardenId:garden,operationId,date,productionUnitIds:[plotId],operatorIds:[],equipmentIds:[],products,effectiveAreaSqm:area}}
  const post=()=>ok(db.rpc('register_notebook_fertilization',request))
  assert.deepEqual(await post(),await post())
}
const lab={dryPercent:10,nitrogen:5}
await spread('2024-10-31',plot,5000,lab)
await spread('2024-12-01',plot,5000,lab,true)
await spread('2025-01-02',plot,2500,lab)
await spread('2025-01-02',other,10000,{dryPercent:10,nitrogen:2})
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  await ctx.addCookies([{name:'sb-access-token',value:auth.session.access_token,url:app.origin}])
  await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),auth.session)
  const page=await ctx.newPage()
  const open=()=>page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab:'Controlli',parcel:plot}))
  await open()
  const control=page.getByRole('region',{name:'Controllo nitrati'})
  await control.getByText('Azoto da reflui per ettaro · 20 kg N/ha',{exact:true}).waitFor()
  await control.getByText('Superficie effettiva unica · 0,5 ha',{exact:true}).waitFor()
  await control.getByText('Interventi (2)',{exact:true}).waitFor()
  assert.equal(await control.getByText('Altro campo',{exact:true}).count(),0)
  const toggle=page.getByLabel('Attiva il controllo nitrati per appezzamento e campagna')
  async function setEnabled(enabled){
    await page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab:'Impostazioni'}))
    await toggle.waitFor()
    assert.equal(await toggle.isChecked(),!enabled)
    await toggle.setChecked(enabled)
    await page.getByRole('button',{name:'Salva impostazioni'}).click()
    await page.getByText('Impostazioni salvate.').waitFor()
    await page.reload()
    await toggle.waitFor()
    assert.equal(await toggle.isChecked(),enabled)
  }
  async function checkRestart(expected,count){
    const records=()=>ok(db.from('fertilizer_application_logs').select('*').eq('garden_id',garden).order('id'))
    const saved=await records()
    const detail=control.getByText('Interventi ('+count+')',{exact:true})
    await detail.click()
    const before=await control.innerText()
    await setEnabled(false)
    await open()
    await page.getByText('Controllo nitrati disattivato per questo orto.').waitFor()
    assert.equal(await control.count(),0)
    await page.getByRole('heading',{name:'Intervalli di carenza da verificare'}).waitFor()
    await setEnabled(true)
    await open()
    await control.getByText(expected,{exact:true}).waitFor()
    await detail.click()
    assert.equal(await control.innerText(),before)
    assert.deepEqual(await records(),saved)
  }
  await checkRestart('Azoto da reflui per ettaro · 20 kg N/ha',2)
  await spread('2025-02-02',plot,2500,{nitrogen:5})
  await open()
  await control.getByText('Azoto documentato (parziale) · 10 kg N',{exact:true}).waitFor()
  await control.getByText('Azoto da reflui per ettaro · n.d.',{exact:true}).waitFor()
  await control.getByText('Interventi (3)',{exact:true}).click()
  await control.getByText(/2025-02-02.*sostanza secca/).waitFor()
  await control.getByText('Interventi (3)',{exact:true}).click()
  await checkRestart('Azoto da reflui per ettaro · n.d.',3)
  await page.getByRole('combobox',{name:'Appezzamento'}).selectOption(other)
  await control.getByText('Azoto da reflui per ettaro · 2 kg N/ha',{exact:true}).waitFor()
  console.log('PASS due disattivazioni e riattivazioni persistite: 20 kg N/ha, poi n.d. con 10 kg N documentati, identici tutti i dettagli, le segnalazioni e i registri.')
  console.log('PASS Controlli nitrati nel browser: due passaggi, analisi incompleta, miscela, replay e filtri appezzamento e annata.')
}finally{await browser.close()}
