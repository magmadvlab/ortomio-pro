import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {unzipSync} from 'fflate'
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
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Prova volumi '+garden.slice(0,8)}))
const field=randomUUID()
await ok(admin.from('field_rows').insert({id:field,garden_id:garden,name:'Filare',row_number:1,length_meters:32}))
await ok(admin.from('farm_parcels').insert({id:plot,garden_id:garden,farm_id:owner,field_row_id:field,name:'Campo acqua',area_ha:1,source:'manual'}))
const cycles=[randomUUID(),randomUUID()]
await ok(admin.from('notebook_production_cycles').insert(cycles.map((id,i)=>({
  id,garden_id:garden,parcel_id:plot,campaign:2025,cultivated_ha:0.5,
  fields:{name:'Ciclo '+i,crop:'Orzo',start:'2025-01-01',end:'2025-12-31'},
}))))
const stock=[randomUUID(),randomUUID()]
await ok(admin.from('fertilizer_inventory').insert(stock.map((id,i)=>({
  id,garden_id:garden,user_id:owner,product_id:id,fertilizer_name:'Prodotto '+i,fertilizer_type:'mineral',
  quantity:50,quantity_unit:'kg',purchase_date:'2025-01-01',nitrogen_n:i?20:10,phosphorus_p:i?10:5,potassium_k:i?0:20,
}))))
await ok(db.rpc('activate_notebook_stock',{p_garden:garden,p_kind:'fertilizzanti'}))
const op=randomUUID()
const input={gardenId:garden,operationId:op,date:'2025-05-01',productionUnitIds:[plot],operatorIds:[],equipmentIds:[],
  effectiveAreaSqm:5000,applicationMethod:'manual',waterVolume:'317 L/ha',totalWater:'157 L',products:stock.map((id,i)=>({
    inventoryId:id,movementId:i?randomUUID():op,quantity:i?10:40,unit:'kg',
  }))}
const send=()=>ok(db.rpc('register_notebook_fertilization',{p_input:input}))
assert.deepEqual(await send(),await send())

await ok(db.from('notebook_operation_records').insert({garden_id:garden,occurred_on:'2025-03-01',operation:'Irrigazioni',
  parcel_ids:[plot],notes:'Turno primaverile',details:{method:'Goccia',fraction:'Fascia est',bufferAreaSqm:125,waterRate:13.75,waterTotal:26.25,localized:true,until:'2025-03-07',frequency:'Settimanale'}}))
await ok(admin.from('watering_logs').insert({garden_id:garden,field_row_id:field,completed:true,date:'2025-04-01',
  watered_at:'2025-04-01T10:00:00Z',duration_minutes:15,method:'Manual',liters_applied:1567}))
await ok(db.from('treatment_register').insert({garden_id:garden,user_id:owner,treatment_date:'2025-04-02',crop_name:'Orzo',
  product_name:'Prodotto acqua',parcel_id:plot,production_unit_ids:[plot],dosage:2,dosage_unit:'kg_per_ha',area_treated:2000,
  mixture_liters:171,water_application_mode:'normal',water_volume_hl_per_ha:8.25,total_water_hl:1.65}))
