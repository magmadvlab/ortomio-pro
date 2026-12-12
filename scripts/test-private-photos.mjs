import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'
import {chromium} from 'playwright-core'
import {unzipSync} from 'fflate'
import {readFile} from 'node:fs/promises'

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
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Prova foto '+garden.slice(0,8)}))

const sharp=(await import('sharp')).default
const image=await sharp({create:{width:80,height:60,channels:3,background:'green'}}).jpeg().toBuffer()
const headers={Cookie:'sb-access-token='+auth.session.access_token}
const endpoint=app.origin+'/api/quaderno/photos?garden='+garden
await ok(admin.from('field_rows').insert({id:plot,garden_id:garden,name:'Filare',row_number:1,length_meters:5}))
await ok(admin.from('garden_plants').insert({id:plot,field_row_id:plot,garden_id:garden,plant_code:'F1',plant_name:'Pomodoro',position_in_row:1}))
async function upload(bytes=image,plant=plot,legacy){
  const body=new FormData()
  body.set('file',new Blob([bytes],{type:'image/jpeg'}),'test.jpg')
  body.set('plant',plant)
  if(legacy) body.set('legacy',legacy)
  return fetch(endpoint,{method:'POST',headers,body})
}
const responses=await Promise.all(Array.from({length:6},()=>upload()))
assert.deepEqual(responses.map(r=>r.status),Array(6).fill(200))
const [first,retry]=await Promise.all(responses.map(r=>r.json()))
assert.ok(first.id)
assert.equal(first.id,retry.id)
const link=app.origin+'/api/quaderno/documents?garden='+garden+'&id='+first.id
const read=await fetch(link,{headers})
assert.deepEqual(Buffer.from(await read.arrayBuffer()),image)
const photos=()=>ok(admin.from('plant_photos').select('*').eq('garden_id',garden))
const rows=await photos()
assert.equal(rows.length,1)
assert.equal(app.origin+rows[0].url,link)
assert.equal((await upload(image,randomUUID())).status,404)
assert.equal((await upload(image.subarray(0,12))).status,415)
const other=await ok(db.auth.signInWithPassword({email:'qdc2@example.invalid',password:'isolated-test-only-2027!'}))
const denied=await fetch(link,{headers:{Cookie:'sb-access-token='+other.session.access_token}})
assert.equal(denied.status,404)
assert.equal((await ok(db.from('notebook_documents').select('id').eq('garden_id',garden))).length,0)
const legacy=randomUUID()
const old={observation:'Storico'}
await ok(admin.from('plant_photos').insert({id:legacy,garden_id:garden,plant_id:plot,photo_type:'health_issue',
  captured_at:'2025-12-01T10:00:00Z',url:'data:image/jpeg;base64,'+image.toString('base64'),ai_analysis:old}))
