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
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Prova somma superfici '+garden.slice(0,8)}))

const south=randomUUID()
await ok(admin.from('farm_parcels').insert([[plot,'Nord',2],[south,'Sud',0.5]].map(([id,name,area_ha])=>({
  id,name,area_ha,garden_id:garden,farm_id:owner,source:'manual'
}))))
const cycles=['Nord A','Nord B','Sud A'].map((name,i)=>({id:randomUUID(),garden_id:garden,
  parcel_id:i===2?south:plot,campaign:2025,cultivated_ha:i===2?0.5:1,
  fields:{name,crop:'Orzo',start:'2025-01-01',end:'2025-12-31'}}))
await ok(admin.from('notebook_production_cycles').insert(cycles))
await ok(db.rpc('save_notebook_cadastre',{p_garden:garden,p_row:{id:randomUUID(),municipality:'Matera',
  sheet:'9',number:'13',area:2,allocations:cycles.slice(0,2).map(c=>({cycleId:c.id,area:1}))}}))
const passes=[
  [plot,'2025-04-04',20000,'Passaggio Nord uno'],[plot,'2025-04-05',20000,'Passaggio Nord due'],
  [south,'2025-04-05',5000,'Passaggio Sud'],[plot,'2025-05-01',4000,'Parziale uno'],
  [plot,'2025-05-02',4000,'Parziale due']]
await ok(db.from('notebook_operation_records').insert(passes.map(([parcel,date,area,note])=>({
  garden_id:garden,occurred_on:date,operation:'Lavorazioni',parcel_ids:[parcel],notes:note,
  details:{method:'Erpicatura',effectiveAreaSqm:area}
}))))
await ok(db.from('treatment_register').insert({garden_id:garden,user_id:owner,treatment_date:'2025-06-01',crop_name:'Orzo',
  product_name:'Trattamento selezionato',parcel_id:plot,production_unit_ids:[plot],dosage:2,dosage_unit:'kg_per_ha',area_treated:3000}))
