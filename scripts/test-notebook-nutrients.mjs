import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {unzipSync} from 'fflate'
import {randomUUID} from 'node:crypto'
import {execFileSync} from 'node:child_process'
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
await ok(admin.from('farm_parcels').insert({id:plot,garden_id:garden,farm_id:owner,name:'Campo NPK',area_ha:1,source:'manual'}))
const cycles=[randomUUID(),randomUUID()]
await ok(admin.from('notebook_production_cycles').insert(cycles.map((id,i)=>({
  id,garden_id:garden,parcel_id:plot,campaign:2025,cultivated_ha:0.5,
  fields:{name:'Ciclo '+i,crop:'Orzo',start:'2025-01-01',end:'2025-12-31'},
}))))
const stock=[randomUUID(),randomUUID()]
await ok(admin.from('fertilizer_inventory').insert(stock.map((id,i)=>({
  id,garden_id:garden,user_id:owner,product_id:id,fertilizer_name:'Prodotto '+i,fertilizer_type:'mineral',
  quantity:50,quantity_unit:'kg',purchase_date:'2025-01-01',nitrogen_n:i?20:10,phosphorus_p:i?10:5,potassium_k:i?0:20,
}))))
await ok(db.rpc('activate_notebook_stock',{p_garden:garden,p_kind:'fertilizzanti'}))
const op=randomUUID()
const input={gardenId:garden,operationId:op,date:'2025-05-01',productionUnitIds:[plot],operatorIds:[],equipmentIds:[],
  effectiveAreaSqm:5000,applicationMethod:'manual',products:stock.map((id,i)=>({
    inventoryId:id,movementId:i?randomUUID():op,quantity:i?10:40,unit:'kg',
  }))}
const send=()=>ok(db.rpc('register_notebook_fertilization',{p_input:input}))
assert.deepEqual(await send(),await send())
const movements=await ok(db.from('fertilizer_application_logs').select('area_applied').eq('garden_id',garden))
assert.equal(movements.length,2)
assert.equal(movements.reduce((total,row)=>total+Number(row.area_applied),0),5000)
await ok(admin.from('fertilizer_inventory').update({nitrogen_n:80}).in('id',stock))
async function pdf(profile,from='2025-01-01',to='2025-12-31'){
  const params=new URLSearchParams({dataset:'campaign_notebook',garden_id:garden,from,to})
  if(profile){params.set('profile',profile);for(const id of cycles)params.append('cycle',id)}
  const path=profile==='zip'?'/api/export/zip?garden_id='+garden:'/api/export/pdf?'+params
  const response=await fetch(new URL(path,app),{headers:{cookie:'sb-access-token='+auth.session.access_token}})
  assert.equal(response.status,200)
  const bytes=Buffer.from(await response.arrayBuffer())
  return execFileSync('pdftotext',['-layout','-','-'],{input:profile==='zip'?unzipSync(bytes)['quaderno.pdf']:bytes,encoding:'utf8'}).replace(/\s+/g,' ')
}
for(const profile of ['', 'piemonte-sra24','lombardia','zip']){
  const content=await pdf(profile)
  assert.ok(content.includes('Apporti NPK per ettaro'),content)
  assert.equal(content.split('N 12 kg/ha · P 6 kg/ha · K 16 kg/ha').length-1,2,content)
  assert.ok(/5\.?000 m² di terreno concimato/.test(content),content)
}
await ok(db.from('notebook_settings').upsert({garden_id:garden,print_npk:false}))
for(const profile of ['', 'piemonte-sra24','lombardia','zip'])assert.doesNotMatch(await pdf(profile),/Apporti NPK per ettaro/)
await ok(db.from('notebook_settings').upsert({garden_id:garden,print_npk:true}))
const nextId=randomUUID()
const secondPass={...input,operationId:nextId,date:'2025-05-02',products:[{
  inventoryId:stock[0],movementId:nextId,quantity:10,unit:'kg',
}]}
await ok(db.rpc('register_notebook_fertilization',{p_input:secondPass}))
const partials=await pdf('')
assert.ok(partials.includes('Superficie unica non determinabile'),partials)
assert.match(partials,/Totale del periodo N n\.d\. · P n\.d\. · K n\.d\./)
assert.ok(partials.includes('N 16 kg/ha · P 1 kg/ha · K 4 kg/ha'),partials)
console.log('PASS PDF Quaderno, Piemonte, Lombardia e ZIP, due prodotti e due cicli sovrapposti, replay, titoli storici, preferenza e sovrapposizione incerta.')

