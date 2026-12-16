// Only the disposable notebook_browser fixture and a local production build.
// All figures, events and crop combinations are software tests, not instructions for use.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {randomUUID as uid} from 'node:crypto'
import {writeFileSync,mkdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createClient} from '@supabase/supabase-js'
import {chromium} from 'playwright-core'

const env=process.env, folder=env.AUDIT_DIR
const host=new URL(env.NOTEBOOK_TEST_ORIGIN),api=new URL(env.NEXT_PUBLIC_SUPABASE_URL)
for(const url of [host,api])assert.equal(url.hostname,'127.0.0.1')
assert.ok(folder)
mkdirSync(folder,{recursive:true})
const client=key=>createClient(api.origin,key,{auth:{persistSession:false,autoRefreshToken:false}})
const admin=client(env.SUPABASE_SERVICE_ROLE_KEY)
const ok=async query=>{const {data,error}=await query;if(error)throw new Error(error.code+' '+error.message);return data}
async function account(n){
 const db=client(env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
 const {user,session}=await ok(db.auth.signInWithPassword({email:'qdc'+n+'@example.invalid',password:env.NOTEBOOK_TEST_PASSWORD}))
 assert.equal(user.id,'00000000-0000-4000-8000-00000000000'+n)
 return {db,session,id:user.id}
}
const {db,session,id:owner}=await account(1)
const add=(table,data)=>ok(admin.from(table).insert(data))
const browser=await chromium.launch({channel:'chrome'})
const log={}
const codes=['R3','R4','R2','R1']
try{
 const ctx=await browser.newContext({viewport:{width:1360,height:850},serviceWorkers:'block'})
 await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
 await ctx.addCookies([{name:'sb-access-token',value:session.access_token,url:host.origin}])
 await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),session)
 const page=await ctx.newPage()
 page.setDefaultTimeout(11000)
 for(const risk of codes){
  const reg=JSON.parse(readFileSync(join(folder,'REG.json'),'utf8'))
  const garden=risk==='R3'?reg.gardenId:uid(),p=uid()
  if(risk!=='R3'){
    const farm=await ok(db.from('farm_profiles').select('id').eq('id',owner).single())
    await add('gardens',{id:garden,user_id:owner,name:'Test isolato '+risk})
    await add('notebook_settings',{garden_id:garden,nitrate_control_enabled:true,stock_management_enabled:true})
    await add('farm_parcels',{id:p,garden_id:garden,name:'Campo prova',farm_id:farm.id,area_ha:1,source:'manual'})
    await add('notebook_production_cycles',{id:uid(),garden_id:garden,parcel_id:p,campaign:2026,cultivated_ha:1,fields:{name:'Melo 2026',crop:'Melo',variety:'A',start:'2026-01-01',end:'2026-12-31'}})
  }
  async function detail(table,id,values){
   const {seq}=await ok(admin.from('notebook_history').select('seq').eq('source_id',id).order('seq',{ascending:false}).limit(1).single())
   await ok(db.rpc('save_notebook_detail',{p_garden:garden,p_table:table,p_id:id,p_expected:seq,p_request:uid(),p_reason:'Test sintetico',p_detail:values}))
  }
  const movements=[]
  const controls=host.origin+'/app/quaderno?'+new URLSearchParams({garden,year:2026,tab:'Controlli'})
  async function saveReview(name){
    await page.getByText('Dati integrativi e storico',{exact:true}).click()
    await page.getByLabel('Motivo della modifica').fill('Revisione di prova')
    await name()
    const response=page.waitForResponse(r=>r.url().endsWith('/rpc/save_notebook_detail') && r.request().method()==='POST')
    await page.getByRole('button',{name:'Salva integrazioni'}).click()
    const res=await response
    assert.ok(res.ok(),await res.text())
    await page.goto(controls)
    await page.getByText('Intervalli di carenza da verificare',{exact:true}).waitFor()
  }
  async function verifyExport(phase,pattern){
    const params=new URLSearchParams({dataset:'campaign_notebook',garden_id:garden,from:'2026-01-01',to:'2026-12-31',schema:'v2'})
    for(const fmt of ['json','csv','pdf']){
      const response=await fetch(host.origin+'/api/export/'+fmt+'?'+params,{headers:{Authorization:'Bearer '+session.access_token},redirect:'error'})
      assert.equal(response.status,200)
      const bytes=Buffer.from(await response.arrayBuffer())
      const file=join(folder,'R4-'+phase+'.'+fmt)
      writeFileSync(file,bytes)
      const content=fmt==='pdf'?execFileSync('pdftotext',[file,'-'],{encoding:'utf8'}):bytes.toString()
      assert.match(content.replace(/\s+/g,' '),pattern)
      if(phase==='confirmed')assert.doesNotMatch(content,/confronto sospeso/i)
    }
  }
  if(risk==='R4'){
   await ok(db.rpc('activate_notebook_stock',{p_garden:garden,p_kind:'fertilizzanti'}))
   for(const kind of ['liquame','liquame bovino']){
    const lot=uid(),op=uid()
    movements.push(op)
    await add('fertilizer_inventory',{id:lot,user_id:owner,garden_id:garden,fertilizer_name:'Prova '+kind,quantity:200,quantity_unit:'kg',fertilizer_type:'organic',purchase_date:'2026-01-02'})
    const input={operationId:op,gardenId:garden,date:kind==='liquame'?'2026-04-04':'2026-05-04',productionUnitIds:[p],operatorIds:[],equipmentIds:[],effectiveAreaSqm:10000,applicationMethod:'manual',products:[{inventoryId:lot,movementId:op,quantity:100,unit:'kg'}]}
    await ok(db.rpc('register_notebook_fertilization',{p_input:input}))
    await detail('fertilizer_application_logs',op,{fertilizerKind:kind,nitrogen:'2'})
   }
  }
  if(risk==='R2'||risk==='R1'){
   for(const part of risk==='R2'?['Nord','Sud']:['Intero']){
    const id=uid()
    await ok(db.from('treatment_register').insert({id,garden_id:garden,user_id:owner,treatment_date:'2026-04-04',application_time:'10:00',operator_name:'Operatore test',area_treated:part==='Intero'?10000:5000,product_name:'Prova',crop_name:'Melo',dosage:1,dosage_unit:'kg_per_ha',target_pest:'Test',registration_number:'000017',pre_harvest_interval_days:7,production_unit_ids:[p],parcel_id:p}))
    await detail('treatment_register',id,{workCode:'X',cropHa:'1',fraction:part})
   }
   if(risk==='R1')await ok(db.from('harvest_logs').insert({garden_id:garden,plant_name:'Melo',quantity:1,unit:'kg',harvest_date:'2026-04-05'}))
  }
  await page.goto(controls)
  const heading=page.getByText('Intervalli di carenza da verificare',{exact:true})
  await heading.waitFor({state:'attached'})
  if(risk==='R3'||risk==='R2'){
   await page.getByText('Confronto con etichette e piani aziendali',{exact:true}).click()
   const rule={fonte:'Test sintetico',numero:risk==='R3'?'012768':'000017',dal:'2019-01-01',al:'2026-12-31',avversita:'Test',coltura:risk==='R3'?'Frumento':'Melo',unita:risk==='R3'?'L':'kg',minHa:0,maxHa:2,maxAnnoHa:3,passaggiAnno:2,giorni:7,rameGrammiPerUnita:null,ammesso:true,bio:false,etichetta:'Test',sds:null}
   const model={orto:garden,storicoDal:'2019-01-01',piani:[],concimi:[],fitosanitari:[rule]}
   await page.getByLabel('Carica fonti verificate').setInputFiles({name:'prova.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(model))})
   const result=page.locator('li').filter({hasText:'Etichetta Test'}).first()
   await result.waitFor()
   log[risk]=(await result.innerText()).split('\n').filter(l=>/Passaggi|Intervallo|ripartibile|m²|precedente|Dose annua|Porzioni/.test(l))
   const text=log[risk].join(' ')
   if(risk==='R3'){
     assert.match(text,/Emilia-Romagna .*4[.]?000 m²/)
     assert.match(text,/Lombardia .*6[.]?000 m²/)
     assert.equal(text.match(/nell’anno 1/g)?.length,2)
     assert.equal(text.match(/Dose annua non determinabile/g)?.length,2)
   }else{
     assert.match(text,/nell’anno 1/)
     assert.match(text,/Nessun precedente/)
     assert.match(text,/Porzioni dello stesso passaggio/)
   }
  }else if(risk==='R4'){
   const section=page.getByRole('region',{name:'Controllo nitrati'})
   await section.getByText(/Interventi \(/).first().waitFor()
   log[risk]=(await section.innerText()).split('\n').filter(l=>/kg N|Interventi|sospeso|per ettaro/.test(l))
   assert.match(log.R4.join(' '),/parziale.*2 kg N.*Classificazione da confermare.*Interventi \(2\)/)
   assert.match(log.R4.join(' '),/per ettaro · n.d./)
   await verifyExport('partial',/Reflui · confronto sospeso/i)
   const source='fertilizer_application_logs'
   await assert.rejects(detail(source,movements[0],{['nClass_'+movements[1]]:'Refluo'}),/unknown_detail/)
   await assert.rejects(detail(source,movements[0],{['nClass_'+movements[0]]:'Refluo'}),/invalid_nitrate_review/)
   for(const id of movements){
     await page.goto(host.origin+'/app/quaderno?'+new URLSearchParams({garden,year:2026,tab:'Operazioni',detail:source+':'+id+':Concimazione'}))
     await saveReview(async()=>{
       await page.getByLabel(/Controllo reflui ·/).selectOption('Refluo')
       await page.getByLabel(/Origine del materiale/).fill('Bovina')
       await page.getByLabel(/Fonte della verifica/).fill('Documento prova')
       await page.getByLabel(/Data della verifica/).fill('2026-06-01')
     })
   }
   await section.getByText(/Interventi \(2\)/).waitFor()
   const confirmed=await section.innerText()
   assert.match(confirmed,/4 kg N\/ha/)
   assert.doesNotMatch(confirmed,/parziale|sospeso/)
   log.R4.push('Dopo conferma · 4 kg N/ha')
   await verifyExport('confirmed',/Documento prova/)
  }else{
   const harvest=await ok(db.from('harvest_logs').select('id').eq('garden_id',garden))
   assert.equal(harvest.length,1)
   const foreign=await ok(admin.from('farm_parcels').select('id').eq('garden_id',reg.gardenId).limit(1).single())
   await assert.rejects(detail('harvest_logs',harvest[0].id,{harvestParcel:foreign.id}),/unknown_detail/)
   const message=()=>heading.evaluate(h=>h.nextElementSibling?.nextElementSibling?.innerText)
   log.R1=[await message()]
   assert.match(log.R1[0],/Da confrontare/)
   const other=uid()
   await add('farm_parcels',{id:other,garden_id:garden,name:'Campo diverso',farm_id:owner,area_ha:1,source:'manual'})
   for(const field of [p,other]){
     await page.getByRole('link',{name:'Apri raccolta'}).click()
     await saveReview(()=>page.getByLabel('Campo della raccolta').selectOption(field))
     log.R1.push(await message())
     assert.match(log.R1.at(-1),field===p?/Possibile sovrapposizione/:/Nessuna sovrapposizione/)
   }
   // Reproduce incompatible historical references in the read snapshot only.
   const row=uid()
   await page.route('**/rpc/notebook_snapshot',async route=>{
     if(route.request().method()!=='POST')return route.continue()
     const response=await route.fetch()
     const json=await response.json()
     const h=json.harvest_logs.find(entry=>entry.id===harvest[0].id)
     Object.assign(h,{field_row_id:row,book_context:{origin:'recorded',parcel_id:other}})
     Object.assign(json.treatment_register[0],{field_row_id:row,parcel_id:p,production_unit_ids:[],production_unit_labels:[]})
     await route.fulfill({response,json})
   })
   await page.goto(controls)
   const warning=page.getByText(/la stessa fila risulta in campi diversi/)
   await warning.waitFor()
   for(const field of [p,other]){
     const filter=page.locator('[data-notebook-filters] label').filter({hasText:/^Appezzamento/}).locator('select')
     await filter.selectOption(field)
     await page.waitForURL(url=>url.searchParams.get('parcel')===field)
     assert.equal(await filter.inputValue(),field)
     await warning.waitFor()
     const panel=warning.locator('..')
     for(const name of ['Apri raccolta','Apri trattamento']){
       assert.ok(await panel.getByRole('link',{name}).getAttribute('href'))
     }
   }
   log.R1.push('Istantanea simulata · fila discordante visibile in entrambi i campi con i due collegamenti.')

  }
  assert.ok(log[risk]?.length && log[risk].every(Boolean))
  console.log(risk,log[risk])
  writeFileSync(join(folder,'controls.json'),JSON.stringify(log,null,2))
 }
}finally{await browser.close()}

assert.equal(Object.keys(log).length,codes.length)
assert.doesNotMatch(log.R2.join(' '),/Intervallo insufficiente|nell’anno 2/)
assert.doesNotMatch(log.R3.join(' '),/non ripartibile/)
