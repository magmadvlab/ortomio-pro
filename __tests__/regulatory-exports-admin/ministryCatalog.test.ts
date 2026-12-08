import test from 'node:test'
import assert from 'node:assert/strict'
import { NextRequest } from 'next/server'
import { GET } from '../../app/api/cron/phyto-catalog/route'
import { catalogSource, parseCatalog, syncCatalog } from '../../services/ministryCatalog.server'
import { canCopyProduct, type OfficialProduct } from '../../services/ministryCatalog'

const html='<a href="/sites/default/files/opendata/PROD_FTS_6_20261130.json" download>Scarica</a>'
const record={num_registrazione:'000017',denominazione_prodotto:'Esempio',stato_amministrativo:'Autorizzato',
  sostanze_attive:'Esempio',data_scadenza_autorizzazione:'31/12/2030',data_decorrenza_revoca:'-'}

test('Sorgente limitata al Ministero, numero con zeri, scadenze italiane e revoche',()=>{
  assert.equal(catalogSource(html).date,'2026-11-30')
  assert.throws(()=>catalogSource(html.replace('href="/','href="https://invalid.example/')))
  assert.throws(()=>catalogSource(html.replace('1130','1131')))
  const [result]=parseCatalog([record])
  assert.equal(result.registration_number,'000017')
  assert.equal(result.authorization_expires,'2030-12-31')
  assert.equal(result.revoked_from,null)
  assert.throws(()=>parseCatalog([record,record]))
  assert.throws(()=>parseCatalog([{...record,data_scadenza_autorizzazione:'31/02/2027'}]))
  assert.throws(()=>parseCatalog([{...record,stato_amministrativo:''}]))
  assert.throws(()=>parseCatalog({}))
})

test('Un risultato storico resta consultabile senza precompilazione',()=>{
  const item:OfficialProduct={...parseCatalog([record])[0],source_date:'2026-11-30'}
  const allowed=(patch:Partial<OfficialProduct>)=>canCopyProduct({...item,...patch},'2026-12-08')
  assert.equal(allowed({}),true)
  for(const status of ['Revocato','Sospeso','Scaduto','Nuovo stato sconosciuto'])assert.equal(allowed({status}),false)
  assert.equal(allowed({revoked_from:'2026-12-01'}),false)
  assert.equal(allowed({authorization_expires:'2026-12-07'}),false)
  assert.equal(allowed({authorization_expires:null}),false)
})

test('Il cron rifiuta richieste anonime e non importa file incompleti',async()=>{
  const res=await GET(new NextRequest('https://localhost/api/cron/phyto-catalog'))
  assert.equal(res.status,401)
  let calls=0
  const db={rpc:async()=>{calls++;return {data:1}}} as unknown as Parameters<typeof syncCatalog>[0]
  await assert.rejects(syncCatalog(db,async url=>new Response(String(url).endsWith('.json')?JSON.stringify([record]):html)))
  assert.equal(calls,0)
})