const slurry=randomUUID()
await ok(admin.from('fertilizer_inventory').insert({
  id:slurry,garden_id:garden,user_id:owner,product_id:slurry,fertilizer_name:'Refluo di prova',fertilizer_type:'organic',
  quantity:6000,quantity_unit:'L',purchase_date:'2025-01-01',nitrogen_n:50,phosphorus_p:50,potassium_k:50,
}))
const analysis={densityKgL:1.05,nitrogen:4,phosphorus:2,potassium:1}
for(const [date,ss] of [['2025-05-03',8],['2025-05-04',undefined]]){
  const id=randomUUID()
  const slurryDryAnalysis=ss===undefined ? analysis : {...analysis,dryPercent:ss}
  const products=[{inventoryId:slurry,movementId:id,unit:'L',quantity:2000,slurryDryAnalysis}]
  const save=()=>ok(db.rpc('register_notebook_fertilization',{p_input:{...input,date,operationId:id,products}}))
  assert.deepEqual(await save(),await save())
  const rows=await ok(db.from('fertilizer_application_logs').select('area_applied,notebook_details').eq('id',id))
  assert.equal(rows[0].area_applied,5000)
  assert.deepEqual(rows[0].notebook_details.products[0].slurryDryAnalysis,slurryDryAnalysis)
  for(const profile of ['', 'piemonte-sra24','lombardia']){
    const report=await pdf(profile,date,date)
    const expected=ss===undefined?'N n.d. · P n.d. · K n.d.':'N 13,44 kg/ha · P 6,72 kg/ha · K 3,36 kg/ha'
    assert.equal(report.split(expected).length-1,2,report)
    assert.ok(report.includes(ss===undefined?'Sostanza secca mancante':'8% di sostanza secca'),report)
  }
}
const archive=await pdf('zip')
assert.ok(archive.includes('Sostanza secca mancante'))
assert.ok(archive.includes('N 13,44 kg/ha · P 6,72 kg/ha · K 3,36 kg/ha'))
const invalidId=randomUUID()
const invalid=await db.rpc('register_notebook_fertilization',{p_input:{...input,operationId:invalidId,
  products:[{movementId:invalidId,inventoryId:slurry,quantity:1,unit:'L',slurryDryAnalysis:{dryPercent:101}}]}})
assert.equal(invalid.error?.message,'invalid_slurry_analysis')
assert.equal((await ok(db.from('fertilizer_inventory').select('quantity').eq('id',slurry)))[0].quantity,2000)
console.log('PASS refluo su 0,5 ha, analisi con e senza sostanza secca, PDF e ZIP, validazione atomica e replay.')

const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  await ctx.addCookies([{name:'sb-access-token',value:auth.session.access_token,url:app.origin}])
  await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),auth.session)
  const page=await ctx.newPage()
  const open=(tab,detail='')=>page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab,detail}))
  const toggle=page.getByLabel('Proponi il calcolo NPK sul secco per i reflui liquidi')
  const history=()=>ok(db.from('fertilizer_application_logs').select('*').eq('garden_id',garden).lte('application_date','2025-05-04').order('id'))
  const recorded=await history()
  const historicPdf=async()=> (await pdf('','2025-05-01','2025-05-04')).replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/g,'<data esportazione>')
  const before=await historicPdf()
  for(const enabled of [true,false]){
    await open('Impostazioni')
    await toggle.waitFor()
    assert.equal(await toggle.isChecked(),!enabled)
    await toggle.setChecked(enabled)
    await page.getByRole('button',{name:'Salva impostazioni'}).click()
    await page.getByText('Impostazioni salvate.').waitFor()
    await page.reload()
    await toggle.waitFor()
    assert.equal(await toggle.isChecked(),enabled)
    assert.equal(await historicPdf(),before)
    assert.deepEqual(await history(),recorded)

    await open('Concimazioni','nuova')
    await page.getByRole('checkbox',{name:/Campo NPK/}).check()
    await page.getByRole('button',{name:'Procedi'}).click()
    const date=enabled?'2025-05-05':'2025-05-06'
    await page.locator('input[name=date]').fill(date)
    const mineral=page.getByRole('checkbox',{name:/Prodotto 1 ·/})
    await mineral.check()
    const dry=page.getByLabel('Titoli NPK sulla sostanza secca',{exact:true})
    assert.equal(await dry.count(),0)
    await mineral.uncheck()
    await page.getByRole('checkbox',{name:/Refluo di prova ·/}).check()
    await page.getByLabel('Refluo liquido',{exact:true}).check()
    assert.equal(await dry.isChecked(),enabled)
    await dry.setChecked(!enabled)
    await dry.setChecked(enabled)
    if(enabled)await page.getByLabel('Sostanza secca sul tal quale (%)').fill('8')
    await page.getByLabel(/Quantità impiegata di Refluo di prova/).fill('10')
    const save=page.getByRole('button',{name:'Registra operazione'})
    await save.click()
    await save.waitFor({state:'hidden'})
    const rows=await ok(db.from('fertilizer_application_logs').select('notebook_details').eq('garden_id',garden).eq('application_date',date))
    assert.equal(rows.length,1)
    const product=rows[0].notebook_details.products[0]
    assert.equal(product.inventoryId,slurry)
    if(enabled)assert.deepEqual(product.slurryDryAnalysis,{dryPercent:8})
    else{assert.equal(product.liquidSlurry,true);assert.equal(product.slurryDryAnalysis,undefined)}
    assert.deepEqual(await history(),recorded)
  }
  console.log('PASS preferenza per orto attiva e disattiva, proposta modificabile sui soli reflui, nuove registrazioni con le due basi, storico e PDF dei precedenti interventi identici.')
}finally{await browser.close()}
