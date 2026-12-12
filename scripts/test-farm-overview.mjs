import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {createClient} from '@supabase/supabase-js'
import {join} from 'node:path'

const app='http://127.0.0.1:54830'
const api=process.env.NEXT_PUBLIC_SUPABASE_URL
assert.equal(api,'http://127.0.0.1:54541')
const db=createClient(api,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
const {data:{session},error}=await db.auth.signInWithPassword({email:'qdc1@example.invalid',password:'isolated-test-only-2027!'})
assert.ifError(error)
const gardens=['Frutteto','Orto prova 4','Vigneto'].map((name,i)=>({id:'10000000-0000-4000-8000-00000000000'+i,
  user_id:session.user.id,name,garden_type:'Orchard',created_at:new Date().toISOString()}))
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.addCookies([{name:'sb-access-token',value:session.access_token,url:app}])
  await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),session)
  let refreshed=false,authenticated=false,failForecast=true
  await ctx.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.hostname!=='127.0.0.1')return route.abort()
    if(url.pathname==='/rest/v1/gardens' && !url.searchParams.has('id'))return route.fulfill({json:gardens})
    if(url.pathname==='/api/ai/predictions'){
      if(failForecast)return route.fulfill({status:503,json:{error:'unavailable'}})
      return route.fulfill({json:{data:{status:'insufficient_data',missingSignals:['persisted_weather'],generatedAt:new Date().toISOString(),
        diseasePredicitions:[],yieldPredictions:[],resourceOptimizations:[]}}})
    }
    if(url.pathname==='/functions/v1/compute-field-alerts'){
      authenticated=route.request().headers().authorization==='Bearer '+session.access_token
      const {gardenId}=route.request().postDataJSON()
      if(gardenId===gardens[2].id && !refreshed)return route.fulfill({status:422,json:{error:'No data'}})
      const alerts=['water','heat','disease','harvest','treatment'].map(category=>{
        const warn=gardenId===gardens[1].id && category==='water'
        return {gardenId,category,severity:warn?'warning':'ok',message:warn?'Deficit idrico: 27mm negli ultimi 7gg':'Controllo superato',
          computedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+1800000).toISOString()}
      })
      return route.fulfill({json:{alerts}})
    }
    return route.continue()
  })
  const page=await ctx.newPage()
  page.setDefaultTimeout(12000)
  await page.setViewportSize({width:1360,height:840})
  await page.goto(app+'/app/farm')
  const rows=page.locator('article').filter({has:page.getByRole('heading',{level:2})})
  await rows.nth(2).waitFor()
  assert.equal(await rows.count(),3)
  assert.match(await rows.first().innerText(),/Orto prova 4/)
  assert.doesNotMatch(await rows.first().innerText(),/Senza avvisi|Nessun alert/)
  assert.match(await rows.nth(1).innerText(),/Dati incompleti/)
  assert.match(await rows.nth(2).innerText(),/Senza avvisi/)
  assert.equal(await page.getByText('Apri irrigazione',{exact:false}).first().getAttribute('href'),'/app/irrigation?garden='+gardens[1].id)
  assert.equal(await page.getByRole('link',{name:'Oggi',exact:true}).first().getAttribute('href'),'/app')
  for(const width of [1360,390]){
    await page.setViewportSize({width,height:840})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    if(process.env.TMPDIR)await page.screenshot({path:join(process.env.TMPDIR,'centro-'+width+'.png'),fullPage:true})
    await page.getByRole('button',{name:/^Con avvisi/}).click()
    assert.equal(await rows.count(),1)
    await page.getByRole('button',{name:/^Tutti /}).click()
    await rows.nth(2).waitFor()
  }
  assert.ok(authenticated)
  await page.getByRole('button',{name:'Predizioni AI',exact:true}).click()
  await page.getByText(/Previsioni non disponibili per/).waitFor()
  failForecast=false
  await page.getByRole('button',{name:'Riprova',exact:true}).click()
  await page.getByText(/Dati insufficienti per una previsione/).waitFor()
  assert.equal(await page.getByRole('button',{name:'Malattie'}).count(),0)
  await page.getByRole('button',{name:'Priorità dei terreni'}).click()
  await rows.nth(2).waitFor()
  refreshed=true
  await page.getByRole('button',{name:'Aggiorna',exact:true}).click()
  await page.getByRole('button',{name:/Senza avvisi 2/}).waitFor()
  await page.getByRole('link',{name:/Attività pianificate in Oggi/}).click()
  await page.waitForURL(app+'/app')
  console.log('PASS /app/farm, avvisi misti, dati assenti, aggiornamento, filtri, destinazioni e mobile')
}finally{await browser.close()}
