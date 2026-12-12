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
const garden=randomUUID(),row=randomUUID(),row2=randomUUID()
const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(new Date())
const ago=n=>new Date(Date.parse(day)-n*86400000).toISOString().slice(0,10)
await ok(admin.from('gardens').insert({id:garden,user_id:user.id,name:'Test turni '+garden.slice(0,6)}))
await ok(admin.from('field_rows').insert([row,row2].map((id,i)=>({
  id,garden_id:garden,name:'Filare '+(i+1),row_number:i+1,length_meters:i?20:10,row_width_meters:1,
  plant_count:20,plant_spacing:50,cultivar:'Pomodoro',planted_date:ago(30),
  irrigation_line:{lineType:'Dripline',pipeDiameterMm:16,emitterSpacingCm:50,emitterFlowRateLph:2}
}))))
await ok(admin.from('daily_weather_log').insert({user_id:user.id,garden_id:garden,log_date:ago(1),eto_mm:5,precipitation_mm:3}))
await ok(admin.from('garden_plants').insert(Array.from({length:20},(_,i)=>({
  id:randomUUID(),garden_id:garden,field_row_id:row,plant_name:'Pomodoro',plant_code:'P'+(i+1),position_in_row:i+1
}))))
await ok(admin.from('fertilizer_products').insert({garden_id:garden,name:'Prodotto prova N',fertilizer_type:'mineral',category:'granular',
  recommended_dosage:10,dosage_unit:'g_per_sqm',application_method:'side_dress',nitrogen_percentage:8,is_active:true}))
const reminders=()=>ok(db.from('row_irrigation_reminders').select('*').eq('garden_id',garden))
const logs=()=>ok(db.from('watering_logs').select('*').eq('garden_id',garden))
const confirm=(id,n,who=db)=>who.rpc('confirm_row_irrigation',{p_id:id,p_minutes:n})
const make=()=>db.from('row_irrigation_reminders').insert({garden_id:garden,field_row_id:row2,planned_minutes:30,
  flow_lph:80,target_liters:40,basis:'prova'}).select().single()
const test=await ok(make())
assert.ok((await make()).error)
assert.ok((await confirm(test.id,20,other.db)).error)
assert.deepEqual(await ok(other.db.from('row_irrigation_reminders').select('id').eq('id',test.id)),[])
assert.equal(await ok(confirm(test.id,0)),null)
assert.ok((await confirm(test.id,10)).error)
assert.equal((await logs()).length,0)
console.log('PASS accesso, doppio avvio bloccato, nessuna scrittura dopo risposta negativa')
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
const ctx=await browser.newContext({serviceWorkers:'block'})
await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
await ctx.addCookies([{name:'sb-access-token',value:session.access_token,url:app}])
await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),session)
const page=await ctx.newPage()
page.on('pageerror',err=>console.log(err.message.slice(0,170)))
page.setDefaultTimeout(10000)
const button=name=>page.getByRole('button',{name,exact:true})
try{
  await page.goto(app+'/app/irrigation?garden='+garden)
  await page.getByLabel('Filare da irrigare').selectOption(row)
  await page.getByText('Stima 20 L · irriga per circa 30 min').waitFor()
  await page.getByText('Media prevista 1 L per pianta.').waitFor()
  await button('Avvia timer').click()
  await page.getByText(/Promemoria irrigazione/).first().waitFor()
  const item=(await reminders()).find(r=>r.actual_minutes==null)
  assert.equal(item.planned_minutes,30)
  assert.equal((await logs()).length,0)
  await ok(admin.from('row_irrigation_reminders').update({started_at:new Date(Date.now()-31*60000).toISOString()}).eq('id',item.id))
  await page.reload()
  await page.getByText('Tempo scaduto. Hai irrigato questo filare?').waitFor()
  await page.getByLabel('Minuti effettivi').fill('24')
  await button('Sì, registra irrigazione').click()
  await page.getByText(/Quote stimate per 20 piante/).waitFor()
  await page.getByText(/Media stimata 0,8 L per pianta/).waitFor()
  const recorded=await logs()
  assert.equal(recorded.length,1)
  assert.equal(recorded[0].duration_minutes,24)
  assert.equal(recorded[0].liters_applied,16)
  assert.equal(recorded[0].field_row_id,row)
  assert.equal(await ok(confirm(item.id,24)),recorded[0].id)
  const shares=await ok(db.from('individual_plant_operations').select('quantity').eq('parent_operation_id',recorded[0].id))
  assert.equal(shares.length,20)
  assert.equal(shares.reduce((n,r)=>n+Math.round(r.quantity*1000),0),16000)
  await page.getByLabel('Filare da irrigare').selectOption(row)
  await page.getByText('Stima 4 L · irriga per circa 6 min').waitFor()
  console.log('PASS 20 L in 30 minuti, scadenza simulata, 24 min confermati, 16 L su 20 piante, residuo 4 L')
  await page.goto(app+'/app/nutrition?tab=treatments&garden='+garden)
  await page.getByText('Quale fertilizzante usare sui filari').click()
  for(const name of ['Filare 1','Filare 2'])await page.getByRole('checkbox',{name:new RegExp(name+' · Pomodoro')}).check()
  await page.getByText('Totale proposto 0,3 kg di Prodotto prova N').waitFor()
  await page.getByText(/In banda laterale lungo la fila/).last().waitFor()
  await button('Pianifica per Filare 1').click()
  await page.locator('select[aria-label="Prodotto"] option:checked').filter({hasText:'Prodotto prova N'}).waitFor({state:'attached'})
  assert.equal(await page.locator('input[aria-label="Dose"]').inputValue(),'10')
  assert.equal(await page.getByLabel('Metodo',{exact:true}).inputValue(),'side_dress')
  await page.getByText('Filare 1 · In banda laterale lungo la fila').waitFor()
  await page.getByText('Superficie interessata 10 m²').waitFor()
  assert.equal((await ok(db.from('nutrition_treatments').select('id').eq('garden_id',garden))).length,0)
  assert.equal((await ok(db.from('fertilizer_application_logs').select('id').eq('garden_id',garden))).length,0)
  console.log('PASS 2 filari, 30 m², prodotto azotato, 0,3 kg, piano senza registrazioni')
}catch(error){
  console.log(await page.locator('details').allInnerTexts())
  await page.screenshot({path:join(process.env.TMPDIR,'row-error.png')})
  throw error
}finally{await browser.close()}
