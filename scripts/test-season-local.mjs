import {randomUUID} from 'node:crypto'
import {chromium} from 'playwright-core'
import {createClient} from '@supabase/supabase-js'
import assert from 'node:assert/strict'
import {join} from 'node:path'

const url=process.env.NEXT_PUBLIC_SUPABASE_URL,app='http://127.0.0.1:54830'
assert.equal(url,'http://127.0.0.1:54541')
const admin=createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY)
const ok=async query=>{const {data,error}=await query;assert.equal(error,null);return data}
const login=async n=>{
  const db=createClient(url,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  const {session,user}=await ok(db.auth.signInWithPassword({email:'qdc'+n+'@example.invalid',password:'isolated-test-only-2027!'}))
  return {session,user,db}
}
const {session,user,db}=await login(1), other=await login(2)
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
const ctx=await browser.newContext({serviceWorkers:'block'})
await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
await ctx.addCookies([{name:'sb-access-token',value:session.access_token,url:app}])
await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),session)
const page=await ctx.newPage()
page.on('pageerror',err=>console.log(err.message.slice(0,170)))
page.setDefaultTimeout(10000)
const button=name=>page.getByRole('button',{name,exact:true})
const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(new Date())
const prior=String(Number(day.slice(0,4))-1)+day.slice(4)
const failures=[]
page.on('response',r=>{if(r.status()>=400)failures.push(new URL(r.url()).pathname+' '+r.status())})
try{
for(const [i,type] of ['OpenField','Orchard','OliveGrove','Vineyard'].entries()){
  const garden=randomUUID(),row=randomUUID(),water=randomUUID()
  await ok(admin.from('gardens').insert({id:garden,user_id:user.id,name:'Memoria '+type,garden_type:type}))
  await ok(admin.from('field_rows').insert({id:row,garden_id:garden,name:'Fila memoria',row_number:1,length_meters:10,row_width_meters:1}))
  await ok(admin.from('watering_logs').insert([day,prior].map((date,n)=>({
    garden_id:garden,id:n?randomUUID():water,field_row_id:row,method:'Manual',date,
    watered_at:date+'T07:00:00Z',completed:true,duration_minutes:30,liters_applied:n?8:16
  }))))
  await ok(admin.from('fertilizer_application_logs').insert({garden_id:garden,user_id:user.id,field_row_id:row,
    application_date:day,fertilizer_name:'N',dosage:10,dosage_unit:'kg',nitrogen_n:5}))
  await ok(admin.from('treatment_register').insert({garden_id:garden,user_id:user.id,field_row_id:row,
    crop_name:'Prova',treatment_date:day,product_name:'Prova T'}))
  const photo=randomUUID()
  if(!i){
    const plant=randomUUID()
    await ok(admin.from('garden_plants').insert({id:plant,garden_id:garden,plant_code:'P1',plant_name:'Pomodoro',position_in_row:1,field_row_id:row}))
    const [share]=await ok(db.rpc('save_plant_shares',{p_garden:garden,p_table:'watering_logs',p_parent:water,
      p_rows:[{plantId:plant,quantity:16,unit:'L',operationDate:day}]}))
    await ok(admin.from('plant_photos').insert({id:photo,garden_id:garden,plant_id:plant,captured_at:new Date().toISOString(),photo_type:'general',url:'local-fixture'}))
    assert.ok((await other.db.from('season_photo_links').insert({garden_id:garden,photo_id:photo,share_id:share})).error)
    assert.deepEqual(await ok(other.db.from('season_photo_choices').select('photo_id').eq('garden_id',garden)),[])
  }
  for(const width of [1240,390]){
    await page.setViewportSize({width,height:820})
    await page.goto(app+'/app/irrigation?garden='+garden)
    await page.getByLabel('Filare da irrigare').selectOption(row)
    await page.getByText('Confronta campagne e cicli colturali',{exact:true}).click()
    await button('Esporta confronto JSON').waitFor()
    const download=page.waitForEvent('download')
    await button('Esporta confronto JSON').click()
    const stream=await (await download).createReadStream()
    let content=''
    for await(const part of stream)content+=part.toString()
    const report=JSON.parse(content)
    assert.deepEqual(report.map(r=>r.values['Acqua (L)']),[16,8])
    assert.equal(report[0].values['Azoto (kg)'],0.5)
    assert.equal(report[0].values.Trattamenti,1)
    assert.equal(report[0].sources.length,3)
    await page.getByText('Fonti considerate (3)').click()
    await page.locator('summary').filter({hasText:'Irrigazione · 16 L'}).click()
    if(!i){
      await button('Verifica foto delle piante').click()
      await page.getByRole('combobox',{name:'Foto dell’episodio'}).selectOption({index:1})
      await button(width===1240?'Conferma collegamento foto':'Rimuovi solo il collegamento').click()
      await page.getByText(/Collegamento aggiornato/).first().waitFor()
      const linked=await ok(db.from('season_evidence').select('evidence_id').eq('evidence_id',photo))
      assert.equal(linked.length,width===1240?1:0)
      assert.equal((await ok(db.from('plant_photos').select('url').eq('id',photo)))[0].url,'local-fixture')
    }
    if(width===1240){
      await page.getByRole('textbox',{name:'Esito osservato o motivo'}).fill('Verificato in campo')
      if(i===0){
        const path='**/rest/v1/season_observations*'
        await page.route(path,r=>r.abort('internetdisconnected'))
        await button('Salva osservazione').click()
        await page.getByText(/Salvataggio non verificato|Verifica la connessione e riapri/).first().waitFor()
        await page.unroute(path)
        assert.equal((await ok(db.from('season_observations').select('id').eq('garden_id',garden))).length,0)
      }
      await button('Salva osservazione').click()
      await page.getByText('Osservazione salvata.').waitFor()
    }else{
      await page.getByText(/Verificato in campo/).first().waitFor()
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false)
  }
  assert.deepEqual(await ok(other.db.from('season_observations').select('*').eq('garden_id',garden)),[])
  assert.equal((await ok(db.from('season_observations').select('id').eq('garden_id',garden))).length,1)
  assert.ok((await other.db.from('season_observations').insert({garden_id:garden,source_table:'watering_logs',source_id:water,
    proposal:'X',decision:'accettata',outcome:'X'})).error)
  if(i===0){
    const plot=randomUUID()
    await ok(admin.from('farm_parcels').insert({id:plot,garden_id:garden,farm_id:user.id,name:'Est',area_ha:1,source:'manual'}))
    for(const year of [2024,2025]){
      await ok(admin.from('notebook_production_cycles').insert({garden_id:garden,parcel_id:plot,campaign:year,cultivated_ha:1,
        fields:{name:'Ciclo '+year,crop:'Pomodoro',variety:'A',start:year+'-01-01',end:year+'-12-31'}}))
      await ok(admin.from('notebook_operation_records').insert({garden_id:garden,occurred_on:year+'-04-04',operation:'Irrigazioni',
        parcel_ids:[plot],details:{method:'Goccia',localized:false,waterRate:year===2025?30:20,waterTotal:year===2025?30:20,bbchStage:61}}))
    }
    await page.goto(app+'/app/irrigation?garden='+garden)
    await ok(admin.from('notebook_operation_records').insert({garden_id:garden,occurred_on:day,operation:'Irrigazioni',
      parcel_ids:[plot],details:{method:'Goccia',localized:false,waterRate:1,waterTotal:1}}))
    await page.getByLabel('Filare da irrigare').selectOption(row)
    await page.getByText(/Irrigazione territoriale senza quota certa/).waitFor()
    assert.equal(await button('Avvia timer').count(),0)
    const inventoryId=randomUUID(),operationId=randomUUID()
    await ok(admin.from('fertilizer_inventory').insert({id:inventoryId,garden_id:garden,user_id:user.id,product_id:inventoryId,
      fertilizer_name:'Minerale prova',fertilizer_type:'mineral',quantity:200,quantity_unit:'kg',purchase_date:'2024-01-01',nitrogen_n:10}))
    await ok(db.rpc('activate_notebook_stock',{p_garden:garden,p_kind:'fertilizzanti'}))
    const payload={p_input:{gardenId:garden,operationId,date:'2025-03-01',productionUnitIds:[plot],operatorIds:[],equipmentIds:[],
      products:[{inventoryId,movementId:operationId,unit:'kg',quantity:100}],effectiveAreaSqm:10000}}
    const post=()=>ok(db.rpc('register_notebook_fertilization',payload))
    assert.deepEqual(await post(),await post())
    await page.goto(app+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab:'Elaborazioni',detail:'statistiche'}))
    await page.getByText('Confronta campagne e cicli colturali',{exact:true}).click()
    await page.getByLabel('Periodo principale').selectOption({label:'Ciclo 2025 · Pomodoro · 2025-01-01'})
    await page.getByLabel('Confronta con',{exact:false}).first().selectOption({label:'Ciclo 2024 · Pomodoro · 2024-01-01'})
    await page.getByLabel('Fase BBCH').first().selectOption('61')
    await page.getByText('Acqua su ciclo (mm) · differenza dal ciclo precedente 1',{exact:true}).waitFor()
    await page.getByLabel('Fase BBCH').first().selectOption('')
    await page.getByText('Simula la disponibilità per il ciclo successivo').click()
    await page.getByText('Apporti registrati · 10 kg di N').waitFor()
    const inputs=page.locator('details').filter({has:page.locator('summary',{hasText:'Simula la disponibilità'})})
    const budget=inputs.last()
    for(const [index,value] of ['Analisi A','2025-01-01','30','3','50','2','1','8'].entries())
      await budget.locator('input').nth(index).fill(value)
    await page.getByText(/Saldo stimato 5 kg · fabbisogno ancora da coprire 3 kg/).waitFor()
    assert.equal((await ok(db.from('fertilizer_application_logs').select('id').eq('garden_id',garden).eq('notebook_operation_id',operationId))).length,1)
    console.log('PASS saldo su N, registro invariato, doppio invio')
    console.log('PASS confronto di due cicli alla stessa fase, differenza 1 mm')
  }
  console.log('PASS',type,'desktop, mobile, JSON, osservazione, isolamento')
}
}catch(error){console.log(failures.slice(-5), (await page.locator('details').allInnerTexts()).join(' ').slice(0,250));throw error}
finally{await browser.close()}
