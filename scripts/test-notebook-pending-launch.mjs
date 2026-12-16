// Run with the isolated notebook_browser fixture and a local production build.
import assert from 'node:assert/strict'
import {randomUUID as uid} from 'node:crypto'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createClient} from '@supabase/supabase-js'
import {chromium} from 'playwright-core'

const api=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
const app=new URL(process.env.NOTEBOOK_TEST_ORIGIN)
for(const url of [api,app])assert.equal(url.hostname,'127.0.0.1')
const db=createClient(api.origin,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
const admin=createClient(api.origin,process.env.SUPABASE_SERVICE_ROLE_KEY)
const ok=async query=>{const {data,error}=await query;assert.equal(error,null);return data}
const auth=await ok(db.auth.signInWithPassword({email:'qdc1@example.invalid',password:process.env.NOTEBOOK_TEST_PASSWORD}))
const owner=auth.user.id,garden=uid(),plot=uid(),lot=uid()
assert.equal(owner,'00000000-0000-4000-8000-000000000001')
const add=(table,row)=>ok(admin.from(table).insert(row))
await add('gardens',{id:garden,user_id:owner,name:'Collaudo locale senza rete'})
await add('farm_parcels',{id:plot,garden_id:garden,farm_id:owner,name:'Campo Est',area_ha:1,source:'manual'})
await add('notebook_production_cycles',{id:uid(),garden_id:garden,parcel_id:plot,campaign:2026,cultivated_ha:1,
  fields:{name:'Mais prova',crop:'Mais',variety:'A',start:'2026-01-01',end:'2026-12-31'}})
await add('notebook_settings',{garden_id:garden,stock_management_enabled:true,manual_area_enabled:true,bbch_enabled:true})
await add('phyto_inventory',{id:lot,user_id:owner,garden_id:garden,product_name:'SPINTOR FLY',
  registration_number:'012768',quantity:1,quantity_unit:'L',lot_code:'PROVA',purchase_date:'2026-01-02'})

const profile=await mkdtemp(join(tmpdir(),'notebook-direct-'))
const launch=async()=>chromium.launchPersistentContext(profile,{channel:'chrome',viewport:{width:390,height:844},isMobile:true})
let ctx=await launch()
const open=async(session,view)=>{
 await ctx.clearCookies()
 await ctx.addCookies([{name:'sb-access-token',value:session.access_token,url:app.origin}])
 const page=await ctx.newPage()
 await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),session)
 await page.goto(view)
 return page
}
const read=page=>page.evaluate(async()=>new Promise((resolve,reject)=>{
 const req=indexedDB.open('ortomio-phyto',1)
 req.onsuccess=()=>{
  const db=req.result
  const all=db.transaction('v1').objectStore('v1').getAll()
  all.onsuccess=()=>{db.close();resolve(all.result.map(d=>({id:d.id,submitted:!!d.payload})))}
  all.onerror=()=>reject(all.error)
 }
 req.onerror=()=>reject(req.error)
}))
const login=async n=>{
 const temp=createClient(api.origin,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
 const {session}=await ok(temp.auth.signInWithPassword({email:'qdc'+n+'@example.invalid',password:process.env.NOTEBOOK_TEST_PASSWORD}))
 return {session,temp}
}
const url=app.origin+'/app/nutrition?'+new URLSearchParams({garden,tab:'treatments',action:'new-phyto'})
const rows=()=>ok(db.from('treatment_register').select('id').eq('garden_id',garden))
try {
  const page=await open(auth.session,url)
  await page.getByLabel('Filtra per coltura').selectOption({label:'Mais'})
  await page.getByRole('checkbox',{name:/Campo Est/}).check()
  await page.getByRole('button',{name:'Procedi'}).click()
  const field=name=>page.getByLabel(name,{exact:true})
  await page.locator('[name=phytoProductSearch]').fill('spinosad')
  await field('Prodotto').selectOption('catalog:012768')
  await field('Tipo trattamento').selectOption('weed_control')
  await page.locator('[name=actualCoverage]').fill('5000')
  await field('Dose').fill('0.004')
  await field('Unità dose').selectOption('l_per_ha')
  await field('Metodo').selectOption('spray')
  await page.locator('input[type=date]').first().fill('2026-06-02')
  await page.locator('input[type=time]').first().fill('08:15')
  await page.locator('[name=eppo]').selectOption('ZEAMX')
  await page.getByLabel(/Avversità bersaglio/).fill('Avversità test')
  await page.getByLabel(/Nome dell.operatore/).fill('Addetto prova')
  await page.locator('[name=bbch]').fill('0')
  await page.locator('[name=inventoryId]').selectOption(lot)
  await page.locator('[name=surfaceType]').selectOption('agricola')
  await page.locator('[name=areaIdentificationMethod]').selectOption('catastale')
  await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration('/app/nutrition'))?.active)
  await ctx.setOffline(true)
  await page.getByRole('button',{name:'Registra trattamento'}).click()
  await page.getByText(/1 in attesa di invio/).first().waitFor()

  const queued=await read(page)
  assert.equal(queued.length,1);assert.ok(queued[0].submitted)
  const plan=queued[0].id
  await ctx.close()
  assert.equal((await rows()).length,0)
  ctx=await launch()
  const expired=await login(1)
  await expired.temp.auth.signOut({scope:'local'})
  const expiredPage=await open({...expired.session,expires_at:Math.floor(Date.now()/1000)-180},url)
  await expiredPage.waitForURL(u=>u.pathname==='/auth',{timeout:15000})
  assert.equal((await rows()).length,0)
  assert.deepEqual(await read(expiredPage),queued)
  console.log('PASS sessione locale scaduta con rinnovo revocato, coda conservata',new URL(expiredPage.url()).pathname)
  await ctx.close()
  ctx=await launch()
  const stranger=await login(4)
  const otherGarden=uid()
  await add('gardens',{id:otherGarden,user_id:stranger.session.user.id,name:'Seconda azienda'})
  const foreign=await open(stranger.session,app.origin+'/app/nutrition?tab=treatments&garden='+otherGarden)
  await foreign.getByLabel('Cerca trattamenti',{exact:true}).waitFor({timeout:15000})
  assert.doesNotMatch(await foreign.locator('body').innerText(),/Campo Est|Avversità test|1 in attesa di invio/i)
  assert.deepEqual(await read(foreign),queued)
  assert.equal((await rows()).length,0)
  console.log('PASS riavvio e accesso con altro account, coda invisibile nella pagina e non trasmessa')
  await ctx.close()
  ctx=await launch()
  let lost=0
  let release
  const pause=new Promise(resolve=>{release=resolve})
  await ctx.route('**/rest/v1/treatment_register*',async r=>{
    if(r.request().method()==='POST' && !lost){
      const response=await r.fetch()
      lost=response.status()
      console.log('POST confermato dal server, risposta interrotta',lost)
      await pause
      return r.abort('connectionreset')
    }
    return r.continue()
  })
  // The direct link must leave the queue visible while the receipt is missing.
  const first=await open(auth.session,url)
  const another=page=>page.getByRole('button',{name:'Inizia un trattamento diverso'})
  try{
    await first.getByText(/1 in attesa di invio/).first().waitFor({timeout:15000})
    await another(first).waitFor()
    assert.equal(await first.getByLabel('Filtra per coltura').count(),0)
    await first.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.disabled && b.textContent.includes('Inizia un trattamento diverso')))
    for(let n=0;n<40 && !lost;n++)await first.waitForTimeout(250)
    assert.ok(lost>=200 && lost<300)
    assert.equal((await rows()).length,1)
  }finally{release()}
  await first.getByRole('button',{name:'Riprova invio'}).waitFor({timeout:15000})
  assert.deepEqual(await read(first),queued)
  await ctx.close()
  ctx=await launch()
  const back=await open(auth.session,url)
  await back.getByText(/Trattamento registrato nel quaderno/).first().waitFor({timeout:20000})
  assert.deepEqual(await read(back),[])
  await another(back).click()
  await back.getByLabel('Filtra per coltura').waitFor()
  const receipt=await ok(db.from('treatment_register').select('id,planner_execution_id,inventory_used,inventory_id').eq('garden_id',garden).single())
  assert.equal(receipt.planner_execution_id,plan)
  assert.equal(receipt.inventory_id,lot)
  assert.equal(receipt.inventory_used,0.002)
  assert.equal((await ok(db.from('phyto_inventory').select('quantity').eq('id',lot).single())).quantity,0.998)
  assert.equal((await ok(db.from('nutrition_treatments').select('id').eq('garden_id',garden).single())).id,plan)
  console.log('PASS riavvio dopo perdita risposta, un piano, un addebito e una ricevuta',plan,receipt.id)
} finally {
  await ctx.close()
  await rm(profile,{recursive:true,force:true})
}
