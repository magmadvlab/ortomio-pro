import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {unzipSync,strFromU8} from 'fflate'
import {randomUUID} from 'node:crypto'
import {execFileSync} from 'node:child_process'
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
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Prova BBCH '+garden.slice(0,8)}))
await ok(admin.from('farm_parcels').insert({id:plot,garden_id:garden,farm_id:owner,name:'Campo BBCH',area_ha:1,source:'manual'}))

const cycle=randomUUID()
await ok(admin.from('notebook_production_cycles').insert({id:cycle,garden_id:garden,parcel_id:plot,campaign:2025,cultivated_ha:1,
  fields:{name:'Ciclo BBCH',crop:'Orzo',start:'2025-01-01',end:'2025-12-31'}}))
const treatment=(await ok(db.from('treatment_register').insert({garden_id:garden,user_id:owner,crop_name:'Orzo',production_unit_ids:[plot],parcel_id:plot,
  parcel_label:'Campo BBCH',treatment_date:'2025-03-01',product_name:'Trattamento prova',dosage_unit:'kg',dosage:1,area_treated:2000,bbch_stage:61}).select('id')))[0].id
const stock=[randomUUID(),randomUUID()]
await ok(admin.from('fertilizer_inventory').insert(stock.map(id=>({id,garden_id:garden,user_id:owner,product_id:id,fertilizer_name:'Prodotto '+id.slice(0,4),
  fertilizer_type:'mineral',quantity:50,quantity_unit:'kg',purchase_date:'2025-01-01'}))))
await ok(db.rpc('activate_notebook_stock',{p_garden:garden,p_kind:'fertilizzanti'}))
const op=randomUUID()
const input={gardenId:garden,operationId:op,date:'2025-03-02',productionUnitIds:[plot],operatorIds:[],equipmentIds:[],bbchStage:7,
  products:stock.map((id,i)=>({inventoryId:id,movementId:i?randomUUID():op,quantity:1,unit:'kg'}))}
const post=()=>ok(db.rpc('register_notebook_fertilization',{p_input:input}))
assert.deepEqual(await post(),await post())
const invalidId=randomUUID()
assert.equal((await db.rpc('register_notebook_fertilization',{p_input:{...input,operationId:invalidId,bbchStage:100,
  products:[{...input.products[0],movementId:invalidId}]}})).error?.message,'invalid_bbch')
