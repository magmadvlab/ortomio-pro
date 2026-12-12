import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {unzipSync,strFromU8} from 'fflate'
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
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Prova annata '+garden.slice(0,8)}))
await ok(admin.from('farm_parcels').insert({id:plot,garden_id:garden,farm_id:owner,name:'Campo annata',area_ha:1,source:'manual'}))
const sow='Semina autunnale',harvest='Raccolta invernale'
async function control(date,tag){
  const id=randomUUID()
  await ok(db.from('notebook_operation_records').insert({id,garden_id:garden,occurred_on:date,operation:'Raccolte',
    parcel_ids:[plot],notes:tag,details:{product:tag,method:'Manuale',workers:1,quantity:12,unit:'kg'}}))
  return id
}
const outside=await control('2024-10-31','Fuori prima')
await control('2025-11-01','Fuori dopo')
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  await ctx.addCookies([{name:'sb-access-token',value:auth.session.access_token,url:app.origin}])
  await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),auth.session)
  const page=await ctx.newPage()
  const open=(tab,detail='')=>page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab,detail}))
  const button=name=>page.getByRole('button',{name,exact:true})
  await open('Impostazioni')
  await page.getByRole('combobox',{name:/Calendario della campagna/}).selectOption('11-01')
  await button('Salva impostazioni').click()
  await page.getByText('Impostazioni salvate.').waitFor()
  for(const [tab,date,note,fields] of [
    ['Semine','2024-12-30',sow,{seed:'Orzo',seedLot:'ORZ',amount:'1',amountUnit:'kg'}],
    ['Raccolte','2025-01-02',harvest,{product:'Orzo',quantity:'12',unit:'kg',method:'Manuale',workers:'1'}],
  ]){
    await open(tab)
    await button('Nuova operazione').click()
    const day=page.locator('input[name=date]')
    assert.equal(await day.getAttribute('min'),'2024-11-01')
    await day.fill(date)
    await page.getByRole('checkbox',{name:'Campo annata',exact:true}).check()
    for(const [name,value] of Object.entries(fields))await page.locator('input[name='+name+']').fill(value)
    await page.locator('textarea[name=notes]').fill(note)
    const inserted=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('/notebook_operation_records'))
    await button('Salva').click()
    assert.ok((await inserted).ok())
  }
  await page.getByRole('link',{name:'Operazioni',exact:true}).click()
  for(const note of [sow,harvest])await page.getByRole('link',{name:new RegExp(note)}).waitFor()
  assert.equal(await page.getByRole('link',{name:/Fuori prima|Fuori dopo/}).count(),0)
  const picker=page.getByRole('combobox',{name:/^Campagna/})
  await picker.selectOption('2024')
  await page.getByRole('link',{name:/Fuori prima/}).waitFor()
  assert.equal(await page.getByRole('link',{name:new RegExp(sow)}).count(),0)
  await picker.selectOption('2026')
  await page.getByRole('link',{name:/Fuori dopo/}).waitFor()
  await open('Elaborazioni','costi')
  const costs=page.locator('li').filter({has:page.locator('strong')})
  await costs.filter({hasText:'2024-12-30'}).waitFor()
  assert.equal(await costs.count(),2)
  await costs.filter({hasText:'2025-01-02'}).waitFor()
  await open('Elaborazioni','statistiche')
  await button('Interventi').click()
  await button('Visualizza').click()
  const stats=page.getByRole('table',{name:'Risultati filtrati'})
  await stats.waitFor()
  assert.equal(await stats.locator('tbody tr').count(),2)
  for(const note of [sow,harvest])await stats.getByText(note,{exact:true}).waitFor()

  const download=page.waitForEvent('download')
  await button('Esporta Excel').click()
  const workbook=unzipSync(await readFile(await (await download).path()))
  const cells=Object.entries(workbook).filter(([name])=>name.endsWith('.xml')).map(([,bytes])=>strFromU8(bytes)).join('')
  for(const note of [sow,harvest])assert.ok(cells.includes(note))
  assert.doesNotMatch(cells,/Fuori prima|Fuori dopo/)
  await ok(admin.from('notebook_production_cycles').insert({id:randomUUID(),garden_id:garden,parcel_id:plot,campaign:2024,cultivated_ha:1,
    fields:{name:'Ciclo autunno primavera',crop:'Orzo',start:'2024-10-01',end:'2025-11-30'}}))
  await open('Elaborazioni','regione')
  assert.equal(await page.getByLabel('Dal',{exact:true}).inputValue(),'2024-11-01')
  assert.equal(await page.getByLabel('Al',{exact:true}).inputValue(),'2025-10-31')
  await page.getByRole('checkbox',{name:/Ciclo autunno primavera/}).check()
  for(const profile of ['piemonte-sra24','lombardia']){
    await page.getByRole('combobox',{name:/^Regione/}).selectOption(profile)
    const url=await page.getByRole('link',{name:'Genera prospetto PDF'}).getAttribute('href')
    const result=await ctx.request.get(new URL(url,app).href)
    assert.equal(result.status(),200)
    const printed=execFileSync('pdftotext',['-layout','-','-'],{input:await result.body(),encoding:'utf8'}).replace(/\s+/g,' ')
    for(const note of [sow,harvest])assert.equal(printed.split(note).length-1,1)
    assert.doesNotMatch(printed,/Fuori prima|Fuori dopo/)
  }
  await page.getByRole('link',{name:'Esporta',exact:true}).click()
  await page.getByRole('button',{name:'Esporta CSV',exact:true}).waitFor()
  await page.waitForFunction(()=>document.querySelector('input[type=date]')?.value==='2024-11-01')
  const dates=page.locator('main section').first().locator('input[type=date]')
  const from=await dates.nth(0).inputValue(),to=await dates.nth(1).inputValue()
  assert.deepEqual([from,to],['2024-11-01','2025-10-31'])
  const query=new URLSearchParams({dataset:'campaign_notebook',garden_id:garden,from,to})
  for(const format of ['json','csv','pdf']){
    const result=await ctx.request.get(app.origin+'/api/export/'+format+'?'+query)
    assert.equal(result.status(),200)
    const bytes=await result.body()
    const contents=format==='pdf'?execFileSync('pdftotext',['-layout','-','-'],{input:bytes,encoding:'utf8'}):bytes.toString()
    if(format==='json')assert.equal(JSON.parse(contents).rows.length,2)
    for(const note of [sow,harvest])assert.equal(contents.replace(/\s+/g,' ').split(note).length-1,1,format+' '+note)
    assert.doesNotMatch(contents,/Fuori prima|Fuori dopo/)
  }
  async function dispatch(date,expected){
    const id=randomUUID()
    const args={p_garden:garden,p_id:id,p_input:{date,destination:'Locale',qualification:'Test',lines:[{harvestId:'op:'+outside,quantity:1}]}}
    assert.equal(await ok(db.rpc('save_notebook_production_dispatch',args)),expected)
    assert.equal(await ok(db.rpc('save_notebook_production_dispatch',args)),expected)
  }
  await dispatch('2024-12-30',1)
  await dispatch('2024-12-31',2)
  await dispatch('2025-01-02',1)
  assert.deepEqual(await ok(db.from('notebook_production_dispatches').select('ddt_year,ddt_number').eq('garden_id',garden).order('dispatched_on')),
    [{ddt_year:2024,ddt_number:1},{ddt_year:2024,ddt_number:2},{ddt_year:2025,ddt_number:1}])
  const history=async()=>await ok(db.from('notebook_production_dispatches').select('*').eq('garden_id',garden).order('id'))
  const issued=await history()
  await open('Impostazioni')
  await page.getByRole('combobox',{name:/Calendario della campagna/}).selectOption('01-01')
  await button('Salva impostazioni').click()
  await page.getByText('Impostazioni salvate.').waitFor()
  await page.getByRole('link',{name:'Operazioni',exact:true}).click()
  await page.getByRole('link',{name:new RegExp(harvest)}).waitFor()
  assert.equal(await page.getByRole('link',{name:new RegExp(sow)}).count(),0)
  assert.deepEqual(await history(),issued)
  console.log('PASS campagna 2024/25: semina e raccolta nel registro, nei costi, nelle statistiche e in JSON/CSV/PDF; limiti regionali; DDT 1/2024, 2/2024, 1/2025 con replay.')
}finally{await browser.close()}