const snapshot=()=>Promise.all(['notebook_operation_records','watering_logs','treatment_register','fertilizer_application_logs'].map(
  table=>ok(db.from(table).select('*').eq('garden_id',garden).order('id'))
))
const original=await snapshot()
assert.deepEqual([original[0][0].details.waterRate,original[0][0].details.waterTotal,original[1][0].liters_applied,
  original[2][0].water_volume_hl_per_ha,original[2][0].total_water_hl,original[2][0].mixture_liters,
  original[3][0].notebook_details.waterVolume,original[3][0].notebook_details.totalWater],
  [13.75,26.25,1567,8.25,1.65,171,'317 L/ha','157 L'])
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  await ctx.addCookies([{name:'sb-access-token',value:auth.session.access_token,url:app.origin}])
  await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),auth.session)
  const page=await ctx.newPage()
  const url=app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab:'Impostazioni'})
  await page.goto(url)
  const toggle=page.getByLabel(/Includi i volumi d’acqua/)
  await toggle.waitFor()
  assert.equal(await toggle.isChecked(),true)
  for(const enabled of [true,false,true]){
    if(await toggle.isChecked()!==enabled){
      await toggle.setChecked(enabled)
      await page.getByRole('button',{name:'Salva impostazioni'}).click()
      await page.getByText('Impostazioni salvate.').waitFor()
      await page.reload()
      await toggle.waitFor()
      assert.equal(await toggle.isChecked(),enabled)
    }
    for(const profile of ['standard','basilicata-sra01','basilicata-misura-10','tracciatura-operazioni','piemonte-sra24','lombardia','zip']){
      const params=new URLSearchParams({dataset:'campaign_notebook',garden_id:garden,from:'2025-01-01',to:'2025-12-31'})
      if(!['standard','zip'].includes(profile))params.set('profile',profile)
      if(['piemonte-sra24','lombardia'].includes(profile))cycles.forEach(id=>params.append('cycle',id))
      const response=await ctx.request.get(app.origin+(profile==='zip'?'/api/export/zip?garden_id='+garden:'/api/export/pdf?'+params))
      assert.equal(response.status(),200,profile)
      const bytes=await response.body()
      const pdf=execFileSync('pdftotext',['-layout','-','-'],{input:profile==='zip'?unzipSync(bytes)['quaderno.pdf']:bytes,encoding:'utf8'}).replace(/\s+/g,' ')
      const quantities=[
        /(?:13\.75 m³\/ha|\(m³\/ha\) 13\.75)/, /(?:26\.25 m³|\(m³\) 26\.25)/,
        /(?:1567 L|Quantità 1567\s*\|\s*Unità L)/,
        /(?:8\.25 hL\/ha|\(hL\/ha\) 8\.25)/, /(?:1\.65 hL|\(hL\) 1\.65)/,
        /317 L\/ha/, /157 L/,
      ]
      for(const quantity of quantities)assert.equal(quantity.test(pdf),enabled,profile+' '+enabled+' '+quantity+' '+pdf)
      assert.equal(/Miscela (?:\(L\) 171|171 L)/.test(pdf),enabled,profile)
      assert.ok(pdf.includes('Turno primaverile')&&pdf.includes('Prodotto acqua'),profile)
    }
    await page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab:'Trattamenti',
      detail:'treatment_register:'+original[2][0].id+':Trattamento'}))
    await page.getByText('Schede di prescrizione e preparazione',{exact:true}).click()
    const download=page.waitForEvent('download')
    await page.getByRole('button',{name:'Scarica le due schede in PDF'}).click()
    const path=await (await download).path()
    const sheet=execFileSync('pdftotext',['-layout',path,'-'],{encoding:'utf8'})
    for(const value of ['8,25 hL/ha','1,65 hL','171 L'])assert.equal(sheet.includes(value),enabled,sheet)
    assert.ok(sheet.includes('Prodotto acqua')&&sheet.includes('2 kg/ha'),sheet)
    await page.goto(url)
    await toggle.waitFor()
    assert.deepEqual(await snapshot(),original)
  }
  console.log('PASS volumi e unità con preferenza attiva, disattivata e riattivata: 21 prospetti PDF, 3 PDF delle schede, quattro registri sorgente invariati.')
  // Two open settings pages exercise independent edits from the same starting state.
  const second=await ctx.newPage()
  await second.goto(url)
  const heading=second.getByLabel(/Usa l’intestazione/)
  await heading.waitFor()
  const combined={
    campaign_start:'11-01',automatic_unit_codes:false,graphic_area_tolerance:7.5,
    stock_residue_threshold:0.25,stock_management_enabled:false,automatic_ddt_number:false,
    show_ddt_note:true,highlight_search_filters:false,suggest_phyto_dose:false,
    show_treatment_sheets:false,print_npk:false,print_partial_areas:true,print_areas:true,
    print_water:false,sqnpi_sra01_heading:true,
    manual_area_enabled:false,bbch_enabled:false,default_slurry_dry:true,
    sra_control_enabled:false,eco_control_enabled:false,nitrate_control_enabled:false,use_minimum_phyto_dose:true,
  }
  await page.getByLabel('Calendario della campagna').selectOption(combined.campaign_start)
  await page.getByLabel('Numerazione delle unità produttive').selectOption('custom')
  await page.getByLabel(/Tolleranza sulle superfici/).fill('7.5')
  await page.getByLabel(/Azzera le giacenze/).fill('0.25')
  await page.getByLabel('Criterio della dose proposta').selectOption('minimum')
  for(const [label,value] of [
    [/Indica manualmente la superficie/,false],[/Gestisci le fasi fenologiche/,false],
    [/Proponi il calcolo NPK/,true],[/Attiva i controlli SRA/,false],
    [/Attiva i controlli ecoschemi/,false],[/Attiva il controllo nitrati/,false],
    [/Gestione magazzino attiva/,false],[/Numera automaticamente/,false],[/Mostra la nota aziendale/,true],
    [/Evidenzia filtri/,false],[/Proponi la dose/,false],[/Mostra le schede/,false],
    [/Includi gli apporti/,false],[/Mostra in stampa il dettaglio/,true],[/Includi i volumi/,false],
  ])await page.getByLabel(label).setChecked(value)
  async function save(formPage){
    await formPage.getByRole('button',{name:'Salva impostazioni'}).click()
    await formPage.getByText('Impostazioni salvate.').waitFor()
  }
  await save(page)
  await heading.check()
  await save(second)
  await page.reload()
  await toggle.waitFor()
  const settings=await ok(db.from('notebook_settings').select('*').eq('garden_id',garden).single())
  for(const [key,value] of Object.entries(combined))assert.equal(settings[key],value,key)
  assert.equal(await toggle.isChecked(),false)
  assert.equal(await page.getByLabel(/Usa l’intestazione/).isChecked(),true)
  const params=new URLSearchParams({dataset:'campaign_notebook',profile:'sqnpi',garden_id:garden,from:'2024-11-01',to:'2025-10-31'})
  const result=await ctx.request.get(app.origin+'/api/export/pdf?'+params)
  assert.equal(result.status(),200)
  const report=execFileSync('pdftotext',['-layout','-','-'],{input:await result.body(),encoding:'utf8'}).replace(/\s+/g,' ')
  for(const value of ['SRA01 - ACA 1 - produzione integrata','125 m²','Fascia est','Superfici degli interventi','Prodotto acqua'])
    assert.ok(report.includes(value),value)
  for(const value of ['317 L/ha','157 L','Apporti NPK per ettaro'])assert.ok(!report.includes(value),value)
  assert.deepEqual(await snapshot(),original)
  console.log('PASS 22 valori aziendali dopo due salvataggi da schede indipendenti, PDF SQNPI combinato e quattro registri invariati.')
}finally{await browser.close()}
