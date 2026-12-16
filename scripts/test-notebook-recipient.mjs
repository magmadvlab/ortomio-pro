// Test only the synthetic local fixture. No external delivery.
import assert from 'node:assert/strict'
import {createHash,randomUUID as uid} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {unzipSync,strFromU8} from 'fflate'
import {jsPDF} from 'jspdf'
import {createClient} from '@supabase/supabase-js'

const api=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
const app=new URL(process.env.NOTEBOOK_TEST_ORIGIN)
for(const url of [api,app]) assert.equal(url.hostname,'127.0.0.1')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const ok=async query=>{const {data,error}=await query;assert.equal(error,null);return data}
async function account(n){
  const db=createClient(api.origin,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{persistSession:false}})
  const {user,session}=await ok(db.auth.signInWithPassword({email:'qdc'+n+'@example.invalid',password:process.env.NOTEBOOK_TEST_PASSWORD}))
  assert.equal(user.id,'00000000-0000-4000-8000-00000000000'+n)
  return {db,id:user.id,token:session.access_token}
}
const owner=await account(1),client=await account(3)
const admin=createClient(api.origin,process.env.SUPABASE_SERVICE_ROLE_KEY)
const garden=uid(),prefix=app.origin+'/api/quaderno/'
const request=(as,path,init={})=>fetch(prefix+path,{...init,redirect:'error',headers:{Authorization:'Bearer '+as.token,...init.headers}})
const json=(data,method='POST')=>({method,body:JSON.stringify(data),headers:{'Content-Type':'application/json'}})
await ok(owner.db.from('gardens').insert({id:garden,user_id:owner.id,name:'Prova consegna'}))
const browser=await chromium.launch({channel:'chrome'})
try{
  const ctx=await browser.newContext()
  await ctx.addCookies([{name:'sb-access-token',value:client.token,url:app.origin}])
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===app.origin?r.continue():r.abort())
  const page=await ctx.newPage()
  page.setDefaultTimeout(10000)
  const originals=new Map()
  for(const [role,category] of [['Terzista con modulo','Scheda contoterzista'],['Terzista con controfirma','Intervento controfirmato']]){
    const id=uid(),product='Prova '+uid().slice(0,8)
    await ok(owner.db.from('treatment_register').insert({id,garden_id:garden,user_id:owner.id,treatment_date:'2026-03-01',
      product_name:product,crop_name:'Mais',area_treated:200,dosage:1,dosage_unit:'L'}))
    const form=new FormData(),pdf=new jsPDF()
    pdf.text('Simulazione '+category+' '+product,10,10)
    const source=pdf.output('arraybuffer')
    for(const [k,v] of Object.entries({title:product,category,campaign:'2026',reference:'TEST',valid_until:'',supersedes:'',reason:''}))form.set(k,v)
    form.set('file',new Blob([source],{type:'application/pdf'}),'prova.pdf')
    const docs='documents?garden='+garden
    const uploaded=await request(owner,docs,{method:'POST',body:form})
    assert.equal(uploaded.status,200)
    const document_id=(await uploaded.json()).id
    originals.set(document_id,sha(new Uint8Array(source)))
    const original=docs+'&id='+document_id
    await ok(owner.db.from('notebook_document_links').insert({garden_id:garden,document_id,target_table:'treatment_register',
      target_id:id,event_kind:'Trattamento',label:product}))
    assert.equal(sha(new Uint8Array(await (await request(owner,original)).arrayBuffer())),sha(new Uint8Array(source)))
    assert.equal((await request(client,original)).status,404)
    const save=async detail=>{
      const {seq}=await ok(admin.from('notebook_history').select('seq').eq('source_id',id).order('seq',{ascending:false}).limit(1).single())
      return ok(owner.db.rpc('save_notebook_detail',{p_garden:garden,p_table:'treatment_register',p_id:id,p_expected:seq,
        p_request:uid(),p_reason:'Verifica consegna',p_detail:{recordRole:role,client:'Committente sintetico',...detail}}))
    }
    const version=await save({copyStatus:'Da consegnare'})
    const response=await request(owner,'share',json({garden_id:garden,days:1,from:'2026-03-01',to:'2026-03-01',treatmentIds:[id]}))
    assert.equal(response.status,201)
    const link=await response.json()
    try{
      const shareURL=new URL(link.url)
      await page.goto(app.origin+shareURL.pathname+shareURL.hash)
      await page.waitForFunction(()=>!location.hash && !document.querySelector('form').hidden)
      for(const fmt of ['JSON','PDF']){
        const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:fmt}).click()])
        const bytes=await readFile(await download.path())
        const audit=await ok(admin.from('export_audit_log').select('id,content_sha256,row_count').eq('share_id',link.id).eq('format',fmt.toLowerCase()).single())
        assert.equal(audit.row_count,1)
        assert.equal(audit.content_sha256,sha(bytes))
        if(fmt==='JSON'){
          const {rows}=JSON.parse(bytes.toString())
          assert.equal(rows.length,1)
          assert.equal(rows[0].product,product)
          assert.ok(!bytes.toString().includes(document_id))
        }else{
          assert.equal(bytes.subarray(0,5).toString(),'%PDF-')
          // Synthetic acknowledgment by the test recipient, not a signature.
          const receipt='TEST-'+sha(bytes)
          await save({copyStatus:'Copia consegnata',copyVersion:String(version),copyDate:'2026-03-02',copyReceipt:receipt})
          const {payload}=await ok(admin.from('notebook_history').select('payload').eq('source_id',id).order('seq',{ascending:false}).limit(1).single())
          assert.equal(payload.copyReceipt,receipt)
          assert.equal(payload.copyVersion,String(version))
          console.log(role,'PDF verificato',sha(bytes).slice(0,12),'versione',version)
        }
      }
      if(role==='Terzista con controfirma'){
        await page.goto(app.origin+shareURL.pathname+'#invalido')
        await page.waitForFunction(()=>!location.hash && document.querySelector('form').hidden && !document.querySelector('input').value)
      }
    }finally{
      assert.equal((await request(owner,'share',json({id:link.id},'DELETE'))).status,200)
    }
    const body=new FormData()
    body.set('token',new URL(link.url).hash.slice(1))
    assert.equal((await request(client,'shared',{method:'POST',body})).status,404)
  }
  console.log('PASS T12b · copie e revoca. Link al portatore, originale privato, ricevuta simulata.')
  const backup=async()=>{
    const res=await request(owner,'../export/zip?garden_id='+garden)
    assert.equal(res.status,200)
    const bytes=new Uint8Array(await res.arrayBuffer())
    assert.equal(sha(bytes),res.headers.get('x-content-sha256'))
    const files=unzipSync(bytes)
    const jsonFile=name=>JSON.parse(strFromU8(files[name]))
    for(const entry of jsonFile('indice.json').files) assert.equal(sha(files[entry.name]),entry.sha256)
    const docs=jsonFile('documents.json')
    assert.equal(docs.length,2)
    for(const doc of docs){
      assert.equal(doc.sha256,originals.get(doc.id))
      const path='documents?garden='+garden+'&id='+doc.id
      const file=await request(owner,path)
      assert.equal(file.status,200)
      assert.equal(sha(new Uint8Array(await file.arrayBuffer())),doc.sha256)
      assert.equal((await request(client,path)).status,404)
    }
    return docs.map(doc=>doc.sha256).sort()
  }
  const before=await backup()
  await ok(owner.db.rpc('archive_garden',{p_garden_id:garden}))
  assert.deepEqual(await backup(),before)
  console.log('PASS T14d · ZIP e due originali integri prima e dopo archiviazione')
}finally{await browser.close()}
