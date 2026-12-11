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
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Numerazione DDT '+garden.slice(0,8)}))
await ok(admin.from('farm_parcels').insert({id:plot,garden_id:garden,farm_id:owner,name:'Campo DDT',area_ha:1,source:'manual'}))

const harvest=randomUUID()
const product='Orzo per collaudo DDT'
await ok(db.from('notebook_operation_records').insert({id:harvest,garden_id:garden,occurred_on:'2024-12-01',
  operation:'Raccolte',parcel_ids:[plot],notes:'Collaudo locale',details:{product,method:'Manuale',workers:1,quantity:12,unit:'kg'}}))
const rpc=args=>db.rpc('save_notebook_production_dispatch',args)
const args=(date,extra={})=>({p_id:randomUUID(),p_garden:garden,p_input:{date,destination:'Locale',
  qualification:'Test',lines:[{harvestId:'op:'+harvest,quantity:1}],...extra}})
async function history(){
  return {
    heads:await ok(db.from('notebook_production_dispatches').select('*').eq('garden_id',garden).order('id')),
    lines:await ok(db.from('notebook_production_dispatch_lines').select('*').eq('garden_id',garden).order('dispatch_id').order('source_key')),
  }
}
async function unchanged(prior) {
  const now=await history()
  const ids=new Set(prior.heads.map(row=>row.id))
  assert.deepEqual(now.heads.filter(row=>ids.has(row.id)),prior.heads)
  assert.deepEqual(now.lines.filter(row=>ids.has(row.dispatch_id)),prior.lines)
}
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  await ctx.addCookies([{name:'sb-access-token',value:auth.session.access_token,url:app.origin}])
  await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),auth.session)
  const page=await ctx.newPage()
  const open=(tab,detail='')=>page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab,detail}))
  const button=name=>page.getByRole('button',{name,exact:true})

  const preference=page.getByLabel('Numera automaticamente i DDT nelle partite di produzione')
  async function change(enabled) {
    await open('Impostazioni')
    await preference.waitFor()
    assert.equal(await preference.isChecked(),!enabled)
    await preference.setChecked(enabled)
    await button('Salva impostazioni').click()
    await page.getByText('Impostazioni salvate.').waitFor()
    await page.reload()
    await preference.waitFor()
    assert.equal(await preference.isChecked(),enabled)
  }
  async function issue(number,expected){
    await open('Rintracciabilità','partite')
    await button('Nuova partita di produzione').click()
    await page.getByLabel('Data',{exact:true}).fill('2025-01-03')
    const manual=page.locator('input[name="ddtNumber"]')
    if(number===null) {
      await page.getByText('Numero DDT proposto · '+expected+'/2025').waitFor()
      assert.equal(await manual.count(),0)
    } else {
      await manual.fill(String(number))
      assert.equal(await button('Ricalcola numero DDT').count(),0)
    }
    await page.getByRole('checkbox',{name:new RegExp(product)}).check()
    await page.getByLabel('Quantità',{exact:true}).fill('1')
    if(number!==null){
      await manual.fill('1')
      await button('Salva partita').click()
      await page.getByRole('alert').filter({hasText:'Numero DDT già emesso'}).waitFor()
      assert.equal(await page.getByLabel('Quantità',{exact:true}).inputValue(),'1')
      await manual.fill(String(number))
    }
    const sent=page.waitForResponse(r=>r.url().endsWith('/rpc/save_notebook_production_dispatch'))
    await button('Salva partita').click()
    const result=await sent
    assert.equal(await result.json(),expected)
    await page.getByText('Partita registrata · DDT '+expected+'/2025').waitFor()
    return result.request().postDataJSON()
  }
  const first=await issue(null,1)
  const original=await history()
  await change(false)
  assert.deepEqual(await history(),original)
  assert.equal(await ok(rpc(first)),1)
  for(const extra of [{},{ddtNumber:0},{ddtNumber:1.5},{ddtNumber:2147483648},{ddtNumber:1}]) {
    const {error}=await rpc(args('2025-01-03',extra))
    assert.match(error?.message??'',/numero DDT intero positivo|Numero DDT già emesso/)
  }
  assert.deepEqual(await history(),original)
  const manual=await issue(17,17)
  const race=await Promise.all([rpc(args('2025-01-03',{ddtNumber:18})),rpc(args('2025-01-03',{ddtNumber:18}))])
  assert.equal(race.filter(r=>r.data===18&&!r.error).length,1)
  assert.equal(race.filter(r=>r.error?.message.includes('già emesso')).length,1)
  assert.equal(await ok(rpc(args('2024-12-31',{ddtNumber:17}))),17)
  await unchanged(original)
  const before=await history()
  await change(true)
  assert.equal(await ok(rpc(manual)),17)
  assert.match((await rpc(args('2025-01-03',{ddtNumber:99}))).error?.message??'',/automatica attiva/)
  assert.deepEqual(await history(),before)
  await issue(null,19)
  const automatic=await Promise.all([ok(rpc(args('2025-01-03'))),ok(rpc(args('2025-01-03')))])
  assert.deepEqual(automatic.sort((a,b)=>a-b),[20,21])
  await unchanged(before)
  const final=await history()
  assert.equal(final.heads.length,7)
  assert.equal(new Set(final.heads.map(h=>h.ddt_number+'/'+h.ddt_year)).size,7)
  assert.equal(final.lines.length,7)
  assert.equal(final.lines.reduce((sum,line)=>sum+Number(line.quantity),0),7)
  console.log('PASS automatico 1, manuali 17 e 18, ripresa 19–21, numero 17 riutilizzato solo in altro anno. Concorrenza, replay e storico integrale verificati su sette DDT e sette righe.')
} finally { await browser.close() }
