import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright-core'
import {createClient} from '@supabase/supabase-js'
import {unzipSync,strFromU8} from 'fflate'

const app=new URL(process.env.NOTEBOOK_TEST_ORIGIN??'http://127.0.0.1:54830')
const api=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
for(const endpoint of [app,api]) assert.equal(endpoint.hostname,'127.0.0.1','Solo fixture isolate')
const garden='00000000-0000-4000-8000-000000000001'
const year='2026',date=year+'-04-04',tag=randomUUID().slice(0,8)
const water='IQ'+tag,product='RQ'+tag
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
const db=createClient(api.origin,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{persistSession:false}})
async function login(n=1) {
  const {data,error}=await db.auth.signInWithPassword({email:'qdc'+n+'@example.invalid',password:'isolated-test-only-2027!'})
  if(error)throw error
  assert.equal(data.user.id,garden.slice(0,-1)+n)
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  await ctx.addCookies([{name:'sb-access-token',value:data.session.access_token,url:app.origin}])
  await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),data.session)
  return ctx
}
const open=(page,tab,detail='')=>page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year,tab,detail}),{waitUntil:'domcontentloaded',timeout:120000})
const button=(page,name)=>page.getByRole('button',{name,exact:true})
async function form(page,tab) {
  await open(page,tab)
  await button(page,'Nuova operazione').click()
  await page.getByLabel('Data',{exact:true}).fill(date)
  await page.getByRole('checkbox',{name:'Campo prova 186',exact:true}).check()
}
function occurrences(text,marker){assert.equal(text.split(marker).length-1,1,marker)}
const pdfText=bytes=>execFileSync('pdftotext',['-layout','-','-'],{input:bytes,encoding:'utf8'})
try {
  let ctx=await login(),page=await ctx.newPage()
  const history=async()=>{
    const [heads,lines]=await Promise.all([
      db.from('notebook_production_dispatches').select('*').eq('garden_id',garden).order('id'),
      db.from('notebook_production_dispatch_lines').select('*').eq('garden_id',garden).order('dispatch_id').order('source_key'),
    ])
    assert.equal(heads.error,null);assert.equal(lines.error,null)
    return {heads:heads.data,lines:lines.data}
  }
  async function saveDefault(value){
    await open(page,'Impostazioni')
    await page.getByRole('textbox',{name:/^Nota DDT · Azienda Nord/}).fill(value)
    await button(page,'Salva nota aziendale').click()
    await page.getByText('Nota aziendale salvata.').waitFor()
  }
  const before=await history()
  const defaultNote='Consegna '+tag
  await saveDefault(defaultNote)
  assert.deepEqual(await history(),before)
  await form(page,'Irrigazioni')
  await page.getByLabel('Modalità',{exact:true}).fill('Goccia')
  await page.getByLabel('Quantità acqua per ettaro (m³/ha)').fill('3')
  await page.getByLabel('Quantità acqua totale (m³)').fill('6')
  await page.getByLabel('Superficie effettiva complessiva (m²)').fill('20000')
  await page.getByLabel('Nota',{exact:true}).fill(water)
  await button(page,'Salva').click()
  await page.getByText('Nessuna registrazione per la campagna selezionata.').waitFor({state:'hidden'})
  await button(page,'Nuova operazione').waitFor()
  await page.locator('form').filter({has:page.locator('textarea[name=notes]')}).waitFor({state:'hidden'})
  await form(page,'Raccolte')
  await page.getByLabel('Superficie effettiva complessiva (m²)').fill('20000')
  await page.getByLabel('Prodotto raccolto').fill(product)
  await page.getByLabel('Quantità raccolta').fill('12')
  await page.getByLabel('Unità di misura',{exact:true}).fill('kg')
  await page.getByLabel('Tipo di raccolta').fill('Manuale')
  await page.getByLabel('Numero operai').fill('2')
  await button(page,'Salva').click()
  await page.locator('summary').filter({hasText:product}).waitFor()
  await ctx.close()
  ctx=await login();page=await ctx.newPage()
  const params=new URLSearchParams({dataset:'campaign_notebook',garden_id:garden,from:year+'-01-01',to:year+'-12-31'})
  const rowsOk=rows=>{
    const found=rows.filter(r=>r.notes?.includes(water))
    assert.equal(found.length,1);assert.equal(found[0].sourceTable,'notebook_operation_records')
    assert.equal(found[0].parcel,'Campo prova 186');assert.equal(found[0].quantity,6);assert.equal(found[0].unit,'m³');assert.equal(found[0].areaSqm,20000);assert.equal(found[0].wholeParcel,true)
  }
  for(const format of ['json','csv','pdf','zip','sra01']){
    const endpoint=format==='sra01'?'pdf':format
    const response=await ctx.request.get(app.origin+'/api/export/'+endpoint+'?'+params+(format==='sra01'?'&profile=basilicata-sra01':''))
    assert.equal(response.status(),200,format)
    const bytes=await response.body()
    if(format==='zip'){
      const archive=unzipSync(bytes)
      rowsOk(JSON.parse(strFromU8(archive['quaderno.json'])).rows)
      occurrences(strFromU8(archive['quaderno.csv']),water)
      occurrences(pdfText(archive['quaderno.pdf']),water)
    }else if(format==='json')rowsOk(JSON.parse(bytes).rows)
    else occurrences(format==='csv'?bytes.toString():pdfText(bytes),water)
  }
  await open(page,'Elaborazioni','costi')
  const costRow=page.locator('li').filter({hasText:water})
  await costRow.first().waitFor()
  assert.equal(await costRow.count(),1)
  assert.match(await costRow.innerText(),/Campo prova 186.*Goccia.*6 m³/)
  assert.match(await costRow.innerText(),/Costo non stimato/)
  assert.match(await costRow.innerText(),/Stima della sola acqua 12,00/)

  const plot=await db.from('farm_parcels').select('id').eq('garden_id',garden).eq('name','Campo prova 186').single()
  assert.equal(plot.error,null)
  const file='piano-'+tag+'.csv'
  const names=['A-'+tag,'B-'+tag]
  const csv=['id_appezzamento;nome_unita;codice;coltura;varieta;inizio;fine;superficie_ha',
    ...names.map(name=>[plot.data.id,name,'','Lattuga','','2026-03-01','2026-05-01','0.1'].join(';'))].join('\n')
  async function importState(){
    const cycles=await db.from('notebook_production_cycles').select('id').eq('garden_id',garden)
      .eq('parcel_id',plot.data.id).in('fields->>name',names).order('id')
    const imports=await db.from('notebook_crop_plan_imports').select('id,cycle_ids').eq('garden_id',garden).eq('file_name',file)
    assert.equal(cycles.error,null)
    assert.equal(imports.error,null)
    return {cycles:cycles.data.map(row=>row.id),imports:imports.data}
  }
  assert.deepEqual(await importState(),{cycles:[],imports:[]})
  let firstImport
  for(let attempt=1;attempt<=2;attempt++){
    await open(page,'Elaborazioni','importa-piano')
    await button(page,'Nuova importazione').click()
    await page.getByLabel('File CSV').setInputFiles({name:file,mimeType:'text/csv',buffer:Buffer.from(csv)})
    await button(page,'Conferma importazione').click()
    if(attempt===1){
      await page.getByText('2 cicli importati come da confermare.').waitFor()
      firstImport=await importState()
      assert.equal(firstImport.cycles.length,2)
      assert.equal(firstImport.imports.length,1)
      assert.deepEqual([...firstImport.imports[0].cycle_ids].sort(),firstImport.cycles)
    }else{
      await page.getByText('Il piano contiene un ciclo già registrato').waitFor()
      assert.deepEqual(await importState(),firstImport)
    }
  }
  await open(page,'Elaborazioni','regione')
  for(const name of names)await page.getByRole('checkbox',{name:new RegExp(name)}).check()
  for(const profile of ['piemonte-sra24','lombardia']){
    await page.getByRole('combobox',{name:/^Regione/}).selectOption(profile)
    const link=page.getByRole('link',{name:'Genera prospetto PDF'})
    const url=new URL(await link.getAttribute('href'),app.origin)
    const query=url.searchParams
    assert.deepEqual(query.getAll('cycle').sort(),firstImport.cycles)
    assert.equal(query.get('profile'),profile)
    const result=await ctx.request.get(url.href)
    assert.equal(result.status(),200,profile)
    const printed=pdfText(await result.body())
    occurrences(printed,water)
    for(const name of names)assert.ok(printed.includes(name))
    const areas=await db.from('notebook_operation_records').select('details').eq('garden_id',garden)
      .contains('parcel_ids',[plot.data.id]).gte('occurred_on','2026-03-01').lte('occurred_on','2026-05-01')
    assert.equal(areas.error,null)
    const passes=areas.data.filter(row=>row.details.effectiveAreaSqm===20000).length
    assert.ok(passes>=2)
    assert.ok(printed.includes((passes*2)+' ha · '+passes+' interventi con superficie registrata'))
    assert.match(printed,/Terreno interessato dagli interventi\s+2 ha/)
    assert.match(printed.replace(/\s+/g,' '),/Quantità acqua totale \(m³\) 6/)
    query.set('from','2026-04-05')
    const after=await ctx.request.get(app.origin+'/api/export/pdf?'+query)
    assert.equal(after.status(),200)
    assert.ok(!pdfText(await after.body()).includes(water))
  }
  await open(page,'Impostazioni')
  const printAreas=page.getByRole('checkbox',{name:/Includi il riepilogo delle superfici/})
  await printAreas.uncheck()
  await button(page,'Salva impostazioni').click()
  await page.getByText('Impostazioni salvate.').waitFor()
  try {
    for(const profile of ['','piemonte-sra24','lombardia']){
      const query=new URLSearchParams(params)
      if(profile){query.set('profile',profile);query.append('cycle',firstImport.cycles[0])}
      const pdf=await ctx.request.get(app.origin+'/api/export/pdf?'+query)
      assert.equal(pdf.status(),200)
      assert.ok(!pdfText(await pdf.body()).includes('Superfici degli interventi'))
    }
  } finally {
    await printAreas.check()
    await button(page,'Salva impostazioni').click()
    await page.getByText('Impostazioni salvate.').waitFor()
  }
  console.log('PASS costi colturali: una irrigazione da 6 m³ senza costo inventato; Piemonte e Lombardia: una occorrenza per PDF su due cicli sovrapposti; doppia importazione: 0→2→2 cicli e 0→1→1 importazioni con gli stessi ID')
  await open(page,'Rintracciabilità','partite')
  await button(page,'Nuova partita di produzione').click()
  assert.equal(await page.getByLabel('Descrizione / note').inputValue(),defaultNote)
  await page.getByLabel('Descrizione / note').fill(defaultNote+' modificata')
  await page.getByLabel('Indica la nota come condivisibile').check()
  await page.getByText('Anteprima nota destinatario · '+defaultNote+' modificata').waitFor()
  await page.getByRole('checkbox',{name:new RegExp(product)}).check()
  await page.getByLabel('Quantità',{exact:true}).fill('5')
  const response=page.waitForResponse(r=>r.url().endsWith('/rpc/save_notebook_production_dispatch'))
  await button(page,'Salva partita').click()
  const first=await response
  assert.ok(first.ok());const request=first.request().postDataJSON()
  const retry=await db.rpc('save_notebook_production_dispatch',request)
  assert.equal(retry.error,null);assert.equal(retry.data,await first.json())
  const issued=await history()
  assert.equal(issued.heads.find(row=>row.id===request.p_id)?.notes,defaultNote+' modificata')
  await saveDefault('Aggiornata '+tag)
  assert.deepEqual(await history(),issued)
  await open(page,'Rintracciabilità','partite')
  await button(page,'Nuova partita di produzione').click()
  assert.equal(await page.getByLabel('Descrizione / note').inputValue(),'Aggiornata '+tag)
  console.log('PASS nuova nota aziendale, personalizzazione DDT e immutabilità di tutte le testate e righe dopo modifica')
  await ctx.close();ctx=await login();page=await ctx.newPage()
  await open(page,'Rintracciabilità','partite')
  const balance=page.getByRole('listitem').filter({has:page.getByText(product,{exact:true})})
  await balance.waitFor({timeout:60000})
  assert.match(await balance.innerText(),/Caricata 12 kg.*Residua 7 kg/)
  const lines=await db.from('notebook_production_dispatch_lines').select('source_key,quantity').eq('garden_id',garden).eq('dispatch_id',request.p_id)
  assert.equal(lines.error,null);assert.equal(lines.data.length,1);assert.equal(lines.data[0].quantity,5)
  await ctx.close();ctx=await login(2)
  for(const format of ['json','csv','pdf','zip']){
    const response=await ctx.request.get(app.origin+'/api/export/'+format+'?'+params)
    assert.ok([403,404].includes(response.status()))
  }
  for(const profile of ['piemonte-sra24','lombardia']){
    const query=new URLSearchParams(params)
    query.set('profile',profile)
    query.append('cycle',firstImport.cycles[0])
    const denied=await ctx.request.get(app.origin+'/api/export/pdf?'+query)
    assert.ok([403,404].includes(denied.status()))
  }
  const visible=await db.from('notebook_dispatch_sources').select('id').eq('garden_id',garden)
  assert.equal(visible.error,null);assert.deepEqual(visible.data,[])
  console.log('PASS operazioni in JSON/CSV/PDF, ZIP e SRA01, appezzamento e unità; raccolta 12 kg, DDT 5 kg, replay e residuo 7 kg dopo nuovo accesso; isolamento aziendale')
}finally{await browser.close()}
