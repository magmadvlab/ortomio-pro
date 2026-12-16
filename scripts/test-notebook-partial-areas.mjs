import {unzipSync} from 'fflate'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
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
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Prova superfici parziali '+garden.slice(0,8)}))

const south=randomUUID()
await ok(admin.from('farm_parcels').insert([[plot,'Nord',2],[south,'Sud',0.5]].map(([id,name,area_ha])=>({
  id,name,area_ha,garden_id:garden,farm_id:owner,source:'manual'
}))))
const cycles=['Nord A','Nord B','Sud A'].map((name,i)=>({id:randomUUID(),garden_id:garden,
  parcel_id:i===2?south:plot,campaign:2025,cultivated_ha:i===2?0.5:1,
  fields:{name,crop:'Orzo',start:'2025-01-01',end:'2025-12-31'}}))
await ok(admin.from('notebook_production_cycles').insert(cycles))

const tid=randomUUID()
await ok(db.from('treatment_register').insert({id:tid,garden_id:garden,user_id:owner,treatment_date:'2025-04-04',crop_name:'Orzo',
  product_name:'Trattamento Sud',parcel_id:south,production_unit_ids:[south],dosage:2,dosage_unit:'kg_per_ha',area_treated:4000}))
const snapshot=async()=>await ok(db.rpc('notebook_snapshot',{p_garden:garden,p_owner:owner,p_phyto:false}))
const tr=(await snapshot()).treatment_register.find(t=>t.id===tid)
await ok(db.rpc('save_notebook_detail',{p_garden:garden,p_table:'treatment_register',p_id:tid,
  p_expected:tr.book_version??0,p_request:randomUUID(),p_reason:'Descrizione della porzione',p_detail:{fraction:'Filari centrali',bufferAreaSqm:'325'}}))
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  await ctx.addCookies([{name:'sb-access-token',value:auth.session.access_token,url:app.origin}])
  await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),auth.session)
  const page=await ctx.newPage()

  const open=(tab,detail='')=>page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab,detail}))

  await open('Lavorazioni')
  await page.getByRole('button',{name:'Nuova operazione',exact:true}).click()
  const form=page.locator('form').filter({has:page.locator('textarea[name=notes]')})
  await form.getByLabel('Data',{exact:true}).fill('2025-04-05')
  await form.getByRole('checkbox',{name:'Nord',exact:true}).check()
  const cycle=form.getByLabel(/Ciclo colturale · Nord/)
  await cycle.waitFor()
  assert.equal(await cycle.inputValue(),'')
  assert.equal(await cycle.evaluate(e=>e.validity.valueMissing),true)
  await cycle.selectOption(cycles[1].id)
  await form.getByLabel('Tipologia di operazione').fill('Erpicatura')
  await form.getByLabel('Superficie effettiva complessiva (m²)').fill('8000')
  await form.getByText('Dettaglio delle superfici parziali',{exact:true}).click()
  await form.getByLabel('Porzione interessata').fill('Settore argine')
  await form.getByLabel('Buffer zone esclusa (m²)').fill('125')
  await form.getByRole('button',{name:'Salva',exact:true}).click()
  await form.waitFor({state:'hidden'})
  const operations=()=>ok(db.from('notebook_operation_records').select('*').eq('garden_id',garden).order('id'))
  const recorded=await operations()
  assert.equal(recorded.length,1)
  assert.equal(recorded[0].recorded_context[0].cycleId,cycles[1].id)
  assert.deepEqual([recorded[0].details.effectiveAreaSqm,recorded[0].details.bufferAreaSqm,recorded[0].details.fraction],
    [8000,125,'Settore argine'])
  const invalid=await db.from('notebook_operation_records').insert({garden_id:garden,occurred_on:'2025-04-05',
    operation:'Lavorazioni',parcel_ids:[plot],details:{method:'Erpicatura',effectiveAreaSqm:20000,bufferAreaSqm:125}})
  assert.match(invalid.error?.message??'',/Verifica la superficie e gli appezzamenti selezionati/)
  const before=await snapshot()
  const text=bytes=>execFileSync('pdftotext',['-layout','-','-'],{input:bytes,encoding:'utf8'}).replace(/\s+/g,' ')
  const toggle=page.getByLabel(/Mostra in stampa il dettaglio delle superfici parziali/)
  await open('Impostazioni')
  await toggle.waitFor()
  assert.equal(await toggle.isChecked(),false)
  for(const enabled of [false,true,false]){
    await open('Impostazioni')
    await toggle.waitFor()
    if((await toggle.isChecked())!==enabled){
      await toggle.setChecked(enabled)
      await page.getByRole('button',{name:'Salva impostazioni'}).click()
      await page.getByText('Impostazioni salvate.').waitFor()
      await page.reload()
      await toggle.waitFor()
      assert.equal(await toggle.isChecked(),enabled)
    }
    for(const profile of ['standard','basilicata-sra01','basilicata-misura-10','tracciatura-operazioni','piemonte-sra24','lombardia','zip']){
      const params=new URLSearchParams({dataset:'campaign_notebook',garden_id:garden,from:'2025-04-01',to:'2025-04-30'})
      if(!['standard','zip'].includes(profile))params.set('profile',profile)
      if(['piemonte-sra24','lombardia'].includes(profile))cycles.forEach(c=>params.append('cycle',c.id))
      const response=await ctx.request.get(app.origin+(profile==='zip'?'/api/export/zip?garden_id='+garden:'/api/export/pdf?'+params))
      assert.equal(response.status(),200,profile)
      const bytes=await response.body()
      const pdf=text(profile==='zip'?unzipSync(bytes)['quaderno.pdf']:bytes)
      for(const token of ['Settore argine','Filari centrali','125 m²','325 m²'])assert.equal(pdf.includes(token),enabled,profile+' '+token+' '+pdf)
      assert.ok(pdf.includes('1,2 ha · 2 interventi con superficie registrata'),pdf)
      assert.ok(pdf.includes('Terreno interessato dagli interventi 1,2 ha'),pdf)
    }
    await open('Trattamenti','treatment_register:'+tid+':Trattamento')
    await page.getByText('Schede di prescrizione e preparazione',{exact:true}).click()
    const download=page.waitForEvent('download')
    await page.getByRole('button',{name:'Scarica le due schede in PDF'}).click()
    const sheet=execFileSync('pdftotext',['-layout',await (await download).path(),'-'],{encoding:'utf8'}).replace(/\s+/g,' ')
    for(const value of ['Filari centrali','325 m²'])assert.equal(sheet.includes(value),enabled,sheet)
    assert.ok(sheet.includes('Trattamento Sud') && sheet.includes('2 kg/ha'),sheet)
    assert.deepEqual(await operations(),recorded)
    assert.deepEqual((await snapshot()).treatment_register,before.treatment_register)
  }
  console.log('PASS acquisizione da modulo e integrazione storica; dettaglio spento/acceso/spento su 21 prospetti e 3 PDF delle schede, 1,2 ha lavorati e 1,2 ha di terreno in ogni stampa.')
}finally{await browser.close()}
