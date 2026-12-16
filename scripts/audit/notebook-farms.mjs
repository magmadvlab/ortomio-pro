// Only the disposable notebook_browser fixture and a local production build.
// All figures, events and crop combinations are software tests, not instructions for use.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {randomUUID as uid,randomInt,createHash} from 'node:crypto'
import {writeFileSync,mkdirSync} from 'node:fs'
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
const {db,session,id:owner}=await account(1),other=await account(4)
const add=(table,data)=>ok(admin.from(table).insert(data))
const sha=raw=>createHash('sha256').update(raw).digest('hex')
const registry=[],results=[]
function identifier(){
 const base=String(randomInt(9000000000,9999999999))
 const sum=[...base].reduce((tot,v,i)=>{const a=Number(v)*(i%2?2:1);return tot+a-(a>9?9:0)},0)
 return base+((10-sum%10)%10)
}
const farms=[
 ['ORT','Orticola','Pomodoro','LYPES',2,45],
 ['BIO','Biologica','Melo','MABSD',1,30],
 ['VIT','Viticola','Vite','VITVI',1,90],
 ['ZOO','Zootecnica','Mais','ZEAMX',1,120],
 ['REG','Due regioni','Frumento','TRZAX',1,80],
 ['COO','Cooperativa','Olivo','OLVEU',1,60],
]
const browser=await chromium.launch({channel:'chrome'})
try{
for(const [key,name,crop,eppo,n,kg] of farms){
 const garden=uid(),farm=uid(),p=uid(),q=uid(),lot=uid(),fert=uid(),op=uid(),code=identifier()
 const start=results.length
 const check=(test,expected,actual)=>{
   const same=JSON.stringify(expected)===JSON.stringify(actual)
   results.push({id:key+'-'+String(results.length-start+1).padStart(2,'0'),key,test,expected,actual,same})
   if(!same)console.log('FAIL',key,test,expected,actual)
 }
 const list=table=>ok(db.from(table).select('*').eq('garden_id',garden))
 const record=async(operation,occurred_on,details,parcel_ids=[p])=>{
   const id=uid()
   await ok(db.from('notebook_operation_records').insert({id,garden_id:garden,operation,occurred_on,parcel_ids,operator_ids:[],equipment_ids:[],details,notes:'TEST '+key}))
   return id
 }
 const ids=key==='REG'?[p,q]:[p]
 const label='Test '+name
 console.log(key,'preparazione')
 await add('farm_profiles',{id:farm,user_id:owner,cuaa:code,legal_name:label,organic_operator_code:key==='BIO'?'TEST-BIO':''})
 await add('gardens',{id:garden,user_id:owner,name:label})
 await add('farm_parcels',ids.map((id,i)=>({id,name:key==='REG'?(i?'Lombardia':'Emilia-Romagna'):'Campo '+key,garden_id:garden,farm_id:farm,area_ha:1,source:'manual'})))
 await add('notebook_production_cycles',ids.map(id=>({id:uid(),garden_id:garden,parcel_id:id,campaign:2026,cultivated_ha:1,fields:{name:crop+' 2026',crop,variety:'Prova '+key,start:'2026-01-01',end:'2026-12-31'}})))
 await add('notebook_settings',{garden_id:garden,stock_management_enabled:true,manual_area_enabled:true,bbch_enabled:true,print_partial_areas:key==='REG'})
 await add('phyto_inventory',{id:lot,user_id:owner,garden_id:garden,product_name:'Prova',registration_number:'012768',quantity:1,quantity_unit:'L',lot_code:'TEST-'+key,purchase_date:'2026-01-03'})
 await add('notebook_stock_activation',{garden_id:garden,kind:'agrofarmaci',confirmed_by:owner})
 await ok(db.rpc('activate_notebook_stock',{p_garden:garden,p_kind:'fertilizzanti'}))
 check('Carico iniziale con lotto e unità',[1,'L','TEST-'+key],(await list('phyto_inventory')).map(v=>[v.quantity,v.quantity_unit,v.lot_code])[0])
 await record('Lavorazioni','2026-02-01',{method:'Preparazione',effectiveAreaSqm:10000})
 if(['ORT','REG','ZOO'].includes(key))await record('Semine','2026-03-01',{seed:crop,seedLot:'SEME-'+key,amount:3,amountUnit:'kg',effectiveAreaSqm:10000})
 await add('fertilizer_inventory',{id:fert,user_id:owner,garden_id:garden,fertilizer_name:'Prova '+key,quantity:10,quantity_unit:'kg',fertilizer_type:'organic',purchase_date:'2026-01-02'})
 const input={operationId:op,gardenId:garden,date:'2026-04-04',productionUnitIds:ids,operatorIds:[],equipmentIds:[],effectiveAreaSqm:10000,applicationMethod:'manual',products:[{inventoryId:fert,movementId:op,quantity:1,unit:'kg',...(key==='ZOO'?{liquidSlurry:true}:{})}]}
 for(let k=0;k<2;k++)await ok(db.rpc('register_notebook_fertilization',{p_input:input}))
 check('Concimazione inviata due volte, saldo e righe',[9,1],[(await list('fertilizer_inventory'))[0].quantity,(await list('fertilizer_application_logs')).length])
 await record('Irrigazioni','2026-05-01',{method:'Goccia',waterRate:6,waterTotal:6,localized:false,effectiveAreaSqm:10000})
 const plan=uid(),date='2026-06-02'
 await ok(db.from('nutrition_treatments').insert({id:plan,garden_id:garden,operator_id:owner,operator_name:'Operatore test',product_type:'treatment',catalog_registration_number:'012768',product_name:'Test',treatment_type:'pest_control',status:'planned',dosage:0.1,dosage_unit:'l_per_ha',application_method:'spray',scheduled_date:date,inventory_id:lot,actual_coverage:10000,production_unit_ids:ids}))
 const treatment={garden_id:garden,user_id:owner,planner_execution_id:plan,product_name:'Test',crop_name:crop,treatment_date:date,application_time:'10:00',operator_name:'Operatore test',area_treated:10000,dosage:0.1,dosage_unit:'l_per_ha',target_pest:'Test',eppo_code:eppo,reason:'pest_control',production_unit_ids:ids}
 const t=await ok(db.from('treatment_register').insert(treatment).select('*').single())
 const repeat=await db.from('treatment_register').insert(treatment)
 check('Rifiuto doppione e saldo dopo un solo prelievo',['23505',1,0.9],[repeat.error?.code,(await list('treatment_register')).length,(await list('phyto_inventory'))[0].quantity])
 check('Identità aziendale sulla riga del registro',[code,label],[t.production_unit_cuaa,t.production_unit_farm_name])
 check('Campi mantenuti nel registro',ids.length,t.production_unit_ids?.length)
 const detail={workCode:'INTERVENTO-'+key,...(key==='REG'?{['sqm_'+p]:'4000',['sqm_'+q]:'6000'}:{}),...(key==='COO'?{recordRole:'Terzista con modulo',client:'Socio prova',copyStatus:'Da consegnare'}:{})}
 const {seq}=await ok(admin.from('notebook_history').select('seq').eq('source_id',t.id).order('seq',{ascending:false}).limit(1).single())
 await ok(db.rpc('save_notebook_detail',{p_garden:garden,p_table:'treatment_register',p_id:t.id,p_expected:seq,p_request:uid(),p_reason:'Test',p_detail:detail}))
 const harvests=[]
 for(let i=0;i<n;i++)harvests.push(await record('Raccolte','2026-09-1'+(i+1),{product:crop+' test',quantity:kg,unit:'kg',method:'Manuale',workers:2,effectiveAreaSqm:10000}))
 check('Numero raccolte del ciclo',n,(await list('notebook_operation_records')).filter(x=>x.operation==='Raccolte').length)
 const ship=async(id,buyer,quantity)=>db.rpc('save_notebook_production_dispatch',{p_garden:garden,p_id:id,p_input:{date:'2026-09-15',destination:buyer,qualification:'Altro',lines:[{harvestId:'op:'+harvests[0],quantity}]}})
 const ddt=uid()
 for(let k=0;k<2;k++)await ok(ship(ddt,'Cliente A '+key,10))
 await ok(ship(uid(),'Cliente B '+key,15))
 const excess=await ship(uid(),'Eccedenza',kg-24)
 const shipped=await list('notebook_production_dispatches')
 const lines=await ok(db.from('notebook_production_dispatch_lines').select('*').in('dispatch_id',shipped.map(d=>d.id)))
 check('DDT ripetuto e vendita oltre disponibilità',[true,2,2],[!!excess.error,shipped.length,lines.length])
 check('Risalita dal raccolto ai destinatari',['Cliente A '+key,'Cliente B '+key],shipped.filter(d=>lines.some(l=>l.dispatch_id===d.id&&l.operation_id===harvests[0])).map(d=>d.destination).sort())
 check('Residuo di partita dopo due consegne',kg-25,kg-lines.reduce((v,l)=>v+Number(l.quantity),0))
 const params=new URLSearchParams({dataset:'campaign_notebook',garden_id:garden,from:'2026-01-01',to:'2026-12-31',schema:'v2',registers:'1'})
 const fetchFile=(format,s=session)=>fetch(host.origin+'/api/export/'+format+'?'+params,{headers:{Authorization:'Bearer '+s.access_token},redirect:'error'})
 check('Ispezione con account esterno respinta',404,(await fetchFile('json',other.session)).status)
 const file=async fmt=>{
   const res=await fetchFile(fmt)
   assert.equal(res.status,200)
   const bytes=Buffer.from(await res.arrayBuffer())
   assert.equal(sha(bytes),res.headers.get('x-content-sha256'))
   writeFileSync(join(folder,key+'.'+fmt),bytes)
   return bytes
 }
 const campaign=JSON.parse((await file('json')).toString())
 check('Trattamento, raccolte e concimazione nel JSON',[1,n,1],['Trattamento','Raccolta','Concimazione'].map(k=>campaign.rows.filter(r=>r.kind===k).length))
 check('Identità della riga esportata',true,campaign.rows.some(row=>row.kind==='Trattamento'&&row.registrationNumber==='012768'&&row.lot==='TEST-'+key))
 const csv=await file('csv'),pdf=await file('pdf')
 check('CSV con lotto e PDF leggibile come formato',[true,'%PDF-'],[csv.includes('TEST-'+key),pdf.subarray(0,5).toString()])
 if(key==='REG'){
   const printed=execFileSync('pdftotext',[join(folder,key+'.pdf'),'-'],{encoding:'utf8'}).replace(/\s+/g,' ')
   for(const text of [printed,csv.toString(),campaign.rows.find(row=>row.kind==='Trattamento').partialAreaDetails]){
     assert.equal(text.match(/4000 m²/g)?.length,1)
     assert.equal(text.match(/6000 m²/g)?.length,1)
   }
   assert.equal(printed.match(/TEST-REG/g)?.length,1)
 }
 const ctx=await browser.newContext({viewport:{width:key==='ORT'?390:1360,height:850},serviceWorkers:'block'})
 await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
 await ctx.addCookies([{name:'sb-access-token',value:session.access_token,url:host.origin}])
 await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),session)
 const page=await ctx.newPage()
 page.setDefaultTimeout(15000)
 await page.goto(host.origin+'/app/quaderno?'+new URLSearchParams({garden,year:2026,tab:'Trattamenti'}))
 const search=page.getByLabel(/Cerca nel registro/)
 await search.fill('TEST-'+key)
 const items=page.locator('summary').filter({hasText:'SPINTOR FLY'})
 await items.first().waitFor()
 check('Ricerca del lotto in Chrome',1,await items.count())
 await search.fill('LOTTO-INESISTENTE')
 await items.first().waitFor({state:'hidden'})
 await search.fill('spinosad')
 await items.first().waitFor()
 check('Nessun risultato spurio e recupero per principio attivo',1,await items.count())
 await ctx.close()
 registry.push({key,name,crop,rows:campaign.rows.length,harvests:n,kg,remaining:kg-25,docs:shipped.length,pdf:sha(pdf)})
 writeFileSync(join(folder,'farms.json'),JSON.stringify({results,registry},null,2))
 console.log(key,results.length-start,'controlli')
}
}finally{await browser.close()}
if(results.some(r=>!r.same))process.exitCode=1
