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
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Prova PAC '+garden.slice(0,8)}))
await ok(admin.from('farm_parcels').insert({id:plot,garden_id:garden,farm_id:owner,name:'Campo PAC',area_ha:0.5,source:'manual'}))
const other=randomUUID()
await ok(admin.from('farm_parcels').insert({id:other,garden_id:garden,farm_id:owner,name:'Altro campo',area_ha:1,source:'manual'}))
await ok(db.from('notebook_settings').upsert({garden_id:garden,campaign_start:'11-01'}))

const cycle=randomUUID()
for(const date of ['2024-10-15','2024-11-30','2024-12-01','2025-01-03']){
  await ok(db.from('notebook_operation_records').insert({id:randomUUID(),garden_id:garden,occurred_on:date,operation:'Semine',parcel_ids:[plot],details:{seed:'Orzo',seedLot:'ORZ',amount:2,amountUnit:'kg'},notes:'Prova'}))
}
await ok(admin.from('notebook_production_cycles').insert({id:cycle,garden_id:garden,parcel_id:plot,campaign:2025,cultivated_ha:0.5,
  fields:{name:'Ciclo PAC',crop:'Orzo',start:'2024-12-01',end:'2025-07-01',region:'Piemonte'},flags:['SRA19 / ACA19 – Azione 1']}))
const documentId=randomUUID()
await ok(admin.from('notebook_documents').insert({id:documentId,garden_id:garden,created_by:owner,campaign:2025,title:'Relazione PAC SRA19 Azione 1',
  category:'Altra prova',path:garden+'/'+documentId,sha256:'a'.repeat(64)}))
await ok(db.from('notebook_document_links').insert({document_id:documentId,garden_id:garden,target_table:'farm_parcels',target_id:plot,label:'Campo PAC'}))
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  await ctx.addCookies([{name:'sb-access-token',value:auth.session.access_token,url:app.origin}])
  await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),auth.session)
  const page=await ctx.newPage()

  const open=(tab='Controlli',detail='')=>page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab,detail,parcel:plot}))
  await open()
  const control=page.getByRole('region',{name:'Controlli PAC'})
  await control.getByText('Dichiarazione ecoschemi mancante',{exact:true}).waitFor()
  await control.getByText('Dati documentali disponibili per la verifica',{exact:true}).waitFor()
  await control.getByText('Operazioni sul campo nel periodo del ciclo (2)',{exact:true}).waitFor()
  await open('Piano di coltivazione','unita')
  await page.getByRole('button',{name:'Ciclo PAC',exact:true}).click()
  await page.getByLabel('Nessun ecoschema dichiarato',{exact:true}).check()
  await page.getByLabel('ECO 5',{exact:true}).check()
  assert.equal(await page.getByLabel('Nessun ecoschema dichiarato',{exact:true}).isChecked(),false)
  await page.getByRole('button',{name:'Salva unità produttiva',exact:true}).click()
  await page.getByRole('button',{name:'Ciclo PAC',exact:true}).waitFor()
  await open()
  await control.getByText('ECO 5',{exact:true}).waitFor()
  await control.getByText('Periodo di fioritura da documentare',{exact:true}).waitFor()
  await control.getByText('Documento riferito all’impegno e collegato all’appezzamento mancante',{exact:true}).waitFor()
  await control.getByText('Documento · Relazione PAC SRA19 Azione 1',{exact:true}).waitFor()
  const sraLabel='SRA19 / ACA19 – Azione 1'
  const ecoLabel='ECO 5'
  const measure=label=>control.getByText(label,{exact:true}).locator('..')
  const baseline=await control.textContent()
  const sraText=await measure(sraLabel).innerText()
  const ecoText=await measure(ecoLabel).innerText()
  const snapshot=()=>Promise.all(['notebook_production_cycles','notebook_documents','notebook_operation_records'].map(
    table=>ok(db.from(table).select('*').eq('garden_id',garden).order('id'))))
  const original=await snapshot()
  for(const [sra,eco] of [[false,true],[true,true],[true,false],[false,false],[false,true],[true,true]]){
    await open('Impostazioni')
    const sraSwitch=page.getByLabel('Attiva i controlli SRA',{exact:true})
    const ecoSwitch=page.getByLabel('Attiva i controlli ecoschemi',{exact:true})
    await sraSwitch.setChecked(sra)
    await ecoSwitch.setChecked(eco)
    await page.getByRole('button',{name:'Salva impostazioni'}).click()
    await page.getByText('Impostazioni salvate.').waitFor()
    await page.reload()
    await sraSwitch.waitFor()
    assert.equal(await sraSwitch.isChecked(),sra)
    assert.equal(await ecoSwitch.isChecked(),eco)
    await open()
    if(sra || eco){
      await control.getByText(sra?sraLabel:ecoLabel,{exact:true}).waitFor()
      if(sra)assert.equal(await measure(sraLabel).innerText(),sraText)
      else assert.equal(await control.getByText(sraLabel,{exact:true}).count(),0)
      if(eco)assert.equal(await measure(ecoLabel).innerText(),ecoText)
      else assert.equal(await control.getByText(ecoLabel,{exact:true}).count(),0)
      if(sra && eco)assert.equal(await control.textContent(),baseline)
    }else{
      await page.getByText('Controlli PAC disattivati per questo orto.').waitFor()
      assert.equal(await control.count(),0)
      await page.getByRole('region',{name:'Controllo nitrati'}).waitFor()
    }
    assert.deepEqual(await snapshot(),original)
  }
  console.log('PASS SRA ed ecoschemi: quattro combinazioni, preferenze dopo ricarica, risultati e segnalazioni ripristinati, cicli con adesioni, documenti e operazioni invariati.')
  await page.getByRole('combobox',{name:'Appezzamento'}).selectOption(other)
  await control.getByText('Ciclo produttivo mancante per la campagna selezionata.',{exact:true}).waitFor()
  assert.equal(await control.getByText('ECO 5',{exact:true}).count(),0)
  await page.getByRole('combobox',{name:'Appezzamento'}).selectOption(plot)
  await page.getByRole('combobox',{name:/^Campagna/}).selectOption('2024')
  await control.getByText('Ciclo produttivo mancante per la campagna selezionata.',{exact:true}).waitFor()
  console.log('PASS PAC nel browser locale: adesione salvata, SRA19 con prova, ECO 5 incompleto, filtri campo, ciclo e annata.')
}finally{await browser.close()}
