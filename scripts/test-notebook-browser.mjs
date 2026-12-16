import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { unzipSync, strFromU8 } from 'fflate'
import { chromium } from 'playwright-core'
import { createClient } from '@supabase/supabase-js'

const app = new URL(process.env.NOTEBOOK_TEST_ORIGIN || 'http://127.0.0.1:54830')
const api = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
for (const url of [app, api]) assert.equal(url.hostname, '127.0.0.1', 'Local fixtures only')
const garden = n => '00000000-0000-4000-8000-00000000000' + n
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--disable-background-networking'] })
const marker = 'Collaudo-' + randomUUID().slice(0, 8)
async function user(n) {
  const client = createClient(api.href, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {auth:{persistSession:false,autoRefreshToken:false}})
  const {data,error} = await client.auth.signInWithPassword({email:'qdc'+n+'@example.invalid',password:'isolated-test-only-2027!'})
  if (error) throw error
  assert.equal(data.user.id, garden(n))
  const context = await browser.newContext({serviceWorkers:'block'})
  await context.route('**/*', route => ['127.0.0.1','localhost'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort())
  await context.addCookies([{name:'sb-access-token',value:data.session.access_token,url:app.origin}])
  await context.addInitScript(({key,session}) => localStorage.setItem(key,JSON.stringify(session)), {key:'sb-127-auth-token',session:data.session})
  const page = await context.newPage()
  page.setDefaultNavigationTimeout(120000)
  page.setDefaultTimeout(30000)
  page.on('pageerror', error => console.error('Page error', error.message))
  return {context,page,client}
}
async function open(page, n, detail='catasto', tab='Piano di coltivazione') {
  await page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden:garden(n),year:'2027',detail,tab}),{waitUntil:'domcontentloaded'})
}
const find = (page, name) => page.getByRole('button',{name,exact:true})
let last
try {
  const owner=await user(1), writer=await user(3), reader=await user(4), other=await user(2)
  last=owner.page
  await open(owner.page,1)
  await find(owner.page,'Nuova particella catastale').click()
  assert.equal(await owner.page.getByText('Operazioni, appezzamenti, magazzino e controlli per campagna.', {exact:true}).isVisible(), false)
  assert.equal(await owner.page.getByRole('link', {name:/quaderno.*beta/i}).count(), 0)
  await owner.page.getByLabel('Comune catastale',{exact:true}).fill(marker)
  await owner.page.getByLabel('Foglio',{exact:true}).fill('2')
  await owner.page.getByLabel('Particella',{exact:true}).fill('4')
  await owner.page.getByLabel('Superficie catastale (ha)').fill('1')
  await owner.page.getByLabel('Superficie assegnata a Ciclo Mais').fill('0.001')
  const save='**/rest/v1/rpc/save_notebook_cadastre'
  await owner.context.route(save, route=>route.abort('internetdisconnected'))
  await find(owner.page,'Salva particella').click()
  await owner.page.getByRole('alert').filter({hasText:/salva|fetch|network|connessione|TypeError/i}).first().waitFor()
  await owner.context.unroute(save)
  const pending = await owner.client.from('notebook_cadastre_register').select('id').eq('garden_id',garden(1)).eq('payload->>municipality',marker)
  if (pending.error) throw pending.error
  assert.deepEqual(pending.data,[])
  const savedThenDisconnected = async route=>{
    const response=await route.fetch()
    assert.equal(response.status(),200)
    await route.abort('connectionreset')
  }
  await owner.context.route(save,savedThenDisconnected)
  await Promise.all([owner.page.waitForEvent('requestfailed',{predicate:req=>req.url().endsWith('/rpc/save_notebook_cadastre')}),find(owner.page,'Salva particella').click()])
  await owner.page.getByRole('alert').filter({hasText:/fetch|network|connessione|TypeError/i}).first().waitFor()
  await owner.context.unroute(save,savedThenDisconnected)
  await find(owner.page,'Salva particella').click()
  await owner.page.getByText('Particella catastale salvata nel registro condiviso.').waitFor()
  last=writer.page
  await open(writer.page,1)
  const row=writer.page.getByRole('row').filter({hasText:marker})
  await row.getByRole('button',{name:'Modifica'}).click()
  const ownerRow=owner.page.getByRole('row').filter({hasText:marker})
  await ownerRow.getByRole('button',{name:'Modifica'}).click()
  await writer.page.getByLabel('Superficie catastale (ha)').fill('1.5')
  await find(writer.page,'Salva particella').click()
  await writer.page.getByText('Particella catastale salvata nel registro condiviso.').waitFor()
  last=owner.page
  await owner.page.getByLabel('Superficie catastale (ha)').fill('1.7')
  await find(owner.page,'Salva particella').click()
  await owner.page.getByRole('alert').filter({hasText:/è cambiata in un’altra sessione/}).first().waitFor()
  await owner.page.reload()
  await ownerRow.getByText('1,5 ha',{exact:true}).waitFor()
  last=reader.page
  await open(reader.page,1)
  await reader.page.getByRole('row').filter({hasText:marker}).waitFor()
  assert.equal(await find(reader.page,'Nuova particella catastale').count(),0)
  assert.equal(await find(reader.page,'Modifica').count(),0)
  last=other.page
  await open(other.page,2)
  await find(other.page,'Nuova particella catastale').waitFor()
  assert.equal(await other.page.getByRole('row').filter({hasText:marker}).count(),0)
  last=writer.page
  await open(writer.page,1,'successioni')
  await find(writer.page,'Genera rotazioni da catasto').click()
  await find(writer.page,'Salva rotazioni').click()
  await writer.page.getByText('Rotazioni catastali salvate nel registro condiviso.').waitFor()
  await open(writer.page,1,'fertilizzazione')
  await find(writer.page,'Nuova area omogenea').click()
  await writer.page.getByLabel('Nome dell’area').fill(marker)
  await writer.page.getByLabel('Caratteristiche del suolo e riferimento all’analisi').fill('Analisi sintetica')
  await writer.page.getByLabel('Tipologia di impianto irriguo').fill('Goccia')
  await writer.page.getByLabel('Piano di fertilizzazione comune').selectOption({label:'Piano comune'})
  await writer.page.getByRole('checkbox',{name:/Ciclo Mais/}).check()
  await find(writer.page,'Salva area omogenea').click()
  await writer.page.getByText('Area omogenea salvata nel registro condiviso.').waitFor()
  await open(reader.page,1,'fertilizzazione')
  await reader.page.getByRole('heading',{name:marker}).waitFor()

  last=owner.page
  const key='ortomio:qdc:cycles:v1:'+JSON.stringify([garden(1),garden(1)])+':delivery-sites'
  const original=JSON.stringify(['Sede '+marker])
  await owner.page.evaluate(([key,raw])=>localStorage.setItem(key,raw),[key,original])
  await open(owner.page,1,'','Controlli')
  await owner.page.getByText('Recupera i registri di questo browser',{exact:true}).click()
  await find(owner.page,'Verifica dati locali').click()
  await owner.page.getByText(/sites · .*Trasferibile o già presente/).waitFor()
  for(let n=0;n<3;n++) {
    await Promise.all([
      owner.page.waitForResponse(r=>r.url().includes('/rpc/reconcile_notebook_item') && r.ok()),
      find(owner.page,'Conferma trasferimento').click()
    ])
    await owner.page.getByText(/sites · .*Riletto e verificato/).waitFor()
  }
  assert.equal(await owner.page.evaluate(key=>localStorage.getItem(key),key),original)
  const sites=await owner.client.from('notebook_delivery_sites').select('name').eq('garden_id',garden(1)).eq('name','Sede '+marker)
  if(sites.error) throw sites.error
  assert.equal(sites.data.length,1)
  let pdf
  for(const format of ['json','csv','pdf']) {
    const params=new URLSearchParams({dataset:'campaign_notebook',garden_id:garden(1),from:'2027-01-01',to:'2027-12-31',schema:'v2',registers:'1'})
    const response=await owner.context.request.get(app.origin+'/api/export/'+format+'?'+params)
    assert.equal(response.status(),200,format+' export: '+(response.ok()?'':await response.text()))
    const content=await response.body()
    assert.equal(createHash('sha256').update(content).digest('hex'),response.headers()['x-content-sha256'])
    if(format==='pdf')pdf=content
    const printed=format==='pdf'?execFileSync('pdftotext',['-layout','-','-'],{input:content,encoding:'utf8'}):content.toString()
    assert.ok(printed.includes(marker),format+' shared record')
    assert.ok(printed.includes('Rotazioni catastali'),format+' rotations')
    assert.ok(printed.includes('Aree omogenee di fertilizzazione'),format+' fertilization')
  }
  for (const profile of ['catasto-rotazioni','contoterzisti','piemonte-sra24','lombardia']) {
    const params=new URLSearchParams({dataset:'campaign_notebook',garden_id:garden(1),from:'2027-01-01',to:'2027-12-31',profile})
    if (['piemonte-sra24','lombardia'].includes(profile)) params.set('cycle',garden(1))
    const response=await owner.context.request.get(app.origin+'/api/export/pdf?'+params)
    assert.equal(response.status(),200,profile)
    const printed=execFileSync('pdftotext',['-layout','-','-'],{input:await response.body(),encoding:'utf8'})
    if (profile==='catasto-rotazioni') {
      assert.ok(printed.includes(marker) && printed.includes('ha assegnati') && printed.includes('Rotazioni catastali'))
    } else {
      assert.ok(!printed.includes(marker),profile+' contains an unrelated register')
    }
  }
  const backup=await owner.context.request.get(app.origin+'/api/export/zip?garden_id='+garden(1))
  assert.equal(backup.status(),200)
  const files=unzipSync(await backup.body())
  const archived=JSON.parse(strFromU8(files['registri-condivisi.json']))
  assert.ok(archived.notebook_legacy_snapshots.some(s=>s.original===original))
  assert.ok(archived.notebook_cadastral_parcels.some(p=>p.municipality===marker))
  const index=JSON.parse(strFromU8(files['indice.json']))
  for(const f of index.files)assert.equal(createHash('sha256').update(files[f.name]).digest('hex'),f.sha256)
  const foreign=await other.context.request.get(app.origin+'/api/export/zip?garden_id='+garden(1))
  assert.ok([403,404].includes(foreign.status()))

  await open(owner.page,1,'documents','Anagrafiche e documenti')
  await find(owner.page,'Nuovo documento azienda').click()
  await owner.page.getByLabel('Titolo',{exact:true}).fill('PDF '+marker)
  await owner.page.locator('input[type=file]').setInputFiles({name:'prova.pdf',mimeType:'application/pdf',buffer:pdf})
  await find(owner.page,'Archivia documento').click()
  await owner.page.getByRole('checkbox',{name:'Azienda Nord',exact:true}).check()
  await find(owner.page,'Collega schede selezionate').click()
  await find(owner.page,'Scollega Azienda Nord').waitFor()
  const sibling='10000000-0000-4000-8000-000000000001'
  await owner.page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden:sibling,year:'2027',detail:'documents',tab:'Anagrafiche e documenti'}))
  const doc=owner.page.getByRole('row').filter({hasText:'PDF '+marker})
  const link=doc.getByRole('link',{name:'Scarica PDF '+marker})
  await link.waitFor()
  const url=app.origin+await link.getAttribute('href')
  const download=await owner.context.request.get(url)
  assert.equal(download.status(),200)
  assert.deepEqual(await download.body(),pdf)
  const denied=await other.context.request.get(url)
  assert.ok([403,404].includes(denied.status()))

  const publicPage=await browser.newContext({serviceWorkers:'block'})
  try {
    await publicPage.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
    const marketing=await publicPage.newPage()
    last=marketing
    for(const pathname of ['/','/come-funziona']) {
      await marketing.goto(app.origin+pathname)
      await marketing.getByRole('heading',{level:1}).waitFor()
      await marketing.getByRole('heading',{name:'Quaderno di campagna digitale',exact:true}).first().waitFor()
      assert.equal(await marketing.getByText(/Gestione professionale.*Beta/i).count(), 0)
      await find(marketing,'Controlla').click()
      await marketing.getByRole('heading',{name:'Prima di chiudere il registro'}).waitFor()
      await find(marketing,'Esporta').click()
      await marketing.getByRole('heading',{name:'Un file da condividere'}).waitFor()
      await find(marketing,'Richiedi la prova guidata').click()
      await marketing.locator('#prova-guidata form').waitFor()
    }
  } finally {await publicPage.close()}
  console.log('PASS browser: shared cadastre, permissions, retry, conflict, rotations, areas, local recovery, three replays, PDF/CSV/JSON/ZIP, cross-garden document and both landing pages')
} catch(error) {
  if(last && !last.isClosed()) console.error('Last page',new URL(last.url()).pathname,(await last.locator('body').innerText().catch(()=>'' )).slice(-1800))
  throw error
} finally {
  await browser.close()
}
