import test from 'node:test'
import assert from 'node:assert/strict'
import { NotImplementedSianGateway, SianUnavailableError, type SianGateway } from '../../services/sian/sianGateway'
import { sectionInventory } from '../../services/sian/notebookReadiness'
import { buildEntries } from '../../services/campaignNotebookService'
import { MockSianGateway } from './fixtures/MockSianGateway'

const campaign = { cuaa:'00743110157', year:2027, entries:[] }

test('Il gateway applicativo blocca tutte le operazioni prima di qualsiasi chiamata di rete', async t=>{
  const fetch=t.mock.method(globalThis,'fetch',()=>{throw Error('Non contattare servizi esterni')})
  const gateway:SianGateway=new NotImplementedSianGateway()
  await assert.rejects(gateway.importParcels(campaign.cuaa),SianUnavailableError)
  await assert.rejects(gateway.submitNotebook(campaign),SianUnavailableError)
  await assert.rejects(gateway.getReceipt('id'),SianUnavailableError)
  assert.equal(fetch.mock.callCount(),0)
})

test('Le particelle simulate sono separate per CUAA e restano copie locali',async()=>{
  const gateway=new MockSianGateway(new Map([[campaign.cuaa,[{
    name:'Esempio',pcg_reference:'prova',cadastral_municipality:'Test',sheet:'02',parcel:'004',subparcel:'',
    area_ha:1.2,source:'import',field_row_id:null,zone_id:null,
  }]]]))
  const rows=await gateway.importParcels(campaign.cuaa)
  assert.equal(rows[0].parcel,'004')
  rows[0].parcel='cambiata'
  assert.equal((await gateway.importParcels(campaign.cuaa))[0].parcel,'004')
  assert.deepEqual(await gateway.importParcels('altro'),[])
})

test('La ricevuta di test è marcata come simulazione e isolata per istanza',async()=>{
  const gateway=new MockSianGateway()
  const {id}=await gateway.submitNotebook(campaign)
  assert.deepEqual(await gateway.getReceipt(id),{id,simulated:true,status:'accepted'})
  assert.equal(await new MockSianGateway().getReceipt(id),null)
  assert.notEqual((await gateway.submitNotebook(campaign)).id,id)
  const rejected=new MockSianGateway(new Map(),'rejected')
  const result=await rejected.submitNotebook(campaign)
  assert.equal((await rejected.getReceipt(result.id))?.status,'rejected')
})

test('Le dieci sezioni preparatorie escludono gli annullati e distinguono le informazioni assenti',()=>{
  const entry={id:'a',treatment_date:'2027-01-01',use_type:'sementi'}
  const result=sectionInventory(buildEntries({treatment_register:[entry,{...entry,id:'b',voided_at:'2027-01-03'}]},true))
  assert.equal(result.length,10)
  assert.equal(result[3][1],1)
  assert.equal(result[7][1],null)
})
