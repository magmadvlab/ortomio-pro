import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'

// Mount the actual client component with a parent, duplicate, estimates and a manual operation.
const [script]=(await build({define:{'process.env':'{}','import.meta.env':'{}'},bundle:true,write:false,jsx:'automatic',platform:'browser',stdin:{
  resolveDir:process.cwd(),loader:'tsx',contents:`
    import {createRoot} from 'react-dom/client'
    import {PlantBalance} from './components/plants/PlantBalance'
    const a={id:'a',operationType:'watering',operationDate:'2025-12-31',quantity:20,unit:'L',sourceType:'orchestrator_sync'}
    createRoot(document.body).render(<PlantBalance campaignStart="01-01" entries={[
      a,a,{...a,id:'parent',isFieldRowOperation:true,quantity:80},
      {...a,id:'b',operationDate:'2026-01-01',quantity:5,sourceType:'manual'},
      {...a,id:'c',operationType:'work'},
      {...a,id:'d',operationType:'treatment',quantity:undefined}
    ]}/>)
  `
}})).outputFiles
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
  const page=await browser.newPage()
  page.on('pageerror',err=>console.log(err.message))
  await page.route('**/*',route=>route.request().isNavigationRequest()?route.fulfill({contentType:'text/html',body:'<html><body></body></html>'}):route.abort())
  await page.goto('http://127.0.0.1:54830/fixture')
  await page.addScriptTag({content:script.text})
  await page.locator('summary').first().click({timeout:4000})
  const content=()=>page.locator('details').first().innerText()
  assert.match(await content(),/Stima · 20 L/)
  assert.match(await content(),/Registrata · 5 L/)
  assert.doesNotMatch(await content(),/80 L/)
  assert.match(await content(),/Lavorazioni individuali · 1/)
  assert.match(await content(),/dati incompleti · 1/)
  await page.getByLabel('Dal',{exact:true}).fill('2026-01-01')
  assert.doesNotMatch(await content(),/20 L/)
  assert.match(await content(),/Registrata · 5 L/)
  await page.getByLabel('Dal',{exact:true}).fill('2025-11-01')
  await page.getByLabel('Al',{exact:true}).fill('2026-10-31')
  assert.match(await content(),/Stima · 20 L/)
  assert.match(await content(),/Registrata · 5 L/)
  await page.getByText('Confronta le campagne della stessa pianta').click()
  await page.getByRole('button',{name:'Campagna 2025',exact:true}).click()
  assert.equal(await page.getByLabel('Dal',{exact:true}).inputValue(),'2025-01-01')
  assert.equal(await page.getByLabel('Al',{exact:true}).inputValue(),'2025-12-31')
  console.log('PASS bilancio pianta nel browser, filtri, stime, dati mancanti, doppioni e lavorazioni')
}finally{await browser.close()}
