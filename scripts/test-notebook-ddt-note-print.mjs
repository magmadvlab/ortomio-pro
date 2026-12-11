import {execFileSync} from 'node:child_process'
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
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Nota DDT '+garden.slice(0,8)}))
const stem=String(Date.now()).slice(-10)
const sum=[...stem].reduce((total,digit,i)=>{
  const n=Number(digit)*(i%2===0?1:2)
  return total+(n>9?n-9:n)
},0)
const farm=randomUUID()
const firstNote='Consegnare al deposito di Forlì.'
const secondNote='Istruzione privata aggiornata.'
await ok(admin.from('farm_profiles').insert({id:farm,user_id:owner,cuaa:stem+(10-sum%10)%10,legal_name:'Azienda di prova',ddt_default_note:firstNote}))
await ok(admin.from('farm_parcels').insert({id:plot,garden_id:garden,farm_id:farm,name:'Campo DDT',area_ha:1,source:'manual'}))

const harvest=randomUUID()
const product='Orzo per collaudo DDT'
await ok(db.from('notebook_operation_records').insert({id:harvest,garden_id:garden,occurred_on:'2024-12-01',
  operation:'Raccolte',parcel_ids:[plot],notes:'Collaudo locale',details:{product,method:'Manuale',workers:1,quantity:12,unit:'kg'}}))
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


  const preference=page.getByLabel('Mostra la nota aziendale nella stampa dei nuovi DDT')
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
  async function issue(number,note,visible,override) {
    await open('Rintracciabilità','partite')
    await button('Nuova partita di produzione').click()
    await page.getByLabel('Data',{exact:true}).fill('2025-01-03')
    const share=page.getByLabel('Indica la nota come condivisibile')
    assert.equal(await share.isChecked(),visible)
    assert.equal(await page.getByLabel('Descrizione / note').inputValue(),note)
    if(override!==undefined)await share.setChecked(override)
    await page.getByRole('checkbox',{name:new RegExp(product)}).check()
    await page.getByLabel('Quantità',{exact:true}).fill('1')
    await button('Salva partita').click()
    await page.getByText('Partita registrata · DDT '+number+'/2025').waitFor()
  }
  async function printed(number){
    await open('Rintracciabilità','partite')
    await button('Produzioni in uscita').click()
    const summary=page.locator('summary').filter({hasText:'DDT '+number+'/2025'})
    await summary.click()
    // Intercept the native dialog; Chromium renders the same print stylesheet to PDF.
    await page.evaluate(()=>{window.print=()=>{document.body.dataset.printRequested='yes'}})
    await summary.locator('..').getByRole('button',{name:'Stampa DDT'}).click()
    await page.waitForFunction(()=>document.body.dataset.printRequested==='yes')
    const pdf=execFileSync('pdftotext',['-layout','-','-'],{input:await page.pdf({format:'A4'}),encoding:'utf8'}).trim()
    assert.ok(pdf.includes('Documento di trasporto '+number+'/2025'),pdf)
    assert.ok(pdf.includes(product)&&pdf.includes('1 kg'),pdf)
    assert.doesNotMatch(pdf,/Quaderno di campagna|Filtra tabella/)
    return pdf
  }
  await issue(1,firstNote,false)
  const hidden=await printed(1)
  assert.ok(!hidden.includes(firstNote))
  await change(true)
  await issue(2,firstNote,true)
  const shown=await printed(2)
  assert.equal(shown.split(firstNote).length-1,1,shown)
  const issued=await history()
  await change(false)
  await page.getByLabel('Nota DDT · Azienda di prova').fill(secondNote)
  await button('Salva nota aziendale').click()
  await page.getByText('Nota aziendale salvata.').waitFor()
  assert.deepEqual(await history(),issued)
  await issue(3,secondNote,false)
  assert.ok(!(await printed(3)).includes(secondNote))
  await issue(4,secondNote,false,true)
  assert.ok((await printed(4)).includes(secondNote))
  assert.equal(await printed(1),hidden)
  assert.equal(await printed(2),shown)
  await unchanged(issued)
  console.log('PASS quattro DDT, nota esclusa/inclusa nel PDF, eccezione sul singolo documento, confronti integrali di testate, righe e testo delle ristampe dopo modifica di preferenza e nota aziendale.')
} finally { await browser.close() }
