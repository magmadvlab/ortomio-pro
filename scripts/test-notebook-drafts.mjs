import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
import assert from 'node:assert/strict'

// Standalone browser test. No production API or logged in session required.
const js = ts.transpileModule(await readFile('services/phytoDrafts.ts','utf8'), {
  compilerOptions:{target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.ES2022}
}).outputText
const browser = await chromium.launch({channel:'chrome'})
try {
  const context = await browser.newContext()
  await context.route('http://localhost/**',route=>route.fulfill({contentType:'text/html',body:'<main/>'}))
  const open = async()=>{
    const page=await context.newPage()
    await page.goto('http://localhost/')
    await page.evaluate(async js=>{window.api=await import(URL.createObjectURL(new Blob([js],{type:'text/javascript'})))},js)
    return page
  }
  const original=await open()
  const draft=await original.evaluate(()=>api.writeDraft({scope:'A/1',id:'p',revision:0,form:{dosage:1}}))
  assert.equal(draft.revision,1)
  for (const point of ['open','transaction','put']){
    const message=await original.evaluate(async ({draft,point})=>{
      const target=point==='open'?IDBFactory.prototype:point==='transaction'?IDBDatabase.prototype:IDBObjectStore.prototype
      const previous=target[point]
      target[point]=()=>{throw new DOMException('Internal storage message','QuotaExceededError')}
      try {await api.writeDraft({...draft,form:{dosage:2}});return 'unexpected success'}
      catch(error){return error.message}
      finally{target[point]=previous}
    },{draft,point})
    assert.match(message,/Spazio sul dispositivo esaurito/)
    assert.doesNotMatch(message,/Internal storage/)
    assert.deepEqual(await original.evaluate(()=>api.readDrafts('A/1')),[draft])
  }
  console.log('Quota immediata OK: apertura, transazione e scrittura. Versione precedente integra.')
  await original.close()
  const [a,b]=await Promise.all([open(),open()])
  for (const scope of ['A/2','B/1']) assert.deepEqual(await a.evaluate(s=>api.readDrafts(s),scope),[])
  const [reopened]=await b.evaluate(()=>api.readDrafts('A/1'))
  assert.deepEqual(reopened,draft)
  const race=await Promise.allSettled([a,b].map(page=>page.evaluate(d=>api.writeDraft({...d,payload:d.form}),draft)))
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1)
  await assert.rejects(a.evaluate(d=>api.removeDraft(d),draft))
  const [submitted]=await a.evaluate(()=>api.readDrafts('A/1'))
  assert.equal(submitted.payload.dosage,1)
  await b.evaluate(d=>api.removeDraft(d),submitted)
  assert.deepEqual(await a.evaluate(()=>api.readDrafts('A/1')),[])
  console.log('IndexedDB OK: close, reopen, account isolation, two writers, queue, stale delete and receipt')
} finally { await browser.close() }