const baseline={garden_id:garden,operation:'Lavorazioni',occurred_on:'2025-03-01',parcel_ids:[plot],details:{method:'Erpicatura'}}
const historic=(await ok(db.from('notebook_operation_records').insert(baseline).select('id')))[0].id
for(const code of [100,-1,1.5,'x'])assert.equal((await db.from('notebook_operation_records').insert({...baseline,details:{method:'Erpicatura',bbchStage:code}})).error?.code,'23514')
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  await ctx.addCookies([{name:'sb-access-token',value:auth.session.access_token,url:app.origin}])
  await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),auth.session)
  const page=await ctx.newPage()
  const open=(tab,detail='')=>page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab,detail}))
  const button=name=>page.getByRole('button',{name,exact:true})

  await open('Semine')
  await button('Nuova operazione').click()
  await page.locator('input[name=date]').fill('2025-03-03')
  await page.getByRole('checkbox',{name:'Campo BBCH',exact:true}).check()
  await page.getByLabel(/Fase fenologica BBCH/).fill('00')
  for(const [name,value] of Object.entries({seed:'Orzo',seedLot:'ORZ',amount:'1',amountUnit:'kg'}))await page.locator('input[name='+name+']').fill(value)
  const posted=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('/notebook_operation_records'))
  await button('Salva').click()
  assert.ok((await posted).ok())
  const sow=(await ok(db.from('notebook_operation_records').select('id,details').eq('garden_id',garden).eq('operation','Semine')))[0]
  assert.equal(sow.details.bbchStage,0)
  await open('Operazioni')
  await page.getByRole('link',{name:/Semina.*BBCH 00/}).waitFor()
  await page.getByText(/BBCH 07/).first().waitFor()
  await page.getByText(/BBCH 61/).first().waitFor()
  await page.getByRole('link',{name:/Semina.*BBCH 00/}).click()
  await page.getByText('BBCH 00',{exact:true}).waitFor()
  async function file(type,profile,schema){
    const params=new URLSearchParams({garden_id:garden,dataset:'campaign_notebook',from:'2025-01-01',to:'2025-12-31'})
    if(schema)params.set('schema',schema)
    if(profile)params.set('profile',profile)
    if(['piemonte-sra24','lombardia'].includes(profile))params.set('cycle',cycle)
    const result=await ctx.request.get(app.origin+'/api/export/'+type+'?'+params)
    assert.equal(result.status(),200)
    return await result.body()
  }
  const expectedCodes=new Map([[sow.id,0],[op,7],[treatment,61],[historic,null]])
  const checkJson=bytes=>{
    const rows=JSON.parse(bytes.toString()).rows
    assert.deepEqual(new Map(rows.map(r=>[r.sourceId,r.bbch])),expectedCodes)
    assert.equal(rows.length,expectedCodes.size)
  }
  function checkCsv(bytes){
    const lines=bytes.toString().split(/\r?\n/).map(line=>line.slice(1,-1).split('","'))
    const header=lines.find(r=>r.includes('sourceId')),id=header.indexOf('sourceId'),stage=header.indexOf('bbch')
    for(const [key,value] of [[sow.id,'00'],[op,'07'],[treatment,'61'],[historic,'']])assert.equal(lines.find(r=>r[id]===key)?.[stage],value)
  }
  const checkPdf=bytes=>{
    const text=execFileSync('pdftotext',['-layout','-','-'],{input:bytes,encoding:'utf8'}).replace(/\s+/g,' ')
    for(const code of ['00','07','61'])assert.ok(text.includes('BBCH '+code),text)
  }
  for(const enabled of [false,true]){
    await open('Impostazioni')
    const toggle=page.getByLabel('Gestisci le fasi fenologiche BBCH negli interventi')
    await toggle.waitFor()
    assert.equal(await toggle.isChecked(),!enabled)
    await toggle.setChecked(enabled)
    await button('Salva impostazioni').click()
    await page.getByText('Impostazioni salvate.').waitFor()
    await page.reload()
    await toggle.waitFor()
    assert.equal(await toggle.isChecked(),enabled)
    await open('Operazioni')
    for(const code of ['00','07','61'])await page.getByText(new RegExp('BBCH '+code)).first().waitFor()
    await open('Trattamenti','treatment_register:'+treatment+':Trattamento')
    await button('Rettifica').click()
    assert.equal(await page.locator('input[name=bbch_stage]').count(),Number(enabled))
    await page.goto(app.origin+'/app/nutrition?'+new URLSearchParams({garden,tab:'treatments',action:'new-phyto'}))
    await page.getByRole('checkbox',{name:/Campo BBCH/}).check()
    await button('Procedi').click()
    await page.getByLabel('Tipo trattamento',{exact:true}).selectOption('pest_control')
    await page.getByLabel('Avversità bersaglio').waitFor()
    if(enabled)await page.locator('input[name=bbch]').waitFor()
    else assert.equal(await page.locator('input[name=bbch]').count(),0)
    await open('Concimazioni','nuova')
    await page.getByRole('checkbox',{name:/Campo BBCH/}).check()
    await button('Procedi').click()
    await page.locator('input[name=date]').waitFor()
    const phase=page.getByLabel(/Fase fenologica BBCH/)
    assert.equal(await phase.count(),Number(enabled))
    await open('Semine')
    await button('Nuova operazione').click()
    assert.equal(await phase.count(),Number(enabled))
    if(!enabled){
      await page.locator('input[name=date]').fill('2025-03-05')
      await page.getByRole('checkbox',{name:'Campo BBCH',exact:true}).check()
      for(const [name,value] of Object.entries({seed:'Orzo',seedLot:'NO-BBCH',amount:'1',amountUnit:'kg'}))await page.locator('input[name='+name+']').fill(value)
      const posted=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('/notebook_operation_records'))
      await button('Salva').click()
      assert.ok((await posted).ok())
      const newRow=await ok(db.from('notebook_operation_records').select('id,details').eq('garden_id',garden).eq('occurred_on','2025-03-05').single())
      assert.equal(newRow.details.bbchStage,undefined)
      expectedCodes.set(newRow.id,null)
    }
    for(const schema of [undefined,'v2'])checkJson(await file('json',undefined,schema))
    checkCsv(await file('csv'))
    for(const profile of [undefined,'piemonte-sra24','lombardia','basilicata-sra01','tracciatura-operazioni'])checkPdf(await file('pdf',profile))
    const zip=unzipSync(await file('zip'))
    checkJson(Buffer.from(zip['quaderno.json']));checkCsv(Buffer.from(zip['quaderno.csv']));checkPdf(zip['quaderno.pdf'])
    await open('Elaborazioni','statistiche')
    await button('Interventi').click()
    await button('Visualizza').click()
    const download=page.waitForEvent('download')
    await button('Esporta Excel').click()
    const xml=strFromU8(unzipSync(await readFile(await (await download).path()))['xl/worksheets/sheet1.xml'])
    for(const value of ['BBCH','00','07','61'])assert.ok(xml.includes('>'+value+'<'),xml)
  }
  await open('Concimazioni','nuova')
  await page.getByRole('checkbox',{name:/Campo BBCH/}).check()
  await button('Procedi').click()
  await page.locator('input[name=date]').fill('2025-03-04')
  await page.getByRole('checkbox',{name:new RegExp(stock[0].slice(0,4))}).check()
  await page.locator('input[name="quantity-'+stock[0]+'"]').fill('1')
  await page.getByLabel(/Fase fenologica BBCH/).fill('99')
  await button('Registra operazione').click()
  await openAfterSaving()
  async function openAfterSaving(){
    await page.getByText(/BBCH 99/).first().waitFor()
    await open('Operazioni')
    await page.getByText(/BBCH 99/).first().waitFor()
    const rows=JSON.parse((await file('json')).toString()).rows
    assert.deepEqual(rows.filter(r=>r.date==='2025-03-04').map(r=>r.bbch),[99])
  }
  console.log('PASS BBCH registro, maschera semine, trattamento, fertilizzazione multiprodotto, dati storici, PDF standard e profili, CSV, JSON v1/v2, XLSX e ZIP.')
}finally{await browser.close()}
