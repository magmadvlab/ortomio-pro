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
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Prova numerazione '+garden.slice(0,8)}))
await ok(admin.from('farm_parcels').insert({id:plot,garden_id:garden,farm_id:owner,name:'Campo unità',area_ha:0.5,source:'manual'}))

function cycle(code='',id=randomUUID()) {
  return {id,parcel:plot,year:2025,area:0.25,revision:0,protocolChanges:[],flags:[],
    fields:{name:'Ciclo '+id.slice(0,8),crop:'Orzo',start:'2025-01-01',end:'2025-08-31',code}}
}
const save=row=>db.rpc('save_notebook_cycles',{p_garden:garden,p_rows:[row]})
const rows=()=>ok(db.from('notebook_production_cycles').select('id,fields,revision').eq('garden_id',garden))
const codes=async()=>Object.fromEntries((await rows()).map(row=>[row.id,row.fields.code]))
const reserved=cycle('UP-001')
await ok(save(reserved))
const simultaneous=Array.from({length:8},()=>cycle())
await Promise.all(simultaneous.map(row=>ok(save(row))))
const byId=await codes()
assert.deepEqual(simultaneous.map(row=>byId[row.id]).sort(),Array.from({length:8},(_,i)=>'UP-00'+(i+2)))
await ok(save(simultaneous[0]))
assert.deepEqual(await codes(),byId)
const csvRow={id:randomUUID(),name:'Importazione',parcel:plot,crop:'Orzo',variety:'',start:'2025-01-01',end:'2025-08-31',area:0.2,code:''}
const payload={p_garden:garden,p_id:randomUUID(),p_file:'prova.csv',p_rows:[csvRow]}
await ok(db.rpc('import_notebook_crop_plan',payload))
await ok(db.rpc('import_notebook_crop_plan',payload))
assert.equal((await codes())[csvRow.id],'UP-010')
// The same label may identify a different unit in another garden.
const otherGarden=randomUUID(), otherPlot=randomUUID()
await ok(admin.from('gardens').insert({id:otherGarden,user_id:owner,name:'Altro orto di prova'}))
await ok(admin.from('farm_parcels').insert({id:otherPlot,garden_id:otherGarden,farm_id:owner,name:'Altro campo',area_ha:1,source:'manual'}))
await ok(db.rpc('save_notebook_cycles',{p_garden:otherGarden,p_rows:[{...cycle(),parcel:otherPlot}]}))
const separate=await ok(db.from('notebook_production_cycles').select('fields').eq('garden_id',otherGarden).single())
assert.equal(separate.fields.code,'UP-001')

const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  await ctx.addCookies([{name:'sb-access-token',value:auth.session.access_token,url:app.origin}])
  await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),auth.session)
  const page=await ctx.newPage()

  const open=(tab='Controlli',detail='')=>page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab,detail,parcel:plot}))

  const button=name=>page.getByRole('button',{name,exact:true})
  const code=page.getByLabel('Codice identificativo',{exact:true})
  async function createUnit(name,customCode) {
    await open('Piano di coltivazione','unita')
    await button('Nuova unità produttiva').click()
    await page.locator('select[name=parcel]').selectOption(plot)
    await page.getByLabel('Nome dell’unità produttiva',{exact:true}).fill(name)
    await page.locator('input[name=crop]').fill('Orzo')
    await page.locator('input[name=start]').fill('2025-01-01')
    await page.locator('input[name=end]').fill('2025-08-31')
    await page.getByLabel('Superficie coltivata (ha)',{exact:true}).fill('0.2')
    if(customCode) await code.fill(customCode)
    else assert.equal(await code.isEditable(),false)
    await button('Salva unità produttiva').click()
    await button(name).waitFor()
  }
  async function mode(value) {
    await open('Impostazioni')
    await page.getByLabel('Numerazione delle unità produttive').selectOption(value)
    await button('Salva impostazioni').click()
    await page.getByText('Impostazioni salvate.').waitFor()
  }
  await createUnit('Unità automatica')
  await button('Unità automatica').click()
  assert.equal(await code.inputValue(),'UP-011')
  assert.equal(await code.isEditable(),false)
  const prior=await codes()
  await mode('custom')
  await createUnit('Unità manuale','Serra-A')
  const duplicate=await save(cycle(' serra-A '))
  assert.match(duplicate.error?.message??'',/già utilizzato/)
  assert.match((await save(cycle())).error?.message??'',/personalizzata/)
  const anotherYear=cycle('Serra-A')
  anotherYear.year=2026
  Object.assign(anotherYear.fields,{start:'2026-01-01',end:'2026-08-31'})
  assert.match((await save(anotherYear)).error?.message??'',/già utilizzato/)
  const csvConflict=await db.rpc('import_notebook_crop_plan',{...payload,p_id:randomUUID(),p_rows:[
    {...csvRow,id:randomUUID(),name:'Prima riga',code:'Prova-CSV'},
    {...csvRow,id:randomUUID(),name:'Seconda riga',code:'serra-a'}]})
  assert.match(csvConflict.error?.message??'',/già utilizzato/)
  assert.equal((await rows()).some(row=>row.fields.code==='Prova-CSV'),false)
  const competing=await Promise.all([save(cycle('Lotto-B')),save(cycle('lotto-b'))])
  assert.equal(competing.filter(x=>!x.error).length,1)
  assert.match(competing.find(x=>x.error)?.error.message??'',/già utilizzato/)
  const invalid=await save({...reserved,revision:1,fields:{...reserved.fields,code:'Nuovo'}})
  assert.match(invalid.error?.message??'',/già assegnato/)
  await mode('automatic')
  await createUnit('Unità successiva')
  const final=await rows()
  for(const [id,value] of Object.entries(prior))assert.equal(final.find(r=>r.id===id).fields.code,value)
  assert.equal(final.find(r=>r.fields.name==='Unità manuale').fields.code,'Serra-A')
  assert.equal(final.find(r=>r.fields.name==='Unità successiva').fields.code,'UP-012')
  assert.equal(new Set(final.map(r=>r.fields.code.toLowerCase())).size,final.length)
  console.log('PASS numerazione automatica e personalizzata da interfaccia, concorrenza, duplicati, codici immutabili, replay RPC e import CSV.')
} finally { await browser.close() }
