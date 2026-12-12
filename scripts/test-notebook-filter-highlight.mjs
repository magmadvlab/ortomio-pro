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
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Prova filtri '+garden.slice(0,8)}))


const products=['Campione A', 'Campione B', 'Altro prodotto']
await ok(db.from('phyto_inventory').insert(products.map((product_name,i)=>({
  id:randomUUID(),garden_id:garden,user_id:owner,product_name,
  lot_code:'LOT-'+i,quantity:i+1,quantity_unit:'kg',purchase_date:'2025-03-01',
}))))
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  await ctx.addCookies([{name:'sb-access-token',value:auth.session.access_token,url:app.origin}])
  await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),auth.session)
  const page=await ctx.newPage()


  const open=(tab,detail='')=>page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab,detail}))


  const preference=page.getByLabel('Evidenzia filtri di ricerca')
  const outline=field=>field.evaluate(el=>{
    const css=getComputedStyle(el)
    return [css.outlineColor,css.outlineStyle,css.outlineWidth].join(' ')
  })
  async function change(enabled) {
    await open('Impostazioni')
    await preference.waitFor()
    assert.equal(await preference.isChecked(),!enabled)
    const settingStyle=await outline(preference)
    const gardenFilter=page.locator('select').filter({has:page.locator('option[value="'+garden+'"]')}).first()
    await preference.setChecked(enabled)
    await page.getByRole('button',{name:'Salva impostazioni'}).click()
    await page.getByText('Impostazioni salvate.').waitFor()
    assert.equal((await outline(gardenFilter))==='rgb(15, 118, 110) solid 2px',enabled)
    assert.equal(await outline(preference),settingStyle)
    await page.reload()
    await preference.waitFor()
    assert.equal(await preference.isChecked(),enabled)
  }
  async function results(enabled) {
    await open('Magazzino','agrofarmaci')
    const field=page.getByRole('searchbox',{name:/Cerca prodotto/})
    await field.waitFor()
    const style=await outline(field)
    assert.equal(style==='rgb(15, 118, 110) solid 2px',enabled,style)
    const list=page.locator('ul.divide-y').filter({has:page.locator('strong')})
    const snapshots=[]
    for(const query of ['', 'campione', 'LOT-1', 'nessun riscontro']) {
      await field.fill(query)
      if(query==='nessun riscontro') await page.getByText('Nessun lotto corrisponde alla selezione.').waitFor()
      snapshots.push(await list.locator('li').allInnerTexts())
    }
    assert.deepEqual(snapshots.map(rows=>rows.length),[3,2,1,0])
    assert.match(snapshots[2][0],/Campione B.*LOT-1/)
    return snapshots
  }
  const initial=await results(true)
  await change(false)
  assert.deepEqual(await results(false),initial)
  await change(true)
  assert.deepEqual(await results(true),initial)
  console.log('PASS stile calcolato attivo, spento e riattivato; persistenza dopo ricarica; 3, 2, 1 e 0 righe, testo e ordine identici.')
} finally { await browser.close() }