for(let n=0;n<2;n++)assert.equal((await upload(image,plot,legacy)).status,200)
const after=await photos()
assert.equal(after.length,2)
const restored=after.find(r=>r.id===legacy)
assert.equal(restored.url,rows[0].url)
assert.deepEqual(restored.ai_analysis,old)
assert.equal(Date.parse(restored.captured_at),Date.parse('2025-12-01T10:00:00Z'))
const report={observation:'Foglia',hypotheses:[],followUp:'Controllare'}
const patch=()=>fetch(endpoint,{method:'PATCH',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({id:first.id,report})})
assert.equal((await patch()).status,200)
assert.equal((await patch()).status,409)
console.log('PASS archivio privato, invii concorrenti, integrità, isolamento, conversione ripetuta e rapporto immutabile')
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.addCookies([{name:'sb-access-token',value:auth.session.access_token,url:app.origin}])
  await ctx.addInitScript(({s,garden})=>{
    localStorage.setItem('sb-127-auth-token',JSON.stringify(s))
    localStorage.setItem('ortoActiveGardenId',garden)
    localStorage.setItem('ortoLastUsedGardenId',garden)
  },{s:auth.session,garden})
  let pixels,photoGarden,calls=0
  await ctx.route('**/*',async r=>{
    const url=new URL(r.request().url())
    if(url.hostname!=='127.0.0.1')return r.abort()
    if(url.pathname==='/api/quaderno/photos')photoGarden=url.searchParams.get('garden')
    if(url.pathname==='/api/ai/generate'){
      const input=r.request().postDataJSON()
      if(input.contents?.[1]?.inlineData){pixels=input.contents[1].inlineData;calls++}
      return r.fulfill({json:{text:JSON.stringify(report)}})
    }
    if(url.pathname.startsWith('/api/ai/'))return r.abort()
    return r.continue()
  })
  const page=await ctx.newPage()
  page.setDefaultTimeout(15000)
  await page.goto(app.origin+'/app/health')
  await page.getByText('Scatta Foto',{exact:true}).first().click()
  await page.locator('input[type=file][accept="image/*"]').last().setInputFiles({name:'foto.jpg',mimeType:'image/jpeg',buffer:image})
  await page.getByText('Salva nel Quaderno e invia la foto all’AI').click()
  await page.getByText('Foto e analisi salvate nel Quaderno.').waitFor()
  assert.equal(pixels.mimeType,'image/jpeg')
  assert.equal((await sharp(Buffer.from(pixels.data,'base64')).metadata()).width,80)
  assert.equal(photoGarden,garden)
  await page.getByText('Salva nel Quaderno e invia la foto all’AI').click()
  await page.getByText('Analisi già presente nel Quaderno. Nessun nuovo invio.').waitFor()
  assert.equal(calls,1)
  await page.route('**/api/ai/generate',r=>r.fulfill({status:503,json:{error:'unavailable'}}))
  const second=await sharp({create:{width:88,height:66,channels:3,background:'orange'}}).jpeg().toBuffer()
  await page.locator('input[type=file][accept="image/*"]').count().then(async n=>{
    if(n===0) await page.getByText('Cambia Foto',{exact:true}).click()
  })
  await page.locator('input[type=file][accept="image/*"]').last().setInputFiles({name:'seconda.jpg',mimeType:'image/jpeg',buffer:second})
  await page.getByText('Salva nel Quaderno e invia la foto all’AI').click()
  await page.getByText('Foto archiviata. Analisi visiva non disponibile.').waitFor()
  assert.equal(await page.getByText('Analisi visiva · ipotesi da verificare').count(),0)
  assert.equal((await ok(admin.from('notebook_documents').select('id').eq('garden_id',garden).is('photo_report',null))).length,1)
  console.log('PASS pagina Salute, immagine al provider simulato e conferma archivio')
  const fieldPhoto=await sharp({create:{width:720,height:540,channels:3,background:'blue'}}).png().toBuffer()
  const field=async()=>{
    const body=new FormData()
    body.set('file',new Blob([fieldPhoto],{type:'image/png'}),'campo.png')
    body.set('title','Filare nord')
    body.set('reference','2026-12-10')
    body.set('campaign','2026')
    const response=await fetch(endpoint,{method:'POST',headers,body})
    assert.equal(response.status,200)
    return (await response.json()).id
  }
  const fieldId=await field()
  assert.equal(await field(),fieldId)
  const campaignGarden=randomUUID()
  await ok(admin.from('gardens').insert({id:campaignGarden,user_id:owner,name:'Campagna foto'}))
  await ok(admin.from('notebook_settings').insert({garden_id:campaignGarden,campaign_start:'11-01'}))
  const campaignForm=new FormData()
  campaignForm.set('file',new Blob([fieldPhoto],{type:'image/png'}),'campo.png')
  campaignForm.set('title','Semina')
  campaignForm.set('reference','2026-11-01')
  campaignForm.set('campaign','2027')
  const campaignResult=await fetch(app.origin+'/api/quaderno/photos?garden='+campaignGarden,{method:'POST',headers,body:campaignForm})
  assert.equal(campaignResult.status,200)
  const saved=await ok(admin.from('notebook_documents').select('id,campaign').eq('garden_id',campaignGarden).single())
  assert.notEqual(saved.id,fieldId)
  assert.equal(saved.campaign,2027)
  const thumb=await fetch(app.origin+'/api/quaderno/documents?garden='+garden+'&id='+fieldId+'&preview=1',{headers})
  assert.equal((await sharp(Buffer.from(await thumb.arrayBuffer())).metadata()).width,480)
  await page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2026',detail:'fotografie',tab:'Piano di coltivazione'}))
  const section=page.locator('section').filter({has:page.getByText(/Seleziona due foto/)}).last()
  await section.getByRole('checkbox',{name:'Filare nord'}).check()
  await section.getByRole('checkbox',{name:/Osservazione/}).first().check()
  await section.locator('figure img').nth(1).waitFor()
  const download=page.waitForEvent('download')
  await section.getByText('Scarica ZIP fotografico (2)').click()
  const archive=unzipSync(await readFile(await (await download).path()))
  assert.deepEqual(Buffer.from(archive[fieldId+'.png']),fieldPhoto)
  assert.equal(JSON.parse(new TextDecoder().decode(archive['indice.json'])).length,2)
  console.log('PASS anteprima 480px, confronto e ZIP con originale PNG e indice')
}finally{await browser.close()}
