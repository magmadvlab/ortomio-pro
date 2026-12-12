import {execFileSync} from 'node:child_process'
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
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Prova residui '+garden.slice(0,8)}))

const samples=[['Sotto',0.09],['Limite',0.10],['Sopra',0.11]]
for(const kind of ['materiali','sementi','piantine','fertilizzanti'])
  await ok(db.rpc('activate_notebook_stock',{p_garden:garden,p_kind:kind}))
for(const [name,quantity] of samples) {
  const id=randomUUID()
  await ok(db.from('phyto_inventory').insert({id,garden_id:garden,user_id:owner,product_name:name,lot_code:'TEST-'+name,
    quantity:1,quantity_unit:'kg',purchase_date:'2025-03-01'}))
  await ok(db.rpc('withdraw_notebook_stock',{p_id:randomUUID(),p_garden:garden,p_lot:id,p_quantity:Number((1-quantity).toFixed(2)),
    p_date:'2025-03-02',p_reason:'reso',p_notes:'Prova locale'}))
}
const snapshot=async()=>Promise.all([
  ok(db.from('notebook_stock_movements').select('*').eq('garden_id',garden).order('id')),
  ok(db.from('phyto_inventory').select('*').eq('garden_id',garden).order('id')),
  ok(db.rpc('notebook_stock_as_of',{p_garden:garden,p_date:'2025-03-02'}).order('id'))
])
const original=await snapshot()
assert.equal(original[0].length,6)
for(const [name,quantity] of samples){
  assert.equal(original[1].find(row=>row.product_name===name).quantity,quantity)
  assert.equal(original[2].find(row=>row.product_name===name).balance,quantity)
}
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  await ctx.addCookies([{name:'sb-access-token',value:auth.session.access_token,url:app.origin}])
  await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),auth.session)
  const page=await ctx.newPage()


  const open=(tab,detail='')=>page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab,detail}))
  const empty=page.getByRole('checkbox',{name:'Includi giacenze a zero',exact:true})
  const lot=name=>page.getByRole('listitem').filter({has:page.getByText(name,{exact:true})})
  async function setThreshold(value) {
    await open('Impostazioni')
    await page.getByLabel('Azzera le giacenze residue fino a').fill(value)
    await page.getByRole('button',{name:'Salva impostazioni'}).click()
    await page.getByText('Impostazioni salvate.').waitFor()
  }
  await setThreshold('0.10')
  await open('Magazzino','agrofarmaci')
  await lot('Sopra').waitFor()
  assert.equal(await lot('Sotto').count(),0)
  assert.equal(await lot('Limite').count(),0)
  await empty.check()
  for(const [name,quantity] of samples){
    const expected=quantity<=0.1?0:quantity
    assert.ok((await lot(name).innerText()).includes('TEST-'+name+' · '+expected+' kg'))
    assert.deepEqual(await snapshot(),original)
  }
  await open('Magazzino','stampa')
  await empty.check()
  const pdf=execFileSync('pdftotext',['-layout','-','-'],{input:await page.pdf(),encoding:'utf8'}).replace(/\s+/g,' ')
  for(const [name,quantity] of samples)assert.ok(pdf.includes('TEST-'+name+' '+(quantity<=0.1?'0':'0,11')+' kg'),pdf)
  await setThreshold('0')
  await open('Magazzino','agrofarmaci')
  for(const [name,quantity] of samples)assert.ok((await lot(name).innerText()).includes('TEST-'+name+' · '+quantity+' kg'))
  assert.deepEqual(await snapshot(),original)
  console.log('PASS soglia 0,10 kg, lotti 0,09 / 0,10 / 0,11, filtro e PDF, ripristino soglia zero; sei movimenti, inventario e saldi storici identici.')
} finally { await browser.close() }