const snapshot=()=>ok(db.from('notebook_operation_records').select('*').eq('garden_id',garden).order('id'))
const original=await snapshot()
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  await ctx.addCookies([{name:'sb-access-token',value:auth.session.access_token,url:app.origin}])
  await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),auth.session)
  const page=await ctx.newPage()

  const open=(tab,detail='')=>page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab,detail}))
  const toggle=page.getByLabel(/Includi il riepilogo delle superfici/)
  const pdf=async url=>{
    const response=await ctx.request.get(new URL(url,app).href)
    assert.equal(response.status(),200)
    return execFileSync('pdftotext',['-layout','-','-'],{input:await response.body(),encoding:'utf8'}).replace(/\s+/g,' ')
  }
  function totals(text,enabled,worked,count,unique){
    assert.equal(text.includes('Superfici degli interventi'),enabled,text)
    if(enabled){
      assert.ok(text.includes(worked+' ha · '+count+' interventi con superficie registrata'),text)
      assert.ok(text.includes('Terreno interessato dagli interventi '+unique),text)
    }
  }
  await open('Impostazioni')
  await toggle.waitFor()
  assert.equal(await toggle.isChecked(),true)
  const sraHeading='SRA01 - ACA 1 - produzione integrata'
  const defaultHeading='SQNPI · Prospetto delle registrazioni aziendali'
  const headingToggle=page.getByLabel('Usa l’intestazione «'+sraHeading+'» nella stampa SQNPI')
  const period=new URLSearchParams({dataset:'campaign_notebook',garden_id:garden,from:'2025-04-01',to:'2025-04-30'})
  // Each generated PDF includes its own export timestamp in the page header.
  const normalizeTimestamp=text=>text.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/g,'<data esportazione>')
  let originalBody,standardPdf
  assert.equal(await headingToggle.isChecked(),false)
  for(const enabled of [false,true,false]){
    if(enabled!==await headingToggle.isChecked()){
      await headingToggle.setChecked(enabled)
      await page.getByRole('button',{name:'Salva impostazioni'}).click()
      await page.getByText('Impostazioni salvate.').waitFor()
      await page.reload()
      await headingToggle.waitFor()
      assert.equal(await headingToggle.isChecked(),enabled)
    }
    const report=normalizeTimestamp(await pdf('/api/export/pdf?'+period+'&profile=sqnpi'))
    const expected=enabled?sraHeading:defaultHeading
    const pages=report.match(/Pag\. \d+/g)
    assert.ok(pages?.length)
    assert.equal(report.split(expected).length-1,pages.length)
    assert.equal(report.includes(enabled?defaultHeading:sraHeading),false)
    const body=report.replaceAll(expected,'<titolo>')
    originalBody??=body
    assert.equal(body,originalBody)
    totals(body,true,'4,5',3,'2,5 ha')
    for(const pass of passes.slice(0,3))assert.ok(body.includes(pass[3]))
    assert.deepEqual(await snapshot(),original)
    const standard=normalizeTimestamp(await pdf('/api/export/pdf?'+period))
    standardPdf??=standard
    assert.equal(standard,standardPdf)
    assert.equal(standard.includes(sraHeading),false)
  }
  console.log('PASS intestazione SQNPI disattiva/attiva/disattiva su ogni pagina, corpo e totali identici, PDF standard e interventi invariati.')
  for(const enabled of [true,false,true]){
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
    const params=new URLSearchParams({dataset:'campaign_notebook',garden_id:garden,from:'2025-04-01',to:'2025-04-30'})
    for(const profile of ['','tracciatura-operazioni','basilicata-sra01','sqnpi','catasto-rotazioni']){
      if(profile)params.set('profile',profile)
      const text=await pdf('/api/export/pdf?'+params)
      if(profile==='catasto-rotazioni'){
        assert.equal(text.includes('Riepilogo delle superfici catastali'),enabled)
        if(enabled)assert.ok(text.includes('Superficie delle particelle registrate 2 ha'),text)
      } else {
        totals(text,enabled,'4,5',3,'2,5 ha')
        assert.ok(text.includes('Passaggio Sud')&&!text.includes('Parziale uno'),text)
      }
    }
    const phyto=await pdf('/api/export/pdf?'+new URLSearchParams({dataset:'phyto_register_eu',garden_id:garden,from:'2025-06-01',to:'2025-06-01'}))
    totals(phyto,enabled,'0,3',1,'0,3 ha')
    assert.ok(phyto.includes('Trattamento selezionato'),phyto)
    await open('Elaborazioni','regione')
    const form=page.locator('section').filter({has:page.getByRole('heading',{name:'Esportazioni Regione',exact:true})}).last()
    const from=form.getByLabel('Dal',{exact:true}), to=form.getByLabel('Al',{exact:true})
    await from.fill('2025-04-01')
    await to.fill('2025-04-30')
    for(const c of cycles)await form.getByLabel(new RegExp(c.fields.name)).check()
    const link=form.getByRole('link',{name:'Genera prospetto PDF'})
    const search=form.getByRole('searchbox')
    for(const region of ['piemonte-sra24','lombardia']){
      await form.getByRole('combobox',{name:/^Regione/}).selectOption(region)
      await search.fill('')
      totals(await pdf(await link.getAttribute('href')),enabled,'4,5',3,'2,5 ha')
      await search.fill('Nord')
      const filtered=await pdf(await link.getAttribute('href'))
      totals(filtered,enabled,'4',2,'2 ha')
      assert.ok(!filtered.includes('Passaggio Sud')&&filtered.includes('Passaggio Nord due'),filtered)
    }
    await to.fill('2025-05-02')
    await from.fill('2025-05-01')
    const partial=await pdf(await link.getAttribute('href'))
    totals(partial,enabled,'0,8',2,'Non determinabile')
    assert.ok(!partial.includes('Passaggio Nord uno')&&partial.includes('Parziale due'),partial)
    await search.fill('inesistente')
    assert.equal(await link.count(),0)
    assert.deepEqual(await snapshot(),original)
  }
  console.log('PASS preferenza accesa/spenta/riaccesa, intervalli e ricerca, due cicli sovrapposti, due appezzamenti, sovrapposizione incerta e totale catastale.')
  const areaToggle=page.getByLabel('Indica manualmente la superficie degli interventi')
  const history=()=>Promise.all([
    ok(db.from('notebook_operation_records').select('*').eq('garden_id',garden).lt('occurred_on','2025-07-01').order('id')),
    ok(db.from('treatment_register').select('*').eq('garden_id',garden).order('id')),
  ])
  const previous=await history()
  const april='/api/export/pdf?'+period
  const may='/api/export/pdf?'+new URLSearchParams({dataset:'campaign_notebook',garden_id:garden,from:'2025-05-01',to:'2025-05-02'})
  const phyto='/api/export/pdf?'+new URLSearchParams({dataset:'phyto_register_eu',garden_id:garden,from:'2025-06-01',to:'2025-06-01'})
  const reports=async()=>Promise.all([april,may,phyto].map(async url=>normalizeTimestamp(await pdf(url))))
  const baseline=await reports()
  totals(baseline[0],true,'4,5',3,'2,5 ha')
  totals(baseline[1],true,'0,8',2,'Non determinabile')
  totals(baseline[2],true,'0,3',1,'0,3 ha')
  for(const enabled of [false,true]){
    await open('Impostazioni')
    await areaToggle.waitFor()
    assert.equal(await areaToggle.isChecked(),!enabled)
    await areaToggle.setChecked(enabled)
    await page.getByRole('button',{name:'Salva impostazioni'}).click()
    await page.getByText('Impostazioni salvate.').waitFor()
    await page.reload()
    await areaToggle.waitFor()
    assert.equal(await areaToggle.isChecked(),enabled)
    await open('Concimazioni','nuova')
    await page.getByRole('checkbox',{name:/Nord/}).check()
    await page.getByRole('button',{name:'Procedi'}).click()
    await page.locator('input[name=date]').waitFor()
    const manual=page.locator('input[name=effectiveAreaSqm]')
    assert.equal(await manual.count(),Number(enabled))
    const whole=page.getByRole('checkbox',{name:/Intervento sull’intera superficie selezionata/})
    if(!enabled)assert.equal(await whole.isChecked(),false)
    await page.goto(app.origin+'/app/nutrition?'+new URLSearchParams({garden,tab:'treatments',action:'new-phyto'}))
    await page.getByRole('checkbox',{name:/Nord/}).check()
    await page.getByRole('button',{name:'Procedi'}).click()
    if(enabled)await page.locator('input[name=actualCoverage]').waitFor()
    else{await whole.waitFor();assert.equal(await page.locator('input[name=actualCoverage]').count(),0)}
    await open('Lavorazioni')
    await page.getByRole('button',{name:'Nuova operazione',exact:true}).click()
    await page.getByLabel('Data',{exact:true}).fill(enabled?'2025-07-02':'2025-07-01')
    await page.getByRole('checkbox',{name:'Nord',exact:true}).check()
    await page.getByLabel(/Ciclo colturale · Nord/).selectOption(cycles[0].id)
    assert.equal(await manual.count(),Number(enabled))
    if(enabled)await manual.fill('3500')
    else{
      assert.equal(await whole.isChecked(),false)
      await whole.check()
      await page.getByRole('checkbox',{name:'Sud',exact:true}).check()
      assert.equal(await whole.isChecked(),false)
      await page.getByRole('checkbox',{name:/intera superficie selezionata .*25.000 m²/i}).check()
    }
    await page.getByLabel('Tipologia di operazione').fill('Erpicatura')
    await page.getByRole('button',{name:'Salva',exact:true}).click()
    await page.locator('form').filter({has:page.locator('textarea[name=notes]')}).waitFor({state:'hidden'})
    const rows=await ok(db.from('notebook_operation_records').select('details').eq('garden_id',garden).eq('occurred_on',enabled?'2025-07-02':'2025-07-01'))
    assert.equal(rows.length,1)
    assert.equal(rows[0].details.effectiveAreaSqm,enabled?3500:25000)
    assert.deepEqual(await history(),previous)
    assert.deepEqual(await reports(),baseline)
  }
  console.log('PASS superficie manuale spenta e riaccesa, tre moduli, selezione intera confermata 25.000 m² e inserimento manuale 3.500 m². Identici i registri storici e i PDF di aprile, maggio e giugno.')
}finally{await browser.close()}
