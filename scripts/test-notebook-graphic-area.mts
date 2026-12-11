import { createZone, updateZone } from '../services/zoneMappingService.ts'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {randomUUID} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'

const api=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
const app=new URL(process.env.NOTEBOOK_TEST_ORIGIN??'http://127.0.0.1:54830')
for(const url of [api,app])assert.equal(url.hostname,'127.0.0.1')
const db=createClient(api.origin,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
const admin=createClient(api.origin,process.env.SUPABASE_SERVICE_ROLE_KEY)
const owner='00000000-0000-4000-8000-000000000001'
const garden=randomUUID()
const ok=async query=>{const {data,error}=await query;assert.equal(error,null);return data}
const auth=await ok(db.auth.signInWithPassword({email:'qdc1@example.invalid',password:'isolated-test-only-2027!'}))
assert.equal(auth.user.id,owner)
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Prova superfici '+garden.slice(0,8)}))

const rectangle=width=>[{x:0,y:0},{x:width,y:0},{x:width,y:10000},{x:0,y:10000}]
const plots={}
for(const [name,width] of [['Campo sotto',9500],['Campo limite',11000],['Campo sopra',11001],['Senza zona',null]]) {
  const zone=width===null?null:await createZone(db,{gardenId:garden,name,
    coordinates:rectangle(name==='Campo sopra'?10000:width)})
  if(name==='Campo sopra') await updateZone(db,zone.id,{coordinates:rectangle(width)})
  const id=randomUUID()
  await ok(admin.from('farm_parcels').insert({id,garden_id:garden,farm_id:owner,name,area_ha:1,source:'manual',zone_id:zone?.id}))
  plots[name]=id
}
const snapshot=async()=>Promise.all([
  ok(db.from('farm_parcels').select('id,area_ha,zone_id').eq('garden_id',garden).order('id')),
  ok(db.from('garden_zones').select('id,coordinates,size_sq_meters,area_sqm').eq('garden_id',garden).order('id'))
])
const original=await snapshot()
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const ctx=await browser.newContext({serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  await ctx.addCookies([{name:'sb-access-token',value:auth.session.access_token,url:app.origin}])
  await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),auth.session)
  const page=await ctx.newPage()


  const open=(tab,parcel='')=>page.goto(app.origin+'/app/quaderno?'+new URLSearchParams({garden,year:'2025',tab,parcel}))
  const panel=page.getByRole('region',{name:'Controllo superfici grafiche'})
  const result=name=>panel.getByRole('listitem').filter({hasText:name})
  await open('Controlli')
  await panel.getByText('Sopra soglia',{exact:true}).waitFor()
  for(const [name,expected] of [
    ['Campo sotto','Grafica 0,95 ha · Scostamento 5% · Entro tolleranza'],
    ['Campo limite','Grafica 1,1 ha · Scostamento 10% · Entro tolleranza'],
    ['Campo sopra','Grafica 1,1001 ha · Scostamento 10,01% · Sopra soglia'],
    ['Senza zona','Non verificabile']
  ]) {
    assert.ok((await result(name).innerText()).includes(expected))
    assert.deepEqual(await snapshot(),original)
  }
  await open('Impostazioni')
  const tolerance=page.getByLabel('Tolleranza sulle superfici grafiche (%)')
  assert.equal(await tolerance.inputValue(),'10')
  await tolerance.fill('5')
  await page.getByRole('button',{name:'Salva impostazioni'}).click()
  await page.getByText('Impostazioni salvate.').waitFor()
  await open('Controlli',plots['Campo limite'])
  await panel.getByText('Sopra soglia',{exact:true}).waitFor()
  assert.equal(await panel.getByRole('listitem').count(),1)
  await open('Impostazioni')
  assert.equal(await tolerance.inputValue(),'5')
  assert.deepEqual(await snapshot(),original)
  console.log('PASS 5%, 10%, 10,01%, geometria assente, soglia personalizzata e filtro; identiche le aree registrate e i poligoni.')
} finally { await browser.close() }
